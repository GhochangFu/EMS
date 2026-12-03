import type { BacnetConfig, BacnetDevice, SourceSample } from "@bms/shared/ingest";
import { expect } from "vitest";

import type { AdapterContractFixtures } from "../adapter/adapter-contract.spec.js";
import type { AdapterContext, AdapterLogger, RtuBinding } from "../adapter/types.js";
import {
  BACNET_DEFAULT_POLL_INTERVAL_MS,
  bacnetAdapterFactory,
  bacnetSampleOf,
  createBacnetAdapter,
} from "./bacnet.js";
import type {
  BacnetAckResult,
  BacnetDatum,
  BacnetLink,
  BacnetNotification,
  BacnetObjectRef,
  BacnetReadMultipleResult,
  BacnetReadResult,
  BacnetTransport,
} from "./bacnet-transport.js";

/**
 * `F1.3` plan T6.4 / ADR 0143 decisions 4, 8, 9, Amendment 1 — the BACnet
 * hybrid adapter over a fake transport. The fake answers in the transport's
 * own result types; its values are the ones spike S4 captured from `bacserv`
 * (an analog value, `status-flags` all clear) and the failures spike S3
 * recorded (Error PDU, Reject/Abort by reason, timeout, a per-property error).
 *
 * Assertions live here; `bacnet.test.ts` is the vitest entry point.
 */

const ADDRESS = "192.0.2.10";
const INSTANCE = 1234;

const CLEAR: BacnetDatum = { kind: "flags", inAlarm: false, fault: false, overridden: false, outOfService: false };
const flags = (set: Partial<Record<"inAlarm" | "fault" | "overridden" | "outOfService", boolean>>): BacnetDatum => ({ ...CLEAR, ...set }) as BacnetDatum;

type Call =
  | { op: "identity" }
  | { op: "rpm"; objects: string[] }
  | { op: "rp"; object: string; property: string }
  | { op: "subscribe"; object: string; processId: number; lifetime: number }
  | { op: "cancel"; object: string; processId: number };

const keyOf = (o: BacnetObjectRef) => `${o.objectType}:${o.objectInstance}`;

/** A device behind one address, in the transport's terms. Every knob is mutable between polls. */
export class FakeBacnet {
  objects = new Map<string, { pv: BacnetDatum; flags: BacnetDatum }>();
  calls: Call[] = [];
  silent = false;
  silentObjects = new Set<string>();
  /** Results the next ReadPropertyMultiple calls return instead of values, first first. */
  rpmQueue: BacnetReadMultipleResult[] = [];
  identityInstance = INSTANCE;
  /** When set, the wildcard Device read returns this instead of the instance. */
  identityResult: BacnetReadResult | null = null;
  covAnswers = new Map<string, BacnetAckResult>();
  /** When set, how many more requests of any kind the device answers before it falls silent. */
  answersLeft: number | null = null;
  cancelHangs = false;
  openFails = false;
  /** Runs inside each ReadPropertyMultiple, before it answers. */
  duringRpm?: () => void;
  notifyListeners: ((n: BacnetNotification) => void)[] = [];
  socketErrorListeners: (() => void)[] = [];
  closes = 0;
  opened = 0;

  set(objectType: string, objectInstance: number, pv: number | BacnetDatum, status: BacnetDatum = CLEAR): void {
    this.objects.set(`${objectType}:${objectInstance}`, {
      pv: typeof pv === "number" ? { kind: "number", value: pv } : pv,
      flags: status,
    });
  }

  ops(op: Call["op"]): Call[] {
    return this.calls.filter((c) => c.op === op);
  }

  subscribed(object: string): number | undefined {
    const call = [...this.calls].reverse().find((c) => c.op === "subscribe" && c.object === object);
    return call?.op === "subscribe" ? call.processId : undefined;
  }

  /** Sends a notification for `object` under its last subscription, as the device would. */
  notify(object: string, override: Partial<BacnetNotification> = {}): void {
    const processId = this.subscribed(object);
    const [objectType, instance] = object.split(":");
    const values = this.objects.get(object);
    const note: BacnetNotification = {
      sender: ADDRESS,
      processId: processId ?? 9_999,
      objectType: (objectType ?? null) as BacnetNotification["objectType"],
      objectInstance: Number(instance),
      initiatingDeviceInstance: INSTANCE,
      ...(values === undefined ? {} : { presentValue: values.pv, statusFlags: values.flags }),
      ...override,
    };
    for (const l of this.notifyListeners) l(note);
  }

  loseSocket(): void {
    for (const l of this.socketErrorListeners) l();
  }

  transport(): BacnetTransport {
    return {
      open: async () => {
        if (this.openFails) {
          this.openFails = false;
          throw new Error("lookup failed");
        }
        this.opened += 1;
        return this.link();
      },
    };
  }

  /** Spends one of `answersLeft`; true once none is left. */
  private spent(): boolean {
    if (this.answersLeft === null) return false;
    if (this.answersLeft <= 0) return true;
    this.answersLeft -= 1;
    return false;
  }

  private link(): BacnetLink {
    const quiet = (keys: string[]) => this.spent() || this.silent || keys.some((k) => this.silentObjects.has(k));
    return {
      address: ADDRESS,
      readPropertyMultiple: async (objects) => {
        const keys = objects.map(keyOf);
        this.calls.push({ op: "rpm", objects: keys });
        this.duringRpm?.();
        const queued = this.rpmQueue.shift();
        if (queued !== undefined) return queued;
        if (quiet(keys)) return { kind: "timeout" };
        return {
          kind: "values",
          objects: objects.map((object) => {
            const values = this.objects.get(keyOf(object));
            const missing: BacnetDatum = { kind: "property-error", errorClass: 1, errorCode: 31 };
            return { object, presentValue: values?.pv ?? missing, statusFlags: values?.flags ?? missing };
          }),
        };
      },
      readProperty: async (object, property) => {
        if (object.objectType === "device") {
          this.calls.push({ op: "identity" });
          if (this.spent() || this.silent) return { kind: "timeout" };
          if (this.identityResult !== null) return this.identityResult;
          return { kind: "value", datum: { kind: "object", objectType: "device", objectInstance: this.identityInstance } };
        }
        this.calls.push({ op: "rp", object: keyOf(object), property });
        if (quiet([keyOf(object)])) return { kind: "timeout" };
        const values = this.objects.get(keyOf(object));
        if (values === undefined) return { kind: "error", errorClass: 1, errorCode: 31 };
        return { kind: "value", datum: property === "status-flags" ? values.flags : values.pv };
      },
      subscribeCov: async (object, processId, lifetime) => {
        this.calls.push({ op: "subscribe", object: keyOf(object), processId, lifetime });
        if (quiet([keyOf(object)])) return { kind: "timeout" };
        return this.covAnswers.get(keyOf(object)) ?? { kind: "ack" };
      },
      cancelCov: (object, processId) => {
        this.calls.push({ op: "cancel", object: keyOf(object), processId });
        return this.cancelHangs ? new Promise<BacnetAckResult>(() => undefined) : Promise.resolve({ kind: "ack" });
      },
      onCovNotification: (l) => this.notifyListeners.push(l),
      onSocketError: (l) => this.socketErrorListeners.push(l),
      close: () => {
        this.closes += 1;
      },
    };
  }
}

const CONFIG: BacnetConfig = { host: "controller.local", port: 47_808, timeoutMs: 100, retries: 0, covLifetimeSeconds: 300 };

/** Three analog values per device, keyed as the conformance suite maps them (plan M18). */
export function deviceOf(firstInstance: number, overrides: Partial<BacnetDevice> = {}): BacnetDevice {
  return {
    deviceInstance: INSTANCE,
    covMaxSubscriptions: 32,
    points: [
      { sourceKey: "flow", objectType: "analog-value", objectInstance: firstInstance, scale: 1, offset: 0 },
      { sourceKey: "press", objectType: "analog-value", objectInstance: firstInstance + 1, scale: 0.1, offset: 2 },
      { sourceKey: "temp", objectType: "analog-value", objectInstance: firstInstance + 2, scale: 1, offset: 0 },
    ],
    ...overrides,
  };
}

function seed(fake: FakeBacnet, ...firstInstances: number[]): void {
  for (const first of firstInstances) {
    fake.set("analog-value", first, 0); // spike S4: AV 1 present value 0, flags clear
    fake.set("analog-value", first + 1, 345);
    fake.set("analog-value", first + 2, 21.5);
  }
}

const quietLogger = (): { logger: AdapterLogger; lines: string[] } => {
  const lines: string[] = [];
  const at = (level: string) => (message: string, fields?: Record<string, unknown>) =>
    lines.push(`${level} ${message} ${JSON.stringify(fields ?? {})}`);
  return { logger: { info: at("info"), warn: at("warn"), error: at("error") }, lines };
};

function binding(deviceKey: string, device: BacnetDevice, sourceKeys: readonly string[] = ["flow", "press", "temp"]): RtuBinding<BacnetDevice> {
  return { rtuId: `${deviceKey}-id`, rtuCode: deviceKey, deviceKey, device, sourceKeys };
}

async function connected(
  fake: FakeBacnet,
  bindings: RtuBinding<BacnetDevice>[],
  options: { config?: Partial<BacnetConfig>; clock?: { at: number } } = {},
) {
  const clock = options.clock ?? { at: 1_000_000 };
  const adapter = createBacnetAdapter(fake.transport(), () => clock.at);
  const { logger, lines } = quietLogger();
  const controller = new AbortController();
  const context: AdapterContext<BacnetConfig, BacnetDevice> = {
    protocol: "bacnet",
    endpointKey: "bacnet://controller.local:47808",
    config: { ...CONFIG, ...options.config },
    credentials: {},
    bindings,
    logger,
    signal: controller.signal,
  };
  await adapter.connect(context);
  return { adapter, lines, clock, controller };
}

const byKey = (samples: readonly SourceSample[]) =>
  Object.fromEntries(samples.map((s) => [`${String(s.deviceKey)}/${s.sourceKey}`, s.good ? s.value : "bad"]));

/** The conformance suite's fixtures (ADR 0016 §9, Amendment 11 (c)). */
export function bacnetContractFixtures(): AdapterContractFixtures<BacnetConfig, BacnetDevice> {
  return {
    registryKey: "bacnet",
    validConfig: { host: "Controller.Local.", port: 47_808 },
    invalidConfig: { host: "fe80::1", port: 47_808 },
    validDevice: deviceOf(1),
    secondDevice: deviceOf(11),
    create() {
      const fake = new FakeBacnet();
      seed(fake, 1, 11);
      const adapter = createBacnetAdapter(fake.transport());
      const firstOf: Record<string, number> = { "DEV-1": 1, "DEV-2": 11 };
      return {
        // The suite polls once before its push checks, so the subscriptions BACnet sends inside
        // `poll()` (decision 4) are live when it delivers (PR 6 review Q1).
        adapter,
        completeConnect: () => undefined,
        deliverSamples: (deviceKey) => fake.notify(`analog-value:${firstOf[deviceKey] ?? 0}`),
        failNextConnect: () => {
          fake.openFails = true;
        },
        loseTransport: () => fake.loseSocket(),
      };
    },
  };
}

/** B1 — the factory: hybrid, BACnet, the endpoint key, the 60 s default. */
export function assertTheFactoryShape(): void {
  expect(bacnetAdapterFactory.protocol).toBe("bacnet");
  expect(bacnetAdapterFactory.mode).toBe("hybrid");
  expect(bacnetAdapterFactory.supportsDiscovery).toBe(false);
  const config = bacnetAdapterFactory.configSchema.parse({ host: "Controller.Local." });
  expect(bacnetAdapterFactory.endpointKey(config, "rtu")).toBe("bacnet://controller.local:47808");
  expect(bacnetAdapterFactory.endpointKey(bacnetAdapterFactory.configSchema.parse({ host: "192.0.2.10", port: 47_809 }), "rtu")).toBe(
    "bacnet://192.0.2.10:47809",
  );
  const adapter = bacnetAdapterFactory.create();
  expect(adapter.mode).toBe("hybrid");
  expect(adapter.mode === "hybrid" ? adapter.defaultPollIntervalMs : 0).toBe(60_000);
  expect(BACNET_DEFAULT_POLL_INTERVAL_MS).toBe(60_000);
}

/** B2 — analog `× scale + offset`, binary 0 or 1, multi-state the state; no sample carries `at`. */
export async function assertValuesAreScaledByTypeAndCarryNoTime(): Promise<void> {
  const fake = new FakeBacnet();
  fake.set("analog-input", 1, 120);
  fake.set("binary-input", 2, 1);
  fake.set("multi-state-value", 3, 4);
  fake.set("binary-value", 4, 7); // not a binary state
  const device: BacnetDevice = {
    deviceInstance: INSTANCE,
    covMaxSubscriptions: 0,
    points: [
      { sourceKey: "a", objectType: "analog-input", objectInstance: 1, scale: 0.5, offset: 3 },
      { sourceKey: "b", objectType: "binary-input", objectInstance: 2, scale: 10, offset: 10 },
      { sourceKey: "m", objectType: "multi-state-value", objectInstance: 3, scale: 10, offset: 10 },
      { sourceKey: "x", objectType: "binary-value", objectInstance: 4, scale: 1, offset: 0 },
    ],
  };
  const { adapter } = await connected(fake, [binding("D", device, [])]);
  const samples = await adapter.poll();
  expect(byKey(samples)).toEqual({ "D/a": 63, "D/b": 1, "D/m": 4, "D/x": "bad" });
  expect(samples.every((s) => s.at === undefined && s.deviceKey === "D")).toBe(true);
  await adapter.disconnect();
}

/** B3 — `fault` and `out-of-service` mark a value bad; `in-alarm` and `overridden` do not. */
export async function assertStatusFlagsDecideQuality(): Promise<void> {
  const fake = new FakeBacnet();
  fake.set("analog-value", 1, 1, flags({ fault: true }));
  fake.set("analog-value", 2, 2, flags({ outOfService: true }));
  fake.set("analog-value", 3, 3, flags({ inAlarm: true }));
  fake.set("analog-value", 4, 4, flags({ overridden: true }));
  fake.set("analog-value", 5, { kind: "number", value: Number.NaN });
  const points = [1, 2, 3, 4, 5].map((i) => ({ sourceKey: `k${i}`, objectType: "analog-value" as const, objectInstance: i, scale: 1, offset: 0 }));
  const { adapter } = await connected(fake, [binding("D", { deviceInstance: INSTANCE, covMaxSubscriptions: 0, points }, [])]);
  expect(byKey(await adapter.poll())).toEqual({ "D/k1": "bad", "D/k2": "bad", "D/k3": 3, "D/k4": 4, "D/k5": "bad" });
  await adapter.disconnect();
}

/** B4 — a property error fails only its own point; a timeout fails its point and the rest of the poll (review). */
export async function assertAPropertyErrorOrATimeoutFailsOnlyItsPoint(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1);
  fake.objects.delete("analog-value:2"); // the device answers press with a property error (spike S3)
  const { adapter } = await connected(fake, [binding("D", deviceOf(1))]);
  expect(byKey(await adapter.poll())).toEqual({ "D/flow": 0, "D/press": "bad", "D/temp": 21.5 });
  // ReadProperty, after a reason 9: a point timing out ends the device's poll (review SHOULD-FIX 1).
  seed(fake, 1);
  fake.rpmQueue.push({ kind: "reject-or-abort", reason: 9 });
  fake.silentObjects.add("analog-value:2");
  expect(byKey(await adapter.poll())).toEqual({ "D/flow": 0, "D/press": "bad", "D/temp": "bad" });
  expect(adapter.health().state).toBe("connected");
  await adapter.disconnect();
}

/** B5 — every device silent rejects and reads disconnected, also when a notification arrived. */
export async function assertAllSilentRejectsEvenWithANotification(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1, 11);
  const { adapter } = await connected(fake, [binding("A", deviceOf(1)), binding("B", deviceOf(11))]);
  const pushed: SourceSample[] = [];
  await adapter.subscribe((s) => pushed.push(...s));
  await adapter.poll();
  fake.silent = true;
  fake.duringRpm = () => fake.notify("analog-value:1");
  await expect(adapter.poll()).rejects.toThrow("no BACnet device answered");
  expect(adapter.health().state).toBe("disconnected");
  // The notification was emitted; it just does not count as an answer.
  expect(pushed.length).toBeGreaterThan(0);
  // A later poll that gets an answer reads connected again.
  fake.silent = false;
  fake.duringRpm = undefined;
  await adapter.poll();
  expect(adapter.health().state).toBe("connected");
  await adapter.disconnect();
}

/** B6 — one silent device of two resolves, degraded, with the silent device's points bad. */
export async function assertOneSilentDeviceOfTwoIsDegraded(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1, 11);
  const { adapter } = await connected(fake, [binding("A", deviceOf(1)), binding("B", deviceOf(11))]);
  await adapter.poll();
  fake.silentObjects = new Set(["analog-value:11", "analog-value:12", "analog-value:13"]);
  const samples = await adapter.poll();
  expect(byKey(samples)).toEqual({ "A/flow": 0, "A/press": 36.5, "A/temp": 21.5, "B/flow": "bad", "B/press": "bad", "B/temp": "bad" });
  expect(adapter.health().state).toBe("degraded");
  await adapter.disconnect();
}

/** B7 — every poll reads every point of the read set, subscribed or not (R1). */
export async function assertEveryPollReadsEveryPoint(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1);
  const { adapter } = await connected(fake, [binding("D", deviceOf(1, { covMaxSubscriptions: 1 }))]);
  await adapter.subscribe(() => undefined);
  await adapter.poll();
  await adapter.poll();
  const reads = fake.ops("rpm").map((c) => (c.op === "rpm" ? c.objects : []));
  expect(reads).toEqual([
    ["analog-value:1", "analog-value:2", "analog-value:3"],
    ["analog-value:1", "analog-value:2", "analog-value:3"],
  ]);
  expect(fake.ops("subscribe")).toHaveLength(1);
  await adapter.disconnect();
}

/** B8 — subscribe() sends nothing; the first poll subscribes after its reads, and a silent device gets none. */
export async function assertSubscriptionsFollowTheReads(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1, 11);
  fake.silentObjects = new Set(["analog-value:11", "analog-value:12", "analog-value:13"]);
  const { adapter } = await connected(fake, [binding("A", deviceOf(1)), binding("B", deviceOf(11))]);
  const before = fake.calls.length;
  await adapter.subscribe(() => undefined);
  expect(fake.calls.length).toBe(before);
  await adapter.poll();
  expect(fake.calls.map((c) => (c.op === "subscribe" ? `sub ${c.object}` : c.op === "rpm" ? `rpm ${c.objects[0]}` : c.op))).toEqual([
    "identity",
    "rpm analog-value:1",
    "sub analog-value:1",
    "sub analog-value:2",
    "sub analog-value:3",
    "identity",
    "rpm analog-value:11",
  ]);
  const lifetimes = fake.ops("subscribe").map((c) => (c.op === "subscribe" ? c.lifetime : 0));
  expect(lifetimes).toEqual([300, 300, 300]);
  await adapter.disconnect();
}

/** B9 — a notification is emitted at once, never before subscribe() and never after disconnect(). */
export async function assertNotificationsAreEmittedOnlyWhileSubscribed(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1);
  const { adapter, lines } = await connected(fake, [binding("D", deviceOf(1))]);
  await adapter.poll();
  const pushed: SourceSample[] = [];
  fake.notify("analog-value:2");
  await adapter.subscribe((s) => pushed.push(...s));
  expect(pushed).toEqual([]);
  fake.set("analog-value", 2, 500);
  fake.notify("analog-value:2");
  expect(pushed).toEqual([{ deviceKey: "D", sourceKey: "press", value: 52, good: true }]);
  // A notification from another device instance, or for an object never subscribed, is dropped.
  fake.notify("analog-value:2", { initiatingDeviceInstance: 999 });
  fake.notify("analog-value:2", { initiatingDeviceInstance: 999 });
  fake.notify("analog-value:9");
  expect(pushed).toHaveLength(1);
  expect(lines.filter((l) => l.includes("bacnet notification dropped"))).toEqual([
    'warn bacnet notification dropped {"reason":"wrong-device-instance"}',
    'warn bacnet notification dropped {"reason":"unknown-process-id"}',
  ]);
  await adapter.disconnect();
  fake.notify("analog-value:2");
  expect(pushed).toHaveLength(1);
}

/** B10 — disconnect() cancels each live subscription without the signal, within its bound. */
export async function assertDisconnectCancelsWithinTheBound(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1);
  fake.covAnswers.set("analog-value:3", { kind: "error", errorClass: 1, errorCode: 45 });
  const { adapter, controller } = await connected(fake, [binding("D", deviceOf(1))]);
  await adapter.poll();
  // The host aborts the signal before it calls disconnect(); the cancellations go anyway.
  controller.abort();
  fake.cancelHangs = true;
  const started = Date.now();
  await adapter.disconnect();
  const elapsed = Date.now() - started;
  expect(fake.ops("cancel").map((c) => (c.op === "cancel" ? c.object : ""))).toEqual(["analog-value:1", "analog-value:2"]);
  // min(timeoutMs = 100, 4000): returns at the bound although the device never answers.
  expect(elapsed).toBeGreaterThanOrEqual(90);
  expect(elapsed).toBeLessThan(1_000);
  expect(fake.closes).toBe(1);
  expect(adapter.health().state).toBe("disconnected");
  await adapter.disconnect();
  expect(fake.ops("cancel")).toHaveLength(2);
}

/** B11 — the ladder in the adapter: reason 9 re-reads by ReadProperty, reason 4 halves, in the same poll. */
export async function assertARefusalChangesTheReadModeInThePoll(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1);
  const { adapter } = await connected(fake, [binding("D", deviceOf(1, { covMaxSubscriptions: 0 }))]);
  fake.rpmQueue.push({ kind: "reject-or-abort", reason: 4 });
  expect(byKey(await adapter.poll())).toEqual({ "D/flow": 0, "D/press": 36.5, "D/temp": 21.5 });
  // 3 objects refused once, then chunks of 10 hold all three.
  expect(fake.ops("rpm").map((c) => (c.op === "rpm" ? c.objects.length : 0))).toEqual([3, 3]);
  fake.rpmQueue.push({ kind: "reject-or-abort", reason: 9 });
  expect(byKey(await adapter.poll())).toEqual({ "D/flow": 0, "D/press": 36.5, "D/temp": 21.5 });
  expect(fake.ops("rp")).toHaveLength(6);
  await adapter.disconnect();
  // An Error PDU is no reason to change mode: the chunk is bad, and the next poll reads it the same way.
  const other = new FakeBacnet();
  seed(other, 1);
  const second = await connected(other, [binding("D", deviceOf(1, { covMaxSubscriptions: 0 }))]);
  other.rpmQueue.push({ kind: "error", errorClass: 5, errorCode: 29 });
  expect(byKey(await second.adapter.poll())).toEqual({ "D/flow": "bad", "D/press": "bad", "D/temp": "bad" });
  expect(byKey(await second.adapter.poll())).toEqual({ "D/flow": 0, "D/press": 36.5, "D/temp": 21.5 });
  expect(other.ops("rpm").map((c) => (c.op === "rpm" ? c.objects.length : 0))).toEqual([3, 3]);
  expect(other.ops("rp")).toHaveLength(0);
  await second.adapter.disconnect();
}

/** B12 — a device instance mismatch marks its points bad and logs once, until it matches (Amendment 1 (c)). */
export async function assertADeviceInstanceMismatchMarksPointsBad(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1);
  fake.identityInstance = 77;
  const { adapter, lines } = await connected(fake, [binding("D", deviceOf(1))]);
  expect(byKey(await adapter.poll())).toEqual({ "D/flow": "bad", "D/press": "bad", "D/temp": "bad" });
  expect(byKey(await adapter.poll())).toEqual({ "D/flow": "bad", "D/press": "bad", "D/temp": "bad" });
  expect(fake.ops("rpm")).toHaveLength(0);
  expect(fake.ops("subscribe")).toHaveLength(0);
  expect(lines.filter((l) => l.includes("identity not confirmed"))).toEqual([
    'warn bacnet device identity not confirmed {"deviceKey":"D","reason":"mismatch","expected":1234,"found":77}',
  ]);
  fake.identityInstance = INSTANCE;
  expect(byKey(await adapter.poll())).toEqual({ "D/flow": 0, "D/press": 36.5, "D/temp": 21.5 });
  // Matched: the identity is not asked again.
  await adapter.poll();
  expect(fake.ops("identity")).toHaveLength(3);
  await adapter.disconnect();
}

/**
 * B16 — owner ruling 2026-12-03 (ADR 0143 Amendment 2 (a)): only a matching
 * identity answer lets a device read good. An Error PDU, a Reject or Abort, a
 * property error, an answer that is not a Device identifier, or a timeout marks
 * the binding's points bad, is logged once, and is asked again next poll.
 */
export async function assertAnUnconfirmedIdentityMarksPointsBad(): Promise<void> {
  const outcomes: [string, BacnetReadResult][] = [
    ["error-2-32", { kind: "error", errorClass: 2, errorCode: 32 }],
    ["reject-or-abort-9", { kind: "reject-or-abort", reason: 9 }],
    ["property-error", { kind: "value", datum: { kind: "property-error", errorClass: 2, errorCode: 32 } }],
    ["other", { kind: "value", datum: { kind: "other" } }],
    ["other", { kind: "value", datum: { kind: "object", objectType: "analog-value", objectInstance: 1234 } }],
    ["timeout", { kind: "timeout" }],
  ];
  for (const [reason, result] of outcomes) {
    const fake = new FakeBacnet();
    seed(fake, 1);
    fake.identityResult = result;
    const { adapter, lines } = await connected(fake, [binding("D", deviceOf(1))]);
    for (let poll = 0; poll < 2; poll += 1) {
      if (result.kind === "timeout") {
        // Nothing answered: the poll rejects (decision 9) and reads nothing else.
        await expect(adapter.poll(), reason).rejects.toThrow("no BACnet device answered");
      } else {
        expect(byKey(await adapter.poll()), reason).toEqual({ "D/flow": "bad", "D/press": "bad", "D/temp": "bad" });
        expect(adapter.health().state, reason).toBe("connected");
      }
    }
    expect(fake.ops("rpm"), reason).toHaveLength(0);
    expect(fake.ops("subscribe"), reason).toHaveLength(0);
    expect(fake.ops("identity"), reason).toHaveLength(2);
    expect(lines.filter((l) => l.includes("identity not confirmed")), reason).toEqual([
      `warn bacnet device identity not confirmed {"deviceKey":"D","reason":"${reason}"}`,
    ]);
    fake.identityResult = null;
    expect(byKey(await adapter.poll()), reason).toEqual({ "D/flow": 0, "D/press": 36.5, "D/temp": 21.5 });
    expect(lines.some((l) => l.includes("bacnet device identity confirmed")), reason).toBe(true);
    await adapter.disconnect();
  }
}

/**
 * B17 — review SHOULD-FIX 1, the poll's time bound: after a device's first
 * timeout in a poll (a read or a SubscribeCOV), its remaining points are bad
 * and its remaining subscriptions wait for the next poll. A device that
 * answers one read and falls silent costs one further request, not one per point.
 */
export async function assertTheFirstTimeoutEndsTheDevicesPoll(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1);
  fake.rpmQueue.push({ kind: "reject-or-abort", reason: 9 }); // ReadProperty: two requests per point
  const { adapter } = await connected(fake, [binding("D", deviceOf(1))]);
  expect(byKey(await adapter.poll())).toEqual({ "D/flow": 0, "D/press": 36.5, "D/temp": 21.5 });
  const before = fake.calls.length;
  fake.answersLeft = 1; // flow's present-value, then nothing
  expect(byKey(await adapter.poll())).toEqual({ "D/flow": "bad", "D/press": "bad", "D/temp": "bad" });
  expect(fake.calls.length - before).toBe(2);
  await adapter.disconnect();

  // A SubscribeCOV timeout: one subscribe per poll, the others still due and tried again.
  const cov = new FakeBacnet();
  seed(cov, 1);
  cov.covAnswers.set("analog-value:1", { kind: "timeout" });
  const clock = { at: 0 };
  const second = await connected(cov, [binding("D", deviceOf(1))], { clock });
  for (let poll = 1; poll <= 3; poll += 1) {
    expect(byKey(await second.adapter.poll())).toEqual({ "D/flow": 0, "D/press": 36.5, "D/temp": 21.5 });
    expect(cov.ops("subscribe"), `poll ${poll}`).toHaveLength(poll);
    clock.at += 60_000;
  }
  cov.covAnswers.delete("analog-value:1");
  await second.adapter.poll();
  expect(cov.ops("subscribe").map((c) => (c.op === "subscribe" ? c.object : ""))).toEqual([
    "analog-value:1",
    "analog-value:1",
    "analog-value:1",
    "analog-value:1",
    "analog-value:2",
    "analog-value:3",
  ]);
  await second.adapter.disconnect();
}

/**
 * B19 — security re-check: the same time bound on the default ReadPropertyMultiple
 * path. A device of 25 points (two chunks) whose first chunk times out costs one
 * request, all its points are bad, and it gets no subscription; another device
 * on the address still reads.
 */
export async function assertATimedOutChunkEndsTheDevicesPoll(): Promise<void> {
  const fake = new FakeBacnet();
  const many = Array.from({ length: 25 }, (_, i) => ({
    sourceKey: `p${i + 1}`,
    objectType: "analog-value" as const,
    objectInstance: i + 1,
    scale: 1,
    offset: 0,
  }));
  for (const point of many) fake.set("analog-value", point.objectInstance, 1);
  fake.silentObjects.add("analog-value:1");
  seed(fake, 101);
  const { adapter } = await connected(fake, [
    binding("D", deviceOf(1, { points: many }), many.map((p) => p.sourceKey)),
    binding("E", deviceOf(101)),
  ]);
  const samples = byKey(await adapter.poll());
  for (const point of many) expect(samples[`D/${point.sourceKey}`], point.sourceKey).toBe("bad");
  expect([samples["E/flow"], samples["E/press"], samples["E/temp"]]).toEqual([0, 36.5, 21.5]);
  const dReads = fake.ops("rpm").filter((c) => c.op === "rpm" && c.objects.includes("analog-value:1"));
  expect(dReads).toHaveLength(1);
  const dSubscribes = fake.ops("subscribe").filter((c) => c.op === "subscribe" && !c.object.startsWith("analog-value:10"));
  expect(dSubscribes).toEqual([]);
  await adapter.disconnect();
}

/** B18 — review SHOULD-FIX 7: a multi-state value is a state number, 1 or more; anything else is bad. */
export function assertAMultiStateValueIsAPositiveInteger(): void {
  const point = { sourceKey: "m", objectType: "multi-state-input", objectInstance: 1, scale: 10, offset: 10 } as const;
  const of = (value: number) => bacnetSampleOf("D", point, { kind: "number", value }, CLEAR);
  for (const value of [1, 4, 255]) {
    expect(of(value), String(value)).toEqual({ deviceKey: "D", sourceKey: "m", value, good: true });
  }
  for (const value of [2.5, 0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(of(value), String(value)).toEqual({ deviceKey: "D", sourceKey: "m", value: 0, good: false });
  }
}

/** B13 — the lifetime follows the measured interval; above 1,200 s nothing is subscribed. */
export async function assertTheLifetimeFollowsTheMeasuredInterval(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1);
  const clock = { at: 0 };
  const { adapter } = await connected(fake, [binding("D", deviceOf(1, { covMaxSubscriptions: 1 }))], { clock });
  await adapter.poll(); // before the second poll the interval is 60 s: 300
  clock.at = 200_000; // 200 s: the end (300 s) is inside 2 intervals; renew at 600
  await adapter.poll();
  clock.at = 1_600_000; // 1,400 s: poll only
  await adapter.poll();
  expect(fake.ops("subscribe").map((c) => (c.op === "subscribe" ? c.lifetime : 0))).toEqual([300, 600]);
  await adapter.disconnect();
}

/** B14 — "no space" is retried after one covLifetimeSeconds; "COV not supported" never. */
export async function assertCovRefusalsAreJudgedByCode(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1);
  fake.covAnswers.set("analog-value:1", { kind: "error", errorClass: 3, errorCode: 19 });
  fake.covAnswers.set("analog-value:2", { kind: "error", errorClass: 1, errorCode: 45 });
  const clock = { at: 0 };
  const { adapter } = await connected(fake, [binding("D", deviceOf(1))], { clock });
  await adapter.poll();
  clock.at = 60_000;
  await adapter.poll();
  clock.at = 120_000;
  await adapter.poll();
  clock.at = 300_000;
  await adapter.poll();
  const subs = fake.ops("subscribe").map((c) => (c.op === "subscribe" ? c.object : ""));
  expect(subs.filter((o) => o === "analog-value:1")).toHaveLength(2);
  expect(subs.filter((o) => o === "analog-value:2")).toHaveLength(1);
  await adapter.disconnect();
}

/** B15 — a lost socket rejects the next poll and reads disconnected; a failed open rejects connect. */
export async function assertALostSocketOrFailedOpenIsReported(): Promise<void> {
  const fake = new FakeBacnet();
  seed(fake, 1);
  const { adapter } = await connected(fake, [binding("D", deviceOf(1))]);
  await adapter.poll();
  fake.loseSocket();
  expect(adapter.health().state).toBe("disconnected");
  await expect(adapter.poll()).rejects.toThrow("BACnet local socket lost");
  await adapter.disconnect();

  const failing = new FakeBacnet();
  failing.openFails = true;
  await expect(connected(failing, [binding("D", deviceOf(1))])).rejects.toThrow("lookup failed");
}
