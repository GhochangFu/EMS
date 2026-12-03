import { describe, it } from "vitest";

import {
  runABodyWithoutProtocolIsRefused,
  runAListNeverCrossesArms,
  runAnUnknownProtocolIsRefused,
  runBadScalarsAreRefused,
  runEveryBodyArmIsStrict,
  runServerFieldsAreRefused,
  runTheBacnetArmParses,
  runTheBodiesPass,
  runTheRegisterBoundIsTheSharedOne,
  runTheResponsesAreOpenAndComplete,
} from "./device-profiles.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.2 — device profile contracts (ADR 0141 decisions 12–14)", () => {
  it("B1 — each body passes as written", () => runTheBodiesPass());
  it("B2 — a server-set field in a body is refused (.strict())", () => runServerFieldsAreRefused());
  it("B3 — the register list is the shared 1-to-256 schema", () => runTheRegisterBoundIsTheSharedOne());
  it("B4 — a bad code, base version or organization id is refused", () => runBadScalarsAreRefused());
  it("B5 — the responses are not strict and require the server fields", () => runTheResponsesAreOpenAndComplete());
});

/** `F1.3` (ADR 0143 decision 12, plan T7.1, C18) — the same schemas, discriminated on `protocol`. */
describe("F1.3 — device profile contracts dispatch on protocol (ADR 0143 decision 12)", () => {
  it("B6 — the BACnet arm of every response and body parses", () => runTheBacnetArmParses());
  it("B7 — a Modbus list on a BACnet profile is refused, and the reverse", () => runAListNeverCrossesArms());
  it("B8 — a body or a row without protocol is refused", () => runABodyWithoutProtocolIsRefused());
  it("B9 — an unknown key on either body arm is refused", () => runEveryBodyArmIsStrict());
  it("B10 — opc_ua is refused on every schema", () => runAnUnknownProtocolIsRefused());
});
