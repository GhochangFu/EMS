import { expect } from "vitest";

import { BACNET_POINTS_MAX } from "../ingest-bacnet";
import { DEVICE_PROFILE_PROTOCOLS } from "../ingest-device-profile";
import { MODBUS_REGISTERS_MAX } from "../ingest-modbus";
import {
  copyDeviceProfileBodySchema,
  createDeviceProfileBodySchema,
  deviceProfileDtoSchema,
  importStockDeviceProfileBodySchema,
  saveDeviceProfileVersionBodySchema,
  stockDeviceProfileDtoSchema,
} from "./device-profiles";

/**
 * `F1.2` (ADR 0141 decisions 12–14, plan T5.1, C12) — the device profile
 * bodies and responses. Pure: no database. The sibling `.test.ts` carries the
 * `it()`s (ADR 0014).
 *
 * `F1.3` (ADR 0143 decision 12, plan T7.1, C18) — each body and each response
 * is a union discriminated on `protocol`: a Modbus arm and a BACnet arm, each
 * carrying its own point list under the column's key, `registers`. B6 to B10
 * hold the union against the one encoding C18 forbids: a flattened object
 * whose `registers` is a union of the two lists, which still typechecks and
 * would accept a Modbus list on a BACnet profile.
 */

const ORG = "6f1c2a8e-4b1d-4c55-9a43-0d6c1b2e3f40";
const SOURCE = { document: "Meter manual", revision: "R2", pages: "41-44" };

/** `count` holding registers with distinct keys. */
export function registers(count: number): { sourceKey: string; table: "holding"; address: number; type: "uint16" }[] {
  return Array.from({ length: count }, (_, i) => ({
    sourceKey: `r_${i}`,
    table: "holding" as const,
    address: i,
    type: "uint16" as const,
  }));
}

const CREATE = {
  protocol: "modbus_tcp",
  organizationId: ORG,
  code: "em-6400",
  vendor: "Schneider",
  model: "EM6400",
  source: SOURCE,
  registers: registers(2),
};
const SAVE = { protocol: "modbus_tcp", baseVersion: 1, vendor: "Schneider", model: "EM6400", source: SOURCE, registers: registers(2) };

/** B1 — each body passes as written. */
export function runTheBodiesPass(): void {
  expect(createDeviceProfileBodySchema.safeParse(CREATE).success).toBe(true);
  expect(saveDeviceProfileVersionBodySchema.safeParse(SAVE).success).toBe(true);
  expect(copyDeviceProfileBodySchema.safeParse({ code: "em-6400_copy" }).success).toBe(true);
  expect(importStockDeviceProfileBodySchema.safeParse({ organizationId: ORG }).success).toBe(true);
}

/**
 * B2 — `.strict()`: a server-set field the caller sends is a 400, never
 * dropped. `verified` and `version` are the ones a client would try (P2);
 * `createdBy` is the user's, never the body's.
 */
export function runServerFieldsAreRefused(): void {
  for (const key of ["verified", "version", "createdBy", "stockCode"]) {
    expect(createDeviceProfileBodySchema.safeParse({ ...CREATE, [key]: true }).success, `create + ${key}`).toBe(false);
    expect(saveDeviceProfileVersionBodySchema.safeParse({ ...SAVE, [key]: true }).success, `save + ${key}`).toBe(false);
  }
  expect(copyDeviceProfileBodySchema.safeParse({ code: "x", verified: true }).success).toBe(false);
  expect(importStockDeviceProfileBodySchema.safeParse({ organizationId: ORG, verified: true }).success).toBe(false);
  expect(createDeviceProfileBodySchema.safeParse({ ...CREATE, source: { ...SOURCE, url: "x" } }).success).toBe(false);
}

/** B3 — the register list is `modbusRegistersSchema`: 256 pass, 257 and 0 fail, a repeated key fails. */
export function runTheRegisterBoundIsTheSharedOne(): void {
  expect(MODBUS_REGISTERS_MAX).toBe(256);
  expect(createDeviceProfileBodySchema.safeParse({ ...CREATE, registers: registers(256) }).success).toBe(true);
  expect(createDeviceProfileBodySchema.safeParse({ ...CREATE, registers: registers(257) }).success).toBe(false);
  expect(saveDeviceProfileVersionBodySchema.safeParse({ ...SAVE, registers: registers(257) }).success).toBe(false);
  expect(createDeviceProfileBodySchema.safeParse({ ...CREATE, registers: [] }).success).toBe(false);
  const twice = [...registers(1), { ...registers(1)[0]!, address: 9 }];
  expect(createDeviceProfileBodySchema.safeParse({ ...CREATE, registers: twice }).success).toBe(false);
}

/** B4 — a code outside the table's CHECK class, a base version below 1 and a bad organization id are refused. */
export function runBadScalarsAreRefused(): void {
  expect(createDeviceProfileBodySchema.safeParse({ ...CREATE, code: "em 6400" }).success).toBe(false);
  expect(createDeviceProfileBodySchema.safeParse({ ...CREATE, code: "x".repeat(65) }).success).toBe(false);
  expect(copyDeviceProfileBodySchema.safeParse({ code: "a/b" }).success).toBe(false);
  expect(saveDeviceProfileVersionBodySchema.safeParse({ ...SAVE, baseVersion: 0 }).success).toBe(false);
  expect(importStockDeviceProfileBodySchema.safeParse({ organizationId: "not-a-uuid" }).success).toBe(false);
  expect(createDeviceProfileBodySchema.safeParse({ ...CREATE, vendor: "  " }).success).toBe(false);
}

/** A stored register: every default written out, as a response carries it. */
const STORED = { sourceKey: "kwh", table: "holding", address: 0, type: "uint16", wordOrder: "big", byteSwap: false, scale: 1, offset: 0 };

/**
 * B5 — the responses are not strict, the registers inside them included (AGENTS.md §4.8: a later
 * field does not break an older client), and they require the server fields.
 */
export function runTheResponsesAreOpenAndComplete(): void {
  const row = {
    id: "0d6c1b2e-3f40-4b1d-8c55-6f1c2a8e9a43",
    organizationId: ORG,
    protocol: "modbus_tcp",
    code: "em-6400",
    version: 2,
    vendor: "Schneider",
    model: "EM6400",
    source: SOURCE,
    verified: false,
    registers: [STORED],
    stockCode: null,
    stockVersion: null,
    createdBy: null,
    createdAt: "2026-11-22T00:00:00.000Z",
  };
  expect(deviceProfileDtoSchema.safeParse({ ...row, later: 1 }).success).toBe(true);
  expect(deviceProfileDtoSchema.safeParse({ ...row, registers: [{ ...STORED, later: 1 }] }).success).toBe(true);
  expect(deviceProfileDtoSchema.safeParse({ ...row, source: { ...SOURCE, later: 1 } }).success).toBe(true);
  const { verified: _verified, ...noVerified } = row;
  expect(deviceProfileDtoSchema.safeParse(noVerified).success).toBe(false);
  const stock = { protocol: "modbus_tcp", code: "em-6400", version: 1, vendor: "S", model: "M", source: SOURCE, verified: true, registers: [STORED] };
  expect(stockDeviceProfileDtoSchema.safeParse({ ...stock, later: 1 }).success).toBe(true);
  expect(stockDeviceProfileDtoSchema.safeParse({ ...stock, registers: [{ ...STORED, later: 1 }] }).success).toBe(true);
  expect(stockDeviceProfileDtoSchema.safeParse({ ...stock, registers: [{ ...STORED, table: "nope" }] }).success).toBe(false);
}

/** `count` analog-input points with distinct keys and objects, as a body sends them (defaults left out). */
export function points(count: number): { sourceKey: string; objectType: "analog-input"; objectInstance: number }[] {
  return Array.from({ length: count }, (_, i) => ({
    sourceKey: `p_${i}`,
    objectType: "analog-input" as const,
    objectInstance: i,
  }));
}

/** A stored point: every default written out, as a response carries it. */
const STORED_POINT = { sourceKey: "supply_temp", objectType: "analog-input", objectInstance: 3, scale: 1, offset: 0 };

const BACNET_CREATE = {
  protocol: "bacnet",
  organizationId: ORG,
  code: "ahu-ddc",
  vendor: "Site integrator",
  model: "AHU controller",
  source: { document: "AHU-1 points list", revision: "2026-11-30", pages: "1-2" },
  registers: points(2),
};
const BACNET_SAVE = {
  protocol: "bacnet",
  baseVersion: 1,
  vendor: "Site integrator",
  model: "AHU controller",
  source: SOURCE,
  registers: points(2),
};

const ROW = {
  id: "0d6c1b2e-3f40-4b1d-8c55-6f1c2a8e9a43",
  organizationId: ORG,
  code: "em-6400",
  version: 2,
  vendor: "Schneider",
  model: "EM6400",
  source: SOURCE,
  verified: false,
  stockCode: null,
  stockVersion: null,
  createdBy: null,
  createdAt: "2026-11-22T00:00:00.000Z",
};
const MODBUS_ROW = { ...ROW, protocol: "modbus_tcp", registers: [STORED] };
const BACNET_ROW = { ...ROW, protocol: "bacnet", registers: [STORED_POINT] };
const MODBUS_STOCK = {
  protocol: "modbus_tcp",
  code: "em-6400",
  version: 1,
  vendor: "S",
  model: "M",
  source: SOURCE,
  verified: true,
  registers: [STORED],
};
const BACNET_STOCK = { ...MODBUS_STOCK, protocol: "bacnet", code: "bacserv-demo", verified: false, registers: [STORED_POINT] };

/**
 * B6 — the BACnet arm of every schema parses: a row, a stock entry and both
 * bodies, the bodies up to the shared 256-point bound. The response arm is
 * open like the Modbus one (AGENTS.md §4.8).
 */
export function runTheBacnetArmParses(): void {
  expect(BACNET_POINTS_MAX).toBe(256);
  expect(deviceProfileDtoSchema.safeParse(BACNET_ROW).success).toBe(true);
  expect(deviceProfileDtoSchema.safeParse({ ...BACNET_ROW, later: 1 }).success).toBe(true);
  expect(deviceProfileDtoSchema.safeParse({ ...BACNET_ROW, registers: [{ ...STORED_POINT, later: 1 }] }).success).toBe(true);
  expect(stockDeviceProfileDtoSchema.safeParse(BACNET_STOCK).success).toBe(true);
  expect(createDeviceProfileBodySchema.safeParse(BACNET_CREATE).success).toBe(true);
  expect(createDeviceProfileBodySchema.safeParse({ ...BACNET_CREATE, registers: points(256) }).success).toBe(true);
  expect(saveDeviceProfileVersionBodySchema.safeParse(BACNET_SAVE).success).toBe(true);
  // The parsed body keeps its protocol, so the service can dispatch on it, and fills the point defaults.
  const parsed = createDeviceProfileBodySchema.parse(BACNET_CREATE);
  expect(parsed.protocol).toBe("bacnet");
  expect(parsed.registers[0]).toEqual({ ...points(1)[0], scale: 1, offset: 0 });
}

/**
 * B7 — a point list never crosses arms: a BACnet profile carrying Modbus
 * registers is refused, and a Modbus profile carrying BACnet points, on every
 * response and every body. A flattened object whose `registers` is a union of
 * both lists accepts every one of these (C18). Replaces F1.2's "a `bacnet`
 * DTO fails" line, which held only while the protocol was a single literal.
 */
export function runAListNeverCrossesArms(): void {
  expect(deviceProfileDtoSchema.safeParse({ ...BACNET_ROW, registers: [STORED] }).success).toBe(false);
  expect(deviceProfileDtoSchema.safeParse({ ...MODBUS_ROW, registers: [STORED_POINT] }).success).toBe(false);
  expect(stockDeviceProfileDtoSchema.safeParse({ ...BACNET_STOCK, registers: [STORED] }).success).toBe(false);
  expect(stockDeviceProfileDtoSchema.safeParse({ ...MODBUS_STOCK, registers: [STORED_POINT] }).success).toBe(false);
  expect(createDeviceProfileBodySchema.safeParse({ ...BACNET_CREATE, registers: registers(2) }).success).toBe(false);
  expect(createDeviceProfileBodySchema.safeParse({ ...CREATE, registers: points(2) }).success).toBe(false);
  expect(saveDeviceProfileVersionBodySchema.safeParse({ ...BACNET_SAVE, registers: registers(2) }).success).toBe(false);
  expect(saveDeviceProfileVersionBodySchema.safeParse({ ...SAVE, registers: points(2) }).success).toBe(false);
  // Each arm keeps its own list rules: 257 points, 0 points and one object read twice are refused.
  expect(createDeviceProfileBodySchema.safeParse({ ...BACNET_CREATE, registers: points(257) }).success).toBe(false);
  expect(saveDeviceProfileVersionBodySchema.safeParse({ ...BACNET_SAVE, registers: [] }).success).toBe(false);
  const sameObject = [...points(1), { ...points(1)[0]!, sourceKey: "again" }];
  expect(createDeviceProfileBodySchema.safeParse({ ...BACNET_CREATE, registers: sameObject }).success).toBe(false);
}

/** B8 — `protocol` is required on both bodies and on a row: without it, a 400, never read as Modbus. */
export function runABodyWithoutProtocolIsRefused(): void {
  for (const body of [CREATE, BACNET_CREATE]) {
    const { protocol: _protocol, ...rest } = body;
    expect(createDeviceProfileBodySchema.safeParse(rest).success, `create ${body.protocol}`).toBe(false);
  }
  for (const body of [SAVE, BACNET_SAVE]) {
    const { protocol: _protocol, ...rest } = body;
    expect(saveDeviceProfileVersionBodySchema.safeParse(rest).success, `save ${body.protocol}`).toBe(false);
  }
  const { protocol: _protocol, ...noProtocol } = BACNET_ROW;
  expect(deviceProfileDtoSchema.safeParse(noProtocol).success).toBe(false);
}

/** B9 — each body arm is strict: an unknown key, a server field or an extra `source` key is refused on either arm. */
export function runEveryBodyArmIsStrict(): void {
  for (const body of [CREATE, BACNET_CREATE]) {
    for (const key of ["later", "verified", "version", "createdBy", "stockCode"]) {
      const result = createDeviceProfileBodySchema.safeParse({ ...body, [key]: 1 });
      expect(result.success, `create ${body.protocol} + ${key}`).toBe(false);
    }
    expect(createDeviceProfileBodySchema.safeParse({ ...body, source: { ...body.source, url: "x" } }).success).toBe(false);
  }
  for (const body of [SAVE, BACNET_SAVE]) {
    expect(saveDeviceProfileVersionBodySchema.safeParse({ ...body, later: 1 }).success, `save ${body.protocol}`).toBe(false);
  }
  // A point is the strict `bacnetPointSchema`: a Modbus field on it is refused, not dropped.
  const withTable = [{ ...points(1)[0]!, table: "holding" }];
  expect(createDeviceProfileBodySchema.safeParse({ ...BACNET_CREATE, registers: withTable }).success).toBe(false);
}

/** B10 — a protocol outside `DEVICE_PROFILE_PROTOCOLS` is refused on every schema; `opc_ua` is the exemplar. */
export function runAnUnknownProtocolIsRefused(): void {
  expect(deviceProfileDtoSchema.safeParse({ ...MODBUS_ROW, protocol: "opc_ua" }).success).toBe(false);
  expect(stockDeviceProfileDtoSchema.safeParse({ ...MODBUS_STOCK, protocol: "opc_ua" }).success).toBe(false);
  expect(createDeviceProfileBodySchema.safeParse({ ...CREATE, protocol: "opc_ua" }).success).toBe(false);
  expect(saveDeviceProfileVersionBodySchema.safeParse({ ...SAVE, protocol: "opc_ua" }).success).toBe(false);
  // Each union has exactly one arm per protocol the table's CHECK admits, in its order.
  for (const schema of [
    deviceProfileDtoSchema,
    stockDeviceProfileDtoSchema,
    createDeviceProfileBodySchema,
    saveDeviceProfileVersionBodySchema,
  ]) {
    expect(schema.options.map((arm) => arm.shape.protocol.value)).toEqual([...DEVICE_PROFILE_PROTOCOLS]);
  }
}
