import { expect } from "vitest";

import { mqttPayloadFormatDefinitionSchema } from "@bms/shared/ingest";

import { connected, type Binding } from "./mqtt-payload-format.spec.js";

/**
 * `F4.425` / ADR 0116 Amendment 1 — a whole plant on one topic through the
 * ingest adapter: one RTU whose device key is the topic. Every value is
 * invented. Vitest entry point: the sibling `.test.ts` (ADR 0014).
 */

const TOPIC = "INVENTED_STP/plant/data";
const BOOL = "NOC_DATA_BOP_BOOL";
const REAL = "NOC_DATA_BOP_REAL_PART1";

function plantBinding(readings: ReadonlyArray<{ key: string } & Record<string, unknown>>): Binding {
  return {
    rtuId: "id-plant",
    rtuCode: TOPIC,
    deviceKey: TOPIC,
    device: {
      topic: TOPIC,
      payloadFormat: {
        code: "invented-plant-frames",
        definition: mqttPayloadFormatDefinitionSchema.parse({
          kind: "declarative",
          root: "frames",
          frames: { name: ["TagName"], start: ["addrStart"] },
          invalidNumbers: "null",
          readings,
        }),
      },
    },
    sourceKeys: readings.map((reading) => reading.key),
  };
}

const READINGS = [
  { key: "pump_1_run", frame: BOOL, start: 1001, bit: { path: ["Data"], index: 0, bit: 0 } },
  { key: "pump_2_run", frame: BOOL, start: 1001, bit: { path: ["Data"], index: 0, bit: 1 } },
  { key: "flow_m3h", frame: REAL, start: 1041, field: ["Data", 0] },
];

/** A6 — a plant message with `-nan` emits its readings under the topic, and logs nothing. */
export async function aPlantMessageEmitsUnderTheTopic(): Promise<void> {
  const { broker, adapter, emitted, warnings } = await connected([plantBinding(READINGS)]);
  broker.fireMessage(
    TOPIC,
    `[{"Data":[20489],"TagName":"${BOOL}","addrStart":1001},{"Data":[12.5,-nan],"TagName":"${REAL}","addrStart":1041}]`,
  );
  expect(emitted.map((batch) => batch.map((s) => [s.deviceKey, s.sourceKey, s.value]))).toEqual([
    [
      [TOPIC, "pump_1_run", 1],
      [TOPIC, "pump_2_run", 0],
      [TOPIC, "flow_m3h", 12.5],
    ],
  ]);
  expect(warnings).toEqual([]);
  await adapter.disconnect();
}

/** A7 — a block whose start moved stores nothing and is reported as readings absent; the other block still counts. */
export async function aMovedBlockIsAbsentNotWrong(): Promise<void> {
  const { broker, adapter, emitted, warnings } = await connected([plantBinding(READINGS)]);
  broker.fireMessage(
    TOPIC,
    `[{"Data":[20489],"TagName":"${BOOL}","addrStart":1001},{"Data":[12.5],"TagName":"${REAL}","addrStart":1043}]`,
  );
  expect(emitted.map((batch) => batch.map((s) => s.sourceKey))).toEqual([["pump_1_run", "pump_2_run"]]);
  expect(warnings.map((w) => w.message)).toEqual(["readings absent"]);
  await adapter.disconnect();
}

/** A8 — 700 points on one RTU leave in one batch. */
export async function sevenHundredPointsLeaveInOneBatch(): Promise<void> {
  const readings = Array.from({ length: 700 }, (_, i) => ({ key: `signal_${i}`, frame: REAL, field: ["Data", i] }));
  const { broker, adapter, emitted, warnings } = await connected([plantBinding(readings)]);
  broker.fireMessage(TOPIC, JSON.stringify([{ TagName: REAL, addrStart: 1, Data: readings.map((_, i) => i) }]));
  expect(emitted.map((batch) => batch.length)).toEqual([700]);
  expect(warnings).toEqual([]);
  await adapter.disconnect();
}
