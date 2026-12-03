import { expect } from "vitest";

import { bacnetConfigSchema, bacnetDeviceSchema } from "@bms/shared";

import { buildBacnetConnectionConfig } from "./rtu-bacnet-config";
import { StoredProfileRegistersInvalidError } from "./rtu-modbus-config";

/**
 * `F1.3` (ADR 0143 decisions 5, 6 and 15, plan T9.3, builder call C19) — the point copy a BACnet
 * bind stores, and PR 11's onboarding commit will reuse. Pure. The sibling `.test.ts` carries the
 * `it()`s; `rtus-bacnet.integration.spec.ts` holds the same claims against a stored row.
 */

const PROFILE = {
  code: "bacserv-demo",
  version: 2,
  registers: [
    { sourceKey: "supply_temp", objectType: "analog-input", objectInstance: 1, scale: 1, offset: 0, unit: "degC" },
    { sourceKey: "fan_status", objectType: "binary-value", objectInstance: 2, scale: 1, offset: 0 },
  ],
};

const CONNECTION = { host: "10.0.0.9", pollIntervalMs: null, deviceInstance: 1234 };

/** Strips the host-owned key the way the ingest host does before the adapter's strict schema. */
function adapterSlices(config: Record<string, unknown>) {
  const { device, pollIntervalMs: _interval, ...connection } = config;
  return { connection: bacnetConfigSchema.safeParse(connection), device: bacnetDeviceSchema.safeParse(device) };
}

/** RB1 — the stored config is what the adapter's own strict schemas accept; points copied deep-equal from `registers`. */
export function runTheStoredBacnetConfigIsTheAdapters(): void {
  const config = buildBacnetConnectionConfig(CONNECTION, PROFILE);
  expect(config).toEqual({
    host: "10.0.0.9",
    port: 47808,
    device: {
      deviceInstance: 1234,
      covMaxSubscriptions: 32,
      profile: { code: "bacserv-demo", version: 2 },
      points: PROFILE.registers,
    },
  });
  const slices = adapterSlices(config);
  expect(slices.connection.success).toBe(true);
  expect(slices.device.success).toBe(true);
  // A copy, not the profile row's array: a later mutation of one cannot reach the other.
  expect((config.device as { points: unknown }).points).not.toBe(PROFILE.registers);
  // The device slice names the list `points` (decision 6); the column's `registers` never reaches it.
  expect(config.device).not.toHaveProperty("registers");
}

/** RB2 — the optional fields are written only when given; a `null` interval writes no key. */
export function runOptionalBacnetFieldsAreWrittenOnlyWhenGiven(): void {
  const full = buildBacnetConnectionConfig(
    {
      host: "ahu.site.local",
      port: 47809,
      timeoutMs: 5000,
      retries: 0,
      covLifetimeSeconds: 900,
      covMaxSubscriptions: 0,
      pollIntervalMs: 30_000,
      deviceInstance: 7,
    },
    PROFILE,
  );
  expect(full).toMatchObject({ host: "ahu.site.local", port: 47809, timeoutMs: 5000, retries: 0, covLifetimeSeconds: 900, pollIntervalMs: 30_000 });
  expect(full.device).toMatchObject({ deviceInstance: 7, covMaxSubscriptions: 0 });
  const slices = adapterSlices(full);
  expect(slices.connection.success).toBe(true);
  expect(slices.device.success).toBe(true);
  const bare = buildBacnetConnectionConfig(CONNECTION, PROFILE);
  expect(Object.keys(bare).sort()).toEqual(["device", "host", "port"]);
}

/** RB3 — the profile's points are re-parsed: defaults filled; a bad, empty or Modbus list is refused. */
export function runTheBacnetPointsAreReparsed(): void {
  const sparse = { ...PROFILE, registers: [{ sourceKey: "zone_temp", objectType: "analog-value", objectInstance: 9 }] };
  expect((buildBacnetConnectionConfig(CONNECTION, sparse).device as { points: unknown[] }).points).toEqual([
    { sourceKey: "zone_temp", objectType: "analog-value", objectInstance: 9, scale: 1, offset: 0 },
  ]);
  const refused = (registers: unknown) => () => buildBacnetConnectionConfig(CONNECTION, { ...PROFILE, registers });
  expect(refused([PROFILE.registers[0], PROFILE.registers[0]])).toThrow(StoredProfileRegistersInvalidError);
  expect(refused([])).toThrow(StoredProfileRegistersInvalidError);
  expect(refused("nope")).toThrow(StoredProfileRegistersInvalidError);
  // A Modbus register list is not a BACnet point list, whatever row it came from.
  expect(refused([{ sourceKey: "kw", table: "input", address: 0, type: "float32" }])).toThrow(StoredProfileRegistersInvalidError);
}
