import { describe, it } from "vitest";

import {
  assertADeviceProfileIsBoundedAndStrict,
  assertADeviceProfileParses,
  assertADuplicateSourceKeyIsRefusedAtTheSecondIndex,
  assertAProfileExcludesPointsAndProvenance,
  assertAProfileNeedsADeviceInstance,
  assertATenthObjectTypeIsRefused,
  assertNoMessageEchoesTheRefusedValue,
  assertTheConnectionBounds,
  assertTheConnectionDefaults,
  assertTheDeviceDefaultsAndBounds,
  assertTheDraftAllowsAnIntervalAndNoPoints,
  assertTheDraftMayNameAProfileById,
  assertTheHostIsOneLowerCasedName,
  assertTheHostRefusesIpv6APortASlashAndWhitespace,
  assertTheInstanceIsZeroTo4194302,
  assertTheListHoldsOneTo256Points,
  assertTheNineObjectTypesOfDecision7,
  assertThePointDefaults,
  assertTwoPointsOnOneObjectAreRefusedAtTheSecondIndex,
  assertUnknownKeysAreRefused,
} from "./ingest-bacnet.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — BACnet schemas (ADR 0143 decisions 5, 6, 7, 12; Amendment 1 (b))", () => {
  it("N1 takes the nine object types of decision 7", () => assertTheNineObjectTypesOfDecision7());
  it("N2 refuses a tenth object type", () => assertATenthObjectTypeIsRefused());
  it("N3 defaults scale and offset, and holds them finite", () => assertThePointDefaults());
  it("N4 bounds an object and a device instance to 0-4194302", () => assertTheInstanceIsZeroTo4194302());
  it("N5 refuses a duplicate sourceKey at the second index", () =>
    assertADuplicateSourceKeyIsRefusedAtTheSecondIndex());
  it("N6 refuses two points on one object at the second index", () =>
    assertTwoPointsOnOneObjectAreRefusedAtTheSecondIndex());
  it("N7 holds 1 to 256 points, the Modbus bound", () => assertTheListHoldsOneTo256Points());
  it("N8 defaults port, timeoutMs, retries and covLifetimeSeconds", () => assertTheConnectionDefaults());
  it("N9 bounds port, timeoutMs, retries and covLifetimeSeconds", () => assertTheConnectionBounds());
  it("N10 defaults covMaxSubscriptions to 32 and bounds it to 0-256", () => assertTheDeviceDefaultsAndBounds());
  it("N11 refuses unknown keys", () => assertUnknownKeysAreRefused());
  it("N12 refuses an IPv6 host, a port, a slash and whitespace (Amendment 1 (b))", () =>
    assertTheHostRefusesIpv6APortASlashAndWhitespace());
  it("N13 stores the host lower-cased with no trailing dot", () => assertTheHostIsOneLowerCasedName());
  it("N14 lets a draft carry an interval and no points, under the ingest rules", () =>
    assertTheDraftAllowsAnIntervalAndNoPoints());
  it("N15 lets a draft name a device profile by id", () => assertTheDraftMayNameAProfileById());
  it("N16 requires a device instance beside a profile", () => assertAProfileNeedsADeviceInstance());
  it("N17 refuses a profile beside points or a provenance", () => assertAProfileExcludesPointsAndProvenance());
  it("N18 echoes no refused value in an issue message", () => assertNoMessageEchoesTheRefusedValue());
  it("N19 parses a device profile on the shared source", () => assertADeviceProfileParses());
  it("N20 bounds a profile and refuses a Modbus register list", () => assertADeviceProfileIsBoundedAndStrict());
});
