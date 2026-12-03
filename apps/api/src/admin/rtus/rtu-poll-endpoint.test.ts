import { describe, it } from "vitest";

import {
  assertABacnetEndpointHeldElsewhereIs409,
  assertTheLockKeyNamesTheProtocol,
  assertTheStoredCheckDispatchesOnTheRowsProtocol,
} from "./rtu-poll-endpoint.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 PR 9 — one organization per poll endpoint, by protocol (ADR 0143 decision 11)", () => {
  it("PE1 keys the lock by protocol; the Modbus key is unchanged", () => assertTheLockKeyNamesTheProtocol());
  it("PE2 refuses a BACnet endpoint another organization holds, canonically, default port 47808", () =>
    assertABacnetEndpointHeldElsewhereIs409());
  it("PE3 reactivation checks a stored row by its own protocol", () => assertTheStoredCheckDispatchesOnTheRowsProtocol());
});
