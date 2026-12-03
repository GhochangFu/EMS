import { beforeAll, describe, expect, it } from "vitest";

import type { IngestAdapterFactory } from "../apps/ingest/src/adapter/types.js";
import { modbusTcpAdapterFactory } from "../apps/ingest/src/adapters/modbus-tcp.js";
import { parseEdgeConfigFile } from "../apps/ingest/src/host/edge-config.js";
import {
  buildEdgeConfigExport,
  EDGE_EXPORT_BACNET_DEFAULT_POLL_INTERVAL_MS,
  type EdgeExportRtu,
} from "../packages/db/src/edge-config-export";

/**
 * `F1.3` (ADR 0143 decision 17, Amendments 1 (a) and 2 (b); plan T9.5, builder call C20) — the
 * edge export's BACnet endpoints, read by the edge host's own loader (`parseEdgeConfigFile`) with
 * the **real** BACnet adapter factory: what the export writes is what an edge box accepts, through
 * the adapter's own strict `configSchema` and `deviceSchema`, the hybrid mode's interval handling
 * (ADR 0016 Amendment 11 (b)) and its `endpointKey`. The lookup names the two factories rather than
 * the registry, which would pull the MQTT adapter into this non-strict type-check program
 * (`tsconfig.typecheck-tests.json`), as `f1.2-edge-export-loads-on-the-edge.test.ts` does. The
 * export's copy of the adapter default (it cannot import `apps/ingest`) is held equal to the
 * adapter's. Assertions inline (§4.6 carves out `tests/`).
 *
 * **The BACnet adapter is imported at run time only**, through a path the type checker does not
 * follow: `bacnet.ts` imports `bacnet-transport.ts`, whose CommonJS default import of
 * `@bacnet-js/client` type-checks under `apps/ingest/tsconfig.json` but not under this program's
 * module settings. Vitest loads the real module either way; `apps/ingest`'s own program checks it.
 */

/** The BACnet adapter module, loaded once (see above). */
type BacnetAdapterModule = { bacnetAdapterFactory: IngestAdapterFactory };
const BACNET_ADAPTER_PATH = "../apps/ingest/src/adapters/bacnet.js";
let bacnet: BacnetAdapterModule;

beforeAll(async () => {
  bacnet = (await import(/* @vite-ignore */ BACNET_ADAPTER_PATH)) as BacnetAdapterModule;
});

const POINTS = ["supply_temp", "return_temp", "fan_status"].map((sourceKey, i) => ({
  sourceKey,
  objectType: i === 2 ? "binary-value" : "analog-input",
  objectInstance: i + 1,
  scale: 1,
  offset: 0,
}));

function bacnetRtu(code: string, deviceInstance: number, config: Record<string, unknown> = {}, mapped = ["supply_temp", "fan_status"]): EdgeExportRtu {
  return {
    code,
    rtuCode: `EDGE-${code}`,
    active: true,
    ingestEnabled: true,
    protocol: "bacnet",
    config: {
      host: "10.1.2.9",
      port: 47808,
      device: { deviceInstance, covMaxSubscriptions: 32, profile: { code: "bacserv-demo", version: 1 }, points: POINTS },
      ...config,
    },
    mappedSourceKeys: mapped,
  };
}

const MODBUS_RTU: EdgeExportRtu = {
  code: "M",
  rtuCode: "EDGE-M",
  active: true,
  ingestEnabled: true,
  protocol: "modbus_tcp",
  config: {
    host: "10.1.2.3",
    port: 502,
    device: {
      unitId: 1,
      registers: [{ sourceKey: "kw", table: "holding", address: 0, type: "float32", wordOrder: "big", byteSwap: false, scale: 1, offset: 0 }],
    },
  },
  mappedSourceKeys: ["kw"],
};

const lookup = (protocol: string): IngestAdapterFactory | undefined =>
  protocol === "bacnet"
    ? bacnet.bacnetAdapterFactory
    : protocol === "modbus_tcp"
      ? (modbusTcpAdapterFactory as unknown as IngestAdapterFactory)
      : undefined;

describe("F1.3 — the edge export's BACnet endpoints load on the edge host", () => {
  it("is accepted by the edge loader with the real BACnet factory: one endpoint per host:port, the resolved interval", () => {
    const result = buildEdgeConfigExport({
      organizationDefaultPollIntervalMs: 120_000,
      rtus: [
        bacnetRtu("A", 100, { pollIntervalMs: 30_000 }),
        bacnetRtu("B", 200, { host: "10.1.2.9", retries: 1 }),
        bacnetRtu("C", 300, { port: 47809 }),
        MODBUS_RTU,
      ],
    });
    expect(result.notExported).toEqual([]);
    const endpoints = parseEdgeConfigFile(JSON.stringify(result.file), { env: {}, lookup, mqttPlaintextHosts: new Set() });
    expect(endpoints.map((endpoint) => endpoint.protocol)).toEqual(["modbus_tcp", "bacnet", "bacnet"]);
    const shared = endpoints[1]!;
    // RTUs on one host:port share one endpoint (decision 5), keyed by the adapter's own `endpointKey`
    // on the config the loader parsed with the adapter's strict schema (the interval removed).
    const keyOf = (config: unknown) => bacnet.bacnetAdapterFactory.endpointKey(config, "unused-rtu-id");
    expect(keyOf(shared.config)).toBe("bacnet://10.1.2.9:47808");
    expect(shared.config).not.toHaveProperty("pollIntervalMs");
    expect(shared.devices.map((device) => device.deviceKey)).toEqual(["EDGE-A", "EDGE-B"]);
    expect(shared.pollIntervalMs).toBe(30_000);
    expect(keyOf(endpoints[2]!.config)).toBe("bacnet://10.1.2.9:47809");
    expect(endpoints[2]!.pollIntervalMs).toBe(120_000);
  });

  it("writes only the mapped points and lists the rest; the edge reads every point it is given", () => {
    const result = buildEdgeConfigExport({ organizationDefaultPollIntervalMs: null, rtus: [bacnetRtu("A", 100)] });
    expect(result.omittedPoints).toEqual([{ code: "A", sourceKeys: ["return_temp"] }]);
    const [endpoint] = parseEdgeConfigFile(JSON.stringify(result.file), { env: {}, lookup, mqttPlaintextHosts: new Set() });
    const device = endpoint!.devices[0]!.device as { points: { sourceKey: string }[] };
    expect(device.points.map((point) => point.sourceKey)).toEqual(["supply_temp", "fan_status"]);
    expect(JSON.stringify(result.file)).not.toContain("sourceKeys");
    // Every RTU falls through to the adapter default: no key, the edge uses the adapter's own.
    expect(endpoint!.pollIntervalMs).toBeNull();
  });

  it("leaves out by name an RTU whose endpoint settings differ (Amendment 2 (b)); the file still loads", () => {
    const result = buildEdgeConfigExport({
      organizationDefaultPollIntervalMs: null,
      rtus: [bacnetRtu("A", 100), bacnetRtu("B", 200, { covLifetimeSeconds: 600 })],
    });
    expect(result.notExported.map((skipped) => skipped.code)).toEqual(["B"]);
    const endpoints = parseEdgeConfigFile(JSON.stringify(result.file), { env: {}, lookup, mqttPlaintextHosts: new Set() });
    expect(endpoints.flatMap((endpoint) => endpoint.devices.map((device) => device.deviceKey))).toEqual(["EDGE-A"]);
  });

  it("holds the export's BACnet adapter default equal to the adapter's", () => {
    // The value the ingest host falls back to is the adapter instance's, not the shared constant.
    const adapter = bacnet.bacnetAdapterFactory.create();
    expect(adapter.mode === "hybrid" ? adapter.defaultPollIntervalMs : null).toBe(EDGE_EXPORT_BACNET_DEFAULT_POLL_INTERVAL_MS);
    expect(bacnet.bacnetAdapterFactory.protocol).toBe("bacnet");
    expect(bacnet.bacnetAdapterFactory.mode).toBe("hybrid");
  });
});
