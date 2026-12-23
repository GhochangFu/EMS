import { describe, expect, it } from "vitest";

import * as spec from "./mimic-classic-legend.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). One `it()` per claim. */
describe("F4.427 — a classic drawing's legend (ADR 0145, proposed)", () => {
  const cases = Object.entries(spec).filter(([, claim]) => typeof claim === "function");

  it("has its claims", () => {
    expect(cases.length).toBeGreaterThanOrEqual(5);
  });

  for (const [name, claim] of cases) {
    it(name, async () => {
      await (claim as () => void | Promise<void>)();
    });
  }
});
