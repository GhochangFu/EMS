import { expect } from "vitest";

import {
  MQTT_PAYLOAD_FORMAT_ARRAY_CAP,
  decodeMqttPayload,
  mqttEditablePayloadFormatSchema,
  mqttPayloadFormatDefinitionSchema,
  type MqttDecodeResult,
} from "./mqtt-payload-format";

/**
 * `F4.425` / ADR 0116 Amendment 1 — one plant in one message: the `frames`
 * root, the start-address guard, the `bit` reading, `invalidNumbers` and the
 * 1,024-reading cap. **Every value in the sample is invented**; only the shape
 * is the plant's (this repository is public). Vitest entry point: the sibling
 * `.test.ts` (ADR 0014).
 */

export const PLANT_TOPIC = "INVENTED_STP/plant/data";

/** 20489 = 0b0101_0000_0000_1001: bits 0, 3, 12 and 14 are set. */
export const PLANT_SAMPLE =
  '[{"Time":"01/02/2030 03:04:05","Data":[20489,5],"TagName":"NOC_DATA_BOP_BOOL","addrStart":1001},' +
  '{"Time":"01/02/2030 03:04:05","Data":[0.000000,-nan,1048576.,12.5],"TagName":"NOC_DATA_BOP_REAL_PART1","addrStart":1041}]';

const BOOL = "NOC_DATA_BOP_BOOL";
const REAL = "NOC_DATA_BOP_REAL_PART1";

export const PLANT_DEFINITION = {
  kind: "declarative",
  root: "frames",
  frames: { name: ["TagName"], start: ["addrStart"] },
  invalidNumbers: "null",
  readings: [
    { key: "pump_1_run", frame: BOOL, bit: { path: ["Data"], index: 0, bit: 0 } },
    { key: "pump_2_run", frame: BOOL, bit: { path: ["Data"], index: 0, bit: 1 } },
    { key: "level_m", frame: REAL, field: ["Data", 0] },
    { key: "power_factor", frame: REAL, field: ["Data", 1] },
    { key: "totalizer_kl", frame: REAL, field: ["Data", 2] },
    { key: "flow_m3h", frame: REAL, start: 1041, field: ["Data", 3] },
  ],
};

const bytes = (text: string) => new TextEncoder().encode(text);

function decode(definition: unknown, sample: string): MqttDecodeResult {
  return decodeMqttPayload(mqttPayloadFormatDefinitionSchema.parse(definition), PLANT_TOPIC, bytes(sample));
}

function valuesOf(result: MqttDecodeResult): Record<string, unknown> {
  if (!result.ok) throw new Error(`the message was dropped: ${result.reason}`);
  expect(result.records).toHaveLength(1);
  return result.records[0]!.values;
}

const frames = (readings: unknown[], more: Record<string, unknown> = {}) => ({ ...PLANT_DEFINITION, readings, ...more });
const el = (name: unknown, data: unknown, start?: unknown) => ({ TagName: name, Data: data, ...(start === undefined ? {} : { addrStart: start }) });
const accepts = (definition: unknown) => mqttPayloadFormatDefinitionSchema.safeParse(definition).success;

/** N numeric readings of one frame. */
export const manyFrameReadings = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ key: `signal_${i}`, frame: REAL, field: ["Data", i] }));

/** F1 — the whole plant message is one record for one device, keyed by the topic. */
export function thePlantSampleIsOneRecordKeyedByTheTopic(): void {
  expect(decode(PLANT_DEFINITION, PLANT_SAMPLE)).toEqual({
    ok: true,
    records: [
      {
        deviceKey: PLANT_TOPIC,
        values: { pump_1_run: 1, pump_2_run: 0, level_m: 0, power_factor: null, totalizer_kl: null, flow_m3h: 12.5 },
      },
    ],
  });
}

/** F2 — a missing frame omits its own readings; the other frame still counts. */
export function aMissingFrameOmitsOnlyItsReadings(): void {
  expect(valuesOf(decode(PLANT_DEFINITION, JSON.stringify([el(BOOL, [1, 0], 1001)])))).toEqual({ pump_1_run: 1, pump_2_run: 0 });
  // No usable frame at all is a record with no value, never a crash.
  for (const body of [[], [el(7, [1])], [{ Data: [1] }]]) {
    expect(valuesOf(decode(PLANT_DEFINITION, JSON.stringify(body)))).toEqual({});
  }
}

/** F3 — a reading mapped against another start address is omitted, not read from the wrong place. */
export function aStartMismatchOmitsTheGuardedReading(): void {
  const definition = frames([
    { key: "guarded", frame: REAL, start: 1041, field: ["Data", 0] },
    { key: "guarded_bit", frame: REAL, start: 1041, bit: { path: ["Data"], index: 0, bit: 0 } },
    { key: "unguarded", frame: REAL, field: ["Data", 0] },
  ]);
  const at = (start?: unknown) => valuesOf(decode(definition, JSON.stringify([el(REAL, [3], start)])));
  expect(at(1041)).toEqual({ guarded: 3, guarded_bit: 1, unguarded: 3 });
  expect(at("1041")).toEqual({ guarded: 3, guarded_bit: 1, unguarded: 3 });
  // Another start, no start, or an unreadable one: the guard cannot be met.
  for (const start of [1043, undefined, null, "", "x"]) {
    expect(at(start), String(start)).toEqual({ unguarded: 3 });
  }
}

/** F4 — two elements with one name: the first is used, also when only the second would pass the guard. */
export function theFirstOfTwoFramesWithOneNameWins(): void {
  const body = JSON.stringify([el(REAL, [1], 1001), el(REAL, [2], 1041)]);
  expect(valuesOf(decode(frames([{ key: "a", frame: REAL, field: ["Data", 0] }]), body))).toEqual({ a: 1 });
  expect(valuesOf(decode(frames([{ key: "a", frame: REAL, start: 1041, field: ["Data", 0] }]), body))).toEqual({});
}

/** F5 — `time` is read from the first element; without `time` the record has none (ADR 0061). */
export function timeComesFromTheFirstElement(): void {
  const body = JSON.stringify([{ ...el(BOOL, [1]), Ts: 1_800_000_000 }, { ...el(REAL, [1]), Ts: 1_900_000_000 }]);
  const timed = decode(frames([{ key: "a", frame: REAL, field: ["Data", 0] }], { time: { path: ["Ts"], unit: "epoch_s" } }), body);
  expect(timed.ok && timed.records[0]!.at?.toISOString()).toBe("2027-01-15T08:00:00.000Z");
  const untimed = decode(PLANT_DEFINITION, PLANT_SAMPLE);
  expect(untimed.ok && "at" in untimed.records[0]!).toBe(false);
}

/** F6 — a body that is not an array of objects is `root-mismatch`; over 64 elements is `too-many-records`. */
export function theFramesRootKeepsTheArrayRules(): void {
  for (const body of [el(REAL, [1]), 7, null, [1], [null], [el(REAL, [1]), []]]) {
    expect(decode(PLANT_DEFINITION, JSON.stringify(body)), JSON.stringify(body)).toEqual({ ok: false, reason: "root-mismatch" });
  }
  const many = (n: number) => JSON.stringify(Array.from({ length: n }, (_, i) => el(`F${i}`, [1])));
  expect(decode(PLANT_DEFINITION, many(MQTT_PAYLOAD_FORMAT_ARRAY_CAP)).ok).toBe(true);
  expect(decode(PLANT_DEFINITION, many(MQTT_PAYLOAD_FORMAT_ARRAY_CAP + 1))).toEqual({ ok: false, reason: "too-many-records" });
}

/** F7 — the schema refuses each part outside the root it belongs to. */
export function theFramesPartsAreRefusedOutOfPlace(): void {
  const field = { key: "a", field: ["Data", 0] };
  const framed = { ...field, frame: REAL };
  expect(accepts(frames([framed]))).toBe(true);
  expect(accepts(frames([framed], { frames: { name: ["TagName"] } })), "start path is optional").toBe(true);
  // With `frames`.
  expect(accepts(frames([framed], { deviceKey: ["TagName"] })), "deviceKey").toBe(false);
  expect(accepts(frames([framed], { frames: undefined })), "no frames").toBe(false);
  expect(accepts(frames([field])), "a reading with no frame").toBe(false);
  expect(accepts(frames([{ ...framed, start: 1 }], { frames: { name: ["TagName"] } })), "start with no path").toBe(false);
  expect(accepts(frames([{ ...framed, start: -1 }])), "a negative start").toBe(false);
  // With the other roots.
  for (const root of ["object", "array"]) {
    const other = (reading: unknown, more = {}) => ({ kind: "declarative", root, readings: [reading], ...more });
    expect(accepts(other(field)), root).toBe(true);
    expect(accepts(other(framed)), `${root} frame`).toBe(false);
    expect(accepts(other({ ...field, start: 1 })), `${root} start`).toBe(false);
    expect(accepts(other(field, { frames: { name: ["TagName"] } })), `${root} frames`).toBe(false);
  }
}

/** F8 — the admin's create/edit schema applies the same cross-field rules. */
export function theEditableSchemaAppliesTheFramesRules(): void {
  expect(mqttEditablePayloadFormatSchema.safeParse(PLANT_DEFINITION).success).toBe(true);
  const refused = mqttEditablePayloadFormatSchema.safeParse(frames([{ key: "a", field: ["Data", 0] }], { deviceKey: ["TagName"] }));
  expect(refused.success ? [] : refused.error.issues.map((i) => i.path.join("."))).toEqual(["deviceKey", "readings.0.frame"]);
}

/** B1 — bit 0 is the least significant, bit 15 the most; a signed word is its 16-bit pattern. */
export function aBitReadsFromTheLeastSignificant(): void {
  const word = (value: unknown) =>
    Object.values(
      valuesOf(
        decode(
          frames(Array.from({ length: 16 }, (_, bit) => ({ key: `b${bit}`, frame: BOOL, bit: { path: ["Data"], index: 1, bit } }))),
          JSON.stringify([el(BOOL, [0, value])]),
        ),
      ),
    );
  expect(word(20489)).toEqual([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0]);
  expect(word(-32768)).toEqual([...Array(15).fill(0), 1]);
  expect(word(65535)).toEqual(Array(16).fill(1));
}

/** B2 — a value that is not a 16-bit integer is `null`; an absent array omits the reading. */
export function aBitOfAnUnusableValueIsNull(): void {
  const bit = (element: unknown) =>
    valuesOf(decode(frames([{ key: "b", frame: BOOL, bit: { path: ["Data"], index: 0, bit: 0 } }]), JSON.stringify([element])));
  for (const value of [1.5, 65536, -32769, "1", null, true, [1]]) {
    expect(bit(el(BOOL, [value])), JSON.stringify(value)).toEqual({ b: null });
  }
  expect(bit(el(BOOL, []))).toEqual({ b: null });
  expect(bit(el(BOOL, 7))).toEqual({ b: null });
  expect(bit({ TagName: BOOL })).toEqual({});
}

/** B3 — the bit reading works with the `object` and `array` roots too. */
export function aBitWorksWithEveryDeclarativeRoot(): void {
  const readings = [{ key: "b", bit: { path: ["Data"], index: 0, bit: 3 } }];
  expect(valuesOf(decode({ kind: "declarative", root: "object", readings }, '{"Data":[8]}'))).toEqual({ b: 1 });
  expect(valuesOf(decode({ kind: "declarative", root: "array", readings }, '[{"Data":[7]}]'))).toEqual({ b: 0 });
}

/** B4 — the bit shape is strict: 0–15, no scale or offset, one source per reading. */
export function theBitShapeIsStrict(): void {
  const bit = { path: ["Data"], index: 0, bit: 15 };
  const one = (reading: Record<string, unknown>) => accepts(frames([{ key: "b", frame: BOOL, ...reading }]));
  expect(one({ bit })).toBe(true);
  for (const bad of [
    { bit: { ...bit, bit: 16 } },
    { bit: { ...bit, bit: -1 } },
    { bit: { ...bit, bit: 1.5 } },
    { bit: { ...bit, index: -1 } },
    { bit: { ...bit, mask: 1 } },
    { bit, scale: 2 },
    { bit, offset: 1 },
    { bit, field: ["Data", 0] },
  ]) {
    expect(one(bad), JSON.stringify(bad)).toBe(false);
  }
}

/** N1 — `-nan` becomes null and the rest of the message survives. */
export function aNanBecomesNull(): void {
  const readings = manyFrameReadings(2);
  const body = (token: string) => `[{"TagName":"${REAL}","Data":[${token},5]}]`;
  for (const token of ["-nan", "nan", "NaN", "+NAN", "inf", "-Inf", "+INF", "infinity", "-Infinity"]) {
    expect(valuesOf(decode(frames(readings), body(token))), token).toEqual({ signal_0: null, signal_1: 5 });
  }
}

/** N2 — a number cut after its point becomes null: its lost digits are unknown. */
export function aCutNumberBecomesNull(): void {
  const body = (token: string) => `[{"TagName":"${REAL}","Data":[5,${token}]}]`;
  for (const token of ["1048576.", "-7.", "0."]) {
    expect(valuesOf(decode(frames(manyFrameReadings(2)), body(token))), token).toEqual({ signal_0: 5, signal_1: null });
  }
}

/** N3 — the same text inside a string is not touched, escaped quotes included. */
export function textInsideAStringIsNotTouched(): void {
  const name = 'a\\"b nan, -inf, 7. \\\\';
  const definition = frames([{ key: "a", frame: 'a"b nan, -inf, 7. \\', field: ["Data", 1] }]);
  expect(valuesOf(decode(definition, `[{"TagName":"${name}","Data":[nan,4]}]`))).toEqual({ a: 4 });
}

/** N4 — any other syntax error is still `not-json`, with the option on. */
export function aRealSyntaxErrorStaysNotJson(): void {
  for (const body of [
    '[{"TagName":"X","Data":[1,2]',
    '[{"TagName":"X","Data":[nan,,2]}]',
    '[{"TagName":"X","Data":[nanx]}]',
    '[{"TagName":"X","Data":[--nan]}]',
    '[{"TagName":"X","Data":[.5]}]',
    '[{"TagName":"X","Data":[+5.]}]',
    '[{"TagName":"X","Data":[007.]}]',
    '[{"TagName":"X","Data":[1.2.]}]',
    '[{"TagName":"nan',
    "nan nan",
    "",
  ]) {
    expect(decode(PLANT_DEFINITION, body), body).toEqual({ ok: false, reason: "not-json" });
  }
}

/** N5 — without the option parsing stays strict, for every root. */
export function parsingStaysStrictWithoutTheOption(): void {
  const strict = { ...PLANT_DEFINITION, invalidNumbers: undefined };
  expect(decode(strict, PLANT_SAMPLE)).toEqual({ ok: false, reason: "not-json" });
  expect(decode({ kind: "declarative", root: "object", readings: [{ key: "a", field: ["a"] }] }, '{"a":nan}')).toEqual({ ok: false, reason: "not-json" });
  // The option takes one value only.
  expect(accepts({ ...PLANT_DEFINITION, invalidNumbers: "zero" })).toBe(false);
  expect(accepts({ ...PLANT_DEFINITION, invalidNumbers: true })).toBe(false);
}

/** N6 — the option works with the `object` and `array` roots too. */
export function theOptionWorksWithEveryDeclarativeRoot(): void {
  const readings = [{ key: "a", field: ["a"] }, { key: "b", field: ["b"] }];
  const more = { kind: "declarative", invalidNumbers: "null", readings };
  expect(valuesOf(decode({ ...more, root: "object" }, '{"a":-nan,"b":2}'))).toEqual({ a: null, b: 2 });
  expect(valuesOf(decode({ ...more, root: "array" }, '[{"a":1.,"b":2}]'))).toEqual({ a: null, b: 2 });
}

/** C1 — 1,024 readings parse and decode under `frames`; 1,025 are refused. */
export function aFramesDefinitionHoldsA1024Readings(): void {
  const data = Array.from({ length: 1024 }, (_, i) => i);
  const values = valuesOf(decode(frames(manyFrameReadings(1024)), JSON.stringify([el(REAL, data)])));
  expect(Object.keys(values)).toHaveLength(1024);
  expect(values.signal_1023).toBe(1023);
  expect(accepts(frames(manyFrameReadings(1025)))).toBe(false);
}

/** C2 — the other declarative roots stay at 128, with the message they always gave. */
export function theOtherRootsStayAt128(): void {
  const plain = (root: string, count: number) => ({
    kind: "declarative",
    root,
    readings: Array.from({ length: count }, (_, i) => ({ key: `k${i}`, field: ["a", i] })),
  });
  for (const root of ["object", "array"]) {
    expect(accepts(plain(root, 128)), root).toBe(true);
    const refused = mqttEditablePayloadFormatSchema.safeParse(plain(root, 129));
    expect(refused.success ? [] : refused.error.issues, root).toEqual([
      expect.objectContaining({ code: "too_big", maximum: 128, path: ["readings"], message: "Array must contain at most 128 element(s)" }),
    ]);
  }
}

/**
 * C3 — an array over its bound is one issue, and no element is parsed. Counted by the issues, not
 * by a clock: parsing 200,000 wrong elements would report each of them (seconds, and over 1 GB).
 */
export function anOversizedArrayIsRefusedBeforeItsElements(): void {
  const junk = Array(200_000).fill(0);
  const issues = (definition: unknown) => {
    const refused = mqttEditablePayloadFormatSchema.safeParse(definition);
    return refused.success ? [] : refused.error.issues.map((i) => [i.code, i.path.join("."), i.message]);
  };
  const cap = "a frames format holds at most 1024 readings, every other format 128";
  expect(issues(frames(junk))).toEqual([["too_big", "readings", cap]]);
  expect(issues({ kind: "declarative", root: "object", readings: junk })).toEqual([["too_big", "readings", cap]]);
  expect(issues({ kind: "binary", length: 8, byteOrder: "big", readings: junk })).toEqual([
    ["too_big", "readings", "Array must contain at most 128 element(s)"],
  ]);
  expect(issues({ ...PLANT_DEFINITION, frames: { name: Array(200_000).fill(null) } })).toEqual([
    ["too_big", "frames.name", "Array must contain at most 8 element(s)"],
  ]);
}
