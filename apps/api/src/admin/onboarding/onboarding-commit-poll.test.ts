import { describe, it } from "vitest";

import {
  assertABacnetEndpointIsLockedAndChecked,
  assertABacnetProfileIsCopiedByTheBindHelper,
  assertAMissingOrBrokenBacnetProfileIsRefused,
  assertAnUnparsableBacnetConfigIsTheValidation400,
  assertBothPollProtocolsAreReadWithACanonicalEndpoint,
  assertIngestIsKeptForABoundBacnetRtuOnly,
  assertRawBacnetPointsAreStoredParsedWithNoProfile,
  assertTheAuditPayloadNamesEachProtocolsProfiles,
} from "./onboarding-commit-poll.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 PR 11 — the onboarding commit's poll-protocol dispatcher (ADR 0143 decisions 11, 15)", () => {
  it("OP1 reads Modbus and BACnet RTUs with a canonical endpoint", () => assertBothPollProtocolsAreReadWithACanonicalEndpoint());
  it("OP2 refuses an unparsable BACnet config at its path without echo", () => assertAnUnparsableBacnetConfigIsTheValidation400());
  it("OP3 keeps ingest only for a BACnet RTU with a profile", () => assertIngestIsKeptForABoundBacnetRtuOnly());
  it("OP4 locks and checks every BACnet endpoint, with or without a profile", () => assertABacnetEndpointIsLockedAndChecked());
  it("OP5 stores raw BACnet points parsed, with no profile read", () => assertRawBacnetPointsAreStoredParsedWithNoProfile());
  it("OP6 copies a BACnet profile through the bind's helper", () => assertABacnetProfileIsCopiedByTheBindHelper());
  it("OP7 refuses a missing or broken BACnet profile", () => assertAMissingOrBrokenBacnetProfileIsRefused());
  it("OP8 audits each protocol's bound profiles, never a point", () => assertTheAuditPayloadNamesEachProtocolsProfiles());
});
