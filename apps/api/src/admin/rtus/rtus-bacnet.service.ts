import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";

import { assets, deviceProfiles, rtuConnectionConfigs, rtus } from "@bms/db";
import type { BmsDb } from "@bms/db";
import { BACNET_DEFAULT_PORT, INGEST_PROTOCOLS, setRtuBacnetBodySchema } from "@bms/shared";
import type { AdminRtuDto, JwtPayload, SetRtuBacnetBody } from "@bms/shared";

import { AccessControlService } from "../../auth/access-control.service";
import { FLEET_DRIZZLE, TENANT_DRIZZLE } from "../../database/database.tokens";
import { withTenant } from "../../database/tenant-context";
import { translateConstraintErrors } from "../../database/translate-constraint-errors";
import { MasterDataAuditService } from "../master-data-audit.service";
import { resolveTelemetrySource } from "../telemetry-source";
import { buildBacnetConnectionConfig } from "./rtu-bacnet-config";
import { connectionBacnetOf } from "./rtu-connection-bacnet";
import { StoredProfileRegistersInvalidError } from "./rtu-modbus-config";
import {
  assertPollEndpointsServeOneOrganization,
  BACNET_POLL_ENDPOINT,
  lockPollEndpoints,
  RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE,
} from "./rtu-poll-endpoint";
import { RtusAdminService } from "./rtus.service";

/** The audit action of a BACnet bind (ADR 0143 decision 15, plan C19). */
export const RTU_BACNET_UPDATE_ACTION = "master.rtu.bacnet.update";
/** One 404 for an unknown profile, another organization's and a Modbus one: it names none of them. */
export const RTU_BACNET_PROFILE_NOT_FOUND_MESSAGE = "Device profile not found";
/** The 409 for an RTU whose connection row is another protocol: a bind never re-protocols a row. */
export const RTU_BACNET_OTHER_PROTOCOL_MESSAGE =
  "This RTU's connection is another protocol; BACnet settings apply to an RTU with no connection or a BACnet one";
/**
 * The 409 for an RTU with no connection row whose own `source_type` is another ingest protocol: the
 * ingest host reads it as that protocol (`protocol ?? source_type`), so a bind would silently turn
 * it into a BACnet RTU (the Modbus bind's review H1).
 */
export const RTU_BACNET_INGEST_SOURCE_MESSAGE =
  "This RTU is ingested as another protocol (its source type); change its source type before binding it to a BACnet profile";
/** ADR 0143 decision 11 — declared in `rtu-poll-endpoint.ts`. */
export { RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE };
/** The 409 when two first binds of one RTU race and the unique `rtu_id` refuses the second. */
export const RTU_BACNET_RACED_MESSAGE = "Another change to this RTU's connection landed first; reload and try again";

/**
 * `F1.3` (ADR 0143 decisions 5, 6, 11 and 15, Amendment 1 (b); plan T9.3, builder call C19) —
 * `PUT /admin/rtus/:id/bacnet`: binds an RTU to one of its organization's BACnet device profiles and
 * sets its BACnet/IP connection. The shape of `RtusModbusService`, rule for rule:
 *
 * - **Gate:** `canManageLocation`, 404 before 403.
 * - **Upsert:** an RTU with no connection row gets one with `protocol = 'bacnet'`; a BACnet row is
 *   rewritten whole (`buildBacnetConnectionConfig`); any other protocol is 409, as is an RTU with
 *   no row whose source type is another ingest protocol.
 * - **The points are copied** from the profile row, read under `withTenant` and filtered on
 *   `protocol = 'bacnet'`, so a profile of another organization, or a Modbus one, is 404. A later
 *   profile version never reaches a bound RTU.
 * - **One endpoint, one organization** (decision 11): the BACnet endpoint lock (`bacnet:<host>:<port>`)
 *   and the cross-organization check on `bms_fleet`, for a cloud-served RTU only.
 * - **Assets:** the `F4.59` postcondition runs on the same transaction.
 * - **Audit:** `master.rtu.bacnet.update` with the profile reference and the point count, never the
 *   list.
 *
 * Not checked here: Amendment 2 (b)'s shared `timeoutMs`, `retries` and `covLifetimeSeconds` across
 * RTUs on one endpoint. The ingest host skips a differing RTU by name; the edge export lists it.
 */
@Injectable()
export class RtusBacnetService {
  private readonly logger = new Logger(RtusBacnetService.name);

  constructor(
    @Inject(FLEET_DRIZZLE) private readonly fleetDb: BmsDb,
    @Inject(TENANT_DRIZZLE) private readonly tenantDb: BmsDb,
    private readonly accessControl: AccessControlService,
    private readonly audit: MasterDataAuditService,
    private readonly rtusService: RtusAdminService,
  ) {}

  async bind(jwt: JwtPayload, id: string, input: unknown): Promise<AdminRtuDto> {
    const parsed = setRtuBacnetBodySchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const body: SetRtuBacnetBody = parsed.data;

    // 404 before 403, as the other RTU routes answer.
    const [existing] = await this.fleetDb.select().from(rtus).where(eq(rtus.id, id)).limit(1);
    if (!existing) {
      throw new NotFoundException("RTU not found");
    }
    await this.accessControl.requireMasterDataUser(jwt);
    if (!(await this.accessControl.canManageLocation(jwt, existing.locationId))) {
      throw new ForbiddenException("RTU is outside your access scope");
    }
    const organizationId = await this.rtusService.resolveAgreedOrg(existing);
    // The body schema already stored the host in its one canonical spelling.
    const port = body.port ?? BACNET_DEFAULT_PORT;

    await translateConstraintErrors(
      () =>
        withTenant(this.tenantDb, organizationId, async (tx) => {
          // The row the rest of the write reads, share-locked, so a concurrent edit cannot change
          // its source type, ingest switch or edge gateway between the checks and the write.
          const [rtu] = await tx.select().from(rtus).where(eq(rtus.id, id)).limit(1).for("share");
          if (!rtu) {
            throw new NotFoundException("RTU not found");
          }
          const [profile] = await tx
            .select({ id: deviceProfiles.id, code: deviceProfiles.code, version: deviceProfiles.version, registers: deviceProfiles.registers })
            .from(deviceProfiles)
            .where(
              and(
                eq(deviceProfiles.id, body.profileId),
                eq(deviceProfiles.organizationId, organizationId),
                eq(deviceProfiles.protocol, "bacnet"),
              ),
            )
            .limit(1);
          if (!profile) {
            throw new NotFoundException(RTU_BACNET_PROFILE_NOT_FOUND_MESSAGE);
          }
          // Locked, so two concurrent binds audit a true `from`.
          const [current] = await tx
            .select({ protocol: rtuConnectionConfigs.protocol, config: rtuConnectionConfigs.config })
            .from(rtuConnectionConfigs)
            .where(eq(rtuConnectionConfigs.rtuId, id))
            .limit(1)
            .for("update");
          if (current && current.protocol !== "bacnet") {
            throw new ConflictException(RTU_BACNET_OTHER_PROTOCOL_MESSAGE);
          }
          if (
            !current &&
            rtu.sourceType !== "bacnet" &&
            (INGEST_PROTOCOLS as readonly string[]).includes(rtu.sourceType)
          ) {
            throw new ConflictException(RTU_BACNET_INGEST_SOURCE_MESSAGE);
          }

          // Two binds of one endpoint serialise here, held to commit, so the check below sees the
          // other's committed row. A cloud-host rule: an edge-served RTU is never blocked.
          const endpoint = { host: body.host, port };
          await lockPollEndpoints(tx, BACNET_POLL_ENDPOINT, [endpoint]);
          if (rtu.edgeGatewayId === null) {
            await assertPollEndpointsServeOneOrganization(this.fleetDb, BACNET_POLL_ENDPOINT, id, organizationId, [endpoint]);
          }

          let config: Record<string, unknown>;
          try {
            config = buildBacnetConnectionConfig(body, profile);
          } catch (err) {
            if (err instanceof StoredProfileRegistersInvalidError) {
              // Every profile write validates its points, so this is stored-data drift (§9.6: ids only).
              this.logger.error(`device profile ${profile.id}: stored points do not parse; bind of RTU ${id} refused`);
              throw new InternalServerErrorException("The device profile's stored points are invalid");
            }
            throw err;
          }

          if (current) {
            await tx
              .update(rtuConnectionConfigs)
              .set({ config, updatedAt: new Date() })
              .where(and(eq(rtuConnectionConfigs.rtuId, id), eq(rtuConnectionConfigs.protocol, "bacnet")));
          } else {
            await tx.insert(rtuConnectionConfigs).values({ organizationId, rtuId: id, protocol: "bacnet", config });
          }

          // The F4.59 postcondition: an ingest-enabled RTU's assets go to the ingest host.
          const telemetrySource = await resolveTelemetrySource(tx, {
            id,
            ingestEnabled: rtu.ingestEnabled,
            sourceType: rtu.sourceType,
          });
          const moved = await tx
            .update(assets)
            .set({
              meta: sql`coalesce(meta, '{}'::jsonb) || jsonb_build_object('telemetrySource', ${telemetrySource}::text)`,
            })
            .where(and(eq(assets.rtuId, id), eq(assets.organizationId, organizationId)))
            .returning({ id: assets.id });

          const summary = connectionBacnetOf("bacnet", config);
          await this.audit.write(
            {
              actor: jwt,
              action: RTU_BACNET_UPDATE_ACTION,
              entityType: "rtu",
              entityId: id,
              organizationId,
              // The profile reference and the count; never the point list (plan C19).
              payload: {
                created: current === undefined,
                fromProfile: current ? connectionBacnetOf("bacnet", current.config)?.profile ?? null : null,
                profile: { code: profile.code, version: profile.version },
                pointCount: summary?.pointCount ?? 0,
                host: body.host,
                port,
                deviceInstance: body.deviceInstance,
                pollIntervalMs: body.pollIntervalMs,
                telemetrySource,
                assetsMoved: moved.length,
              },
            },
            tx,
          );
        }),
      // Two first binds of one RTU: `rtu_connection_configs.rtu_id` is unique, the second loses.
      { onUnique: () => new ConflictException(RTU_BACNET_RACED_MESSAGE) },
    );
    return this.rtusService.fetchRow(id);
  }
}
