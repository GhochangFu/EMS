import { describe, it } from "vitest";

import {
  assertDescribeProtocolIsJsonSafe,
  assertIngestWiredIsDerivedFromTheWiredList,
  assertNoCatalogKeyIsACredentialKey,
  assertOneEntryPerOnboardingProtocolInDeclarationOrder,
  assertRequiredFieldsAreRequiredByTheDraftSchemaOnlyWhereItSaysSo,
  assertSupportsDiscoveryIsFalseEverywhereToday,
  assertTheMqttEntryCarriesTheDraftSchema,
  assertTheModelIsNotOfferedABacnetProfileId,
  assertTheModelIsNotOfferedAProfileId,
} from "./protocol-catalog.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F3.24a — the protocol catalog (ADR 0093 decisions 2, 3)", () => {
  it("C1 has one entry per onboarding protocol, MQTT first", () => {
    assertOneEntryPerOnboardingProtocolInDeclarationOrder();
  });

  it("C2 derives ingestWired from INGEST_WIRED_PROTOCOLS, which is MQTT, Modbus TCP and BACnet/IP", () => {
    assertIngestWiredIsDerivedFromTheWiredList();
  });

  it("C3 marks no protocol as supporting discovery", () => {
    assertSupportsDiscoveryIsFalseEverywhereToday();
  });

  it("C4 names no credential key in any field list or example config", () => {
    assertNoCatalogKeyIsACredentialKey();
  });

  it("C5 gives MQTT, Modbus TCP and BACnet/IP their shared draft schemas and every other protocol an open one", () => {
    assertTheMqttEntryCarriesTheDraftSchema();
  });

  it("C8 offers the model no profileId (PR 11 review L3)", () => {
    assertTheModelIsNotOfferedAProfileId();
  });

  it("C8 twin offers the model no BACnet profileId (F1.3)", () => {
    assertTheModelIsNotOfferedABacnetProfileId();
  });

  it("C6 describes each protocol as JSON-safe data without the schema", () => {
    assertDescribeProtocolIsJsonSafe();
  });

  it("C7 requires topic for MQTT, host for Modbus TCP and BACnet/IP, and nothing for an unwired protocol", () => {
    assertRequiredFieldsAreRequiredByTheDraftSchemaOnlyWhereItSaysSo();
  });
});
