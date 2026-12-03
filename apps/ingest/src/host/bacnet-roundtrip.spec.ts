import { parseBacnetHosts } from "@bms/shared/ingest";
import { expect } from "vitest";

import { lookupAdapter } from "../adapter/registry.js";
import type { IngestAdapterFactory } from "../adapter/types.js";
import { startBacnetTestDevice, type BacnetTestDevice, type BacnetTestObject } from "../testing/bacnet-test-device.js";
import { planEndpoints, type BindingRow, type EndpointPlan } from "./bindings.js";
import { makeOptions, row } from "./bindings.spec.js";
import { parseEdgeConfigFile } from "./edge-config.js";
import { planEdgeEndpoints } from "./edge-plan.js";
import { until } from "./edge-roundtrip.spec.js";
import { resolveSamples } from "./normaliser.js";
import type { ReceivedSample } from "./received-sample.js";
import { createSupervisor, realScheduler, type Supervisor } from "./supervisor.js";
import { makeMemoryBuffer, silentLogger } from "./supervisor.spec.js";

/**
 * `F1.3` plan T6.5 (P6) — the BACnet path end to end, with no database: the
 * shipped adapter, the real transport on a real `udp4` socket and the real
 * supervisor against the loopback test device (`testing/bacnet-test-device.ts`,
 * a second client of the pinned library on `127.0.0.1` and an ephemeral port).
 *
 * - Cloud wiring: binding rows → `planEndpoints` with the real registry and
 *   `BACNET_HOSTS` → supervisor → the served values of the mapped points; the
 *   device holds one subscription per mapped point; a notification the device
 *   sends is written long before the next poll; `stop()` cancels them.
 * - Edge wiring: the file → `parseEdgeConfigFile` → `planEdgeEndpoints` →
 *   supervisor; the edge reads every point.
 * - The device stops: no answer for a whole poll reads `disconnected`, the host
 *   restarts the endpoint through its backoff (ADR 0016 Amendment 10 (c)), and
 *   reads resume when the device is back on the same port.
 *
 * Nothing here needs `bacserv` (CI cannot run it).
 *
 * Assertions live here; `bacnet-roundtrip.test.ts` is the vitest entry point.
 */

const OBJECTS = (): BacnetTestObject[] => [
  { objectType: "analog-value", objectInstance: 1, presentValue: 120 },
  { objectType: "analog-input", objectInstance: 2, presentValue: 345 },
  { objectType: "binary-value", objectInstance: 3, presentValue: 1 },
];

const POINTS = [
  { sourceKey: "flow", objectType: "analog-value", objectInstance: 1 },
  { sourceKey: "press", objectType: "analog-input", objectInstance: 2, scale: 0.1 },
  { sourceKey: "temp", objectType: "binary-value", objectInstance: 3 },
];

const DEVICE_INSTANCE = 4_321;

/** One BACnet RTU with two mapped points (flow, press); `temp` is in the profile but mapped to nothing. */
function rows(port: number, pollIntervalMs: number): BindingRow[] {
  const base = {
    rtu_id: "rtu-bn1",
    rtu_code: "BN-1",
    source_type: "catalog",
    config_protocol: "bacnet",
    telemetry_source: "catalog",
    connection_config: {
      host: "127.0.0.1",
      port,
      timeoutMs: 200,
      retries: 0,
      pollIntervalMs,
      device: { deviceInstance: DEVICE_INSTANCE, points: POINTS },
    },
  };
  return [
    row({ ...base, point_key: "FLOW_RATE", source_data_key: "flow" }),
    row({ ...base, point_key: "PRESSURE", source_data_key: "press" }),
  ];
}

function cloudPlan(port: number, pollIntervalMs: number): EndpointPlan {
  const planned = planEndpoints(rows(port, pollIntervalMs), {
    ...makeOptions({ lookup: lookupAdapter }),
    bacnetHosts: parseBacnetHosts("127.0.0.1"),
  });
  expect(planned.skipped).toEqual([]);
  return planned.endpoints[0] as EndpointPlan;
}

function run(factory: IngestAdapterFactory, plan: EndpointPlan) {
  const batches: ReceivedSample[][] = [];
  const supervisor: Supervisor = createSupervisor({
    factory,
    plan,
    logger: silentLogger,
    buffer: makeMemoryBuffer(),
    scheduler: realScheduler,
    random: () => 0.5,
    writeSamples: async (samples) => {
      batches.push([...samples]);
    },
  });
  supervisor.start();
  return { supervisor, batches };
}

const valuesOf = (batch: readonly ReceivedSample[]) =>
  Object.fromEntries(batch.map((r) => [r.sample.sourceKey, r.sample.good ? r.sample.value : "bad"]));

const start = (port?: number): Promise<BacnetTestDevice> =>
  startBacnetTestDevice({ deviceInstance: DEVICE_INSTANCE, objects: OBJECTS(), ...(port === undefined ? {} : { port }) });

export async function assertTheCloudWiringReadsAndSubscribesTheMappedPoints(): Promise<void> {
  const device = await start();
  expect(device.port).not.toBe(47_808);
  // A minute between polls: anything that arrives after the first batch came by COV.
  const plan = cloudPlan(device.port, 60_000);
  expect(plan.pollIntervalMs).toBe(60_000);
  const { supervisor, batches } = run(lookupAdapter("bacnet") as IngestAdapterFactory, plan);
  try {
    await until(() => batches.length > 0, "a first BACnet batch");
    const first = batches[0] as ReceivedSample[];
    expect(valuesOf(first)).toEqual({ flow: 120, press: 34.5 });
    const resolved = resolveSamples(first, plan.pointIndex);
    expect(resolved.rows).toHaveLength(2);
    expect(resolved.counters.unmappedSourceKey).toBe(0);

    await until(() => device.subscriptions.size === 2, "one subscription per mapped point");
    expect([...device.subscriptions.values()].map((s) => s.lifetime)).toEqual([300, 300]);

    const flow = device.objects[0] as BacnetTestObject;
    flow.presentValue = 999;
    device.notify("analog-value", 1);
    await until(
      () => batches.some((b) => b.some((r) => r.sample.sourceKey === "flow" && r.sample.value === 999)),
      "the notified value, written before the next poll",
      5_000,
    );
    expect(device.requests.filter((r) => r.service === "readPropertyMultiple")).toHaveLength(1);
  } finally {
    await supervisor.stop();
  }
  // stop() disconnects, and disconnect() cancels each live subscription.
  expect(device.subscriptions.size).toBe(0);
  await device.close();
}

export async function assertTheEdgeWiringReadsEveryPoint(): Promise<void> {
  const device = await start();
  const text = JSON.stringify({
    endpoints: [
      {
        protocol: "bacnet",
        config: { host: "127.0.0.1", port: device.port, timeoutMs: 200, pollIntervalMs: 1_000 },
        devices: [{ deviceKey: "BN-1", device: { deviceInstance: DEVICE_INSTANCE, points: POINTS } }],
      },
    ],
  });
  const [entry] = planEdgeEndpoints(
    parseEdgeConfigFile(text, { env: {}, lookup: lookupAdapter, mqttPlaintextHosts: new Set() }),
  );
  if (entry === undefined) throw new Error("no edge plan");
  expect(entry.plan.pollIntervalMs).toBe(1_000);
  const { supervisor, batches } = run(entry.factory, entry.plan);
  try {
    await until(() => batches.length > 0, "a first edge batch");
    expect(valuesOf(batches[0] as ReceivedSample[])).toEqual({ flow: 120, press: 34.5, temp: 1 });
  } finally {
    await supervisor.stop();
    await device.close();
  }
}

/**
 * Security review B1, end to end: while the device is silent, a second socket
 * on loopback answers each of its pending reads with the right invoke id. The
 * transport drops them, so the poll still finds no answer and reads disconnected.
 */
export async function assertAForgedReplyDuringASilentPollIsNotAnAnswer(): Promise<void> {
  const device = await start();
  const forger = await start();
  const { supervisor, batches } = run(lookupAdapter("bacnet") as IngestAdapterFactory, cloudPlan(device.port, 1_000));
  let forged = 0;
  let watching = true;
  const forge = async () => {
    while (watching) {
      while (forged < device.rpmSenders.length) {
        const { sender, invokeId } = device.rpmSenders[forged] as { sender: string; invokeId: number };
        forged += 1;
        if (device.silent) forger.replyAs(sender, invokeId);
      }
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  };
  const forging = forge();
  try {
    await until(() => batches.length > 0, "a first batch");
    device.silent = true;
    await until(() => supervisor.health().state === "disconnected", "the endpoint to read disconnected despite the forged replies");
    expect(forged).toBeGreaterThanOrEqual(2);
  } finally {
    watching = false;
    await forging;
    await supervisor.stop();
    await forger.close();
    await device.close();
  }
}

export async function assertAStoppedDeviceIsReconnected(): Promise<void> {
  let device = await start();
  const port = device.port;
  const { supervisor, batches } = run(lookupAdapter("bacnet") as IngestAdapterFactory, cloudPlan(port, 1_000));
  try {
    await until(() => batches.length > 0, "a first batch");
    await device.close();
    await until(() => supervisor.health().state === "disconnected", "the endpoint to read disconnected");
    device = await start(port);
    (device.objects[0] as BacnetTestObject).presentValue = 777;
    await until(
      () => batches.some((b) => b.some((r) => r.sample.sourceKey === "flow" && r.sample.value === 777)),
      "reads to resume from the restarted device",
      25_000,
    );
    // The restart went through the supervisor's backoff path, not a new process.
    expect(supervisor.health().restarts).toBeGreaterThanOrEqual(1);
    expect(supervisor.health().state).toBe("connected");
  } finally {
    await supervisor.stop();
    await device.close();
  }
}
