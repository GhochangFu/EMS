// @vitest-environment jsdom
import { cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as spec from "./mimic-layout-editor-page.classic.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014, ADR 0042). One `it()` per claim. */
describe("F4.427 — the layout editor page with a classic drawing (ADR 0145, proposed)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const cases = Object.entries(spec).filter(([, claim]) => typeof claim === "function");

  it("has its claims", () => {
    expect(cases.length).toBeGreaterThanOrEqual(8);
  });

  for (const [name, claim] of cases) {
    it(name, async () => {
      await (claim as () => void | Promise<void>)();
    });
  }
});
