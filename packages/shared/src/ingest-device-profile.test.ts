import { describe, it } from "vitest";

import {
  assertModbusStillExportsTheThreeByIdentity,
  assertTheCodeIsTheCatalogClassUpTo64,
  assertTheProtocolListIsUnchanged,
  assertTheReferenceIsACodeAndAPositiveVersion,
  assertTheSourceIsStrictAndTrimmed,
} from "./ingest-device-profile.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — shared device profile parts (ADR 0143 decision 12, plan C3)", () => {
  it("D1 lists modbus_tcp then bacnet", () => assertTheProtocolListIsUnchanged());
  it("D2 holds a code to the catalog class, 1 to 64 characters", () => assertTheCodeIsTheCatalogClassUpTo64());
  it("D3 requires a strict, trimmed source of document, revision and pages", () =>
    assertTheSourceIsStrictAndTrimmed());
  it("D4 makes a reference a code and a positive integer version", () =>
    assertTheReferenceIsACodeAndAPositiveVersion());
  it("D5 leaves ingest-modbus exporting the same three by identity", () =>
    assertModbusStillExportsTheThreeByIdentity());
});
