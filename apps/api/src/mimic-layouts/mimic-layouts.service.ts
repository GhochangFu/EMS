import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { and, asc, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  assetRoles,
  dashboardWidgets,
  mimicLayoutNodePoints,
  mimicLayoutNodes,
  mimicLayoutPipes,
  mimicLibrarySettings,
  mimicLayouts,
  mimicOrgSymbolLibraries,
  mimicOrgSymbols,
  mimicSymbolLibraries,
  mimicSymbols,
  pointKeys,
} from "@bms/db";
import type { BmsDb } from "@bms/db";
import type {
  CreateMimicLayoutBody,
  JwtPayload,
  MimicLayoutDeletedResponse,
  MimicLayoutDto,
  MimicLayoutNodeDto,
  MimicLayoutPipeDto,
  MimicLayoutsListResponse,
  MimicPanelTone,
  MimicOrgSymbolDto,
  MimicSymbol,
  MimicSymbolLibrarySelection,
  MimicLayoutNodeKind,
  PutMimicLayoutBody,
} from "@bms/shared";
import {
  MIMIC_LAYOUT_FLAGS_MESSAGE,
  MIMIC_LAYOUT_STALE_MESSAGE,
  isOrgLibraryKey,
  isOrgSymbolKey,
  libraryOfSymbol,
} from "@bms/shared";
import { mimicClassicPointKeys } from "@bms/shared";

import { MasterDataAuditService } from "../admin/master-data-audit.service";
import { AccessControlService } from "../auth/access-control.service";
import { FLEET_DRIZZLE, TENANT_DRIZZLE } from "../database/database.tokens";
import { withTenant } from "../database/tenant-context";
import type { BmsTx } from "../database/tenant-context";
import { classicOf } from "./mimic-classic-stored";
import { KNOWN_LIBRARY_CODES, splitLibraryCodes } from "./mimic-library-codes";
import { orgSymbolsOf } from "./mimic-org-symbols";

/** `DELETE` while a dashboard widget still names the layout (ADR 0081 decision 3). */
export const MIMIC_LAYOUT_IN_USE_MESSAGE = (n: number): string =>
  `${n} dashboard widget(s) still use this layout`;

type LayoutRow = typeof mimicLayouts.$inferSelect;
type Executor = BmsDb | BmsTx;

/** `F3.87` PR 2 / owner ruling Q5 — the stored layout a replace card was built from, in the DTO shape `get` serves. */
export type MimicLayoutBaseline = {
  readonly version: number;
  readonly nodes: readonly MimicLayoutNodeDto[];
  readonly pipes: readonly MimicLayoutPipeDto[];
};

/** An unknown or retired role code: the class of error only, never the code. */
export const UNKNOWN_ROLE_MESSAGE = "Unknown asset role code";

/** A library code with no active `bms.mimic_symbol_libraries` row (`F3.32e`, plan D7). */
const UNKNOWN_LIBRARY_MESSAGE = "Unknown symbol library";

/**
 * A unit symbol with no `bms.mimic_symbols` row, or an inactive one (`F3.32f`, ADR 0086
 * decision 5): the class of error only, never the key.
 */
const UNKNOWN_SYMBOL_MESSAGE = "Unknown mimic symbol";

/**
 * `F4.307` (plan C7) — a listed code with no **active** `bms.point_keys` row. Unknown and retired
 * answer the same sentence, and neither is echoed.
 */
export const UNKNOWN_POINT_KEY_MESSAGE = "Unknown point key";

/** `F4.427` — a replace that names no `classic` over a stored drawing the contract refuses. */
export const CLASSIC_UNREADABLE_MESSAGE =
  "This layout's stored classic drawing cannot be read, so this save cannot check the units it reads. Send `classic` as null to remove it.";

/** `F4.427` — a replace that names no `classic` but drops a unit the stored drawing reads. */
export const CLASSIC_UNIT_REMOVED_MESSAGE =
  "This layout has a classic drawing that reads a unit this save removes. Change the drawing in the layout editor first.";

/** The roles that may draw, besides `admin` (ADR 0081 decision 3). */
const AUTHOR_ROLES = new Set(["admin", "organization_admin"]);

/**
 * The mimic layout library — `F3.32c`, ADR 0081 decisions 1–3, plan U2.
 *
 * **Reads run on `fleetDb`, writes on `tenantDb` inside `withTenant`** — the
 * `DashboardTemplatesService` split. The three tables are `FORCE ROW LEVEL
 * SECURITY` (migration `0088`), so a `tenantDb` read with no GUC sees nothing;
 * `bms_fleet` holds `BYPASSRLS`, so every fleet read below is scoped in its
 * own `where` by `readableOrganizationIds`, and that is the read isolation
 * control. The policy protects the writes.
 *
 * **Any authenticated role reads** (owner ruling OQ4): a dashboard author picks
 * a layout from the library. A layout outside the caller's organizations
 * answers 404, never 403, so an id reveals nothing.
 *
 * **Only `admin` and `organization_admin` write**, and only in an organization
 * they manage. `canManageOrganization` alone would admit a `location_admin`
 * (its writable organizations derive from its locations), which is the
 * `F3.36` finding `DashboardTemplatesService.assertCanAuthor` records — so the
 * role is checked first.
 *
 * **The audit row is written inside the mutation's transaction**, after the
 * mutation proved it wrote, so a refused write leaves no history.
 *
 * **A save refuses a retired role, library or symbol, except one the stored layout
 * already carries** (`F3.32f`, ADR 0086 decision 5, the mapping-sheet retired-code rule):
 * the foreign keys admit an inactive row, so the service checks `active` before any write,
 * and a re-save of an unchanged layout never fails on a code retired after it was drawn.
 */
@Injectable()
export class MimicLayoutsService {
  private readonly logger = new Logger(MimicLayoutsService.name);

  constructor(
    @Inject(FLEET_DRIZZLE) private readonly fleetDb: BmsDb,
    @Inject(TENANT_DRIZZLE) private readonly tenantDb: BmsDb,
    private readonly accessControl: AccessControlService,
    private readonly audit: MasterDataAuditService,
  ) {}

  /** The caller's organizations' layouts, by name. */
  async list(jwt: JwtPayload): Promise<MimicLayoutsListResponse> {
    const orgIds = await this.accessControl.readableOrganizationIds(jwt);
    // `null` is the unrestricted sentinel; an empty array sees nothing.
    if (orgIds !== null && orgIds.length === 0) {
      return { items: [] };
    }
    // `F4.427`: every column but the drawing, which a list row does not answer.
    const { classic: _classic, ...listed } = getTableColumns(mimicLayouts);
    const rows = await this.fleetDb
      .select(listed)
      .from(mimicLayouts)
      .where(orgIds === null ? undefined : inArray(mimicLayouts.organizationId, orgIds))
      .orderBy(asc(mimicLayouts.name), asc(mimicLayouts.slug), asc(mimicLayouts.id));
    // A second, grouped read rather than a correlated subquery: on a one-table
    // select Drizzle renders columns unqualified, so `layout_id = id` inside a
    // subquery would compare the node table's own columns.
    const counts =
      rows.length === 0
        ? []
        : await this.fleetDb
            .select({ layoutId: mimicLayoutNodes.layoutId, n: sql<number>`count(*)::int` })
            .from(mimicLayoutNodes)
            .where(
              and(
                inArray(
                  mimicLayoutNodes.layoutId,
                  rows.map((row) => row.id),
                ),
                eq(mimicLayoutNodes.kind, "unit"),
              ),
            )
            .groupBy(mimicLayoutNodes.layoutId);
    const unitsByLayout = new Map(counts.map((row) => [row.layoutId, Number(row.n)]));
    const orgLibraries = await this.orgLibraryKeysOf(this.fleetDb, [...new Set(rows.map((row) => row.organizationId))]);
    return {
      items: rows.map((layout) => ({
        id: layout.id,
        organizationId: layout.organizationId,
        name: layout.name,
        slug: layout.slug,
        canvasW: layout.canvasW,
        canvasH: layout.canvasH,
        version: layout.version,
        unitCount: unitsByLayout.get(layout.id) ?? 0,
        symbolLibraries: this.readLibraries(layout, orgLibraries.get(layout.organizationId)),
        updatedAt: layout.updatedAt.toISOString(),
      })),
    };
  }

  async get(jwt: JwtPayload, id: string): Promise<MimicLayoutDto> {
    const layout = await this.fetchReadable(jwt, id);
    return this.toDto(this.fleetDb, layout);
  }

  async create(jwt: JwtPayload, body: CreateMimicLayoutBody): Promise<MimicLayoutDto> {
    const author = await this.assertCanAuthor(jwt, body.organizationId);
    await this.assertLibrariesLive(body.symbolLibraries, new Set(), body.organizationId);
    await this.assertRolesLive(body.nodes, new Set());
    await this.assertSymbolsLive(body.nodes, new Set(), body.organizationId);
    await this.assertPointKeysLive(body.nodes, new Set());
    return withTenant(this.tenantDb, body.organizationId, async (tx) => {
      const [layout] = await tx
        .insert(mimicLayouts)
        .values({
          organizationId: body.organizationId,
          name: body.name,
          slug: body.slug,
          canvasW: body.canvasW,
          canvasH: body.canvasH,
          symbolLibraries: body.symbolLibraries,
          classic: body.classic ?? null,
          createdBy: author,
        })
        .returning();
      if (!layout) {
        throw new ConflictException("The layout could not be created");
      }
      await this.writeGraph(tx, layout, body);
      await this.writeAudit(tx, jwt, layout, "create", body);
      return this.toDto(tx, layout);
    }).catch((err: unknown) => {
      throw MimicLayoutsService.translateWriteError(err, body.slug);
    });
  }

  /**
   * Replaces the whole layout (ADR 0081 decision 2): the version-checked
   * `UPDATE` first, so a stale save changes nothing, then every node is deleted
   * (the pipes cascade) and the body's set is written.
   */
  async replace(jwt: JwtPayload, id: string, body: PutMimicLayoutBody): Promise<MimicLayoutDto> {
    const existing = await this.fetchReadable(jwt, id);
    await this.assertCanAuthor(jwt, existing.organizationId);
    await this.assertReplaceLive(existing, body);
    return withTenant(this.tenantDb, existing.organizationId, async (tx) => {
      const [layout] = await tx
        .update(mimicLayouts)
        .set({
          name: body.name,
          slug: body.slug,
          canvasW: body.canvasW,
          canvasH: body.canvasH,
          symbolLibraries: body.symbolLibraries,
          // `F4.427`: absent keeps the stored drawing (Drizzle skips `undefined`), `null` clears it.
          classic: body.classic,
          version: sql`${mimicLayouts.version} + 1`,
          updatedAt: new Date(),
        })
        .where(and(eq(mimicLayouts.id, id), eq(mimicLayouts.version, body.version)))
        .returning();
      if (!layout) {
        throw new ConflictException(MIMIC_LAYOUT_STALE_MESSAGE);
      }
      await tx.delete(mimicLayoutNodes).where(eq(mimicLayoutNodes.layoutId, id));
      await this.writeGraph(tx, layout, body);
      await this.writeAudit(tx, jwt, layout, "replace", body);
      return this.toDto(tx, layout);
    }).catch((err: unknown) => {
      throw MimicLayoutsService.translateWriteError(err, body.slug);
    });
  }

  /**
   * A replace's live checks: a code the stored drawing already carries stays valid after it is
   * retired, so a re-save of an unchanged layout never fails on it (the mapping-sheet
   * retired-code rule).
   */
  private async assertReplaceLive(
    existing: LayoutRow,
    body: Pick<PutMimicLayoutBody, "symbolLibraries" | "nodes" | "classic">,
  ): Promise<void> {
    await this.assertLibrariesLive(body.symbolLibraries, new Set(existing.symbolLibraries), existing.organizationId);
    const stored = await this.fleetDb
      .selectDistinct({
        roleCode: mimicLayoutNodes.roleCode,
        symbol: mimicLayoutNodes.symbol,
        orgSymbolKey: mimicLayoutNodes.orgSymbolKey,
      })
      .from(mimicLayoutNodes)
      .where(eq(mimicLayoutNodes.layoutId, existing.id));
    const keptRoles = new Set(stored.flatMap((row) => (row.roleCode === null ? [] : [row.roleCode])));
    // `F3.32f` slice 3: an organization unit stores its key in `org_symbol_key`, with `symbol` null.
    const keptSymbols = new Set(stored.flatMap((row) => [row.symbol, row.orgSymbolKey].filter((key): key is string => key !== null)));
    await this.assertRolesLive(body.nodes, keptRoles);
    await this.assertSymbolsLive(body.nodes, keptSymbols, existing.organizationId);
    // `F4.307`: a code this layout already lists, on any of its units, stays valid once retired.
    const listed = await this.fleetDb
      .selectDistinct({ pointKey: mimicLayoutNodePoints.pointKey })
      .from(mimicLayoutNodePoints)
      .innerJoin(mimicLayoutNodes, eq(mimicLayoutNodes.id, mimicLayoutNodePoints.nodeId))
      .where(
        and(
          eq(mimicLayoutNodes.layoutId, existing.id),
          eq(mimicLayoutNodePoints.organizationId, existing.organizationId),
        ),
      );
    await this.assertPointKeysLive(body.nodes, new Set(listed.map((row) => row.pointKey)));
    // `F4.427`: a body with no `classic` keeps the stored drawing, so it must keep the units it reads.
    const kept = body.classic === undefined ? classicOf(existing.classic, existing.id, (message) => this.logger.warn(message)) : undefined;
    if (body.classic === undefined && existing.classic != null && kept === undefined) {
      throw new BadRequestException(CLASSIC_UNREADABLE_MESSAGE);
    }
    const units = new Set(body.nodes.flatMap((node) => (node.kind === "unit" ? [node.key] : [])));
    if (kept !== undefined && [...mimicClassicPointKeys(kept).keys()].some((unit) => !units.has(unit))) {
      throw new BadRequestException(CLASSIC_UNIT_REMOVED_MESSAGE);
    }
  }

  /**
   * `F3.87` PR 2 (ADR 0099 Amendment 3 A2, owner ruling Q5) — the checks a
   * create or a replace runs before its write, run read-only so the copilot
   * stores only a card that can apply. No write, no transaction: the route
   * runs every check again on Confirm (decision 4.5).
   *
   * A replace also compares the body's `version` with the stored one (a stale
   * card is refused here, with the route's own 409 sentence) and returns the
   * stored layout's nodes and pipes as the card's baseline — the version the
   * card was built from, which its node diff reads.
   */
  async validateProposal(
    jwt: JwtPayload,
    input: { kind: "create"; body: CreateMimicLayoutBody } | { kind: "replace"; id: string; body: PutMimicLayoutBody },
  ): Promise<{ baseline: MimicLayoutBaseline | null }> {
    if (input.kind === "create") {
      await this.assertCanAuthor(jwt, input.body.organizationId);
      await this.assertLibrariesLive(input.body.symbolLibraries, new Set(), input.body.organizationId);
      await this.assertRolesLive(input.body.nodes, new Set());
      await this.assertSymbolsLive(input.body.nodes, new Set(), input.body.organizationId);
      await this.assertPointKeysLive(input.body.nodes, new Set());
      return { baseline: null };
    }
    const existing = await this.fetchReadable(jwt, input.id);
    await this.assertCanAuthor(jwt, existing.organizationId);
    if (existing.version !== input.body.version) {
      throw new ConflictException(MIMIC_LAYOUT_STALE_MESSAGE);
    }
    await this.assertReplaceLive(existing, input.body);
    const stored = await this.toDto(this.fleetDb, existing);
    return { baseline: { version: stored.version, nodes: stored.nodes, pipes: stored.pipes } };
  }

  /**
   * Deletes a layout no dashboard widget names (ADR 0081 decision 3).
   *
   * **The row lock comes before the count.** `FOR UPDATE` conflicts with the
   * `FOR KEY SHARE` a widget save takes on every layout it names
   * (`assertMimicLayoutsInOrganization`), so a save in flight finishes first,
   * and the count below then sees its committed widget. Counting first would
   * read zero while that save is still open, and delete a layout it names.
   */
  async remove(jwt: JwtPayload, id: string): Promise<MimicLayoutDeletedResponse> {
    const existing = await this.fetchReadable(jwt, id);
    await this.assertCanAuthor(jwt, existing.organizationId);
    return withTenant(this.tenantDb, existing.organizationId, async (tx) => {
      const [locked] = await tx
        .select({ id: mimicLayouts.id })
        .from(mimicLayouts)
        .where(eq(mimicLayouts.id, id))
        .for("update");
      if (!locked) {
        throw new NotFoundException("Mimic layout not found");
      }
      const [{ n } = { n: 0 }] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(dashboardWidgets)
        .where(
          and(
            eq(dashboardWidgets.widgetType, "mimic"),
            sql`${dashboardWidgets.config}->>'source' = 'layout'`,
            // The database's own id, lowercase, against the stored text lowercased: a path id
            // in uppercase is the same uuid, and a text compare with it would count zero. No
            // `::uuid` cast, so a malformed stored value cannot fail the delete.
            sql`lower(${dashboardWidgets.config}->>'layoutId') = ${locked.id}`,
          ),
        );
      if (Number(n) > 0) {
        throw new ConflictException(MIMIC_LAYOUT_IN_USE_MESSAGE(Number(n)));
      }
      const [deleted] = await tx
        .delete(mimicLayouts)
        .where(eq(mimicLayouts.id, id))
        .returning({ id: mimicLayouts.id });
      if (!deleted) {
        throw new NotFoundException("Mimic layout not found");
      }
      await this.audit.write(
        {
          actor: jwt,
          organizationId: existing.organizationId,
          action: "master.mimic_layout.delete",
          entityType: "mimic_layout",
          entityId: id,
        },
        tx,
      );
      return { id, deleted: true as const };
    });
  }

  /**
   * The authoring gate: a master-data user, of role `admin` or
   * `organization_admin`, managing `organizationId`. Returns the caller's
   * `bms.users` id for `created_by`.
   */
  async assertCanAuthor(jwt: JwtPayload, organizationId: string): Promise<string> {
    const user = await this.accessControl.requireMasterDataUser(jwt);
    if (!AUTHOR_ROLES.has(user.role)) {
      throw new ForbiddenException("Only an organization admin can draw a plant mimic layout");
    }
    if (!(await this.accessControl.canManageOrganization(jwt, organizationId))) {
      throw new ForbiddenException("Organization is outside your access scope");
    }
    return user.id;
  }

  /**
   * Every role code the body's nodes name is an **active** `bms.asset_roles`
   * row, except the codes in `kept`. The foreign key admits a retired role
   * (`active = false`), so it cannot be the check. An unknown code and a
   * retired one answer the same 400, and neither is echoed.
   */
  private async assertRolesLive(
    nodes: Pick<CreateMimicLayoutBody, "nodes">["nodes"],
    kept: ReadonlySet<string>,
  ): Promise<void> {
    const codes = nodes.flatMap((node) => (node.roleCode == null || kept.has(node.roleCode) ? [] : [node.roleCode]));
    if ((await this.missingRoleCodes(codes)).length > 0) {
      throw new BadRequestException(UNKNOWN_ROLE_MESSAGE);
    }
  }

  /**
   * `F3.87` PR 2 / owner ruling Q4 (2026-10-15) — the codes of `codes` that
   * are not an **active** `bms.asset_roles` row, unique and sorted. The
   * copilot asks before it proposes a layout, so a missing role is offered as
   * `assetRole.create` first; `assertRolesLive` refuses a save on the same
   * read. `bms_fleet` may read the vocabulary.
   */
  async missingRoleCodes(codes: readonly string[]): Promise<string[]> {
    const unique = [...new Set(codes)];
    if (unique.length === 0) return [];
    const live = await this.fleetDb
      .select({ code: assetRoles.code })
      .from(assetRoles)
      .where(and(inArray(assetRoles.code, unique), eq(assetRoles.active, true)));
    const found = new Set(live.map((row) => row.code));
    return unique.filter((code) => !found.has(code)).sort();
  }

  /**
   * `F4.307` (plan C7, the ADR 0086 decision 5 pattern) — every code a unit lists is an **active**
   * `bms.point_keys` row, except the codes in `kept` (those the stored layout already lists).
   * The foreign key admits a retired key, so it cannot be the check. Run before any write;
   * `bms_fleet` may read the global vocabulary.
   */
  private async assertPointKeysLive(
    nodes: Pick<CreateMimicLayoutBody, "nodes">["nodes"],
    kept: ReadonlySet<string>,
  ): Promise<void> {
    const codes = [...new Set(nodes.flatMap((node) => node.pointKeys ?? []))].filter((code) => !kept.has(code));
    if (codes.length === 0) return;
    const live = await this.fleetDb
      .select({ code: pointKeys.code })
      .from(pointKeys)
      .where(and(inArray(pointKeys.code, codes), eq(pointKeys.active, true)));
    const found = new Set(live.map((row) => row.code));
    if (codes.some((code) => !found.has(code))) {
      throw new BadRequestException(UNKNOWN_POINT_KEY_MESSAGE);
    }
  }

  /**
   * Every library the body chose is an **active** `bms.mimic_symbol_libraries` row (`F3.32e`,
   * plan D7), checked before any write. The Zod enum admits every code the contract names, so a
   * retired library reaches here. `bms_fleet` may read the lookup table. The codes are made
   * unique first, because a body that skipped the schema may repeat one.
   *
   * A code in `kept` — one the stored layout already chose — is exempt (`F3.32f`, ADR 0086
   * decision 5), so an unchanged layout re-saves after its library is retired or disabled.
   */
  private async assertLibrariesLive(
    symbolLibraries: readonly string[],
    kept: ReadonlySet<string>,
    organizationId: string,
  ): Promise<void> {
    const codes = [...new Set(symbolLibraries)].filter((code) => !kept.has(code));
    if (codes.length === 0) return;
    const live = await this.liveLibraryCodes(codes, organizationId);
    if (live.size !== codes.length) {
      throw new BadRequestException(UNKNOWN_LIBRARY_MESSAGE);
    }
  }

  /**
   * The codes of `codes` a new unit may draw from in `organizationId` (`F3.32f` slice 3, ADR 0086
   * decisions 4 and 5, plan D6): a global code whose `bms.mimic_symbol_libraries` row is active
   * **and** that the organization did not switch off (`bms.mimic_library_settings.enabled =
   * false`; no row means enabled), or `org.<code>` naming an **active** library **of that
   * organization**. The fleet pool bypasses row security, so the `organization_id` predicate on
   * both organization tables is the isolation: without it, another organization's `org.plant`
   * would count as live.
   */
  private async liveLibraryCodes(codes: readonly string[], organizationId: string): Promise<Set<string>> {
    const global = codes.filter((code) => !isOrgLibraryKey(code));
    const org = codes.filter((code) => isOrgLibraryKey(code)).map((code) => code.slice("org.".length));
    const live = new Set<string>();
    if (global.length > 0) {
      const rows = await this.fleetDb
        .select({ code: mimicSymbolLibraries.code })
        .from(mimicSymbolLibraries)
        .leftJoin(
          mimicLibrarySettings,
          and(
            eq(mimicLibrarySettings.libraryCode, mimicSymbolLibraries.code),
            eq(mimicLibrarySettings.organizationId, organizationId),
          ),
        )
        .where(
          and(
            inArray(mimicSymbolLibraries.code, global),
            eq(mimicSymbolLibraries.active, true),
            sql`coalesce(${mimicLibrarySettings.enabled}, true)`,
          ),
        );
      for (const row of rows) live.add(row.code);
    }
    if (org.length > 0) {
      const rows = await this.fleetDb
        .select({ code: mimicOrgSymbolLibraries.code })
        .from(mimicOrgSymbolLibraries)
        .where(
          and(
            eq(mimicOrgSymbolLibraries.organizationId, organizationId),
            inArray(mimicOrgSymbolLibraries.code, org),
            eq(mimicOrgSymbolLibraries.active, true),
          ),
        );
      for (const row of rows) live.add(`org.${row.code}`);
    }
    return live;
  }

  /**
   * Every unit symbol the body draws is an **active** `bms.mimic_symbols` row, except the keys in
   * `kept` — the symbols the stored layout already draws (`F3.32f`, ADR 0086 decision 5). The
   * foreign key admits a retired symbol, so it cannot be the check. An unknown key and a retired
   * one answer the same 400 as the foreign key's, and neither is echoed.
   *
   * A symbol not in `kept` must also come from a live library: retiring a library flips only
   * its row, so its symbols stay active, and the layout's stored-library exemption would
   * otherwise carry a newly placed unit (ADR 0086 decision 5). This goes through
   * `liveLibraryCodes`, so slice 3's per-organization switch binds new units too.
   *
   * `F3.32f` slice 3: an `org.<code>:<name>` key must be an **active** `bms.mimic_org_symbols`
   * row **of the layout's organization** — the `organization_id` predicate is the isolation on
   * the fleet pool, ahead of the composite foreign key that would refuse it at the insert.
   */
  private async assertSymbolsLive(
    nodes: Pick<CreateMimicLayoutBody, "nodes">["nodes"],
    kept: ReadonlySet<string>,
    organizationId: string,
  ): Promise<void> {
    const codes = [
      ...new Set(nodes.flatMap((node) => (node.symbol == null || kept.has(node.symbol) ? [] : [node.symbol]))),
    ];
    if (codes.length === 0) return;
    const staticKeys = codes.filter((code) => !isOrgSymbolKey(code));
    const orgKeys = codes.filter((code) => isOrgSymbolKey(code));
    const live =
      staticKeys.length === 0
        ? []
        : await this.fleetDb
            .select({ key: mimicSymbols.key })
            .from(mimicSymbols)
            .where(and(inArray(mimicSymbols.key, staticKeys), eq(mimicSymbols.active, true)));
    const liveOrg =
      orgKeys.length === 0
        ? []
        : await this.fleetDb
            .select({ key: mimicOrgSymbols.key })
            .from(mimicOrgSymbols)
            .where(
              and(
                eq(mimicOrgSymbols.organizationId, organizationId),
                inArray(mimicOrgSymbols.key, orgKeys),
                eq(mimicOrgSymbols.active, true),
              ),
            );
    if (live.length !== staticKeys.length || liveOrg.length !== orgKeys.length) {
      throw new BadRequestException(UNKNOWN_SYMBOL_MESSAGE);
    }
    const libraries = [...new Set(codes.map((code) => libraryOfSymbol(code)))];
    const liveLibraries = await this.liveLibraryCodes(libraries, organizationId);
    if (liveLibraries.size !== libraries.length) {
      throw new BadRequestException(UNKNOWN_SYMBOL_MESSAGE);
    }
  }

  /**
   * The stored library codes the response contract can carry (`F3.32f`, ADR 0086 decision 10):
   * a global code, or `org.<code>` naming one of the layout organization's own libraries
   * (`orgLibraries`, retired ones included — a stored drawing keeps its choice). Any other stored
   * code is dropped with a warning rather than cast through, so one bad row no longer fails the
   * whole list at the contract parse; the write path already refuses one.
   */
  private readLibraries(layout: Omit<LayoutRow, "classic">, orgLibraries: ReadonlySet<string> = new Set()): MimicSymbolLibrarySelection[] {
    const known = orgLibraries.size === 0 ? KNOWN_LIBRARY_CODES : new Set([...KNOWN_LIBRARY_CODES, ...orgLibraries]);
    const { kept, dropped } = splitLibraryCodes(layout.symbolLibraries, known);
    if (dropped.length > 0) {
      this.logger.warn(`mimic layout ${layout.id}: dropped unknown symbol library code(s): ${dropped.join(", ")}`);
    }
    return kept;
  }

  /**
   * `F3.32f` slice 3: each organization's own libraries as `org.<code>`, by organization —
   * what `readLibraries` may keep beside the global codes. Every row is filtered by
   * organization, so the fleet pool's bypass reads nothing else.
   */
  private async orgLibraryKeysOf(db: Executor, organizationIds: readonly string[]): Promise<Map<string, Set<string>>> {
    const byOrganization = new Map<string, Set<string>>();
    if (organizationIds.length === 0) return byOrganization;
    const rows = await db
      .select({ organizationId: mimicOrgSymbolLibraries.organizationId, code: mimicOrgSymbolLibraries.code })
      .from(mimicOrgSymbolLibraries)
      .where(inArray(mimicOrgSymbolLibraries.organizationId, [...organizationIds]));
    for (const row of rows) {
      const keys = byOrganization.get(row.organizationId) ?? new Set<string>();
      keys.add(`org.${row.code}`);
      byOrganization.set(row.organizationId, keys);
    }
    return byOrganization;
  }

  /**
   * `F3.32f` slice 3 (ADR 0086 decision 7, plan D6): the organization symbols the layout's units
   * draw, retired ones included (a stored drawing still draws), once each, by key. Both tables
   * are filtered by the layout's organization and the library is joined on the organization too,
   * so a fleet-pool read reaches no other organization's row. Each row is re-checked by the
   * response contract (`orgSymbolsOf`).
   */
  private async readOrgSymbols(db: Executor, layout: LayoutRow): Promise<MimicOrgSymbolDto[]> {
    const used = db
      .selectDistinct({ key: mimicLayoutNodes.orgSymbolKey })
      .from(mimicLayoutNodes)
      .where(and(eq(mimicLayoutNodes.layoutId, layout.id), eq(mimicLayoutNodes.organizationId, layout.organizationId)));
    const rows = await db
      .select({
        id: mimicOrgSymbols.id,
        libraryId: mimicOrgSymbols.libraryId,
        key: mimicOrgSymbols.key,
        label: mimicOrgSymbols.label,
        groupCode: mimicOrgSymbols.groupCode,
        style: mimicOrgSymbolLibraries.style,
        viewBox: mimicOrgSymbols.viewBox,
        shapes: mimicOrgSymbols.shapes,
        active: mimicOrgSymbols.active,
        sourceFilename: mimicOrgSymbols.sourceFilename,
        sha256: mimicOrgSymbols.sha256,
        updatedAt: mimicOrgSymbols.updatedAt,
      })
      .from(mimicOrgSymbols)
      .innerJoin(
        mimicOrgSymbolLibraries,
        and(
          eq(mimicOrgSymbolLibraries.id, mimicOrgSymbols.libraryId),
          eq(mimicOrgSymbolLibraries.organizationId, layout.organizationId),
        ),
      )
      .where(and(eq(mimicOrgSymbols.organizationId, layout.organizationId), inArray(mimicOrgSymbols.key, used)))
      .orderBy(asc(mimicOrgSymbols.key));
    return orgSymbolsOf(rows, (message) => this.logger.warn(message));
  }

  /**
   * The layout, if the caller may read its organization; else 404. Public for `F4.308`'s
   * `MimicLayoutPreviewService` (plan C2 step 1), which runs this same check first.
   */
  async fetchReadable(jwt: JwtPayload, id: string): Promise<LayoutRow> {
    const orgIds = await this.accessControl.readableOrganizationIds(jwt);
    const [layout] = await this.fleetDb.select().from(mimicLayouts).where(eq(mimicLayouts.id, id)).limit(1);
    if (!layout || (orgIds !== null && !orgIds.includes(layout.organizationId))) {
      throw new NotFoundException("Mimic layout not found");
    }
    return layout;
  }

  /**
   * Inserts the body's nodes, then their point lists and the pipes by the key -> new id map
   * (plan D5; `F4.307` plan C7 — a list's index is its `ord`, absent is `[]`).
   */
  private async writeGraph(
    tx: BmsTx,
    layout: LayoutRow,
    body: Pick<CreateMimicLayoutBody, "nodes" | "pipes" | "classic">,
  ): Promise<void> {
    if (body.nodes.length === 0) return;
    const inserted = await tx
      .insert(mimicLayoutNodes)
      .values(
        body.nodes.map((node) => ({
          organizationId: layout.organizationId,
          layoutId: layout.id,
          key: node.key,
          kind: node.kind,
          // `F3.32f` slice 3 (ADR 0086 decision 3): an organization key goes to `org_symbol_key`,
          // whose composite foreign key names the layout's own organization.
          symbol: node.symbol == null || isOrgSymbolKey(node.symbol) ? null : node.symbol,
          orgSymbolKey: node.symbol != null && isOrgSymbolKey(node.symbol) ? node.symbol : null,
          label: node.label,
          roleCode: node.roleCode ?? null,
          tone: node.tone ?? null,
          x: node.x,
          y: node.y,
          w: node.w,
          h: node.h,
          z: node.z ?? 0,
          // `F3.74` (plan D3b): replace-all — an absent flag is `false`, never the stored value.
          fanOut: node.fanOut ?? false,
          isSource: node.isSource ?? false,
          isSwitching: node.isSwitching ?? false,
        })),
      )
      .returning({ id: mimicLayoutNodes.id, key: mimicLayoutNodes.key });
    const idByKey = new Map(inserted.map((row) => [row.key, row.id]));
    const points = body.nodes.flatMap((node) =>
      (node.pointKeys ?? []).map((pointKey, ord) => ({
        organizationId: layout.organizationId,
        nodeId: idByKey.get(node.key) as string,
        pointKey,
        ord,
      })),
    );
    if (points.length > 0) {
      await tx.insert(mimicLayoutNodePoints).values(points);
    }
    if (body.pipes.length === 0) return;
    await tx.insert(mimicLayoutPipes).values(
      body.pipes.map((pipe) => ({
        organizationId: layout.organizationId,
        layoutId: layout.id,
        // The body refine proved both keys name units of this body.
        fromNodeId: idByKey.get(pipe.fromKey) as string,
        toNodeId: idByKey.get(pipe.toKey) as string,
      })),
    );
  }

  private async writeAudit(
    tx: BmsTx,
    jwt: JwtPayload,
    layout: LayoutRow,
    verb: "create" | "replace",
    body: Pick<CreateMimicLayoutBody, "nodes" | "pipes" | "classic">,
  ): Promise<void> {
    await this.audit.write(
      {
        actor: jwt,
        organizationId: layout.organizationId,
        action: `master.mimic_layout.${verb}`,
        entityType: "mimic_layout",
        entityId: layout.id,
        // Counts only: labels are free text an auditor does not need.
        payload: {
          version: layout.version,
          nodes: body.nodes.length,
          units: body.nodes.filter((node) => node.kind === "unit").length,
          pipes: body.pipes.length,
          // `F4.307`: how many units list points — a count, never the codes.
          listedUnits: body.nodes.filter((node) => (node.pointKeys ?? []).length > 0).length,
          // `F4.427`: only when the save says something about the classic drawing; `null` cleared it.
          ...(body.classic === undefined ? {} : { classicItems: body.classic?.items.length ?? null }),
        },
      },
      tx,
    );
  }

  /** Nodes by (z, y, x, key) and pipes by (fromKey, toKey): a stable order across saves. */
  private async toDto(db: Executor, layout: LayoutRow): Promise<MimicLayoutDto> {
    const nodes = await db
      .select()
      .from(mimicLayoutNodes)
      .where(eq(mimicLayoutNodes.layoutId, layout.id))
      .orderBy(
        asc(mimicLayoutNodes.z),
        asc(mimicLayoutNodes.y),
        asc(mimicLayoutNodes.x),
        asc(mimicLayoutNodes.key),
      );
    const from = alias(mimicLayoutNodes, "from_node");
    const to = alias(mimicLayoutNodes, "to_node");
    const pipes = await db
      .select({ fromKey: from.key, toKey: to.key })
      .from(mimicLayoutPipes)
      .innerJoin(from, eq(from.id, mimicLayoutPipes.fromNodeId))
      .innerJoin(to, eq(to.id, mimicLayoutPipes.toNodeId))
      .where(eq(mimicLayoutPipes.layoutId, layout.id))
      .orderBy(asc(from.key), asc(to.key));
    // `F4.307` (plan C7): every unit's list in one read, by `ord`.
    const listed = await db
      .select({ nodeId: mimicLayoutNodePoints.nodeId, pointKey: mimicLayoutNodePoints.pointKey })
      .from(mimicLayoutNodePoints)
      .innerJoin(mimicLayoutNodes, eq(mimicLayoutNodes.id, mimicLayoutNodePoints.nodeId))
      .where(
        and(
          eq(mimicLayoutNodes.layoutId, layout.id),
          eq(mimicLayoutNodePoints.organizationId, layout.organizationId),
        ),
      )
      .orderBy(asc(mimicLayoutNodePoints.nodeId), asc(mimicLayoutNodePoints.ord));
    const listByNode = new Map<string, string[]>();
    for (const row of listed) {
      listByNode.set(row.nodeId, [...(listByNode.get(row.nodeId) ?? []), row.pointKey]);
    }
    const orgLibraries = await this.orgLibraryKeysOf(db, [layout.organizationId]);
    const orgSymbols = await this.readOrgSymbols(db, layout);
    const classic = classicOf(layout.classic, layout.id, (message) => this.logger.warn(message));
    return {
      id: layout.id,
      organizationId: layout.organizationId,
      name: layout.name,
      slug: layout.slug,
      canvasW: layout.canvasW,
      canvasH: layout.canvasH,
      version: layout.version,
      symbolLibraries: this.readLibraries(layout, orgLibraries.get(layout.organizationId)),
      nodes: nodes.map(
        (node): MimicLayoutNodeDto => ({
          key: node.key,
          kind: node.kind as MimicLayoutNodeKind,
          // `F3.32f` slice 3 (ADR 0086 decision 3): a unit holds exactly one of the two columns.
          symbol: (node.symbol ?? node.orgSymbolKey ?? null) as MimicSymbol | null,
          label: node.label,
          roleCode: node.roleCode ?? null,
          tone: (node.tone ?? null) as MimicPanelTone | null,
          x: node.x,
          y: node.y,
          w: node.w,
          h: node.h,
          z: node.z,
          fanOut: node.fanOut,
          isSource: node.isSource,
          isSwitching: node.isSwitching,
          pointKeys: listByNode.get(node.id) ?? [],
        }),
      ),
      pipes: pipes.map((pipe): MimicLayoutPipeDto => ({ fromKey: pipe.fromKey, toKey: pipe.toKey })),
      orgSymbols,
      ...(classic !== undefined ? { classic } : layout.classic == null ? {} : { classicUnreadable: true as const }),
      createdAt: layout.createdAt.toISOString(),
      updatedAt: layout.updatedAt.toISOString(),
    };
  }

  /**
   * Maps a database refusal by its **constraint name** — never by its detail,
   * which row security suppresses. Only the named cases are the caller's;
   * every other error is rethrown unchanged.
   */
  static translateWriteError(err: unknown, slug: string): unknown {
    const pg = err as { constraint?: string; cause?: { constraint?: string } } | null;
    const constraint = pg?.constraint ?? pg?.cause?.constraint;
    if (constraint === "mimic_layouts_organization_slug_key") {
      return new ConflictException(`A layout with slug "${slug}" already exists in this organization`);
    }
    if (constraint === "mimic_layout_nodes_role_code_fkey") {
      // No echo of the code: the message names the class of error only.
      return new BadRequestException(UNKNOWN_ROLE_MESSAGE);
    }
    if (constraint === "mimic_layout_nodes_symbol_fkey") {
      // `F3.32e` migration `0090`: the symbol names a `bms.mimic_symbols` row. No echo of the key.
      return new BadRequestException(UNKNOWN_SYMBOL_MESSAGE);
    }
    if (constraint === "mimic_layout_nodes_org_symbol_fkey") {
      // `F3.32f` migration `0093`: no such symbol in the layout's organization. No echo of the key.
      return new BadRequestException(UNKNOWN_SYMBOL_MESSAGE);
    }
    if (constraint === "mimic_layout_nodes_flags_units_check") {
      // `F3.74` migration `0097`: the backstop behind the body's per-kind refusal. No echo of the node.
      return new BadRequestException(MIMIC_LAYOUT_FLAGS_MESSAGE);
    }
    if (constraint === "mimic_layout_nodes_switching_units_check") {
      // `F3.80` migration `0109`: the switching flag's backstop, the same class of refusal as the
      // flags CHECK above. No echo of the node, the layout or the constraint.
      return new BadRequestException(MIMIC_LAYOUT_FLAGS_MESSAGE);
    }
    if (constraint === "mimic_layout_node_points_point_key_fkey") {
      // `F4.307` migration `0124`: the backstop behind `assertPointKeysLive`. No echo of the code.
      return new BadRequestException(UNKNOWN_POINT_KEY_MESSAGE);
    }
    return err;
  }
}
