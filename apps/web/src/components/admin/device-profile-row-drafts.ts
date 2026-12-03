import {
  BACNET_POINTS_MAX,
  bacnetPointSchema,
  bacnetPointsSchema,
  MODBUS_REGISTERS_MAX,
  modbusRegisterSchema,
  modbusRegistersSchema,
} from "@bms/shared";
import type {
  BacnetObjectType,
  BacnetPoint,
  DeviceProfileProtocol,
  ModbusRegister,
  ModbusTable,
  ModbusValueType,
  ModbusWordOrder,
} from "@bms/shared";
import type {
  BacnetDeviceProfileDto,
  ModbusDeviceProfileDto,
} from "@bms/shared/contracts";

/**
 * `F1.2` / `F1.3` (ADR 0141 decision 13, ADR 0143 decision 13, plan T8.1) —
 * the device profile editor's rows as the form holds them, per protocol, and
 * the one check that turns them into the list a body sends.
 *
 * No component here: the editor owns the rows' state and Save, and
 * `device-profile-modbus-rows.tsx` / `device-profile-bacnet-rows.tsx` render
 * them. Every message is the shared schema's own text (`modbusRegisterSchema`
 * and `modbusRegistersSchema`, `bacnetPointSchema` and `bacnetPointsSchema`):
 * the server's 400 is `flatten()`ed and loses the index, so this is the only
 * place a message can land on its row.
 */

/** How each protocol is named on screen. A `Record`, so a third protocol is a compile error here. */
export const DEVICE_PROFILE_PROTOCOL_LABELS: Readonly<
  Record<DeviceProfileProtocol, string>
> = {
  modbus_tcp: "Modbus TCP",
  bacnet: "BACnet/IP",
};

/** What every row carries beside its fields: a React key (never sent) and whether it was edited. */
type RowDraftBase = { key: number; touched: boolean };

/** One Modbus register as the form holds it: numbers stay text until they are checked. */
export type ModbusRowDraft = RowDraftBase & {
  sourceKey: string;
  table: ModbusTable;
  address: string;
  type: ModbusValueType;
  wordOrder: ModbusWordOrder;
  byteSwap: boolean;
  scale: string;
  offset: string;
  unit: string;
};

/** One BACnet point as the form holds it: numbers stay text until they are checked. */
export type BacnetRowDraft = RowDraftBase & {
  sourceKey: string;
  objectType: BacnetObjectType;
  objectInstance: string;
  scale: string;
  offset: string;
  unit: string;
};

/** The outcome of checking a list of rows: the clean list, or `null` and the reasons. */
export type RowCheck<E> = {
  entries: E[] | null;
  /** One list per row on screen, in order. */
  rowMessages: string[][];
  /** An issue of the list as a whole (none, or too many rows): no row to mark. */
  listMessage: string | null;
};

let nextKey = 1;

/** Empty text is not zero: it reaches the schema as `NaN`, which it refuses. */
function numberOf(text: string): number {
  return text.trim() === "" ? Number.NaN : Number(text);
}

/** A blank unit is absent, not an empty string the schema would refuse. */
function unitOf(text: string): { unit?: string } {
  const unit = text.trim();
  return unit === "" ? {} : { unit };
}

type Issue = { path: (string | number)[]; message: string };
type Parser<T> = {
  safeParse(
    value: unknown,
  ):
    | { success: true; data: T }
    | { success: false; error: { issues: Issue[] } };
};

type CheckSpec<R, E> = {
  candidateOf: (row: R) => Record<string, unknown>;
  entrySchema: Parser<E>;
  listSchema: Parser<E[]>;
  labels: Readonly<Record<string, string>>;
  max: number;
  /** "register" or "point", for the list-level messages. */
  noun: string;
};

/**
 * Checks each row with the entry schema, then the rows that passed with the
 * list schema (a `sourceKey` or an object used twice), mapping each list issue
 * back to the row ON SCREEN rather than to its index among the passing rows.
 */
function checkRows<R, E>(
  rows: readonly R[],
  spec: CheckSpec<R, E>,
): RowCheck<E> {
  const rowMessages: string[][] = rows.map(() => []);
  const label = (field: unknown) =>
    typeof field === "string" ? spec.labels[field] : undefined;
  const valid: { index: number; entry: E }[] = [];
  rows.forEach((row, index) => {
    const parsed = spec.entrySchema.safeParse(spec.candidateOf(row));
    if (parsed.success) {
      valid.push({ index, entry: parsed.data });
      return;
    }
    for (const issue of parsed.error.issues) {
      const field = label(issue.path[0]);
      rowMessages[index]?.push(
        field ? `${field}: ${issue.message}` : issue.message,
      );
    }
  });
  // Counted on the rows on screen, not on the rows that passed: 257 rows with one bad row are
  // still too many, and the list check below sees only the passing ones.
  let listMessage: string | null =
    rows.length === 0
      ? `A profile needs at least one ${spec.noun}.`
      : rows.length > spec.max
        ? `A profile holds at most ${spec.max} ${spec.noun}s.`
        : null;
  const list = spec.listSchema.safeParse(valid.map((item) => item.entry));
  if (!list.success) {
    for (const issue of list.error.issues) {
      const at = issue.path[0];
      const row = typeof at === "number" ? valid[at] : undefined;
      const field = label(issue.path[1]);
      if (row)
        rowMessages[row.index]?.push(
          field ? `${field}: ${issue.message}` : issue.message,
        );
      else listMessage ??= issue.message;
    }
  }
  const clean =
    rowMessages.every((messages) => messages.length === 0) &&
    listMessage === null &&
    list.success;
  return {
    entries: clean ? valid.map((item) => item.entry) : null,
    rowMessages,
    listMessage,
  };
}

/** A blank Modbus row: a holding `uint16`, big-endian, scale 1, offset 0. */
export function emptyModbusRow(): ModbusRowDraft {
  return {
    key: nextKey++,
    touched: false,
    sourceKey: "",
    table: "holding",
    address: "",
    type: "uint16",
    wordOrder: "big",
    byteSwap: false,
    scale: "1",
    offset: "0",
    unit: "",
  };
}

/** A stored Modbus register as an editable row. */
export function modbusRowOf(
  entry: ModbusDeviceProfileDto["registers"][number],
): ModbusRowDraft {
  return {
    key: nextKey++,
    touched: false,
    sourceKey: entry.sourceKey,
    table: entry.table,
    address: String(entry.address),
    type: entry.type,
    wordOrder: entry.wordOrder,
    byteSwap: entry.byteSwap,
    scale: String(entry.scale),
    offset: String(entry.offset),
    unit: entry.unit ?? "",
  };
}

const MODBUS_LABELS: Readonly<Record<string, string>> = {
  sourceKey: "Source key",
  table: "Table",
  address: "Address",
  type: "Type",
  wordOrder: "Word order",
  byteSwap: "Byte swap",
  scale: "Scale",
  offset: "Offset",
  unit: "Unit",
};

/** Modbus rows against `modbusRegisterSchema` and `modbusRegistersSchema`. */
export function checkModbusRows(
  rows: readonly ModbusRowDraft[],
): RowCheck<ModbusRegister> {
  return checkRows(rows, {
    candidateOf: (row) => ({
      sourceKey: row.sourceKey,
      table: row.table,
      address: numberOf(row.address),
      type: row.type,
      wordOrder: row.wordOrder,
      byteSwap: row.byteSwap,
      scale: numberOf(row.scale),
      offset: numberOf(row.offset),
      ...unitOf(row.unit),
    }),
    entrySchema: modbusRegisterSchema,
    listSchema: modbusRegistersSchema,
    labels: MODBUS_LABELS,
    max: MODBUS_REGISTERS_MAX,
    noun: "register",
  });
}

/** A blank BACnet row: an `analog-input` with no instance yet, scale 1, offset 0. */
export function emptyBacnetRow(): BacnetRowDraft {
  return {
    key: nextKey++,
    touched: false,
    sourceKey: "",
    objectType: "analog-input",
    objectInstance: "",
    scale: "1",
    offset: "0",
    unit: "",
  };
}

/** A stored BACnet point as an editable row. */
export function bacnetRowOf(
  entry: BacnetDeviceProfileDto["registers"][number],
): BacnetRowDraft {
  return {
    key: nextKey++,
    touched: false,
    sourceKey: entry.sourceKey,
    objectType: entry.objectType,
    objectInstance: String(entry.objectInstance),
    scale: String(entry.scale),
    offset: String(entry.offset),
    unit: entry.unit ?? "",
  };
}

const BACNET_LABELS: Readonly<Record<string, string>> = {
  sourceKey: "Source key",
  objectType: "Object type",
  objectInstance: "Instance",
  scale: "Scale",
  offset: "Offset",
  unit: "Unit",
};

/** BACnet rows against `bacnetPointSchema` and `bacnetPointsSchema`. */
export function checkBacnetRows(
  rows: readonly BacnetRowDraft[],
): RowCheck<BacnetPoint> {
  return checkRows(rows, {
    candidateOf: (row) => ({
      sourceKey: row.sourceKey,
      objectType: row.objectType,
      objectInstance: numberOf(row.objectInstance),
      scale: numberOf(row.scale),
      offset: numberOf(row.offset),
      ...unitOf(row.unit),
    }),
    entrySchema: bacnetPointSchema,
    listSchema: bacnetPointsSchema,
    labels: BACNET_LABELS,
    max: BACNET_POINTS_MAX,
    noun: "point",
  });
}
