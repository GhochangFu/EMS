import { parseBacnetHosts, parseModbusTcpHosts } from "@bms/shared/ingest";
import { expect } from "vitest";

import { lookupAdapter } from "../adapter/registry.js";
import { planEndpoints, type BindingRow } from "./bindings.js";
import { makeOptions, row } from "./bindings.spec.js";

/**
 * `F1.3` plan C17, T6.6 / ADR 0143 decision 10 — the cloud host reads only a
 * BACnet host listed in `BACNET_HOSTS`. Planned with the real registry, so the
 * factory is the shipped `bacnet` adapter.
 *
 * Assertions live here; `bindings-bacnet-hosts.test.ts` is the vitest entry point.
 */

const POINTS = [{ sourceKey: "flow", objectType: "analog-value", objectInstance: 1 }];

const bacnetRow = (host: string, extra: Record<string, unknown> = {}): BindingRow =>
  row({
    rtu_id: `rtu-${host}`,
    rtu_code: `B-${host}`,
    source_type: "catalog",
    config_protocol: "bacnet",
    telemetry_source: "catalog",
    connection_config: { host, ...extra, device: { deviceInstance: 1234, points: POINTS } },
  });

const modbusRow = (host: string): BindingRow =>
  row({
    rtu_id: `rtu-m-${host}`,
    rtu_code: `M-${host}`,
    source_type: "catalog",
    config_protocol: "modbus_tcp",
    telemetry_source: "catalog",
    connection_config: {
      host,
      port: 502,
      device: { unitId: 1, registers: [{ sourceKey: "flow", table: "holding", address: 0, type: "uint16" }] },
    },
  });

const plan = (rows: readonly BindingRow[], lists: { bacnet?: string; modbus?: string }) =>
  planEndpoints(rows, {
    ...makeOptions({ lookup: lookupAdapter }),
    ...(lists.bacnet === undefined ? {} : { bacnetHosts: parseBacnetHosts(lists.bacnet) }),
    ...(lists.modbus === undefined ? {} : { modbusTcpHosts: parseModbusTcpHosts(lists.modbus) }),
  });

/** H1 — a listed host is planned, under its canonical endpoint key. */
export function assertAListedBacnetHostIsPlanned(): void {
  const result = plan([bacnetRow("10.0.1.5", { pollIntervalMs: 30_000 }), bacnetRow("Controller.Site.")], {
    bacnet: "10.0.1.0/24,controller.site",
  });
  expect(result.skipped).toEqual([]);
  expect(result.endpoints.map((e) => e.endpointKey).sort()).toEqual(["bacnet://10.0.1.5:47808", "bacnet://controller.site:47808"]);
  // Hybrid is host-paced: the stored interval reaches the plan, and the strict schema never sees it.
  expect(result.endpoints.find((e) => e.endpointKey === "bacnet://10.0.1.5:47808")?.pollIntervalMs).toBe(30_000);
}

/** H2 — an unlisted host is skipped by name; no list, or an empty one, reads nothing. */
export function assertAnUnlistedBacnetHostIsSkippedByName(): void {
  const result = plan([bacnetRow("10.0.2.5"), bacnetRow("other.site")], { bacnet: "10.0.1.0/24,controller.site" });
  expect(result.endpoints).toEqual([]);
  expect(result.skipped).toEqual([
    { rtuId: "rtu-10.0.2.5", rtuCode: "B-10.0.2.5", reason: "bacnet-host-not-allowed" },
    { rtuId: "rtu-other.site", rtuCode: "B-other.site", reason: "bacnet-host-not-allowed" },
  ]);
  for (const bacnet of [undefined, ""]) {
    const none = plan([bacnetRow("10.0.1.5")], bacnet === undefined ? {} : { bacnet });
    expect(none.skipped.map((s) => s.reason), String(bacnet)).toEqual(["bacnet-host-not-allowed"]);
  }
}

/** H3 — a Modbus RTU is still judged by its own list, not by BACNET_HOSTS. */
export function assertAModbusRtuIsJudgedByItsOwnList(): void {
  const listedOnlyAsBacnet = plan([modbusRow("10.0.0.6")], { bacnet: "10.0.0.6", modbus: "10.0.0.5" });
  expect(listedOnlyAsBacnet.skipped.map((s) => s.reason)).toEqual(["modbus-host-not-allowed"]);
  const both = plan([modbusRow("10.0.0.6"), bacnetRow("10.0.1.5")], { modbus: "10.0.0.6", bacnet: "10.0.1.5" });
  expect(both.skipped).toEqual([]);
  expect(both.endpoints.map((e) => e.protocol).sort()).toEqual(["bacnet", "modbus_tcp"]);
}

/** H4 — the list is the cloud's: an edge-served BACnet RTU is not checked against it. */
export function assertAnEdgeServedBacnetRtuIsNotChecked(): void {
  const result = plan([row({ ...bacnetRow("10.9.9.9"), edge_gateway_id: "gw-1" })], { bacnet: "" });
  expect(result.skipped).toEqual([]);
  expect(result.endpoints).toEqual([]);
  expect(result.edgeServed.size).toBe(1);
}

/**
 * H5 — one socket, one set of request settings (owner ruling 2026-12-03): a
 * second RTU with other `retries`, or another `covLifetimeSeconds`, is skipped
 * by name; one with the same settings shares the endpoint.
 */
export function assertDifferentBacnetSettingsOnOneEndpointConflict(): void {
  for (const extra of [{ retries: 3 }, { covLifetimeSeconds: 600 }]) {
    const other = row({ ...bacnetRow("10.0.1.5", extra), rtu_id: "rtu-other", rtu_code: "B-other" });
    const result = plan([bacnetRow("10.0.1.5"), other], { bacnet: "10.0.1.5" });
    expect(result.endpoints, JSON.stringify(extra)).toHaveLength(1);
    expect(result.skipped, JSON.stringify(extra)).toEqual([
      { rtuId: "rtu-other", rtuCode: "B-other", reason: "endpoint-config-conflict", detail: "bacnet://10.0.1.5:47808" },
    ]);
  }
  const same = row({ ...bacnetRow("10.0.1.5", { retries: 1 }), rtu_id: "rtu-same", rtu_code: "B-same" });
  const shared = plan([bacnetRow("10.0.1.5", { retries: 1 }), same], { bacnet: "10.0.1.5" });
  expect(shared.skipped).toEqual([]);
  expect(shared.endpoints[0]?.bindings.map((b) => b.deviceKey)).toEqual(["B-10.0.1.5", "B-same"]);
}

/** H6 — the BACnet keys change nothing for Modbus: two RTUs on one gateway with the same settings share it. */
export function assertTwoModbusRowsOnOneGatewayAreUnaffected(): void {
  const second = row({ ...modbusRow("10.0.0.6"), rtu_id: "rtu-m-2", rtu_code: "M-2" });
  const result = plan([modbusRow("10.0.0.6"), second], { modbus: "10.0.0.6" });
  expect(result.skipped).toEqual([]);
  expect(result.endpoints).toHaveLength(1);
  expect(result.endpoints[0]?.bindings.map((b) => b.deviceKey)).toEqual(["M-10.0.0.6", "M-2"]);
}
