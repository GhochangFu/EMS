import { describe, it } from "vitest";

import {
  runABoundBacnetRowReadsItsSummary,
  runANonBacnetRowIsNull,
  runAnUnboundBacnetRowReadsLeniently,
} from "./rtu-connection-bacnet.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — the admin RTU row's bacnet field (plan T9.1)", () => {
  it("DB1 — a bound row reads its summary, never the point list", () => runABoundBacnetRowReadsItsSummary());
  it("DB2 — an unbound or malformed row reads leniently", () => runAnUnboundBacnetRowReadsLeniently());
  it("DB3 — no row, or another protocol, is null", () => runANonBacnetRowIsNull());
});
