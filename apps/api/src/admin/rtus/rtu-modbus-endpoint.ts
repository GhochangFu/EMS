import type { BmsDb } from "@bms/db";

import type { BmsTx } from "../../database/tenant-context";
import {
  assertPollEndpointsServeOneOrganization,
  assertStoredPollEndpointServesOneOrganization,
  lockPollEndpoints,
  MODBUS_DEFAULT_PORT,
  MODBUS_POLL_ENDPOINT,
  RTU_MODBUS_ENDPOINT_OTHER_ORGANIZATION_MESSAGE,
} from "./rtu-poll-endpoint";

/**
 * `F1.2` (ADR 0141 Amendment 2 (a)) — the Modbus names of the endpoint lock and the
 * one-organization check. Since `F1.3` (plan T9.2) the rules live in `rtu-poll-endpoint.ts`,
 * parameterised by protocol; these keep their exports, their lock key (`modbus_tcp:<host>:<port>`)
 * and their query byte for byte, so the Modbus bind, the onboarding commit and their specs do not
 * change.
 */

/** ADR 0141 Amendment 2 (a) — the 409 for an endpoint another organization's cloud-served RTU uses. Names neither organization. */
export { RTU_MODBUS_ENDPOINT_OTHER_ORGANIZATION_MESSAGE };

/** The Modbus TCP port when a stored row names none (ADR 0141 decision 5). */
export { MODBUS_DEFAULT_PORT };

/** One Modbus endpoint: a host in its canonical spelling (`canonicalModbusHost`) and a port. */
export type ModbusEndpoint = { readonly host: string; readonly port: number };

/**
 * Takes each Modbus endpoint's transaction advisory lock, held to commit (PR 7 review L1). Shared by
 * the RTUs page bind (one endpoint) and the onboarding commit (every Modbus RTU of a draft):
 * duplicates are taken once and the keys in one sorted order, so two commits naming the same
 * endpoints cannot deadlock on each other.
 */
export async function lockModbusEndpoints(tx: BmsTx, endpoints: readonly ModbusEndpoint[]): Promise<void> {
  await lockPollEndpoints(tx, MODBUS_POLL_ENDPOINT, endpoints);
}

/**
 * The 409 of ADR 0141 Amendment 2 (a) for cloud-served RTUs: refuses when another organization's
 * active cloud-served RTU uses any of `endpoints`. One read for all of them. The caller holds the
 * endpoints' locks (`lockModbusEndpoints`). One rule for the RTUs page bind, the onboarding commit
 * and an RTU's reactivation.
 */
export async function assertModbusEndpointsServeOneOrganization(
  fleetDb: BmsDb,
  rtuId: string | null,
  organizationId: string,
  endpoints: readonly ModbusEndpoint[],
): Promise<void> {
  await assertPollEndpointsServeOneOrganization(fleetDb, MODBUS_POLL_ENDPOINT, rtuId, organizationId, endpoints);
}

/**
 * `F1.2` PR 11 security review L1 — an RTU coming back to life on the cloud host: when its stored
 * connection row is `modbus_tcp` and no edge gateway serves it, its endpoint is locked and checked
 * as a bind's would be. `RtusAdminService.reactivate` now calls the protocol-generic
 * `assertStoredPollEndpointServesOneOrganization`, which covers BACnet too.
 */
export async function assertStoredModbusEndpointServesOneOrganization(
  tx: BmsTx,
  fleetDb: BmsDb,
  rtu: { readonly id: string; readonly organizationId: string; readonly edgeGatewayId: string | null },
): Promise<void> {
  await assertStoredPollEndpointServesOneOrganization(tx, fleetDb, rtu, [MODBUS_POLL_ENDPOINT]);
}
