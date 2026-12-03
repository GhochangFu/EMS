import { expect } from "vitest";

import { rtuBacnetDtoSchema } from "@bms/shared";

import { connectionBacnetOf } from "./rtu-connection-bacnet";

/**
 * `F1.3` (plan T9.1) — the admin RTU row's `bacnet` field, read from the stored connection row.
 * Pure. The sibling `.test.ts` carries the `it()`s.
 */

const POINTS = [
  { sourceKey: "supply_temp", objectType: "analog-input", objectInstance: 1, scale: 1, offset: 0 },
  { sourceKey: "fan_status", objectType: "binary-value", objectInstance: 2, scale: 1, offset: 0 },
];

/** DB1 — a bound row reads its connection, device instance, profile reference and the point count only. */
export function runABoundBacnetRowReadsItsSummary(): void {
  const dto = connectionBacnetOf("bacnet", {
    host: "10.0.0.9",
    port: 47809,
    timeoutMs: 5000,
    retries: 2,
    covLifetimeSeconds: 600,
    pollIntervalMs: 30_000,
    device: { deviceInstance: 1234, covMaxSubscriptions: 8, profile: { code: "bacserv-demo", version: 3 }, points: POINTS },
  });
  expect(dto).toEqual({
    host: "10.0.0.9",
    port: 47809,
    deviceInstance: 1234,
    timeoutMs: 5000,
    retries: 2,
    covLifetimeSeconds: 600,
    covMaxSubscriptions: 8,
    pollIntervalMs: 30_000,
    profile: { code: "bacserv-demo", version: 3 },
    pointCount: 2,
  });
  expect(rtuBacnetDtoSchema.safeParse(dto).success).toBe(true);
  // Never the list itself.
  expect(JSON.stringify(dto)).not.toContain("supply_temp");
}

/** DB2 — a row onboarding stored before a bind, or a malformed one, reads leniently and never throws. */
export function runAnUnboundBacnetRowReadsLeniently(): void {
  expect(connectionBacnetOf("bacnet", { host: "ahu.local", device: { deviceInstance: 7 } })).toEqual({
    host: "ahu.local",
    port: 47808,
    deviceInstance: 7,
    timeoutMs: null,
    retries: null,
    covLifetimeSeconds: null,
    covMaxSubscriptions: null,
    pollIntervalMs: null,
    profile: null,
    pointCount: 0,
  });
  const odd = connectionBacnetOf("bacnet", {
    host: 5,
    port: "x",
    retries: 1.5,
    device: { deviceInstance: "1", profile: { code: 1 }, points: {} },
  });
  expect(rtuBacnetDtoSchema.safeParse(odd).success).toBe(true);
  expect(odd).toMatchObject({ host: "", port: 47808, deviceInstance: null, retries: null, profile: null, pointCount: 0 });
  expect(rtuBacnetDtoSchema.safeParse(connectionBacnetOf("bacnet", null)).success).toBe(true);
}

/** DB3 — no connection row, or a row of another protocol, is `null`. */
export function runANonBacnetRowIsNull(): void {
  expect(connectionBacnetOf(null, null)).toBeNull();
  expect(connectionBacnetOf("modbus_tcp", { host: "10.0.0.5", device: { unitId: 1 } })).toBeNull();
  expect(connectionBacnetOf("mqtt", { host: "broker", port: 8883 })).toBeNull();
}
