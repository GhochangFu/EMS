import { describe, it } from "vitest";

import {
  runOptionalBacnetFieldsAreWrittenOnlyWhenGiven,
  runTheBacnetPointsAreReparsed,
  runTheStoredBacnetConfigIsTheAdapters,
} from "./rtu-bacnet-config.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — the BACnet connection config a bind stores (plan T9.3)", () => {
  it("RB1 — the stored config passes the adapter's strict schemas; points copied", () => runTheStoredBacnetConfigIsTheAdapters());
  it("RB2 — optional fields only when given; a null interval writes no key", () =>
    runOptionalBacnetFieldsAreWrittenOnlyWhenGiven());
  it("RB3 — the profile's points are re-parsed and a bad list is refused", () => runTheBacnetPointsAreReparsed());
});
