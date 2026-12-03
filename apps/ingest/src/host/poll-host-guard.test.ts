import { describe, it } from "vitest";

import {
  assertEachProtocolIsJudgedByItsOwnList,
  assertNoListAllowsNothing,
  assertPushProtocolsAreNotJudged,
} from "./poll-host-guard.spec.js";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — the poll host guard (plan T6.6, ADR 0143 decision 10)", () => {
  it("G1 judges each protocol by its own list", () => {
    assertEachProtocolIsJudgedByItsOwnList();
  });
  it("G2 allows nothing without a list", () => {
    assertNoListAllowsNothing();
  });
  it("G3 never judges a push protocol", () => {
    assertPushProtocolsAreNotJudged();
  });
});
