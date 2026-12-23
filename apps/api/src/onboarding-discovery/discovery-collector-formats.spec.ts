import { expect } from "vitest";

import { mqttPayloadFormatDefinitionSchema } from "@bms/shared";

import { BUILTIN_DISCOVERY_FORMATS, createDiscoveryCollector, REDACTED, type DiscoveryFormat } from "./discovery-collector";

/**
 * `F4.334` / ADR 0116 decision 8 (plan T4.1) — the collector tries every
 * catalog format, records which one decoded each device, and counts each skip
 * by reason (`F4.335`). Golden sample: the BCPL meter message of 2026-11-08.
 * Vitest entry point: the sibling `.test.ts` (ADR 0014).
 */

const BCPL: DiscoveryFormat = {
  code: "thinkiot-register-array",
  definition: mqttPayloadFormatDefinitionSchema.parse({
    kind: "declarative",
    root: "array",
    deviceKey: ["TagName"],
    time: { path: ["Timestamp"], unit: "epoch_s" },
    readings: [
      { key: "treated_water_flow_klh", register: { path: ["Data"], index: 0, type: "float32" } },
      { key: "outlet_flow_totalizer_kl", register: { path: ["Data"], index: 3, type: "float32" } },
    ],
  }),
};
const FORMATS = [...BUILTIN_DISCOVERY_FORMATS, BCPL];

const record = (tag: string) => ({
  Data: [16294, 26214, 81, 18230, 9202, 113, 17852, -17809, 177, 82],
  Timestamp: "1794077986",
  TagName: tag,
});
const BCPL_SAMPLE = JSON.stringify([record("BCPL_LAKWA_02")]);

/** C1 — the BCPL sample decodes with the register-array format; the device carries the code. */
export function theBcplSampleDecodesWithItsFormat(): void {
  const c = createDiscoveryCollector({ formats: FORMATS });
  c.offer("BCPL_LAK_PLANT_03_LAKWA/data", BCPL_SAMPLE);
  const r = c.result();
  expect(r.devices).toEqual([
    {
      topic: "BCPL_LAK_PLANT_03_LAKWA/data",
      devId: "BCPL_LAKWA_02",
      messageCount: 1,
      payloadFormat: "thinkiot-register-array",
      keys: [
        { sourceKey: "treated_water_flow_klh", sampleValue: 1.2999999523162842 },
        { sourceKey: "outlet_flow_totalizer_kl", sampleValue: 46627.9453125 },
      ],
    },
  ]);
  expect(r.messages).toBe(1);
  expect(r.skipped).toBe(0);
  expect(r.skippedReasons).toEqual({});
}

/** C2 — a PHE envelope still decodes with the built-in, its keys unchanged. */
export function aPheEnvelopeDecodesWithTheBuiltin(): void {
  const c = createDiscoveryCollector({ formats: FORMATS });
  c.offer("Airsprint-1051/Data/1051", JSON.stringify({ dev_id: "1051", ts: 1, values: { flow: 2.5 }, rssi: -70 }));
  const [device] = c.result().devices;
  expect(device?.payloadFormat).toBe("thinkiot-envelope");
  expect(device?.keys).toEqual([
    { sourceKey: "rssi", sampleValue: -70 },
    { sourceKey: "flow", sampleValue: 2.5 },
  ]);
}

/** C3 — the skip reasons: no format, oversize, an unusable topic or device key (F4.335). */
export function eachSkipIsCountedByReason(): void {
  const c = createDiscoveryCollector({ formats: FORMATS, caps: { maxPayloadBytes: 1024 } });
  c.offer("t/1", "{}");
  c.offer("t/1", "not json");
  c.offer("t/1", BCPL_SAMPLE.padEnd(2048, " "));
  c.offer("", BCPL_SAMPLE);
  c.offer("t/1", JSON.stringify([record("password=hunter2")]));
  const r = c.result();
  expect(r.messages).toBe(0);
  expect(r.skipped).toBe(5);
  expect(r.skippedReasons).toEqual({ "no-format": 2, oversize: 1, "unusable-topic": 1, "unusable-device-key": 1 });
  // Without the BCPL format the same sample is no-format: the case BCPL hit before ADR 0116.
  const builtinOnly = createDiscoveryCollector({});
  for (let i = 0; i < 6; i += 1) builtinOnly.offer("BCPL/LAKWA", BCPL_SAMPLE);
  expect(builtinOnly.result()).toMatchObject({ messages: 0, skipped: 6, skippedReasons: { "no-format": 6 } });
}

/** C4 — the first format that decoded a device stays its format; the chosen format goes first. */
export function theFirstFormatStaysAndTheChosenGoesFirst(): void {
  // A declarative object format with no device key would decode a PHE envelope too.
  const anyObject: DiscoveryFormat = {
    code: "any-object",
    definition: mqttPayloadFormatDefinitionSchema.parse({
      kind: "declarative",
      root: "object",
      deviceKey: ["dev_id"],
      readings: [{ key: "flow", field: ["values", "flow"] }],
    }),
  };
  const envelope = JSON.stringify({ dev_id: "D1", values: { flow: 1 } });
  const chosenFirst = createDiscoveryCollector({ formats: [anyObject, ...FORMATS] });
  chosenFirst.offer("t/1", envelope);
  expect(chosenFirst.result().devices[0]?.payloadFormat).toBe("any-object");

  const builtinFirst = createDiscoveryCollector({ formats: [...FORMATS, anyObject] });
  builtinFirst.offer("t/1", envelope);
  builtinFirst.offer("t/1", envelope);
  const [device] = builtinFirst.result().devices;
  expect(device?.payloadFormat).toBe("thinkiot-envelope");
  expect(device?.messageCount).toBe(2);
}

/** C5 — one array-root message with two records is two devices and one message. */
export function anArrayRootYieldsTwoDevices(): void {
  const c = createDiscoveryCollector({ formats: FORMATS });
  c.offer("BCPL/LAKWA", JSON.stringify([record("BCPL_LAKWA_01"), record("BCPL_LAKWA_02")]));
  const r = c.result();
  expect(r.devices.map((d) => d.devId)).toEqual(["BCPL_LAKWA_01", "BCPL_LAKWA_02"]);
  expect(r.messages).toBe(1);
}

/** C6 — the H2 redaction holds on decoded values (a credential-looking string sample). */
export function decodedValuesAreRedactedAsBefore(): void {
  const c = createDiscoveryCollector({ formats: FORMATS, secrets: ["broker-secret-1"] });
  c.offer("t/1", JSON.stringify({ dev_id: "D1", values: { note: "broker-secret-1", flow: 1 } }));
  const keys = c.result().devices[0]?.keys ?? [];
  expect(keys.find((k) => k.sourceKey === "note")?.sampleValue).toBe(REDACTED);
}

// --- F4.343 / ADR 0119 decision 4 (ruling R6): binary formats ------------------

const WBLDC: DiscoveryFormat = {
  code: "wbldc-temp-100",
  definition: mqttPayloadFormatDefinitionSchema.parse({
    kind: "binary",
    length: 100,
    byteOrder: "little",
    time: { fields: { year: 4, month: 6, day: 8, hour: 10, minute: 12, second: 14 }, utcOffsetMinutes: 330 },
    readings: Array.from({ length: 16 }, (_, i) => ({
      key: `temp_ch${i}`,
      byte: 16 + i * 2,
      type: "int16",
      scale: 0.1,
      sentinels: [-32767, -32766],
    })),
  }),
};
const WITH_WBLDC = [...FORMATS, WBLDC];

/** The WBLDC frames captured 2026-11-09 (hex only, no login). */
const HEADER = "f2f01051" + "ea070b0009000f0024000000";
const GOAT = Uint8Array.from(Buffer.from(HEADER + "0f010301acff2a00" + "00".repeat(76), "hex"));
const VAP = Uint8Array.from(Buffer.from(HEADER + "69ff340001800280" + "00".repeat(76), "hex"));

const keysOf = (c: ReturnType<typeof createDiscoveryCollector>) =>
  Object.fromEntries((c.result().devices[0]?.keys ?? []).map((k) => [k.sourceKey, k.sampleValue]));

/** C7 — the GOAT frame decodes with the binary format; the topic is the device. */
export function theGoatFrameDecodesWithTheBinaryFormat(): void {
  const c = createDiscoveryCollector({ formats: WITH_WBLDC });
  c.offer("Haringhata_GOAT", GOAT);
  const r = c.result();
  expect(r.devices).toHaveLength(1);
  expect(r.devices[0]).toMatchObject({
    topic: "Haringhata_GOAT",
    devId: "Haringhata_GOAT",
    payloadFormat: "wbldc-temp-100",
    messageCount: 1,
  });
  const expected: Record<string, number> = { temp_ch0: 27.1, temp_ch1: 25.900000000000002, temp_ch2: -8.4, temp_ch3: 4.2 };
  for (let i = 4; i < 16; i += 1) expected[`temp_ch${i}`] = 0;
  expect(keysOf(c)).toEqual(expected);
  expect(r.messages).toBe(1);
  expect(r.skipped).toBe(0);
}

/** C8 — the VAP fault-code channels are absent from the drawer. */
export function theVapFaultChannelsAreAbsent(): void {
  const c = createDiscoveryCollector({ formats: WITH_WBLDC });
  c.offer("Haringhata_VAP", VAP);
  const keys = keysOf(c);
  expect(keys.temp_ch0).toBe(-15.100000000000001);
  expect(keys.temp_ch1).toBe(5.2);
  expect("temp_ch2" in keys).toBe(false);
  expect("temp_ch3" in keys).toBe(false);
  expect(Object.keys(keys)).toHaveLength(14);
}

/** C9 — a 100-byte JSON message is never read as a binary record, even with the binary format first. */
export function aJsonMessageOfTheSameLengthStaysJson(): void {
  const json = JSON.stringify({ dev_id: "D1", values: { k: 1 } }).padEnd(100, " ");
  expect(Buffer.byteLength(json)).toBe(100);
  const c = createDiscoveryCollector({ formats: [WBLDC, ...FORMATS] });
  c.offer("t/1", Buffer.from(json, "utf8"));
  expect(c.result().devices[0]).toMatchObject({ devId: "D1", payloadFormat: "thinkiot-envelope" });

  // With nothing but the binary format listed, a JSON message is no-format.
  const binaryOnly = createDiscoveryCollector({ formats: [WBLDC] });
  binaryOnly.offer("t/1", json);
  binaryOnly.offer("t/1", BCPL_SAMPLE);
  expect(binaryOnly.result()).toMatchObject({ messages: 0, skipped: 2, skippedReasons: { "no-format": 2 } });
}

/** C10 — a binary frame of another length is no-format; no new skip reason. */
export function aShortBinaryFrameIsNoFormat(): void {
  const c = createDiscoveryCollector({ formats: WITH_WBLDC });
  c.offer("Haringhata_GOAT", GOAT.subarray(0, 99));
  expect(c.result()).toMatchObject({ messages: 0, skipped: 1, skippedReasons: { "no-format": 1 } });
}

/** `F4.425` — the plant format; the sample's values are invented. */
const plantFormat = (readings: unknown[]): DiscoveryFormat => ({
  code: "invented-plant-frames",
  definition: mqttPayloadFormatDefinitionSchema.parse({
    kind: "declarative",
    root: "frames",
    frames: { name: ["TagName"], start: ["addrStart"] },
    invalidNumbers: "null",
    readings,
  }),
});
const PLANT = plantFormat([
  { key: "pump_1_run", frame: "NOC_DATA_BOP_BOOL", start: 1001, bit: { path: ["Data"], index: 0, bit: 0 } },
  { key: "power_factor", frame: "NOC_DATA_BOP_REAL_PART1", field: ["Data", 1] },
]);
const PLANT_SAMPLE =
  '[{"Data":[20489],"TagName":"NOC_DATA_BOP_BOOL","addrStart":1001},{"Data":[0.0,-nan],"TagName":"NOC_DATA_BOP_REAL_PART1","addrStart":1041}]';

/** C11 — the plant message is one device named by its topic, `-nan` shown as "null". */
export function thePlantMessageIsOneDevice(): void {
  const c = createDiscoveryCollector({ formats: [...FORMATS, PLANT] });
  c.offer("INVENTED_STP/data", PLANT_SAMPLE);
  expect(c.result().devices).toEqual([
    {
      topic: "INVENTED_STP/data",
      devId: "INVENTED_STP/data",
      messageCount: 1,
      payloadFormat: "invented-plant-frames",
      keys: [
        { sourceKey: "pump_1_run", sampleValue: 1 },
        { sourceKey: "power_factor", sampleValue: "null" },
      ],
    },
  ]);
}

/**
 * C12 — a `frames` format takes its key from the topic, so it reads any array
 * without failing. Listed before the register-array format, it must not claim a
 * BCPL message none of whose frames it knows.
 */
export function aFramesFormatDoesNotClaimAnotherArray(): void {
  const c = createDiscoveryCollector({ formats: [...BUILTIN_DISCOVERY_FORMATS, PLANT, BCPL] });
  c.offer("BCPL_LAK_PLANT_03_LAKWA/data", BCPL_SAMPLE);
  expect(c.result().devices.map((d) => [d.devId, d.payloadFormat])).toEqual([["BCPL_LAKWA_02", "thinkiot-register-array"]]);

  const alone = createDiscoveryCollector({ formats: [PLANT] });
  alone.offer("t/1", BCPL_SAMPLE);
  expect(alone.result()).toMatchObject({ messages: 0, skippedReasons: { "no-format": 1 } });
}

/** C13 — one device keeps all 1,024 readings of the largest format, and is not truncated. */
export function aDeviceKeeps1024Keys(): void {
  const largest = plantFormat(Array.from({ length: 1024 }, (_, i) => ({ key: `k${i}`, frame: "F", field: ["Data", i] })));
  const c = createDiscoveryCollector({ formats: [largest] });
  c.offer("t/1", JSON.stringify([{ TagName: "F", Data: Array.from({ length: 1024 }, (_, i) => i) }]));
  const r = c.result();
  expect(r.devices[0]?.keys).toHaveLength(1024);
  expect(r.truncated).toBe(false);
}

/**
 * C14 — two plants' formats share a frame name. The one that fits the message best decodes it, in
 * either order, whether the other is smaller or larger; the RTU's chosen format (first) still wins.
 */
export function theBestFittingFramesFormatWins(): void {
  const bool = { key: "pump", frame: "NOC_DATA_BOP_BOOL", field: ["Data", 0] };
  const small = { ...plantFormat([bool]), code: "a-small" };
  const right = { ...plantFormat([bool, { key: "flow", frame: "NOC_DATA_SBR_REAL", field: ["Data", 0] }]), code: "b-right" };
  const large = {
    ...plantFormat([bool, { ...bool, key: "x", field: ["Data", 1] }, ...[1, 2, 3].map((i) => ({ key: `other_${i}`, frame: "OTHER", field: ["Data", i] }))]),
    code: "c-large",
  };
  const body = JSON.stringify([{ TagName: "NOC_DATA_BOP_BOOL", Data: [1, 2] }, { TagName: "NOC_DATA_SBR_REAL", Data: [5] }]);
  const chosen = (formats: DiscoveryFormat[]) => {
    const c = createDiscoveryCollector({ formats });
    c.offer("INVENTED_B/data", body);
    return c.result().devices[0]?.payloadFormat;
  };
  expect(chosen([...BUILTIN_DISCOVERY_FORMATS, small, right, large])).toBe("b-right");
  expect(chosen([...BUILTIN_DISCOVERY_FORMATS, large, right, small])).toBe("b-right");
  expect(chosen([small, ...BUILTIN_DISCOVERY_FORMATS, right, large])).toBe("a-small");
}
