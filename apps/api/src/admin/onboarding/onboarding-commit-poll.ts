import type { Logger } from "@nestjs/common";

import type { BmsDb } from "@bms/db";
import type { OnboardingDraft } from "@bms/shared";

import type { BmsTx } from "../../database/tenant-context";
import { assertDraftBacnetEndpoints, bacnetCommitConnection, draftBacnetRtus, type DraftBacnetRtu } from "./onboarding-commit-bacnet";
import { assertDraftModbusEndpoints, draftModbusRtus, modbusCommitConnection, type DraftModbusRtu } from "./onboarding-commit-modbus";

/**
 * `F1.3` plan T11.2 (ADR 0143 decisions 11 and 15) — the onboarding commit's one dispatcher for
 * the host-paced protocols that take a device profile (Modbus TCP, BACnet/IP). The service asks
 * this module, never a protocol's, so a `bacnet` RTU cannot skip the gates a `modbus_tcp` one
 * passes (the PR 9 security finding: a BACnet draft config was stored as written, with no endpoint
 * lock and no cross-organization check). Each protocol's work stays in its own file
 * (`onboarding-commit-modbus.ts`, `onboarding-commit-bacnet.ts`).
 */

/** One poll-protocol RTU of the draft, tagged with its protocol. */
export type DraftPollRtu =
  | ({ readonly protocol: "modbus_tcp" } & DraftModbusRtu)
  | ({ readonly protocol: "bacnet" } & DraftBacnetRtu);

/** What the commit stores for one poll-protocol RTU: the row's config, the profile bound (if any) and its entry count. */
export type PollCommitConnection = {
  readonly protocol: DraftPollRtu["protocol"];
  readonly config: Record<string, unknown>;
  readonly profile: { readonly code: string; readonly version: number } | null;
  /** Registers (Modbus) or points (BACnet) stored. */
  readonly count: number;
};

/** One bound profile as the commit's audit row names it: by code and version, never an entry. */
export type BoundProfileAudit = {
  readonly protocol: DraftPollRtu["protocol"];
  readonly rtuCode: string;
  readonly profile: { readonly code: string; readonly version: number };
  readonly count: number;
  readonly ingestEnabled: boolean;
};

/**
 * Every Modbus TCP and BACnet/IP RTU of the draft by draft index, each config parsed by its own
 * draft schema (the host canonical). A config that does not parse is the validation 400.
 */
export function draftPollRtus(draft: OnboardingDraft): Map<number, DraftPollRtu> {
  const entries: [number, DraftPollRtu][] = [
    ...draftModbusRtus(draft).map((rtu): [number, DraftPollRtu] => [rtu.index, { protocol: "modbus_tcp", ...rtu }]),
    ...draftBacnetRtus(draft).map((rtu): [number, DraftPollRtu] => [rtu.index, { protocol: "bacnet", ...rtu }]),
  ];
  return new Map(entries.sort(([a], [b]) => a - b));
}

/**
 * Locks and checks every endpoint of the draft's poll-protocol RTUs, each protocol by its own
 * key and its own rows, before any insert. Modbus first, then BACnet, each sorted, so two commits
 * take the locks in one order.
 */
export async function assertDraftPollEndpoints(
  tx: BmsTx,
  fleetDb: BmsDb,
  organizationId: string,
  pollRtus: readonly DraftPollRtu[],
): Promise<void> {
  const modbus: DraftModbusRtu[] = [];
  const bacnet: DraftBacnetRtu[] = [];
  for (const rtu of pollRtus) {
    if (rtu.protocol === "modbus_tcp") {
      modbus.push(rtu);
    } else {
      bacnet.push(rtu);
    }
  }
  await assertDraftModbusEndpoints(tx, fleetDb, organizationId, modbus);
  await assertDraftBacnetEndpoints(tx, fleetDb, organizationId, bacnet);
}

/** The connection row's config for one poll-protocol RTU of the draft, by its protocol's copy path. */
export async function pollCommitConnection(
  tx: BmsTx,
  organizationId: string,
  rtu: DraftPollRtu,
  logger: Pick<Logger, "error">,
): Promise<PollCommitConnection> {
  if (rtu.protocol === "modbus_tcp") {
    const modbus = await modbusCommitConnection(tx, organizationId, rtu, logger);
    return { protocol: "modbus_tcp", config: modbus.config, profile: modbus.profile, count: modbus.registerCount };
  }
  const bacnet = await bacnetCommitConnection(tx, organizationId, rtu, logger);
  return { protocol: "bacnet", config: bacnet.config, profile: bacnet.profile, count: bacnet.pointCount };
}

/**
 * The `rtus.ingest_enabled` the commit writes. MQTT keeps the draft's switch (as before); a Modbus
 * TCP (ADR 0141 decision 23) or BACnet/IP (ADR 0143 decision 15) RTU keeps it only when a profile
 * is bound; every other RTU is committed off.
 */
export function committedIngestEnabled(protocol: string, ingestEnabled: boolean | undefined, profileBound: boolean): boolean {
  if (protocol === "mqtt" || ((protocol === "modbus_tcp" || protocol === "bacnet") && profileBound)) {
    return ingestEnabled ?? false;
  }
  return false;
}

/**
 * The audit payload's profile references: `modbusProfiles` (F1.2's shape, unchanged) and
 * `bacnetProfiles`, each present only when the draft bound one. Never a register or a point.
 */
export function boundProfilesAuditPayload(bound: readonly BoundProfileAudit[]): {
  modbusProfiles?: { rtuCode: string; profile: { code: string; version: number }; registerCount: number; ingestEnabled: boolean }[];
  bacnetProfiles?: { rtuCode: string; profile: { code: string; version: number }; pointCount: number; ingestEnabled: boolean }[];
} {
  const modbusProfiles = bound
    .filter((entry) => entry.protocol === "modbus_tcp")
    .map(({ rtuCode, profile, count, ingestEnabled }) => ({ rtuCode, profile, registerCount: count, ingestEnabled }));
  const bacnetProfiles = bound
    .filter((entry) => entry.protocol === "bacnet")
    .map(({ rtuCode, profile, count, ingestEnabled }) => ({ rtuCode, profile, pointCount: count, ingestEnabled }));
  return {
    ...(modbusProfiles.length > 0 ? { modbusProfiles } : {}),
    ...(bacnetProfiles.length > 0 ? { bacnetProfiles } : {}),
  };
}
