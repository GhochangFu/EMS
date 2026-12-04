import { describe, it } from "vitest";

import {
  assertABacnetProfileValidatesUnderItsOwnSchema,
  assertAModbusProfileWithAUnitIdValidates,
  assertAProfileOnAnotherProtocolIsRefused,
  assertAProfileWithoutAUnitIdIsReportedAtTheUnitId,
  assertAnUnknownConfigKeyIsFixedText,
  assertNoProfileMessageEchoesTheValue,
  assertAPollRtuWithIngestOnNeedsAnRtuCode,
} from "./onboarding-validate-modbus-profile.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.2 PR 11 — validate a draft that names a device profile (ADR 0141 decision 23)", () => {
  it("VP1 accepts a Modbus RTU naming a profile and a unit id", () => assertAModbusProfileWithAUnitIdValidates());
  it("VP2 reports a profile without a unit id at the unit id", () => assertAProfileWithoutAUnitIdIsReportedAtTheUnitId());
  it("VP3 refuses a profile on an RTU that is neither Modbus TCP nor BACnet/IP", () => assertAProfileOnAnotherProtocolIsRefused());
  it("VP4 echoes no refused profile reference", () => assertNoProfileMessageEchoesTheValue());
  it("VP5 forwards an unknown config key as fixed text (review L2)", () => assertAnUnknownConfigKeyIsFixedText());
  it("VP6 accepts a BACnet profile under the BACnet draft schema (F1.3 T11.2)", () =>
    assertABacnetProfileValidatesUnderItsOwnSchema());
  it("VP7 refuses a Modbus or BACnet RTU with ingest on and no rtuCode (2026-12-04 stack defect)", () =>
    assertAPollRtuWithIngestOnNeedsAnRtuCode());
});
