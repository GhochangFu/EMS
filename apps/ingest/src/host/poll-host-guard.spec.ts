import { parseBacnetHosts, parseModbusTcpHosts } from "@bms/shared/ingest";
import { expect } from "vitest";

import { POLL_HOST_REFUSALS, pollHostRefusal } from "./poll-host-guard.js";

/**
 * `F1.3` plan C17, T6.6 / ADR 0141 decision 22, ADR 0143 decision 10 — one
 * guard, two lists: each poll protocol is judged by its own list only, an
 * absent list allows nothing, and a push protocol is never judged.
 *
 * Assertions live here; `poll-host-guard.test.ts` is the vitest entry point.
 */

/** G1 — a BACnet host is judged by BACNET_HOSTS and a Modbus host by MODBUS_TCP_HOSTS, never the other. */
export function assertEachProtocolIsJudgedByItsOwnList(): void {
  const lists = { modbusTcpHosts: parseModbusTcpHosts("meter.site"), bacnetHosts: parseBacnetHosts("controller.site,10.0.1.0/24") };
  expect(pollHostRefusal("bacnet", { host: "controller.site" }, lists)).toBeNull();
  expect(pollHostRefusal("bacnet", { host: "10.0.1.9" }, lists)).toBeNull();
  expect(pollHostRefusal("bacnet", { host: "meter.site" }, lists)).toBe("bacnet-host-not-allowed");
  expect(pollHostRefusal("modbus_tcp", { host: "meter.site" }, lists)).toBeNull();
  expect(pollHostRefusal("modbus_tcp", { host: "controller.site" }, lists)).toBe("modbus-host-not-allowed");
}

/** G2 — an absent or empty list allows nothing; a non-BACnet host is refused whatever the list holds. */
export function assertNoListAllowsNothing(): void {
  expect(pollHostRefusal("bacnet", { host: "controller.site" }, {})).toBe("bacnet-host-not-allowed");
  expect(pollHostRefusal("bacnet", { host: "controller.site" }, { bacnetHosts: parseBacnetHosts("") })).toBe("bacnet-host-not-allowed");
  expect(pollHostRefusal("modbus_tcp", { host: "meter.site" }, {})).toBe("modbus-host-not-allowed");
  expect(pollHostRefusal("bacnet", { host: "fe80::1" }, { bacnetHosts: parseBacnetHosts("fe80::1") })).toBe("bacnet-host-not-allowed");
  expect(pollHostRefusal("bacnet", {}, { bacnetHosts: parseBacnetHosts("undefined") })).toBe("bacnet-host-not-allowed");
}

/** G3 — a push protocol is never judged, and the reasons main.ts reports are the two the guard gives. */
export function assertPushProtocolsAreNotJudged(): void {
  for (const protocol of ["mqtt", "opc_ua", "snmp", "rest_poller"] as const) {
    expect(pollHostRefusal(protocol, { host: "anywhere" }, {}), protocol).toBeNull();
  }
  expect([...POLL_HOST_REFUSALS]).toEqual(["modbus-host-not-allowed", "bacnet-host-not-allowed"]);
}
