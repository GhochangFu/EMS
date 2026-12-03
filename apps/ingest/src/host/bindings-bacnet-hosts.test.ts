import { describe, it } from "vitest";

import {
  assertAListedBacnetHostIsPlanned,
  assertAModbusRtuIsJudgedByItsOwnList,
  assertAnEdgeServedBacnetRtuIsNotChecked,
  assertAnUnlistedBacnetHostIsSkippedByName,
  assertDifferentBacnetSettingsOnOneEndpointConflict,
  assertTwoModbusRowsOnOneGatewayAreUnaffected,
} from "./bindings-bacnet-hosts.spec.js";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — BACNET_HOSTS in the planner (plan T6.6, ADR 0143 decision 10)", () => {
  it("H1 plans a listed BACnet host", () => {
    assertAListedBacnetHostIsPlanned();
  });
  it("H2 skips an unlisted BACnet host as bacnet-host-not-allowed", () => {
    assertAnUnlistedBacnetHostIsSkippedByName();
  });
  it("H3 judges a Modbus RTU by its own list", () => {
    assertAModbusRtuIsJudgedByItsOwnList();
  });
  it("H4 does not check an edge-served BACnet RTU", () => {
    assertAnEdgeServedBacnetRtuIsNotChecked();
  });
  it("H5 refuses a second RTU with other retries or covLifetimeSeconds on one endpoint", () => {
    assertDifferentBacnetSettingsOnOneEndpointConflict();
  });
  it("H6 leaves two Modbus RTUs on one gateway unaffected", () => {
    assertTwoModbusRowsOnOneGatewayAreUnaffected();
  });
});
