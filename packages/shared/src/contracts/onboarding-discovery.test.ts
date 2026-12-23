import { describe, it } from "vitest";

import * as S from "./onboarding-discovery.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F3.24b — the discovery contracts (ADR 0103)", () => {
  it("accepts a prefix with no window", () => S.theBodyAcceptsAPrefixAndNoWindow());
  it("refuses a + wildcard prefix", () => S.theBodyRefusesAPlusWildcard());
  it("refuses a # wildcard prefix", () => S.theBodyRefusesAHashWildcard());
  it("refuses a $SYS prefix", () => S.theBodyRefusesASysPrefix());
  it("refuses an empty prefix", () => S.theBodyRefusesAnEmptyPrefix());
  it("refuses a 256-character prefix", () => S.theBodyRefusesA256CharPrefix());
  it("refuses a 4 s window", () => S.theBodyRefusesWindow4());
  it("refuses a 301 s window (F4.339)", () => S.theBodyRefusesWindow301());
  it("accepts a 300 s window (F4.339)", () => S.theBodyAcceptsWindow300());
  it("refuses an unknown body key", () => S.theBodyRefusesAnUnknownKey());
  it("requires the expected host and port", () => S.theBodyRequiresTheExpectedTarget());
  it("refuses an expected port out of range", () => S.theBodyRefusesAnExpectedPortOutOfRange());
  it("refuses an unknown key in expected", () => S.theBodyRefusesAnUnknownExpectedKey());
  it("carries an optional boolean expected.tls (ADR 0114)", () => S.theBodyCarriesAnOptionalExpectedTls());
  it("accepts the plaintext not allowed class (ADR 0114)", () => S.theResultAcceptsPlaintextNotAllowed());
  it("never echoes the refused prefix", () => S.theBodyIssueNeverEchoesTheValue());
  it("refuses a session DTO without discovery", () => S.theSessionDtoRefusesAMissingDiscovery());
  it("accepts a session DTO with null discovery", () => S.theSessionDtoAcceptsANullDiscovery());
  it("accepts a session DTO with a discovery result", () => S.theSessionDtoAcceptsADiscoveryResult());
  it("refuses a 65-character sample string", () => S.theResultRefusesA65CharSample());
  it("refuses a sixth error class", () => S.theResultRefusesASixthErrorClass());
  it("accepts a known error class", () => S.theResultAcceptsAKnownErrorClass());
  it("refuses a 256-character device topic", () => S.theDeviceRefusesA256CharTopic());
  it("refuses a 129-character devId", () => S.theDeviceRefusesA129CharDevId());
  it("accepts a 255-character topic and a 128-character devId", () => S.theDeviceAccepts255And128());
  it("holds 1,024 keys on one device (F4.425)", () => S.aDeviceHolds1024Keys());
  it("caps total keys per job at 5,000", () => S.theTotalKeysCapIs5000());
  it("parses the stored shape with queuedAt and counters", () => S.theStoredSchemaParsesQueuedAtAndCounters());
  it("requires queuedAt on the stored shape", () => S.theStoredSchemaRequiresQueuedAt());
  it("refuses the stored-only keys on the DTO", () => S.theDtoRefusesTheStoredOnlyKeys());
  it("maps the stored shape to the DTO without the stored-only keys", () => S.theMapperDropsTheStoredOnlyKeys());
  it("parses a result stored before ADR 0116 (F4.334)", () => S.aResultStoredBeforeAdr0116StillParses());
  it("says what arrived when no device decoded (F4.335)", () => S.theEmptySentenceSaysWhatArrived());
  it("mirrors the onboarding bounds it restates", () => S.theMirroredBoundsEqualTheOnboardingConstants());
  it("accepts source discovery on an asset point", () => S.anAssetPointAcceptsSourceDiscovery());
  it("refuses source manual on an asset point", () => S.anAssetPointRefusesSourceManual());
});

describe("F3.24b — discoveryIsActive (the shared busy rule)", () => {
  it("keeps a 300 s discovery active past its 315 s deadline (F4.339)", () => S.aRunning300sDiscoveryStaysActivePastItsDeadline());
  it("a recent queued discovery is active", () => S.aRecentQueuedDiscoveryIsActive());
  it("a queued discovery past 30 minutes is not active", () => S.aQueuedDiscoveryPast30MinutesIsNotActive());
  it("a queued discovery with no queuedAt is active", () => S.aQueuedDiscoveryWithNoQueuedAtIsActive());
  it("a queued discovery with an unparsable queuedAt is active", () => S.aQueuedDiscoveryWithAnUnparsableQueuedAtIsActive());
  it("a running discovery inside window + grace is active", () => S.aRunningDiscoveryInsideWindowPlusGraceIsActive());
  it("a running discovery past window + grace is not active", () => S.aRunningDiscoveryPastWindowPlusGraceIsNotActive());
  it("a running discovery with no startedAt is active", () => S.aRunningDiscoveryWithNoStartIsActive());
  it("a done discovery is not active", () => S.aDoneDiscoveryIsNotActive());
  it("a failed discovery is not active", () => S.aFailedDiscoveryIsNotActive());
  it("no discovery is not active", () => S.noDiscoveryIsNotActive());
});
