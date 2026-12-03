import { ConflictException } from "@nestjs/common";
import { and, eq, isNull, ne, sql } from "drizzle-orm";

import { rtuConnectionConfigs, rtus } from "@bms/db";
import type { BmsDb } from "@bms/db";
import { BACNET_DEFAULT_PORT, canonicalBacnetHost, canonicalModbusHost } from "@bms/shared";

import type { BmsTx } from "../../database/tenant-context";

/** ADR 0141 Amendment 2 (a) — the 409 for an endpoint another organization's cloud-served RTU uses. Names neither organization. */
export const RTU_MODBUS_ENDPOINT_OTHER_ORGANIZATION_MESSAGE =
  "This Modbus endpoint (host and port) is already used by an RTU of another organization; one endpoint serves one organization";

/** ADR 0143 decision 11 — the same rule for a BACnet/IP endpoint. Names neither organization. */
export const RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE =
  "This BACnet endpoint (host and port) is already used by an RTU of another organization; one endpoint serves one organization";

/** The Modbus TCP port when a stored row names none (ADR 0141 decision 5). */
export const MODBUS_DEFAULT_PORT = 502;

/**
 * One host-paced protocol's endpoint rules: the connection-row protocol it reads, the port a row
 * with none means, the canonical host spelling, and its 409 sentence.
 */
export type PollEndpointKind = {
  readonly protocol: "modbus_tcp" | "bacnet";
  readonly defaultPort: number;
  readonly canonicalHost: (host: string) => string;
  readonly otherOrganizationMessage: string;
};

export const MODBUS_POLL_ENDPOINT: PollEndpointKind = {
  protocol: "modbus_tcp",
  defaultPort: MODBUS_DEFAULT_PORT,
  canonicalHost: canonicalModbusHost,
  otherOrganizationMessage: RTU_MODBUS_ENDPOINT_OTHER_ORGANIZATION_MESSAGE,
};

export const BACNET_POLL_ENDPOINT: PollEndpointKind = {
  protocol: "bacnet",
  defaultPort: BACNET_DEFAULT_PORT,
  canonicalHost: canonicalBacnetHost,
  otherOrganizationMessage: RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE,
};

/** Every protocol whose endpoints serve one organization (ADR 0141 Amendment 2 (a), ADR 0143 decision 11). */
const POLL_ENDPOINT_KINDS: readonly PollEndpointKind[] = [MODBUS_POLL_ENDPOINT, BACNET_POLL_ENDPOINT];

/** One endpoint: a host in its protocol's canonical spelling and a port. */
export type PollEndpoint = { readonly host: string; readonly port: number };

/**
 * `F1.2` (ADR 0141 Amendment 2 (a), PR 7 review L1), parameterised by protocol in `F1.3` (plan
 * T9.2) — takes each endpoint's transaction advisory lock, held to commit, so two writes of one
 * endpoint serialise and the check below sees the other's committed row. Duplicates are taken
 * once and the keys in one sorted order, so two commits naming the same endpoints cannot
 * deadlock. The key is `<protocol>:<host>:<port>`: the Modbus key is F1.2's byte for byte.
 */
export async function lockPollEndpoints(tx: BmsTx, kind: PollEndpointKind, endpoints: readonly PollEndpoint[]): Promise<void> {
  const keys = [...new Set(endpoints.map((endpoint) => `${kind.protocol}:${endpoint.host}:${endpoint.port}`))].sort();
  for (const key of keys) {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`);
  }
}

/** The key one endpoint is compared by: canonical host and port. */
function endpointKey(endpoint: PollEndpoint): string {
  return `${endpoint.host}:${endpoint.port}`;
}

/**
 * The endpoints (`host:port`, host canonical) that **active, cloud-served** RTUs of other
 * organizations hold a row of `kind.protocol` on (a cloud-host rule: an edge-served or inactive
 * RTU is not polled by the cloud host). Read once, on `bms_fleet`, because the tenant policy would
 * hide exactly the rows it looks for. Each stored host is compared in its canonical spelling, so a
 * row written before hosts were canonical still counts; a row with no `port` is the protocol's
 * default. Called under the endpoints' advisory locks, on another connection, so it sees a racing
 * write's committed row. `rtuId` is the RTU being written, left out of the read; `null` for RTUs
 * not yet inserted (the onboarding commit). Never returned to a caller: it answers membership only.
 */
async function endpointsOfOtherOrganizations(
  fleetDb: BmsDb,
  kind: PollEndpointKind,
  rtuId: string | null,
  organizationId: string,
): Promise<Set<string>> {
  const rows = await fleetDb
    .select({ host: sql<unknown>`${rtuConnectionConfigs.config}->'host'`, port: sql<unknown>`${rtuConnectionConfigs.config}->'port'` })
    .from(rtuConnectionConfigs)
    .innerJoin(rtus, eq(rtus.id, rtuConnectionConfigs.rtuId))
    .where(
      and(
        eq(rtuConnectionConfigs.protocol, kind.protocol),
        ne(rtus.organizationId, organizationId),
        ...(rtuId === null ? [] : [ne(rtuConnectionConfigs.rtuId, rtuId)]),
        eq(rtus.active, true),
        isNull(rtus.edgeGatewayId),
      ),
    );
  const held = new Set<string>();
  for (const row of rows) {
    if (typeof row.host === "string") {
      held.add(endpointKey({ host: kind.canonicalHost(row.host), port: typeof row.port === "number" ? row.port : kind.defaultPort }));
    }
  }
  return held;
}

/**
 * The 409 of ADR 0141 Amendment 2 (a) and ADR 0143 decision 11 for cloud-served RTUs: refuses when
 * another organization's active cloud-served RTU uses any of `endpoints`. One read for all of
 * them. The caller holds the endpoints' locks (`lockPollEndpoints`).
 */
export async function assertPollEndpointsServeOneOrganization(
  fleetDb: BmsDb,
  kind: PollEndpointKind,
  rtuId: string | null,
  organizationId: string,
  endpoints: readonly PollEndpoint[],
): Promise<void> {
  if (endpoints.length === 0) {
    return;
  }
  const held = await endpointsOfOtherOrganizations(fleetDb, kind, rtuId, organizationId);
  if (endpoints.some((endpoint) => held.has(endpointKey(endpoint)))) {
    throw new ConflictException(kind.otherOrganizationMessage);
  }
}

/**
 * `F1.2` PR 11 security review L1, for every host-paced protocol since `F1.3` — an RTU coming back
 * to life on the cloud host: when its stored connection row is one of `kinds` and no edge gateway
 * serves it, its endpoint is locked and checked as a bind's would be, on the caller's transaction,
 * so reactivation cannot put a second organization on one endpoint. A row whose `host` is not a
 * string names no endpoint.
 */
export async function assertStoredPollEndpointServesOneOrganization(
  tx: BmsTx,
  fleetDb: BmsDb,
  rtu: { readonly id: string; readonly organizationId: string; readonly edgeGatewayId: string | null },
  kinds: readonly PollEndpointKind[] = POLL_ENDPOINT_KINDS,
): Promise<void> {
  if (rtu.edgeGatewayId !== null) {
    return;
  }
  const [row] = await tx
    .select({ protocol: rtuConnectionConfigs.protocol, config: rtuConnectionConfigs.config })
    .from(rtuConnectionConfigs)
    .where(eq(rtuConnectionConfigs.rtuId, rtu.id))
    .limit(1);
  const config = (row?.config ?? {}) as Record<string, unknown>;
  const kind = kinds.find((candidate) => candidate.protocol === row?.protocol);
  if (kind === undefined || typeof config.host !== "string") {
    return;
  }
  const endpoint = {
    host: kind.canonicalHost(config.host),
    port: typeof config.port === "number" ? config.port : kind.defaultPort,
  };
  await lockPollEndpoints(tx, kind, [endpoint]);
  await assertPollEndpointsServeOneOrganization(fleetDb, kind, rtu.id, rtu.organizationId, [endpoint]);
}
