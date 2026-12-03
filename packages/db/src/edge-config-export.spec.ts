import { expect } from "vitest";

import { bacnetConfigSchema, bacnetDeviceSchema, edgeConfigFileSchema, modbusConfigSchema, modbusDeviceSchema } from "@bms/shared";

import {
  buildEdgeConfigExport,
  EDGE_EXPORT_BACNET_DEFAULT_POLL_INTERVAL_MS,
  EDGE_EXPORT_MODBUS_DEFAULT_POLL_INTERVAL_MS,
  edgeExportWriteOptions,
  parseEdgeExportArgs,
  type EdgeExportRtu,
} from "./edge-config-export";

/**
 * `F1.2` (ADR 0141 decision 17, Amendment 1 (d); plan T7.5, builder call C14) — the edge export:
 * a gateway's Modbus RTUs as an `EDGE_CONFIG_FILE`. Pure: no database. The sibling `.test.ts`
 * carries the `it()`s; `tests/f1.2-edge-export-loads-on-the-edge.test.ts` feeds the output to the
 * edge host's own loader.
 */

function registers(keys: readonly string[]) {
  return keys.map((sourceKey, i) => ({
    sourceKey,
    table: "input",
    address: i * 2,
    type: "float32",
    wordOrder: "big",
    byteSwap: false,
    scale: 1,
    offset: 0,
  }));
}

const KEYS = ["kw", "kvar", "kwh_total"];

function modbusRtu(code: string, overrides: Partial<EdgeExportRtu> = {}, config: Record<string, unknown> = {}): EdgeExportRtu {
  return {
    code,
    rtuCode: `DEV-${code}`,
    active: true,
    ingestEnabled: true,
    protocol: "modbus_tcp",
    config: {
      host: "10.0.0.5",
      port: 502,
      device: { unitId: 1, profile: { code: "selec-mfm384", version: 2 }, registers: registers(KEYS) },
      ...config,
    },
    mappedSourceKeys: KEYS,
    ...overrides,
  };
}

/** E1 — the file parses through `edgeConfigFileSchema` and every slice through the adapter's strict schemas. */
export function runTheFileParsesThroughEverySchema(): void {
  const { file } = buildEdgeConfigExport({
    organizationDefaultPollIntervalMs: null,
    rtus: [modbusRtu("A", {}, { timeoutMs: 2000, pollIntervalMs: 30_000 })],
  });
  expect(file).not.toBeNull();
  expect(edgeConfigFileSchema.safeParse(file).success).toBe(true);
  for (const endpoint of file!.endpoints) {
    expect(endpoint.protocol).toBe("modbus_tcp");
    const { pollIntervalMs: _host, ...connection } = endpoint.config;
    expect(modbusConfigSchema.safeParse(connection).success).toBe(true);
    for (const device of endpoint.devices) {
      expect(modbusDeviceSchema.safeParse(device.device).success).toBe(true);
    }
  }
  expect(file!.endpoints[0]!.config).toEqual({ host: "10.0.0.5", port: 502, timeoutMs: 2000, interRequestDelayMs: 0, pollIntervalMs: 30_000 });
}

/** E2 — RTUs on one `host:port` share one endpoint (case-insensitive host); another port is another endpoint. */
export function runOneEndpointPerHostAndPort(): void {
  const { file } = buildEdgeConfigExport({
    organizationDefaultPollIntervalMs: null,
    rtus: [
      modbusRtu("A"),
      modbusRtu("B", {}, { host: "10.0.0.5", device: { unitId: 2, registers: registers(KEYS) } }),
      modbusRtu("C", {}, { host: "GW.SITE.LOCAL", port: 5020, device: { unitId: 3, registers: registers(KEYS) } }),
      modbusRtu("D", {}, { host: "10.0.0.5", port: 5020, device: { unitId: 4, registers: registers(KEYS) } }),
    ],
  });
  expect(file!.endpoints.map((e) => [e.config.host, e.config.port, e.devices.map((d) => d.deviceKey)])).toEqual([
    ["10.0.0.5", 502, ["DEV-A", "DEV-B"]],
    ["10.0.0.5", 5020, ["DEV-D"]],
    ["gw.site.local", 5020, ["DEV-C"]],
  ]);
}

/**
 * E3 — `pollIntervalMs` is the resolved value (decision 10, ruling P9, Amendment 2 (c)): the
 * endpoint's own, else the organization default; the shortest on a shared endpoint; when one RTU
 * falls through to the adapter default, no longer than that default; and no key when every RTU
 * does.
 */
export function runTheIntervalIsTheResolvedValue(): void {
  const interval = (defaultMs: number | null, rtus: EdgeExportRtu[]) =>
    buildEdgeConfigExport({ organizationDefaultPollIntervalMs: defaultMs, rtus }).file!.endpoints[0]!.config.pollIntervalMs;
  const own = (code: string, ms: number) => modbusRtu(code, {}, { pollIntervalMs: ms, device: { unitId: code.charCodeAt(0), registers: registers(KEYS) } });
  const bare = (code: string) => modbusRtu(code, {}, { device: { unitId: code.charCodeAt(0), registers: registers(KEYS) } });
  expect(interval(null, [own("A", 30_000)])).toBe(30_000);
  expect(interval(60_000, [bare("A")])).toBe(60_000);
  expect(interval(60_000, [own("A", 30_000), bare("B")])).toBe(30_000);
  expect(interval(null, [own("A", 30_000), own("B", 15_000)])).toBe(15_000);
  expect(interval(null, [own("A", 30_000), bare("B")])).toBe(EDGE_EXPORT_MODBUS_DEFAULT_POLL_INTERVAL_MS);
  expect(interval(null, [own("A", 5_000), bare("B")])).toBe(5_000);
  expect(interval(null, [bare("A")])).toBeUndefined();
  // An out-of-bound stored value is not exported as is: the next level down applies (decision 10).
  expect(interval(60_000, [own("A", 999)])).toBe(60_000);
}

/** E4 — no `sourceKeys` key is written; only mapped registers are; the rest are listed by `sourceKey`. */
export function runOnlyMappedRegistersAndNoSourceKeys(): void {
  const result = buildEdgeConfigExport({
    organizationDefaultPollIntervalMs: null,
    rtus: [modbusRtu("A", { mappedSourceKeys: ["kwh_total", "kw", "not_a_register"] })],
  });
  const device = result.file!.endpoints[0]!.devices[0]!;
  expect(Object.keys(device).sort()).toEqual(["device", "deviceKey"]);
  expect(JSON.stringify(result.file)).not.toContain("sourceKeys");
  expect((device.device as { registers: { sourceKey: string }[] }).registers.map((r) => r.sourceKey)).toEqual([
    "kw",
    "kwh_total",
  ]);
  expect(device.device).toMatchObject({ unitId: 1, profile: { code: "selec-mfm384", version: 2 } });
  expect(result.omittedRegisters).toEqual([{ code: "A", sourceKeys: ["kvar"] }]);
}

/** E5 — an RTU the file cannot carry is listed with its reason: MQTT, unbound, no device key, inactive, nothing mapped, bad config. */
export function runAnRtuNotExportedIsListed(): void {
  const result = buildEdgeConfigExport({
    organizationDefaultPollIntervalMs: null,
    rtus: [
      modbusRtu("OK"),
      { ...modbusRtu("MQ"), protocol: "mqtt", config: { host: "broker", port: 8883 } },
      { ...modbusRtu("NOCONF"), protocol: null, config: null },
      modbusRtu("UNBOUND", {}, { device: { unitId: 1 } }),
      modbusRtu("NOKEY", { rtuCode: null }),
      modbusRtu("OFF", { active: false }),
      modbusRtu("PAUSED", { ingestEnabled: false }),
      modbusRtu("UNMAPPED", { mappedSourceKeys: [] }),
      modbusRtu("BAD", {}, { host: "meter:502" }),
    ],
  });
  expect(result.file!.endpoints.flatMap((e) => e.devices.map((d) => d.deviceKey))).toEqual(["DEV-OK"]);
  expect(result.notExported).toEqual([
    { code: "BAD", reason: "the stored Modbus connection does not parse" },
    { code: "MQ", reason: "protocol mqtt is not exported (Modbus TCP and BACnet/IP only)" },
    { code: "NOCONF", reason: "no connection config" },
    { code: "NOKEY", reason: "no device ID (rtu_code)" },
    { code: "OFF", reason: "inactive" },
    { code: "PAUSED", reason: "ingest is off for this RTU" },
    { code: "UNBOUND", reason: "not bound to a device profile (no registers)" },
    { code: "UNMAPPED", reason: "no register is mapped to an active point" },
  ]);
}

/** E6 — a gateway with nothing to export yields no file (the file needs one endpoint). */
export function runNothingToExportIsNoFile(): void {
  const result = buildEdgeConfigExport({
    organizationDefaultPollIntervalMs: null,
    rtus: [{ ...modbusRtu("MQ"), protocol: "mqtt", config: {} }],
  });
  expect(result.file).toBeNull();
  expect(result.notExported).toHaveLength(1);
}

/** E7 — the CLI takes `--organization <code> --gateway <code>` and an optional `--out <file>`; anything else is refused. */
export function runTheArgumentsAreStrict(): void {
  expect(parseEdgeExportArgs(["--organization", "ION", "--gateway", "GW-1"])).toEqual({
    ok: true,
    organization: "ION",
    gateway: "GW-1",
    out: null,
    force: false,
  });
  // Review L4: `--force` is a bare flag, anywhere, at most once.
  expect(parseEdgeExportArgs(["--force", "--organization", "ION", "--gateway", "GW-1", "--out", "e.json"])).toMatchObject({
    ok: true,
    out: "e.json",
    force: true,
  });
  expect(parseEdgeExportArgs(["--organization", "ION", "--gateway", "GW-1", "--force", "--force"]).ok).toBe(false);
  expect(parseEdgeExportArgs(["--gateway", "GW-1", "--organization", "ION", "--out", "edge.json"])).toMatchObject({
    ok: true,
    out: "edge.json",
  });
  for (const bad of [[], ["--organization", "ION"], ["--organization", "--gateway", "GW"], ["--organization", "ION", "--gateway", "GW", "--x", "1"], ["ION", "GW"]]) {
    expect(parseEdgeExportArgs(bad).ok, bad.join(" ")).toBe(false);
  }
}

/**
 * E8 — PR 7 security review L4: the file is written owner-only (0600) and never over an existing
 * file unless `--force` was given (`wx` fails on an existing path).
 */
export function runTheFileIsOwnerOnlyAndNotOverwritten(): void {
  expect(edgeExportWriteOptions(false)).toEqual({ mode: 0o600, flag: "wx" });
  expect(edgeExportWriteOptions(true)).toEqual({ mode: 0o600, flag: "w" });
}

/**
 * E9 — `F1.3` (plan T9.5): a Modbus-only export is byte-equal to the F1.2 output. The literal was
 * captured from `buildEdgeConfigExport` on `main` before BACnet was added to it.
 */
export function runAModbusExportIsByteEqualToBefore(): void {
  const rtu = (code: string, config: Record<string, unknown>, mapped: string[]): EdgeExportRtu => ({
    code,
    rtuCode: `DEV-${code}`,
    active: true,
    ingestEnabled: true,
    protocol: "modbus_tcp",
    config,
    mappedSourceKeys: mapped,
  });
  const result = buildEdgeConfigExport({
    organizationDefaultPollIntervalMs: 60_000,
    rtus: [
      rtu(
        "B",
        { host: "GW.Site.Local", port: 5020, timeoutMs: 2000, device: { unitId: 2, profile: { code: "selec-mfm384", version: 2 }, registers: registers(["kw", "kvar"]) } },
        ["kw"],
      ),
      rtu("A", { host: "10.0.0.5", port: 502, pollIntervalMs: 15_000, device: { unitId: 1, registers: registers(["kw", "kwh_total"]) } }, ["kw", "kwh_total"]),
      rtu("C", { host: "10.0.0.5", port: 502, device: { unitId: 3, registers: registers(["kw"]) } }, ["kw"]),
    ],
  });
  const register = (sourceKey: string, address: number) =>
    `{"sourceKey":"${sourceKey}","table":"input","address":${address},"type":"float32","wordOrder":"big","byteSwap":false,"scale":1,"offset":0}`;
  expect(JSON.stringify(result.file)).toBe(
    `{"endpoints":[{"protocol":"modbus_tcp","config":{"host":"10.0.0.5","port":502,"timeoutMs":1000,"interRequestDelayMs":0,"pollIntervalMs":15000},` +
      `"devices":[{"deviceKey":"DEV-A","device":{"unitId":1,"registers":[${register("kw", 0)},${register("kwh_total", 2)}]}},` +
      `{"deviceKey":"DEV-C","device":{"unitId":3,"registers":[${register("kw", 0)}]}}]},` +
      `{"protocol":"modbus_tcp","config":{"host":"gw.site.local","port":5020,"timeoutMs":2000,"interRequestDelayMs":0,"pollIntervalMs":60000},` +
      `"devices":[{"deviceKey":"DEV-B","device":{"unitId":2,"profile":{"code":"selec-mfm384","version":2},"registers":[${register("kw", 0)}]}}]}]}`,
  );
  expect(result.notExported).toEqual([]);
  expect(result.omittedRegisters).toEqual([{ code: "B", sourceKeys: ["kvar"] }]);
  expect(result.omittedPoints).toEqual([]);
}

const POINT_KEYS = ["supply_temp", "fan_status", "zone_temp"];

function points(keys: readonly string[]) {
  return keys.map((sourceKey, i) => ({ sourceKey, objectType: "analog-input", objectInstance: i + 1, scale: 1, offset: 0 }));
}

function bacnetRtu(code: string, overrides: Partial<EdgeExportRtu> = {}, config: Record<string, unknown> = {}): EdgeExportRtu {
  return {
    code,
    rtuCode: `BAC-${code}`,
    active: true,
    ingestEnabled: true,
    protocol: "bacnet",
    config: {
      host: "10.0.0.9",
      port: 47808,
      device: { deviceInstance: 100, covMaxSubscriptions: 32, profile: { code: "ahu-9", version: 1 }, points: points(POINT_KEYS) },
      ...config,
    },
    mappedSourceKeys: POINT_KEYS,
    ...overrides,
  };
}

/**
 * E10 — `F1.3` (plan C20): a BACnet endpoint parses through `edgeConfigFileSchema` and the adapter's
 * strict schemas, its defaults written out; only mapped points are written, the rest listed; no
 * `sourceKeys` key.
 */
export function runABacnetEndpointParsesAndCarriesMappedPointsOnly(): void {
  const result = buildEdgeConfigExport({
    organizationDefaultPollIntervalMs: null,
    rtus: [bacnetRtu("A", { mappedSourceKeys: ["zone_temp", "supply_temp", "not_a_point"] }, { pollIntervalMs: 30_000, retries: 2 })],
  });
  const file = result.file!;
  expect(edgeConfigFileSchema.safeParse(file).success).toBe(true);
  const endpoint = file.endpoints[0]!;
  expect(endpoint.protocol).toBe("bacnet");
  expect(endpoint.config).toEqual({ host: "10.0.0.9", port: 47808, timeoutMs: 3000, retries: 2, covLifetimeSeconds: 300, pollIntervalMs: 30_000 });
  const { pollIntervalMs: _host, ...connection } = endpoint.config;
  expect(bacnetConfigSchema.safeParse(connection).success).toBe(true);
  const device = endpoint.devices[0]!;
  expect(Object.keys(device).sort()).toEqual(["device", "deviceKey"]);
  expect(device.deviceKey).toBe("BAC-A");
  expect(bacnetDeviceSchema.safeParse(device.device).success).toBe(true);
  expect(device.device).toMatchObject({ deviceInstance: 100, covMaxSubscriptions: 32, profile: { code: "ahu-9", version: 1 } });
  expect((device.device as { points: { sourceKey: string }[] }).points.map((p) => p.sourceKey)).toEqual(["supply_temp", "zone_temp"]);
  expect(JSON.stringify(file)).not.toContain("sourceKeys");
  expect(result.omittedPoints).toEqual([{ code: "A", sourceKeys: ["fan_status"] }]);
  expect(result.omittedRegisters).toEqual([]);
}

/**
 * E11 — BACnet RTUs on one `host:port` share one endpoint (host canonical); another port is another
 * endpoint; in a mixed file the Modbus endpoints come first, each protocol sorted by key.
 */
export function runBacnetRtusOnOneHostAndPortShareOneEndpoint(): void {
  const device = (deviceInstance: number) => ({ deviceInstance, points: points(POINT_KEYS) });
  const { file } = buildEdgeConfigExport({
    organizationDefaultPollIntervalMs: null,
    rtus: [
      bacnetRtu("A"),
      bacnetRtu("B", {}, { host: "AHU.Site.Local.", device: device(2) }),
      bacnetRtu("C", {}, { host: "10.0.0.9", device: device(3) }),
      bacnetRtu("D", {}, { host: "10.0.0.9", port: 47809, device: device(4) }),
      modbusRtu("M"),
    ],
  });
  expect(file!.endpoints.map((e) => [e.protocol, e.config.host, e.config.port, e.devices.map((d) => d.deviceKey)])).toEqual([
    ["modbus_tcp", "10.0.0.5", 502, ["DEV-M"]],
    ["bacnet", "10.0.0.9", 47808, ["BAC-A", "BAC-C"]],
    ["bacnet", "10.0.0.9", 47809, ["BAC-D"]],
    ["bacnet", "ahu.site.local", 47808, ["BAC-B"]],
  ]);
  // The device slice keeps its defaults written out.
  expect(file!.endpoints[3]!.devices[0]!.device).toMatchObject({ deviceInstance: 2, covMaxSubscriptions: 32 });
}

/** E12 — a BACnet endpoint's interval is resolved as Modbus's, with the BACnet adapter's 60 s as the fallback. */
export function runTheBacnetIntervalFallsBackToTheBacnetDefault(): void {
  const interval = (defaultMs: number | null, rtus: EdgeExportRtu[]) =>
    buildEdgeConfigExport({ organizationDefaultPollIntervalMs: defaultMs, rtus }).file!.endpoints[0]!.config.pollIntervalMs;
  const device = (code: string) => ({ deviceInstance: code.charCodeAt(0), points: points(POINT_KEYS) });
  const own = (code: string, ms: number) => bacnetRtu(code, {}, { pollIntervalMs: ms, device: device(code) });
  const bare = (code: string) => bacnetRtu(code, {}, { device: device(code) });
  expect(EDGE_EXPORT_BACNET_DEFAULT_POLL_INTERVAL_MS).toBe(60_000);
  expect(interval(null, [own("A", 30_000)])).toBe(30_000);
  expect(interval(120_000, [bare("A")])).toBe(120_000);
  expect(interval(null, [own("A", 90_000), bare("B")])).toBe(EDGE_EXPORT_BACNET_DEFAULT_POLL_INTERVAL_MS);
  expect(interval(null, [own("A", 20_000), bare("B")])).toBe(20_000);
  expect(interval(null, [bare("A")])).toBeUndefined();
}

/**
 * E13 — a BACnet RTU the file cannot carry is listed with its reason; an RTU whose timeout, retries
 * or COV lifetime differ from the endpoint's first RTU is left out by name (ADR 0143 Amendment 2 (b)),
 * as the ingest host would skip it; one that states the defaults agrees with one that omits them.
 */
export function runABacnetRtuNotExportedIsListed(): void {
  const device = (deviceInstance: number) => ({ deviceInstance, points: points(POINT_KEYS) });
  const result = buildEdgeConfigExport({
    organizationDefaultPollIntervalMs: null,
    rtus: [
      bacnetRtu("OK"),
      bacnetRtu("BAD", {}, { host: "fd00::9" }),
      bacnetRtu("UNBOUND", {}, { device: { deviceInstance: 5 } }),
      bacnetRtu("BADDEV", {}, { device: { deviceInstance: 4_194_303, points: points(POINT_KEYS) } }),
      bacnetRtu("UNMAPPED", { mappedSourceKeys: [] }),
      bacnetRtu("SLOW", {}, { timeoutMs: 6000, device: device(6) }),
      bacnetRtu("SAME", {}, { timeoutMs: 3000, retries: 1, covLifetimeSeconds: 300, device: device(7) }),
      bacnetRtu("OFF", { active: false }),
    ],
  });
  expect(result.file!.endpoints.flatMap((e) => e.devices.map((d) => d.deviceKey))).toEqual(["BAC-OK", "BAC-SAME"]);
  expect(result.notExported).toEqual([
    { code: "BAD", reason: "the stored BACnet connection does not parse" },
    { code: "BADDEV", reason: "the stored BACnet device does not parse" },
    { code: "OFF", reason: "inactive" },
    {
      code: "SLOW",
      reason: "its timeoutMs, retries or covLifetimeSeconds differ from OK's on the same endpoint (RTUs on one BACnet endpoint share them)",
    },
    { code: "UNBOUND", reason: "not bound to a device profile (no points)" },
    { code: "UNMAPPED", reason: "no point is mapped to an active point" },
  ]);
}
