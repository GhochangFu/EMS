import { describe, it } from "vitest";

import {
  assertOnlyMappedKeysArePlanned,
  assertReasonNineFallsBackAtOnce,
  assertReasonsFourAndElevenHalveThenFallBack,
  assertTheLadderIsPerDeviceAndSurvivesPolls,
  assertTwentyOneObjectsSplitTwentyAndOne,
} from "./bacnet-read-plan.spec.js";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — the BACnet read plan (plan T6.1, ADR 0143 decision 8)", () => {
  it("P1 splits 21 objects into 20 and 1", () => {
    assertTwentyOneObjectsSplitTwentyAndOne();
  });
  it("P2 plans only mapped keys, and every point when none is mapped", () => {
    assertOnlyMappedKeysArePlanned();
  });
  it("P3 halves on reasons 4 and 11 down to 1, then falls back", () => {
    assertReasonsFourAndElevenHalveThenFallBack();
  });
  it("P4 falls back at once on reason 9", () => {
    assertReasonNineFallsBackAtOnce();
  });
  it("P5 keeps the ladder per device and across polls", () => {
    assertTheLadderIsPerDeviceAndSurvivesPolls();
  });
});
