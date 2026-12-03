import { describe, it } from "vitest";

import {
  assertABacnetHostIsAnIpv4LiteralOrAName,
  assertABadEntryNamesBacnetHostsAndItsPosition,
  assertOnlyABacnetHostCanMatch,
  assertTheCanonicalSpellingIsLowerCaseWithoutATrailingDot,
  assertTheEntryFormatsAreModbus,
  assertTheModbusRefusalStillNamesModbus,
  assertUnsetAndBlankAllowNothing,
} from "./bacnet-hosts.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — the BACNET_HOSTS allow-list and the BACnet host (ADR 0143 decisions 5, 10)", () => {
  it("B1 reads unset and blank as the empty list, which allows nothing", () => assertUnsetAndBlankAllowNothing());
  it("B2 takes the MODBUS_TCP_HOSTS entry formats and matches the configured string", () =>
    assertTheEntryFormatsAreModbus());
  it("B3 refuses a bad entry naming BACNET_HOSTS and its position, never its text", () =>
    assertABadEntryNamesBacnetHostsAndItsPosition());
  it("B4 leaves the Modbus refusal naming MODBUS_TCP_HOSTS", () => assertTheModbusRefusalStillNamesModbus());
  it("B5 takes an IPv4 literal or a host name, never IPv6, a port or a slash (Amendment 1 (b))", () =>
    assertABacnetHostIsAnIpv4LiteralOrAName());
  it("B6 spells a host lower-cased, with no trailing dot", () =>
    assertTheCanonicalSpellingIsLowerCaseWithoutATrailingDot());
  it("B7 matches only a BACnet host, in its canonical spelling: never an IPv6 literal (Amendment 1 (b))", () =>
    assertOnlyABacnetHostCanMatch());
});
