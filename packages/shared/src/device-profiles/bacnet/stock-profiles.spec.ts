import { expect } from "vitest";

import { BACNET_OBJECT_TYPES, bacnetDeviceProfileSchema } from "../../ingest-bacnet";
import { STOCK_MODBUS_PROFILES } from "../modbus";
import { STOCK_BACNET_PROFILES } from "./index";

/**
 * `F1.3` plan T5.4 / ADR 0143 decision 14 — every stock BACnet profile is a
 * valid BACnet device profile that ships unverified.
 *
 * `checkStockBacnetProfiles` is also run over a hand-made list (T2, T3): a
 * check that only ever saw the one shipped profile could not fail.
 *
 * Assertions live here; `stock-profiles.test.ts` is the vitest entry point.
 */

/** Returns one problem per entry that is not a valid, uniquely coded, unverified BACnet profile. */
export function checkStockBacnetProfiles(profiles: readonly unknown[]): string[] {
  const problems: string[] = [];
  const codes = new Set<string>();
  profiles.forEach((profile, index) => {
    const parsed = bacnetDeviceProfileSchema.safeParse(profile);
    if (!parsed.success) {
      const paths = parsed.error.issues.map((issue) => issue.path.join(".") || "(root)");
      problems.push(`stock profile ${index} is not a BACnet device profile: ${paths.join(", ")}`);
      return;
    }
    const { code, verified } = parsed.data;
    if (codes.has(code)) problems.push(`stock profile code ${code} appears twice`);
    codes.add(code);
    // Decision 14: the one stock profile is a demo and never ships verified.
    if (verified) problems.push(`stock profile ${code} ships verified`);
  });
  return problems;
}

export function assertEveryStockProfileIsValidAndUnverified(): void {
  expect(checkStockBacnetProfiles(STOCK_BACNET_PROFILES)).toEqual([]);
}

/**
 * Plan PR 10, ruling P3 (c): the one stock profile is the simulator's demo, and
 * it lists every object type the adapter can read that `bacserv` (bacnet-stack
 * 1.7.0, spike S5) exposes: instance 1 of each of the nine families.
 */
export function assertTheDemoProfileCoversEveryBacservObject(): void {
  const demo = STOCK_BACNET_PROFILES.find((profile) => profile.code === "bacserv-demo");
  expect(demo, "the stock index lists the `bacserv-demo` profile").toBeDefined();
  expect(demo?.verified).toBe(false);
  expect(demo?.version).toBe(1);
  // The expected list follows `BACNET_OBJECT_TYPES` and equals what bacserv exposes today (S5).
  expect(demo?.registers.map((point) => `${point.objectType}:${point.objectInstance}`).sort()).toEqual(
    [...BACNET_OBJECT_TYPES].map((type) => `${type}:1`).sort(),
  );
  // One distinct sourceKey per object (the schema already refuses a repeat).
  expect(new Set(demo?.registers.map((point) => point.sourceKey)).size).toBe(BACNET_OBJECT_TYPES.length);
}

/** A stock code that matched a Modbus one would make an import by code ambiguous across protocols. */
export function assertNoStockCodeCollidesWithAModbusStockCode(): void {
  const modbus = new Set(STOCK_MODBUS_PROFILES.map((profile) => profile.code));
  expect(modbus.size).toBeGreaterThan(0);
  expect(STOCK_BACNET_PROFILES.map((profile) => profile.code).filter((code) => modbus.has(code))).toEqual([]);
}

const sample = (over: Record<string, unknown> = {}) => ({
  code: "sample-controller",
  version: 1,
  vendor: "Vendor",
  model: "Model",
  source: { document: "Site points list", revision: "2026-12-03", pages: "1-2" },
  verified: false,
  registers: [{ sourceKey: "supply_temp", objectType: "analog-input", objectInstance: 0 }],
  ...over,
});

export function assertTheCheckAcceptsAnUnverifiedProfile(): void {
  expect(checkStockBacnetProfiles([sample()])).toEqual([]);
}

export function assertTheCheckRefusesABadVerifiedOrRepeatedProfile(): void {
  expect(checkStockBacnetProfiles([sample({ verified: true })])).toEqual([
    "stock profile sample-controller ships verified",
  ]);
  expect(checkStockBacnetProfiles([sample(), sample({ version: 2 })])).toEqual([
    "stock profile code sample-controller appears twice",
  ]);
  expect(checkStockBacnetProfiles([sample({ source: { document: "d", revision: "r" } })])).toEqual([
    "stock profile 0 is not a BACnet device profile: source.pages",
  ]);
  // A Modbus register list is not a BACnet point list.
  expect(
    checkStockBacnetProfiles([sample({ registers: [{ sourceKey: "kw", table: "input", address: 0, type: "float32" }] })]),
  ).toEqual([
    "stock profile 0 is not a BACnet device profile: registers.0.objectType, registers.0.objectInstance, registers.0",
  ]);
}
