import { expect } from "vitest";

import { bacnetDeviceProfileSchema } from "../../ingest-bacnet";
import { STOCK_BACNET_PROFILES } from "./index";

/**
 * `F1.3` plan T5.4 / ADR 0143 decision 14 — every stock BACnet profile is a
 * valid BACnet device profile that ships unverified.
 *
 * The list is empty until plan PR 10 adds the simulator's demo profile, so
 * `checkStockBacnetProfiles` is also run over a hand-made list (T2, T3): a
 * check that only ever sees an empty list could not fail.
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
