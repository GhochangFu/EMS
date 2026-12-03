import { BadRequestException, InternalServerErrorException, type Logger } from "@nestjs/common";
import { and, eq } from "drizzle-orm";

import { deviceProfiles } from "@bms/db";
import type { BmsDb } from "@bms/db";
import {
  BACNET_DEFAULT_PORT,
  BACNET_DRAFT_PROFILE_NEEDS_DEVICE_INSTANCE_MESSAGE,
  bacnetDraftConfigSchema,
  type BacnetDraftConfig,
  type OnboardingDraft,
} from "@bms/shared";

import type { BmsTx } from "../../database/tenant-context";
import { buildBacnetConnectionConfig } from "../rtus/rtu-bacnet-config";
import { StoredProfileRegistersInvalidError } from "../rtus/rtu-modbus-config";
import {
  assertPollEndpointsServeOneOrganization,
  BACNET_POLL_ENDPOINT,
  lockPollEndpoints,
  type PollEndpoint,
} from "../rtus/rtu-poll-endpoint";
import { RTU_BACNET_PROFILE_NOT_FOUND_MESSAGE } from "../rtus/rtus-bacnet.service";
import { configIssueMessage } from "./onboarding-config-issues";

/**
 * `F1.3` plan T11.2 (ADR 0143 decisions 11 and 15) — what the onboarding commit does for a
 * `bacnet` RTU of the draft, on `onboarding-commit-modbus.ts`'s pattern. Reached through the
 * dispatcher (`onboarding-commit-poll.ts`), so `onboarding-commit.service.ts` changes names only.
 *
 * - **One point-copy path.** A draft that names a device profile (`config.profileId`) is bound at
 *   commit with PR 9's `buildBacnetConnectionConfig`, the RTUs page bind's helper: the stored row
 *   holds the profile's points, `profile: { code, version }` and the device instance, built fresh.
 * - **The profile is the organization's, and BACnet's.** Read on the commit's tenant transaction
 *   with the organization and `protocol = 'bacnet'` in the predicate, so another organization's
 *   profile, or a Modbus one, is "not found" by the bind's own sentence.
 * - **Canonical host.** Every BACnet config is stored as `bacnetDraftConfigSchema` parsed it, with
 *   or without a profile — never `rtuDraft.config` as written (the PR 9 security finding).
 * - **One endpoint, one organization** (decision 11): every BACnet RTU of the draft is
 *   cloud-served (onboarding names no edge gateway), so each endpoint is locked
 *   (`bacnet:<host>:<port>`) and checked against other organizations' BACnet rows by
 *   `rtu-poll-endpoint.ts`, the bind's own code — with or without a profile.
 * - **Raw points, no profile.** A draft may list `device.points` itself (the draft schema allows
 *   it, as the Modbus one allows `device.registers`). Such an RTU is stored parsed, with no
 *   profile reference, and committed with ingest off (`committedIngestEnabled`).
 */

/** A BACnet RTU of the draft: its index, its parsed config and the endpoint it reads. */
export type DraftBacnetRtu = {
  readonly index: number;
  readonly code: string;
  readonly config: BacnetDraftConfig;
  readonly endpoint: PollEndpoint;
};

/** What the commit stores for one BACnet RTU: the connection row's config and the profile bound, if any. */
export type BacnetCommitConnection = {
  readonly config: Record<string, unknown>;
  readonly profile: { readonly code: string; readonly version: number } | null;
  readonly pointCount: number;
};

/**
 * The draft's BACnet RTUs, each config parsed by `bacnetDraftConfigSchema` (the host canonical).
 * The validator refused a draft whose BACnet config does not parse before the commit got here, so
 * a parse failure is the same 400 with the issues at their paths (fixed text, §9.6).
 */
export function draftBacnetRtus(draft: OnboardingDraft): DraftBacnetRtu[] {
  const found: DraftBacnetRtu[] = [];
  (draft.rtus ?? []).forEach((rtu, index) => {
    if (rtu.protocol !== "bacnet") {
      return;
    }
    const parsed = bacnetDraftConfigSchema.safeParse(rtu.config ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Draft is not ready to commit",
        errors: parsed.error.issues.map((issue) => ({
          path: [`rtus.${index}.config`, ...issue.path].join("."),
          message: configIssueMessage(issue),
        })),
      });
    }
    const config = parsed.data;
    found.push({ index, code: rtu.code, config, endpoint: { host: config.host, port: config.port ?? BACNET_DEFAULT_PORT } });
  });
  return found;
}

/**
 * Locks every endpoint of the draft's BACnet RTUs (sorted, once each) and refuses one another
 * organization's active cloud-served BACnet RTU uses — decision 11's 409, before any insert. Two
 * RTUs of this draft on one endpoint are one organization's and pass.
 */
export async function assertDraftBacnetEndpoints(
  tx: BmsTx,
  fleetDb: BmsDb,
  organizationId: string,
  bacnetRtus: readonly DraftBacnetRtu[],
): Promise<void> {
  if (bacnetRtus.length === 0) {
    return;
  }
  const endpoints = bacnetRtus.map((rtu) => rtu.endpoint);
  await lockPollEndpoints(tx, BACNET_POLL_ENDPOINT, endpoints);
  await assertPollEndpointsServeOneOrganization(fleetDb, BACNET_POLL_ENDPOINT, null, organizationId, endpoints);
}

/**
 * The connection row's config for one BACnet RTU of the draft. With `profileId`, the profile is
 * read on the tenant transaction (organization and protocol in the predicate) and its points
 * copied by `buildBacnetConnectionConfig`; an unknown, foreign or Modbus id is the validation 400
 * at `config.profileId` with the bind's "not found" sentence. Without one, the parsed draft config.
 */
export async function bacnetCommitConnection(
  tx: BmsTx,
  organizationId: string,
  rtu: DraftBacnetRtu,
  logger: Pick<Logger, "error">,
): Promise<BacnetCommitConnection> {
  const { profileId, ...connection } = rtu.config;
  if (profileId === undefined) {
    return { config: connection, profile: null, pointCount: connection.device?.points?.length ?? 0 };
  }
  const [profile] = await tx
    .select({ id: deviceProfiles.id, code: deviceProfiles.code, version: deviceProfiles.version, registers: deviceProfiles.registers })
    .from(deviceProfiles)
    .where(
      and(
        eq(deviceProfiles.id, profileId),
        eq(deviceProfiles.organizationId, organizationId),
        eq(deviceProfiles.protocol, "bacnet"),
      ),
    )
    .limit(1);
  if (!profile) {
    throw new BadRequestException({
      message: "Draft is not ready to commit",
      errors: [{ path: `rtus.${rtu.index}.config.profileId`, message: RTU_BACNET_PROFILE_NOT_FOUND_MESSAGE }],
    });
  }
  // The schema already refuses a profile without a device instance; this keeps the type honest.
  if (connection.device === undefined) {
    throw new BadRequestException({
      message: "Draft is not ready to commit",
      errors: [{ path: `rtus.${rtu.index}.config.device.deviceInstance`, message: BACNET_DRAFT_PROFILE_NEEDS_DEVICE_INSTANCE_MESSAGE }],
    });
  }
  let config: Record<string, unknown>;
  try {
    config = buildBacnetConnectionConfig(
      {
        host: connection.host,
        port: connection.port,
        timeoutMs: connection.timeoutMs,
        retries: connection.retries,
        covLifetimeSeconds: connection.covLifetimeSeconds,
        covMaxSubscriptions: connection.device.covMaxSubscriptions,
        pollIntervalMs: connection.pollIntervalMs ?? null,
        deviceInstance: connection.device.deviceInstance,
      },
      profile,
    );
  } catch (err) {
    if (err instanceof StoredProfileRegistersInvalidError) {
      // Every profile write validates its points, so this is stored-data drift (§9.6: ids only).
      logger.error(`device profile ${profile.id}: stored points do not parse; onboarding commit refused`);
      throw new InternalServerErrorException("The device profile's stored points are invalid");
    }
    throw err;
  }
  const device = config.device as { points: unknown[] };
  return { config, profile: { code: profile.code, version: profile.version }, pointCount: device.points.length };
}
