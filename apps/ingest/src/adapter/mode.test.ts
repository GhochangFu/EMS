import { describe, it } from "vitest";

import {
  assertAnUnknownModeIsNotSilentlyPaced,
  assertAssertNeverThrowsOnAnUnknownMode,
  assertPollAndHybridAreHostPaced,
} from "./mode.spec.js";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — adapter modes the host paces (ADR 0016 Amendment 11 (b))", () => {
  it("M1 poll and hybrid are host-paced; push is not", () => {
    assertPollAndHybridAreHostPaced();
  });
  it("M2 assertNever throws naming the value", () => {
    assertAssertNeverThrowsOnAnUnknownMode();
  });
  it("M3 an unknown mode throws rather than falling into a branch", () => {
    assertAnUnknownModeIsNotSilentlyPaced();
  });
});
