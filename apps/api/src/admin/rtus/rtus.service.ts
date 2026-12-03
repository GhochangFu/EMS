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
import { and, asc, eq, inArray, sql } from "drizzle-orm";

import { assets, locations, mqttPayloadFormats, organizations, rtuConnectionConfigs, rtus } from "@bms/db";
import type { BmsDb } from "@bms/db";
import { MQTT_PAYLOAD_FORMAT_UNKNOWN_MESSAGE } from "@bms/shared";
import type { AdminRtuDto, AdminRtuSummaryDto, JwtPayload, SetRtuPayloadFormatBody } from "@bms/shared";

import { AccessControlService } from "../../auth/access-control.service";
import { FLEET_DRIZZLE, TENANT_DRIZZLE } from "../../database/database.tokens";
import { withTenant } from "../../database/tenant-context";
import { assertLocationActive } from "../locations/assert-location-active";
import { MasterDataAuditService } from "../master-data-audit.service";
import { emptyTopicAsNull } from "../rtu-topic";
import { resolveTelemetrySource } from "../telemetry-source";
import { connectionBacnetOf } from "./rtu-connection-bacnet";
import { connectionModbusOf } from "./rtu-connection-modbus";
import { assertStoredPollEndpointServesOneOrganization } from "./rtu-poll-endpoint";
import { connectionPayloadFormatOf, connectionTlsOf } from "./rtu-connection-tls";
import { translateRtuUniqueConflict } from "./rtus-conflict";
import type { CreateRtuBody, UpdateRtuBody } from "./rtus.schema";

/** `F4.138` — the 500 a write answers when the RTU's org and its location's disagree. */
export const RTU_ORG_MISMATCH_MESSAGE =
  "RTU organization does not match its location's organization";

/**
 * `F4.16` / `E7.1b` / ADR 0043 — `rtus` gains `organization_id` + a
 * `tenant_isolation` policy + `FORCE` in migration `0047`.
 *
 * Reads run on `fleetDb`, trusting the `writableLocationIds`/`canManageLocation`
 * scope filter this service already applies (Amendment 2/3) — the same "bypass,
 * then trust an already-computed grant" shape `AccessControlService` uses. Writes
 * run inside `withTenant(tenantDb, organizationId, …)`. On `create` the org is
 * the location's, resolved before the write. On `update`, `deactivate` and
 * `reactivate` it is the RTU's own column, **checked against** the location's
 * org before the write (`resolveAgreedOrg`, `F4.138`). An RTU never relocates
 * (its `location_id` is not updatable), so — unlike `assets` — there is no
 * cross-org move to guard against; what is guarded is drift between the two
 * columns, which is refused rather than repaired. The `deactivate` active-asset
 * count reads `assets` (policied in `0047`) inside that same GUC.
 */
@Injectable()
export class RtusAdminService {
  private readonly logger = new Logger(RtusAdminService.name);

  constructor(
    @Inject(FLEET_DRIZZLE) private readonly fleetDb: BmsDb,
    @Inject(TENANT_DRIZZLE) private readonly tenantDb: BmsDb,
    private readonly accessControl: AccessControlService,
    private readonly audit: MasterDataAuditService,
  ) {}

  /** Lists RTUs scoped to writable locations. */
  async list(
    jwt: JwtPayload,
    locationId?: string,
    activeOnly?: boolean,
  ): Promise<{ items: AdminRtuDto[] }> {
    await this.accessControl.requireMasterDataUser(jwt);
    const writableIds = await this.accessControl.writableLocationIds(jwt);
    const conditions = [];
    if (locationId) {
      if (!(await this.accessControl.canManageLocation(jwt, locationId))) {
        throw new ForbiddenException("Location is outside your access scope");
      }
      conditions.push(eq(rtus.locationId, locationId));
    } else if (writableIds !== null) {
      if (writableIds.length === 0) {
        return { items: [] };
      }
      conditions.push(inArray(rtus.locationId, writableIds));
    }
    if (activeOnly === true) {
      conditions.push(eq(rtus.active, true));
    } else if (activeOnly === false) {
      conditions.push(eq(rtus.active, false));
    }

    const rows = await this.fleetDb
      .select({
        rtu: rtus,
        locationName: locations.name,
        organizationCode: organizations.code,
        // F4.330 (ADR 0115 decision 4): the owning organization's ingest switch.
        organizationIngestEnabled: organizations.ingestEnabled,
        // F1.2 (ADR 0141 decision 10): what an RTU with no interval of its own inherits.
        organizationDefaultPollIntervalMs: organizations.defaultPollIntervalMs,
        connectionProtocol: rtuConnectionConfigs.protocol,
        connectionConfig: rtuConnectionConfigs.config,
        // F4.333 (ADR 0129 decision 2): whether a blob is stored — never the column itself.
        connectionHasCredential: sql<boolean | null>`CASE WHEN ${rtuConnectionConfigs.rtuId} IS NULL THEN NULL ELSE ${rtuConnectionConfigs.credentialsCiphertext} IS NOT NULL END`,
      })
      .from(rtus)
      .innerJoin(locations, eq(rtus.locationId, locations.id))
      .innerJoin(organizations, eq(locations.organizationId, organizations.id))
      // F4.326 / ADR 0114 R4: the TLS choice for the "Plain MQTT" pill. LEFT, so
      // an RTU with no connection row still lists (its `tls` is null).
      .leftJoin(rtuConnectionConfigs, eq(rtuConnectionConfigs.rtuId, rtus.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(rtus.displayName));

    return { items: rows.map((row) => this.mapRow(row)) };
  }

  /** Returns one RTU summary when in scope. */
  async getById(jwt: JwtPayload, id: string): Promise<AdminRtuSummaryDto> {
    await this.accessControl.requireMasterDataUser(jwt);
    const [row] = await this.fleetDb
      .select({
        rtu: rtus,
        locationName: locations.name,
        organizationId: organizations.id,
        organizationCode: organizations.code,
      })
      .from(rtus)
      .innerJoin(locations, eq(rtus.locationId, locations.id))
      .innerJoin(organizations, eq(locations.organizationId, organizations.id))
      .where(eq(rtus.id, id))
      .limit(1);
    if (!row) {
      throw new NotFoundException("RTU not found");
    }
    if (!(await this.accessControl.canManageLocation(jwt, row.rtu.locationId))) {
      throw new ForbiddenException("RTU is outside your access scope");
    }
    return {
      id: row.rtu.id,
      code: row.rtu.code,
      displayName: row.rtu.displayName,
      locationId: row.rtu.locationId,
      locationName: row.locationName,
      organizationId: row.organizationId,
      organizationCode: row.organizationCode,
    };
  }

  /** Creates an RTU under a writable location. */
  async create(jwt: JwtPayload, body: CreateRtuBody): Promise<AdminRtuDto> {
    await this.accessControl.requireMasterDataUser(jwt);
    if (!(await this.accessControl.canManageLocation(jwt, body.locationId))) {
      throw new ForbiddenException("Location is outside your access scope");
    }
    const organizationId = await this.resolveLocationOrg(body.locationId);

    const created = await withTenant(this.tenantDb, organizationId, async (tx) => {
      const [row] = await tx
        .insert(rtus)
        .values({
          locationId: body.locationId,
          code: body.code,
          displayName: body.displayName,
          sourceType: body.sourceType,
          domain: body.domain ?? null,
          externalRtuId: body.externalRtuId ?? null,
          rtuCode: body.rtuCode ?? null,
          mqttTopic: emptyTopicAsNull(body.mqttTopic ?? null),
          stationCode: body.stationCode ?? null,
          stationName: body.stationName ?? null,
          expectedIntervalSeconds: body.expectedIntervalSeconds ?? null,
          // `F4.59` — `update` moves the RTU's assets' `meta.telemetrySource`
          // with this column, and `create` needs no counterpart: `assets.rtu_id`
          // references `rtus.id`, and the id an asset would have to carry is
          // generated by this insert. A new RTU has no assets by construction,
          // whatever this flag says — including the combination `update` gates
          // against, an enabled RTU that declares no ingest source: there are no
          // assets here for that to strand.
          //
          // The asset gains its `rtu_id` later, in one of **three** other
          // services. The count is enumerated from source, not remembered:
          // `\.insert\(assets\)|\.update\(assets\)` for the Drizzle builders and
          // `bms\.assets` filtered to INSERT/UPDATE for raw SQL, over
          // `apps/api/src`. Every other hit either leaves `rtu_id` alone
          // (`asset-templates-migrate.service.ts` sets `template_id`;
          // `deactivate`/`reactivate` set `active`), is a test fixture
          // (`testing/integration-fixtures.ts`), or is a docblock recipe
          // (`calc/calc.module.ts`). The three that write it:
          //
          // - `AssetsAdminService.create`/`update` (`F4.139`) — `assertRtuLocation`
          //   reads the RTU it is attaching to and derives `meta.telemetrySource`
          //   from it with the shared `resolveTelemetrySource`.
          // - `OnboardingCommitService.commit` (`F4.140`) — one resolve per RTU
          //   it has just inserted, looked up per asset.
          // - `AssetTemplateInstantiationService.instantiate` (found by review and
          //   fixed with `F4.139`) — one resolve for the whole batch, applied to
          //   every asset the template deploys onto that RTU.
          //
          // Before those three an asset attached to an RTU that was **both**
          // enabled and declaring an ingest protocol arrived on `catalog` — or,
          // from the template path, with no key at all — and stayed there until
          // someone next edited the RTU, with the simulator and the ingest host
          // both writing it. For a `simulator` or `catalog` RTU, `catalog` is the
          // correct answer and not a hole, which is why this names the declared
          // case rather than "an already-enabled RTU". Either way it is a second
          // file; it is not this one.
          ingestEnabled: body.ingestEnabled ?? false,
          organizationId,
          meta: body.meta ?? null,
          active: true,
        })
        .returning();

      // F2.10 / ADR 0098 ruling 15, Amendment 1 A5 — no RTU on an inactive
      // location. After the insert, in the same transaction, so a duplicate
      // code still answers its own 409 first; the refusal rolls the insert
      // back. The read is FOR SHARE, so a concurrent deactivate waits for this
      // transaction and then counts the new RTU.
      await assertLocationActive(tx, body.locationId);

      // E7.1c (item D): folded into this transaction so the stamped
      // organizationId matches the GUC the strict WITH CHECK now demands.
      await this.audit.write(
        {
          actor: jwt,
          action: "master.rtu.create",
          entityType: "rtu",
          entityId: row.id,
          organizationId,
          payload: body,
        },
        tx,
      );
      return row;
    }).catch((err: unknown) => {
      // `F4.60` / `F4.141` — `bms.rtus` carries four unique constraints
      // (`rtus_rtu_code_idx`, `rtus_external_rtu_idx`, `rtus_mqtt_topic_idx`,
      // `rtus_location_code_unique`), and this insert carries no `onConflict` (a
      // duplicate is refused, never merged). Without this the driver's `23505`
      // reached Nest's default handler and became a 500 for a value the caller
      // chose.
      //
      // `.catch` on the returned promise rather than a `try` around the block,
      // the shape `commit()` in `onboarding-commit.service.ts` uses, for the same
      // reason: wrapping would reindent the whole transaction body and hide a
      // two-line change in a diff nobody can read. Drizzle rolls the transaction
      // back and re-throws the driver's own error object, so `code` and
      // `constraint` survive to here.
      //
      // `translateRtuUniqueConflict` maps all four to a 409 with a constant
      // message, is narrow on both axes, and returns anything else unchanged, so
      // this `throw` re-throws the original object with its stack intact: a
      // foreign-key violation, another table's `23505` and a dropped connection
      // all still answer exactly as they did.
      throw translateRtuUniqueConflict(err);
    });

    return this.fetchRow(created.id);
  }

  /** Updates an RTU in scope. */
  async update(jwt: JwtPayload, id: string, body: UpdateRtuBody): Promise<AdminRtuDto> {
    // fleetDb read (Amendment 2/3): `rtus` gains a policy in 0047; the
    // `canManageLocation` gate below is the isolation control.
    const [existing] = await this.fleetDb
      .select()
      .from(rtus)
      .where(eq(rtus.id, id))
      .limit(1);
    if (!existing) {
      throw new NotFoundException("RTU not found");
    }
    if (!(await this.accessControl.canManageLocation(jwt, existing.locationId))) {
      throw new ForbiddenException("RTU is outside your access scope");
    }

    const organizationId = await this.resolveAgreedOrg(existing);
    const nextIngestEnabled = body.ingestEnabled ?? existing.ingestEnabled;
    await withTenant(this.tenantDb, organizationId, async (tx) => {
      await tx
        .update(rtus)
        .set({
        code: body.code ?? existing.code,
        displayName: body.displayName ?? existing.displayName,
        sourceType: body.sourceType ?? existing.sourceType,
        domain: body.domain !== undefined ? body.domain : existing.domain,
        externalRtuId:
          body.externalRtuId !== undefined ? body.externalRtuId : existing.externalRtuId,
        rtuCode: body.rtuCode !== undefined ? body.rtuCode : existing.rtuCode,
        // Applied to the restated `existing.mqttTopic` too, so a row written
        // with a stored '' (before F4.223 here, or by the onboarding commit
        // before F4.228) is repaired on its next edit. The audit payload keeps
        // the body as sent.
        mqttTopic: emptyTopicAsNull(
          body.mqttTopic !== undefined ? body.mqttTopic : existing.mqttTopic,
        ),
        // F4.339 (security review M1): a topic the operator sets replaces the one a deactivate released,
        // so a later reactivate never overwrites it with the old one.
        ...(body.mqttTopic !== undefined ? { releasedMqttTopic: null } : {}),
        stationCode:
          body.stationCode !== undefined ? body.stationCode : existing.stationCode,
        stationName:
          body.stationName !== undefined ? body.stationName : existing.stationName,
        expectedIntervalSeconds:
          body.expectedIntervalSeconds !== undefined ? body.expectedIntervalSeconds : existing.expectedIntervalSeconds,
        ingestEnabled: nextIngestEnabled,
        // Merged, not replaced. A PATCH carrying `meta` used to swap the whole
        // object, and `bms.rtus.meta` is a shared bag holding keys this caller
        // knows nothing about. One of them is load-bearing: `F1.7` stamps
        // `enabledSetVersion` there, and the seed reads it to decide whether
        // `ingest_enabled` still belongs to the operator. Dropping the key on an
        // unrelated `meta` write therefore handed the column back to the seed,
        // which then reverted the operator's own switch on the next
        // `pnpm db:seed` — the exact defect `F1.7` closed, re-entering through
        // the API that owns the column. Unreachable from the current admin
        // screen, which never sends `meta`; that is a coupling across two
        // packages with nothing enforcing it, not a design.
        meta:
          body.meta !== undefined
            ? { ...(existing.meta ?? {}), ...body.meta }
            : existing.meta,
        organizationId,
      })
        .where(eq(rtus.id, id));

      // `F4.59` — the assets follow the switch, in this transaction.
      //
      // The invariant `packages/db/src/phe-pilot-seed.ts` maintains: an RTU is
      // `mqtt` on both its own columns and its assets' `meta.telemetrySource`,
      // or on neither, because `apps/sim/src/index.js` skips exactly the assets
      // marked `mqtt` (`coalesce(meta->>'telemetrySource','sim') <> 'mqtt'`).
      // Splitting them is silently wrong in both directions: an enabled RTU
      // whose assets still read `catalog` has the simulator and the ingest host
      // writing the same `(time, asset, point_key)`, resolved by whichever
      // upsert lands second; a disabled one whose assets are still `mqtt` has
      // neither writing them, and the points just stop. Until `F4.59` nothing
      // under `apps/api/src` wrote this key at all, so the admin screen's switch
      // produced one or the other every time it was used.
      //
      // **`assets.rtu_id`, not `asset_points.rtu_id`.** That is the edge the
      // seed sets (`assetValues.rtuId`), the one `deactivate` below counts, and
      // the one `tests/f1.7-seed-ownership.integration.test.ts` asserts the
      // invariant over. The ingest host reaches points through
      // `asset_points.rtu_id` instead (`BINDING_QUERY`), so a point wired to
      // this RTU on an asset owned by another one is not moved here — moving it
      // would take that asset's *other* points away from the simulator on the
      // strength of one foreign point, which is the dead-points failure again.
      //
      // **Merged, not replaced**, for the reason recorded above about
      // `rtus.meta`: `bms.assets.meta` is a shared bag too, and one of its other
      // keys is load-bearing — `apps/sim` reads `meta->>'telemetryEnabled'` in
      // the same query, so replacing the object would re-enable simulation on an
      // asset an operator had switched off. (The seed replaces `assets.meta`
      // wholesale; it can, because it writes every key it finds there.)
      //
      // **The write is unconditional, not gated on a change of
      // `ingest_enabled`** (its *value* is conditional — see below), exactly as
      // the `.set()` above restates every column on every PATCH. It makes the
      // invariant a postcondition of `update` rather than a delta rule, so a row
      // already split — by a switch thrown before this fix — is repaired by the
      // next edit of its RTU. The rewrite is a no-op for both readers when the
      // value does not change, including the seeded `simulator` value, which
      // means the same thing as `catalog` to a filter testing `<> 'mqtt'`.
      // **The move onto `mqtt` is conditional; the move back is not.** Handing
      // an asset to the ingest host is only safe if a host will take it.
      // `planEndpoints` resolves an RTU's protocol as
      // `rtu_connection_configs.protocol ?? rtus.source_type` and skips
      // `catalog` as `unsupported-protocol` — so an operator who switches
      // `ingest_enabled` on while the RTU still says `catalog` and has no
      // connection config would, with an unconditional move, take those assets
      // off the simulator and get nothing in return. Simulated became **dead**,
      // which is a worse failure than the double-write this fix exists to close.
      // In doubt, alive beats dead: the assets stay on `catalog` and the
      // simulator keeps them going until the RTU says what it speaks.
      //
      // **The predicate itself now lives in `../telemetry-source.ts`**
      // (`F4.139`), because `AssetsAdminService` and `OnboardingCommitService`
      // attach `assets.rtu_id` too and need the same answer. Its docblock
      // carries the rest of the reasoning this comment used to: why the check
      // is deliberately coarser than the ingest host's own, and why it tests
      // positive membership of `INGEST_PROTOCOLS` rather than `!== 'catalog'`
      // (an earlier draft did, and handed every `simulator` RTU's assets to a
      // host that will never bind them). It reads the connection-config row on
      // this transaction, so an uncommitted config row counts.
      const telemetrySource = await resolveTelemetrySource(tx, {
        id,
        ingestEnabled: nextIngestEnabled,
        sourceType: body.sourceType ?? existing.sourceType,
      });
      // The organization predicate is explicit, and it is defence in depth
      // rather than the control. RLS already confines this write: a probe as
      // `bms_tenant` (F4.59 security review) attached a PHEWB asset to an ESKOM
      // RTU and ran this UPDATE under ESKOM's GUC — `UPDATE 1`, the foreign row
      // untouched and still `catalog`. So the danger is not a cross-tenant
      // write; it is that such a row is skipped **silently** while the endpoint
      // answers 200, leaving exactly the split invariant this row exists to
      // close. `assets.service.ts:230-241` refuses the same shape one file away
      // for the same reason. No rowcount assertion: an RTU with no assets
      // legitimately updates zero rows.
      const updatedAssets = await tx
        .update(assets)
        .set({
          meta: sql`coalesce(meta, '{}'::jsonb) || jsonb_build_object('telemetrySource', ${telemetrySource}::text)`,
        })
        .where(and(eq(assets.rtuId, id), eq(assets.organizationId, organizationId)))
        .returning({ id: assets.id });

      await this.audit.write(
        {
          actor: jwt,
          action: "master.rtu.update",
          entityType: "rtu",
          entityId: id,
          organizationId,
          // The asset side effect is recorded, because the PATCH body alone
          // does not say that this request moved which process owns N assets'
          // samples. The COUNT and the resolved value only — never asset ids
          // (ADR 0021, AGENTS.md §9.6).
          payload: {
            ...body,
            telemetrySource,
            assetsMoved: updatedAssets.length,
          },
        },
        tx,
      );
    }).catch((err: unknown) => {
      // `F4.60` / `F4.141` — the same translation `create` applies, for the same
      // four constraints and in the same `.catch` shape: each maps to a 409, and
      // a foreign-key violation or a dropped connection passes through by
      // identity. Justified in full there. `rtus_location_code_unique` is
      // reachable here too — `location_id` is fixed, but `code` is not.
      //
      // The `.set()` above restates `rtu_code` on every PATCH, including when
      // the body does not mention it. That is **not** a self-collision: Postgres
      // recognises the old tuple as the row's own prior version, so an update
      // that writes a row's existing `rtu_code` back is not a duplicate.
      // `rtus.unique-conflict.integration.spec.ts` fences that, because a
      // pre-check written here instead — `SELECT … WHERE rtu_code = $1` without
      // excluding this row — would refuse every edit of an ingest-bound RTU.
      throw translateRtuUniqueConflict(err);
    });
    return this.fetchRow(id);
  }

  /** Deactivates an RTU when no active assets remain. */
  async deactivate(jwt: JwtPayload, id: string): Promise<AdminRtuDto> {
    // fleetDb read (Amendment 2/3): `rtus` gains a policy in 0047; the
    // `canManageLocation` gate below is the isolation control.
    const [existing] = await this.fleetDb
      .select()
      .from(rtus)
      .where(eq(rtus.id, id))
      .limit(1);
    if (!existing) {
      throw new NotFoundException("RTU not found");
    }
    if (!(await this.accessControl.canManageLocation(jwt, existing.locationId))) {
      throw new ForbiddenException("RTU is outside your access scope");
    }

    const organizationId = await this.resolveAgreedOrg(existing);
    await withTenant(this.tenantDb, organizationId, async (tx) => {
      // The RTU's assets share its org, so the active-asset guard reads `assets`
      // (policied in 0047) inside the same tenant GUC.
      const [activeAsset] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(assets)
        .where(and(eq(assets.rtuId, id), eq(assets.active, true)))
        .limit(1);
      if ((activeAsset?.count ?? 0) > 0) {
        throw new ConflictException("Cannot deactivate RTU with active assets");
      }
      // F4.339 (ADR 0117 decision 8): the topic is released, so another RTU can take it, and kept in
      // `released_mqtt_topic` for reactivate. Both from the row's own old values (one SET, race-safe);
      // the audited boolean reads the row locked in this transaction (security review L1).
      const [locked] = await tx.select({ mqttTopic: rtus.mqttTopic }).from(rtus).where(eq(rtus.id, id)).for("update");
      await tx
        .update(rtus)
        .set({ active: false, mqttTopic: null, releasedMqttTopic: sql`coalesce(${rtus.mqttTopic}, ${rtus.releasedMqttTopic})` })
        .where(eq(rtus.id, id));
      await this.audit.write(
        {
          actor: jwt,
          action: "master.rtu.deactivate",
          entityType: "rtu",
          entityId: id,
          organizationId,
          // Booleans only: the topic itself is not audited.
          payload: { topicReleased: (locked?.mqttTopic ?? null) !== null },
        },
        tx,
      );
    });
    return this.fetchRow(id);
  }

  /** Reactivates an RTU. */
  async reactivate(jwt: JwtPayload, id: string): Promise<AdminRtuDto> {
    // fleetDb read (Amendment 2/3): `rtus` gains a policy in 0047; the
    // `canManageLocation` gate below is the isolation control.
    const [existing] = await this.fleetDb
      .select()
      .from(rtus)
      .where(eq(rtus.id, id))
      .limit(1);
    if (!existing) {
      throw new NotFoundException("RTU not found");
    }
    if (!(await this.accessControl.canManageLocation(jwt, existing.locationId))) {
      throw new ForbiddenException("RTU is outside your access scope");
    }

    const organizationId = await this.resolveAgreedOrg(existing);
    await withTenant(this.tenantDb, organizationId, async (tx) => {
      // F2.10 / ADR 0098 ruling 15 — an RTU is not restored onto an inactive location.
      await assertLocationActive(tx, existing.locationId);
      // F1.2 PR 11 security review L1 (ADR 0141 Amendment 2 (a), ADR 0143 decision 11): a cloud-served
      // Modbus or BACnet RTU comes back only onto an endpoint no other organization's active RTU
      // holds, checked under the bind's lock.
      const rtu = { id, organizationId, edgeGatewayId: existing.edgeGatewayId };
      await assertStoredPollEndpointServesOneOrganization(tx, this.fleetDb, rtu);
      const released = existing.releasedMqttTopic;
      // F4.339 (ADR 0117 decision 8): the released topic comes back only while no RTU holds it. The
      // index is global, so the holder may be another tenant's: read on the fleet pool, as a count, and
      // never named in the response.
      // Security review M1: only into an empty slot — an RTU that has a topic again keeps it.
      const free = released !== null && existing.mqttTopic === null && !(await this.topicHeld(released));
      await tx
        .update(rtus)
        .set(free ? { active: true, mqttTopic: released, releasedMqttTopic: null } : { active: true })
        .where(eq(rtus.id, id))
        .catch((err: unknown) => {
          // A topic taken between the check and the write is the index's 409, as an update's is.
          throw translateRtuUniqueConflict(err);
        });
      await this.audit.write(
        {
          actor: jwt,
          action: "master.rtu.reactivate",
          entityType: "rtu",
          entityId: id,
          organizationId,
          payload: { topicRestored: free },
        },
        tx,
      );
    });
    return this.fetchRow(id);
  }

  /**
   * `F4.334` / ADR 0116 decision 4 (plan R9, ruling Q9) — sets or clears the
   * payload format an MQTT RTU's connection config names. The same gate as
   * `update` (`canManageLocation`); 404 without a connection row; 400 for a
   * non-MQTT row; 409 for a code not in the catalog. `null` removes the key,
   * which is the built-in envelope. The ingest host picks it up at its next
   * reload (`payload-format-changed`).
   */
  async setPayloadFormat(jwt: JwtPayload, id: string, body: SetRtuPayloadFormatBody): Promise<AdminRtuDto> {
    const [existing] = await this.fleetDb.select().from(rtus).where(eq(rtus.id, id)).limit(1);
    if (!existing) {
      throw new NotFoundException("RTU not found");
    }
    if (!(await this.accessControl.canManageLocation(jwt, existing.locationId))) {
      throw new ForbiddenException("RTU is outside your access scope");
    }
    const organizationId = await this.resolveAgreedOrg(existing);

    const [connection] = await this.fleetDb
      .select({ protocol: rtuConnectionConfigs.protocol, config: rtuConnectionConfigs.config })
      .from(rtuConnectionConfigs)
      .where(eq(rtuConnectionConfigs.rtuId, id))
      .limit(1);
    if (!connection) {
      throw new NotFoundException("RTU has no connection config");
    }
    if (connection.protocol !== "mqtt") {
      throw new BadRequestException("payload format applies to MQTT RTUs only");
    }
    const code = body.payloadFormat;
    if (code !== null) {
      const [known] = await this.fleetDb
        .select({ code: mqttPayloadFormats.code })
        .from(mqttPayloadFormats)
        .where(eq(mqttPayloadFormats.code, code))
        .limit(1);
      if (!known) {
        throw new ConflictException(MQTT_PAYLOAD_FORMAT_UNKNOWN_MESSAGE);
      }
    }
    const from = connectionPayloadFormatOf(connection.protocol, connection.config);

    await withTenant(this.tenantDb, organizationId, async (tx) => {
      const written = await tx
        .update(rtuConnectionConfigs)
        .set({
          // One key only: the rest of the config (host, port, tls, device) is
          // left as stored, so this route cannot widen what a row connects to.
          config:
            code === null
              ? sql`${rtuConnectionConfigs.config} - 'payloadFormat'`
              : sql`jsonb_set(${rtuConnectionConfigs.config}, '{payloadFormat}', to_jsonb(${code}::text))`,
          updatedAt: new Date(),
        })
        .where(eq(rtuConnectionConfigs.rtuId, id))
        .returning({ rtuId: rtuConnectionConfigs.rtuId });
      // Security review L2: no audit row for a write that hit nothing (a row
      // deleted since the read, or one the tenant policy hides).
      if (written.length === 0) {
        throw new NotFoundException("RTU has no connection config");
      }
      await this.audit.write(
        {
          actor: jwt,
          action: "master.rtu.payload_format.update",
          entityType: "rtu",
          entityId: id,
          organizationId,
          payload: { from, to: code },
        },
        tx,
      );
    });
    return this.fetchRow(id);
  }

  /**
   * Resolves a location's organization on `fleetDb` before a write opens its
   * tenant context. `locations` carries a policy (`0040`); the caller has
   * already passed `canManageLocation` for this location, which is the
   * isolation control.
   */
  private async resolveLocationOrg(locationId: string): Promise<string> {
    const [row] = await this.fleetDb
      .select({ organizationId: locations.organizationId })
      .from(locations)
      .where(eq(locations.id, locationId))
      .limit(1);
    if (!row) {
      throw new NotFoundException("Location not found");
    }
    return row.organizationId;
  }

  /**
   * `F4.138` — the org a write on an existing RTU runs under, refused when the
   * RTU's own column disagrees with its location's org.
   *
   * `canManageLocation` derives the grant from the **location**, while
   * `withTenant` sets the GUC from the RTU's column. If the two ever drift, an
   * admin of the location's org would pass the gate and write under another
   * org's GUC — and `update` would re-stamp the drifted column. Drift is not
   * repaired here: a write under the location's org would match 0 rows under
   * the `0047` policy (`USING organization_id = GUC`) and answer 200.
   *
   * 500, deliberately, as in `parse-stored-contract.ts` (ADR 0060 ruling 2): the
   * caller did nothing wrong and no API path can correct the stored row, so no
   * 4xx is true. Nest's base filter does not log an `HttpException`, and the
   * pino-http request line records only the status and URL, hence this log
   * line; it names the RTU only (§9.6) — both org ids are one query away.
   *
   * Called after `canManageLocation`, so a caller without the grant keeps its
   * 403 and `resolveLocationOrg`'s precondition holds (`F1.2`'s `RtusModbusService` calls it after
   * the same gate). It replaces
   * `existing.organizationId ?? resolveLocationOrg(...)`, whose fallback never
   * ran: `rtus.organization_id` is `NOT NULL`.
   */
  async resolveAgreedOrg(
    existing: Pick<typeof rtus.$inferSelect, "id" | "locationId" | "organizationId">,
  ): Promise<string> {
    const locationOrgId = await this.resolveLocationOrg(existing.locationId);
    if (locationOrgId !== existing.organizationId) {
      this.logger.error(
        `RTU ${existing.id}: organization_id does not match its location's; write refused`,
      );
      throw new InternalServerErrorException(RTU_ORG_MISMATCH_MESSAGE);
    }
    return existing.organizationId;
  }

  /**
   * The full admin row for one RTU, no scope check: the caller has already
   * passed its own gate (`F4.333`'s `RtusCredentialsService` answers with it).
   */
  async fetchRow(id: string): Promise<AdminRtuDto> {
    const [row] = await this.fleetDb
      .select({
        rtu: rtus,
        locationName: locations.name,
        organizationCode: organizations.code,
        // F4.330 (ADR 0115 decision 4): the owning organization's ingest switch.
        organizationIngestEnabled: organizations.ingestEnabled,
        // F1.2 (ADR 0141 decision 10): what an RTU with no interval of its own inherits.
        organizationDefaultPollIntervalMs: organizations.defaultPollIntervalMs,
        connectionProtocol: rtuConnectionConfigs.protocol,
        connectionConfig: rtuConnectionConfigs.config,
        // F4.333 (ADR 0129 decision 2): whether a blob is stored — never the column itself.
        connectionHasCredential: sql<boolean | null>`CASE WHEN ${rtuConnectionConfigs.rtuId} IS NULL THEN NULL ELSE ${rtuConnectionConfigs.credentialsCiphertext} IS NOT NULL END`,
      })
      .from(rtus)
      .innerJoin(locations, eq(rtus.locationId, locations.id))
      .innerJoin(organizations, eq(locations.organizationId, organizations.id))
      .leftJoin(rtuConnectionConfigs, eq(rtuConnectionConfigs.rtuId, rtus.id))
      .where(eq(rtus.id, id))
      .limit(1);
    if (!row) {
      throw new NotFoundException("RTU not found");
    }
    return this.mapRow(row);
  }

  /** F4.339: whether any RTU, of any organization, holds `topic` (the global `rtus_mqtt_topic_idx`). A boolean, never a row. */
  private async topicHeld(topic: string): Promise<boolean> {
    const [hit] = await this.fleetDb.select({ id: rtus.id }).from(rtus).where(eq(rtus.mqttTopic, topic)).limit(1);
    return hit !== undefined;
  }

  private mapRow(row: {
    rtu: typeof rtus.$inferSelect;
    locationName: string;
    organizationCode: string;
    organizationIngestEnabled: boolean;
    organizationDefaultPollIntervalMs: number | null;
    connectionProtocol: string | null;
    connectionConfig: unknown;
    connectionHasCredential: boolean | null;
  }): AdminRtuDto {
    const rtu = row.rtu;
    return {
      id: rtu.id,
      locationId: rtu.locationId,
      locationName: row.locationName,
      organizationCode: row.organizationCode,
      code: rtu.code,
      displayName: rtu.displayName,
      sourceType: rtu.sourceType as AdminRtuDto["sourceType"],
      domain: rtu.domain,
      externalRtuId: rtu.externalRtuId,
      rtuCode: rtu.rtuCode,
      mqttTopic: rtu.mqttTopic,
      releasedMqttTopic: rtu.releasedMqttTopic,
      expectedIntervalSeconds: rtu.expectedIntervalSeconds,
      stationCode: rtu.stationCode,
      stationName: rtu.stationName,
      ingestEnabled: rtu.ingestEnabled,
      organizationIngestEnabled: row.organizationIngestEnabled,
      active: rtu.active,
      meta: (rtu.meta as Record<string, unknown> | null) ?? null,
      createdAt: rtu.createdAt.toISOString(),
      tls: connectionTlsOf(row.connectionProtocol, row.connectionConfig),
      payloadFormat: connectionPayloadFormatOf(row.connectionProtocol, row.connectionConfig),
      credentialsSet: row.connectionHasCredential,
      modbus: connectionModbusOf(row.connectionProtocol, row.connectionConfig),
      bacnet: connectionBacnetOf(row.connectionProtocol, row.connectionConfig),
      organizationDefaultPollIntervalMs: row.organizationDefaultPollIntervalMs,
    };
  }
}
