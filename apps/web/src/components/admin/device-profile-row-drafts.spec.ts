import { expect } from "vitest";

import {
  BACNET_POINTS_MAX,
  bacnetPointsSchema,
  MODBUS_REGISTERS_MAX,
  modbusRegistersSchema,
} from "@bms/shared";

import {
  type BacnetRowDraft,
  checkBacnetRows,
  checkModbusRows,
  emptyBacnetRow,
  emptyModbusRow,
  type ModbusRowDraft,
} from "./device-profile-row-drafts";

/**
 * `F1.3` (plan T8.1, PR 8 review) — the row check of each protocol, called
 * directly. Assertions live here; `device-profile-row-drafts.test.ts` is the
 * Vitest entry point (ADR 0014). Every list-schema message expected here is
 * read from the shared schema itself.
 */

function bacnetRow(sourceKey: string, objectInstance: number, patch: Partial<BacnetRowDraft> = {}): BacnetRowDraft {
  return { ...emptyBacnetRow(), sourceKey, objectInstance: String(objectInstance), ...patch };
}

function modbusRow(sourceKey: string, address: number): ModbusRowDraft {
  return { ...emptyModbusRow(), sourceKey, address: String(address) };
}

/** The shared list schema's first message for a refused list. */
function listMessage(schema: { safeParse: (value: unknown) => { success: boolean; error?: { issues: { message: string }[] } } }, value: unknown): string {
  const parsed = schema.safeParse(value);
  if (parsed.success) throw new Error("the shared schema admits the list");
  return parsed.error?.issues[0]?.message ?? "";
}

/** D1 — an empty list is refused with a list message in each protocol's own noun. */
export function anEmptyListNamesItsProtocolsNoun(): void {
  const bacnet = checkBacnetRows([]);
  expect(bacnet.entries).toBeNull();
  expect(bacnet.listMessage).toBe("A profile needs at least one point.");
  const modbus = checkModbusRows([]);
  expect(modbus.entries).toBeNull();
  expect(modbus.listMessage).toBe("A profile needs at least one register.");
}

/** D2 — one row over each protocol's bound is refused as a list, with its own bound and noun. */
export function tooManyRowsAreRefused(): void {
  const bacnet = checkBacnetRows(Array.from({ length: BACNET_POINTS_MAX + 1 }, (_, i) => bacnetRow(`p${i}`, i)));
  expect(bacnet.entries).toBeNull();
  expect(bacnet.listMessage).toBe(`A profile holds at most ${BACNET_POINTS_MAX} points.`);
  expect(bacnet.rowMessages.every((messages) => messages.length === 0)).toBe(true);
  const modbus = checkModbusRows(Array.from({ length: MODBUS_REGISTERS_MAX + 1 }, (_, i) => modbusRow(`r${i}`, i)));
  expect(modbus.entries).toBeNull();
  expect(modbus.listMessage).toBe(`A profile holds at most ${MODBUS_REGISTERS_MAX} registers.`);
  // The bound itself is admitted.
  expect(checkBacnetRows(Array.from({ length: BACNET_POINTS_MAX }, (_, i) => bacnetRow(`p${i}`, i))).entries).toHaveLength(
    BACNET_POINTS_MAX,
  );
}

/** D3 — a source key used twice marks the second row "Source key: <the list schema's message>", in both protocols. */
export function aDuplicateSourceKeyIsLabelled(): void {
  const bacnetMessage = listMessage(bacnetPointsSchema, [
    { sourceKey: "k", objectType: "analog-input", objectInstance: 1 },
    { sourceKey: "k", objectType: "analog-input", objectInstance: 2 },
  ]);
  const bacnet = checkBacnetRows([bacnetRow("k", 1), bacnetRow("k", 2)]);
  expect(bacnet.entries).toBeNull();
  expect(bacnet.rowMessages).toEqual([[], [`Source key: ${bacnetMessage}`]]);

  const modbusMessage = listMessage(modbusRegistersSchema, [
    { sourceKey: "k", table: "holding", address: 0, type: "uint16" },
    { sourceKey: "k", table: "holding", address: 1, type: "uint16" },
  ]);
  const modbus = checkModbusRows([modbusRow("k", 0), modbusRow("k", 1)]);
  expect(modbus.rowMessages).toEqual([[], [`Source key: ${modbusMessage}`]]);
}

/** D4 — two points on one object mark the second row only; the same instance on another type is a different object. */
export function aDuplicateObjectMarksTheSecondRow(): void {
  const message = listMessage(bacnetPointsSchema, [
    { sourceKey: "a", objectType: "analog-value", objectInstance: 5 },
    { sourceKey: "b", objectType: "analog-value", objectInstance: 5 },
  ]);
  const twice = checkBacnetRows([
    bacnetRow("a", 5, { objectType: "analog-value" }),
    bacnetRow("b", 5, { objectType: "analog-value" }),
  ]);
  expect(twice.entries).toBeNull();
  expect(twice.rowMessages).toEqual([[], [`Instance: ${message}`]]);
  expect(twice.listMessage).toBeNull();

  const apart = checkBacnetRows([bacnetRow("a", 5, { objectType: "analog-value" }), bacnetRow("b", 5, { objectType: "binary-value" })]);
  expect(apart.entries).toEqual([
    { sourceKey: "a", objectType: "analog-value", objectInstance: 5, scale: 1, offset: 0 },
    { sourceKey: "b", objectType: "binary-value", objectInstance: 5, scale: 1, offset: 0 },
  ]);
}
