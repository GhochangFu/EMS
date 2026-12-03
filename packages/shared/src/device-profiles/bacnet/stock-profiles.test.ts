import { describe, it } from "vitest";

import {
  assertEveryStockProfileIsValidAndUnverified,
  assertNoStockCodeCollidesWithAModbusStockCode,
  assertTheDemoProfileCoversEveryBacservObject,
  assertTheCheckAcceptsAnUnverifiedProfile,
  assertTheCheckRefusesABadVerifiedOrRepeatedProfile,
} from "./stock-profiles.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — stock BACnet profiles (ADR 0143 decision 14)", () => {
  it("T1 every stock profile is a valid BACnet device profile shipped unverified", () => {
    assertEveryStockProfileIsValidAndUnverified();
  });

  it("T4 the demo profile lists instance 1 of every object type bacserv exposes (P3 (c))", () => {
    assertTheDemoProfileCoversEveryBacservObject();
  });

  it("T5 no stock BACnet code collides with a Modbus stock code", () => {
    assertNoStockCodeCollidesWithAModbusStockCode();
  });

  it("T2 the check accepts an unverified profile", () => {
    assertTheCheckAcceptsAnUnverifiedProfile();
  });

  it("T3 the check refuses a verified, repeated, uncited or Modbus-shaped profile", () => {
    assertTheCheckRefusesABadVerifiedOrRepeatedProfile();
  });
});
