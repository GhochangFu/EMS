import { randomUUID } from "node:crypto";

import { NotFoundException } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { expect } from "vitest";

import type { BmsDb } from "@bms/db";
import type { JwtPayload, SiteWidgetsResponse, SiteWidgetTab } from "@bms/shared";

import { AssetRoleSummaryService } from "../assets/asset-role-summary.service";
import type { AccessControlService } from "../auth/access-control.service";
import { planScans, type ExplainRow, type PlanScans } from "../testing/plan-shape";
import { withRollback } from "../testing/with-rollback";
import { SiteWidgetsService } from "./site-widgets.service";

/**
 * `F3.73` (plan D9, Task 3.4) — `SiteWidgetsService` against a real database. The sibling
 * `.integration.test.ts` owns the pool; the assertions live here (ADR 0014, AGENTS.md §4.6).
 *
 * **Every case runs inside `withRollback` and calls `tx.rollback()`** (the `F3.60` rule). The
 * service and the role summary are built over that one Drizzle transaction, so their own
 * `.transaction()` calls nest as savepoints and nothing commits.
 *
 * **The site.** A fresh organization and site; group A holds `a1` (one live sample), group B
 * holds `b1` (one active `critical` alarm) and `b2` (one active `warning`); neither B member has
 * a sample. The dashboard sits at the site with three tabs — `overview` (no group), `a` (group
 * A), `b` (group B) — plus `stamped`: a tab on THIS dashboard whose `organization_id` is a
 * second organization's. Nothing ties a tab's organization to its dashboard's, so the row is
 * writable, and the read must not see it. The read runs under `withTenant` now, and S9 still
 * holds the explicit predicate: measured, dropping `dashboard_tabs.organization_id` from the tab
 * lookup turns S9b red on this connection even with the organization set.
 *
 * **Needs migrations `0094` (tabs) and `0087` (the `wtp` role).**
 */

type Tx = Parameters<Parameters<BmsDb["transaction"]>[0]>[0];

interface Site {
  readonly organizationId: string;
  readonly foreignOrganizationId: string;
  readonly locationId: string;
  readonly dashboardId: string;
  readonly a1: string;
  readonly b1: string;
  readonly b2: string;
  readonly stampedTabId: string;
  readonly groupA: string;
  readonly groupB: string;
  readonly txDb: BmsDb;
}

async function one<T>(tx: Tx, query: ReturnType<typeof sql>, what: string): Promise<T> {
  const result = await tx.execute<T & Record<string, unknown>>(query);
  const row = result.rows[0];
  if (!row) throw new Error(`F3.73 site-widgets fixture: failed to insert ${what}`);
  return row as T;
}

async function seedOrganization(tx: Tx, tag: string): Promise<{ organizationId: string; locationId: string }> {
  const org = await one<{ id: string }>(
    tx,
    sql`INSERT INTO bms.organizations (code, name, currency) VALUES (${`${tag}-ORG`}, 'F3.73 site-widgets org', 'ZAR') RETURNING id`,
    "an organization",
  );
  const loc = await one<{ id: string }>(
    tx,
    sql`INSERT INTO bms.locations (organization_id, code, slug, name, type, latitude, longitude, active)
        VALUES (${org.id}, ${`${tag}-LOC`}, ${tag.toLowerCase()}, 'F3.73 site-widgets site', 'rsmoc', 0, 0, true)
        RETURNING id`,
    "a location",
  );
  return { organizationId: org.id, locationId: loc.id };
}

async function seedSite(tx: Tx): Promise<Site> {
  const tag = `F373SW-${randomUUID().slice(0, 8)}`;
  const own = await seedOrganization(tx, tag);
  const foreign = await seedOrganization(tx, `${tag}-X`);
  const domain = await one<{ code: string }>(
    tx,
    sql`SELECT code FROM bms.asset_domains ORDER BY sort_order, code LIMIT 1`,
    "a domain lookup (bms.asset_domains is empty — run pnpm db:migrate && pnpm db:seed)",
  );
  const group = async (suffix: string): Promise<string> =>
    (
      await one<{ id: string }>(
        tx,
        sql`INSERT INTO bms.asset_groups (location_id, code, name, description, organization_id)
            VALUES (${own.locationId}, ${`${tag}-${suffix}`.toLowerCase()}, ${`F3.73 group ${suffix}`}, NULL, ${own.organizationId})
            RETURNING id`,
        `group ${suffix}`,
      )
    ).id;
  const asset = async (code: string, groupId: string): Promise<string> => {
    const row = await one<{ id: string }>(
      tx,
      sql`INSERT INTO bms.assets (organization_id, code, name, site_name, location_id, domain)
          VALUES (${own.organizationId}, ${`${tag}-${code}`}, ${`F3.73 ${code}`}, ${`${tag} site`}, ${own.locationId}, ${domain.code})
          RETURNING id`,
      `asset ${code}`,
    );
    await tx.execute(
      sql`INSERT INTO bms.asset_group_members (asset_group_id, asset_id, role) VALUES (${groupId}, ${row.id}, 'wtp')`,
    );
    return row.id;
  };
  const groupA = await group("A");
  const groupB = await group("B");
  const a1 = await asset("A1", groupA);
  const b1 = await asset("B1", groupB);
  const b2 = await asset("B2", groupB);

  await tx.execute(sql`
    INSERT INTO bms.alarms (organization_id, asset_id, severity, message, raised_at, cleared_at) VALUES
      (${own.organizationId}, ${b1}, 'critical', 'F3.73 b1 critical', now() - interval '1 minute', NULL),
      (${own.organizationId}, ${b2}, 'warning', 'F3.73 b2 warning', now() - interval '2 minutes', NULL),
      (${own.organizationId}, ${a1}, 'critical', 'F3.73 a1 cleared critical', now() - interval '3 minutes', now())
  `);
  await tx.execute(
    sql`INSERT INTO telemetry.point_values (time, asset_id, point_key, value) VALUES (now() - make_interval(secs => 1), ${a1}, 'kw', 1)`,
  );

  const dashboard = await one<{ id: string }>(
    tx,
    sql`INSERT INTO bms.dashboards (organization_id, slug, name, location_id)
        VALUES (${own.organizationId}, ${`${tag}-site`.toLowerCase()}, 'F3.73 site-widgets fixture', ${own.locationId})
        RETURNING id`,
    "the site dashboard",
  );
  const tab = async (key: string, groupId: string | null, sortOrder: number, stamp: string): Promise<string> =>
    (
      await one<{ id: string }>(
        tx,
        sql`INSERT INTO bms.dashboard_tabs (organization_id, dashboard_id, location_id, asset_group_id, tab_key, label, sort_order)
            VALUES (${stamp}, ${dashboard.id}, ${groupId === null ? null : own.locationId}, ${groupId}, ${key}, ${`Tab ${key}`}, ${sortOrder})
            RETURNING id`,
        `tab ${key}`,
      )
    ).id;
  await tab("overview", null, 0, own.organizationId);
  await tab("a", groupA, 1, own.organizationId);
  await tab("b", groupB, 2, own.organizationId);
  const stampedTabId = await tab("stamped", groupA, 3, foreign.organizationId);

  return {
    organizationId: own.organizationId,
    foreignOrganizationId: foreign.organizationId,
    locationId: own.locationId,
    dashboardId: dashboard.id,
    a1,
    b1,
    b2,
    stampedTabId,
    groupA,
    groupB,
    txDb: tx as unknown as BmsDb,
  };
}

function serviceOver(
  site: Site,
  accessControl: Partial<AccessControlService> = {},
  fleetDb: BmsDb = site.txDb,
): SiteWidgetsService {
  return new SiteWidgetsService(
    fleetDb,
    site.txDb,
    accessControl as AccessControlService,
    new AssetRoleSummaryService(site.txDb, site.txDb),
  );
}

/** An unrestricted read (`readableAssetIds = null`) of one tab. */
async function readAs(
  site: Site,
  tabKey: string | null,
  readable: readonly string[] | null = null,
  service: SiteWidgetsService = serviceOver(site),
): Promise<SiteWidgetsResponse> {
  return service.read(
    {
      id: site.dashboardId,
      organizationId: site.organizationId,
      locationId: site.locationId,
      assetGroupId: null,
      assetId: null,
    },
    tabKey,
    readable,
    readable === null ? null : { locationIds: [site.locationId] },
    Date.now(),
  );
}

function tabNamed(dto: SiteWidgetsResponse, key: string): SiteWidgetTab {
  const found = dto.tabs.find((tab) => tab.tabKey === key);
  if (found === undefined) throw new Error(`no tab ${key} in ${JSON.stringify(dto.tabs.map((t) => t.tabKey))}`);
  return found;
}

async function inSite(check: (site: Site) => Promise<void>, db: BmsDb): Promise<void> {
  await withRollback(db, async (tx) => {
    await check(await seedSite(tx));
    tx.rollback();
  });
}

/** S1 — tab B's member `b1` holds an active critical alarm: B's worst severity is critical. */
export async function assertTabWithCriticalMemberIsCritical(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    expect(tabNamed(await readAs(site, null), "b").status?.worstSeverity).toBe("critical");
  }, db);
}

/** S2a — tab A (only a cleared alarm) still has a status: it is readable and has a member. */
export async function assertQuietTabHasAStatus(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    expect(tabNamed(await readAs(site, null), "a").status).not.toBeNull();
  }, db);
}

/** S2b — tab A's only alarm is cleared: no worst severity, tone `ok`. */
export async function assertQuietTabHasNoWorstSeverity(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const status = tabNamed(await readAs(site, null), "a").status;
    expect({ worstSeverity: status?.worstSeverity, tone: status?.tone }).toEqual({ worstSeverity: null, tone: "ok" });
  }, db);
}

/** S3 — offline counts come from the shared live window: `a1` is live, `b1` and `b2` are not. */
export async function assertOfflineCountsFollowTheLiveWindow(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const dto = await readAs(site, null);
    expect({
      a: tabNamed(dto, "a").status?.offlineAssets,
      b: tabNamed(dto, "b").status?.offlineAssets,
      bAlarms: tabNamed(dto, "b").status?.activeAlarms,
    }).toEqual({ a: 0, b: 2, bAlarms: 2 });
  }, db);
}

/** S4a — positive control: an unrestricted reader counts both B members. */
export async function assertUnrestrictedReaderCountsBothMembers(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    expect(tabNamed(await readAs(site, null), "b").status?.assets).toBe(2);
  }, db);
}

/** S4b — `b2` is outside the caller's readable set: it is not counted, nor its warning. */
export async function assertUnreadableMemberIsNotCounted(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const status = tabNamed(await readAs(site, null, [site.a1, site.b1]), "b").status;
    expect({ assets: status?.assets, activeAlarms: status?.activeAlarms, offline: status?.offlineAssets }).toEqual({
      assets: 1,
      activeAlarms: 1,
      offline: 1,
    });
  }, db);
}

/** S4c — no B member readable: B answers `status: null` ("Outside scope"), never zeros. */
export async function assertTabWithNoReadableMemberIsOutsideScope(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    expect(tabNamed(await readAs(site, null, [site.a1]), "b").status).toBeNull();
  }, db);
}

/** S5 — `roles` on a group tab is the tab group's role summary, not the empty answer. */
export async function assertGroupTabRolesAreNonEmpty(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const roles = (await readAs(site, "b")).roles;
    expect(roles.map((role) => ({ code: role.code, count: role.count }))).toEqual([{ code: "wtp", count: 2 }]);
  }, db);
}

/** S6 — a group tab's scope, rail and summary are its group's members only. */
export async function assertGroupTabScopesTheRail(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const dto = await readAs(site, "b");
    expect({
      tabKey: dto.tabKey,
      assetCount: dto.scope.assetCount,
      rail: dto.alarms.active.map((alarm) => alarm.assetId),
      critical: dto.alarms.summary.find((row) => row.code === "critical")?.count,
    }).toEqual({ tabKey: "b", assetCount: 2, rail: [site.b1, site.b2], critical: 1 });
  }, db);
}

/**
 * S6b — `F4.357` (ADR 0130 decision 17): the rail's rows carry the stored rank
 * of their severity, through the shared `alarmListItemColumns` projection.
 */
export async function assertTheRailCarriesTheSeverityRank(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const [first] = (await readAs(site, "b")).alarms.active;
    expect(first, "the rail holds b1's active alarm").toBeDefined();
    const stored = await db.execute<{ rank: number }>(sql`SELECT rank FROM bms.alarm_severities WHERE code = ${first!.severity}`);
    expect(first!.severityRank).toBe(Number(stored.rows[0]?.rank));
  }, db);
}

/** S6d — `F4.359` U4: a stamped alarm reads `suppressed` and its window id in the rail. */
export async function assertTheRailCarriesSuppression(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const user = await site.txDb.execute<{ id: string }>(sql`SELECT id FROM bms.users ORDER BY created_at, id LIMIT 1`);
    const win = await site.txDb.execute<{ id: string }>(sql`
      INSERT INTO bms.maintenance_windows (organization_id, reason, starts_at, ends_at, created_by)
      VALUES (${site.organizationId}, 'F4.359 rail', now() - interval '1 minute', now() + interval '1 hour', ${user.rows[0]!.id})
      RETURNING id`);
    const windowId = win.rows[0]!.id;
    await site.txDb.execute(sql`UPDATE bms.alarms SET suppressed_at = now(), suppressed_by_window_id = ${windowId} WHERE asset_id = ${site.b1} AND cleared_at IS NULL`);
    const rail = (await readAs(site, "b")).alarms.active;
    const b1 = rail.find((alarm) => alarm.assetId === site.b1);
    expect({ suppressed: b1?.suppressed, window: b1?.maintenanceWindowId }).toEqual({ suppressed: true, window: windowId });
    expect(rail.filter((alarm) => alarm.assetId !== site.b1).every((alarm) => !alarm.suppressed), "the neighbour is not suppressed").toBe(true);
  }, db);
}

/**
 * S6c — `F4.357` U2b: the summary's `unacknowledged` leaves out an acknowledged
 * alarm, while `count` keeps it.
 */
export async function assertTheSummaryCountsTheUnacknowledged(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const before = (await readAs(site, "b")).alarms.summary.find((row) => row.code === "critical");
    expect({ count: before?.count, unacknowledged: before?.unacknowledged }, "the positive neighbour").toEqual({ count: 1, unacknowledged: 1 });
    await site.txDb.execute(sql`UPDATE bms.alarms SET acknowledged_at = now() WHERE asset_id = ${site.b1} AND cleared_at IS NULL`);
    const after = (await readAs(site, "b")).alarms.summary.find((row) => row.code === "critical");
    expect({ count: after?.count, unacknowledged: after?.unacknowledged }).toEqual({ count: 1, unacknowledged: 0 });
  }, db);
}

/** S7 — the Overview reads the dashboard's site: all three assets. */
export async function assertOverviewReadsTheSite(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    expect((await readAs(site, "overview")).scope.assetCount).toBe(3);
  }, db);
}

/** S8 — an unknown `tab` is a 404. */
export async function assertUnknownTabIsNotFound(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    await expect(readAs(site, "nope")).rejects.toBeInstanceOf(NotFoundException);
  }, db);
}

/** S9a — control: the foreign-stamped tab row exists on this dashboard. */
export async function assertStampedTabRowExists(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const result = await site.txDb.execute<{ n: number }>(
      sql`SELECT count(*)::int AS n FROM bms.dashboard_tabs
          WHERE id = ${site.stampedTabId} AND dashboard_id = ${site.dashboardId} AND organization_id = ${site.foreignOrganizationId}`,
    );
    expect(result.rows[0]?.n).toBe(1);
  }, db);
}

/** S9b — `?tab=` never finds a tab stamped with another organization. */
export async function assertStampedTabIsNotFound(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    await expect(readAs(site, "stamped")).rejects.toBeInstanceOf(NotFoundException);
  }, db);
}

/** S9c — `tabs[]` lists the two group tabs of this organization, in order, and never `stamped`. */
export async function assertStampedTabIsNotListed(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    expect((await readAs(site, null)).tabs.map((tab) => tab.tabKey)).toEqual(["a", "b"]);
  }, db);
}

const VIEWER: JwtPayload = { sub: "u", email: "viewer@bms.local", name: "Viewer", role: "viewer" };

/** S10a — a caller whose organizations exclude the dashboard's gets 404, never 403. */
export async function assertForeignOrganizationIsNotFound(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const service = serviceOver(site, {
      readableOrganizationIds: async () => [site.foreignOrganizationId],
      readableAssetIds: async () => null,
    });
    await expect(service.forUser(VIEWER, site.dashboardId, undefined)).rejects.toBeInstanceOf(NotFoundException);
  }, db);
}

/** S10b — control: the owning organization reads the same dashboard through `forUser`. */
export async function assertOwningOrganizationReads(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const service = serviceOver(site, {
      readableOrganizationIds: async () => [site.organizationId],
      readableAssetIds: async () => null,
    });
    expect((await service.forUser(VIEWER, site.dashboardId, "b")).scope.assetCount).toBe(2);
  }, db);
}

/**
 * An asset-group caller who may read every asset of the site but holds a grant on ONE group. The
 * stub's scope carries only what `readableGroupScope` reads (`kind`, `assetGroups[].id`).
 */
function groupGrantedService(site: Site, grantedGroupId: string): SiteWidgetsService {
  return serviceOver(site, {
    readableOrganizationIds: async () => [site.organizationId],
    readableAssetIds: async () => [site.a1, site.b1, site.b2],
    currentUser: async () =>
      ({
        scope: { kind: "asset_group", locations: [], assetGroups: [{ id: grantedGroupId }], assetIds: [] },
      }) as never,
  });
}

/** S11a — security L1: a caller granted group A only reads no role of tab B's group. */
export async function assertUnreadableTabGroupCountsNoRole(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    expect((await groupGrantedService(site, site.groupA).forUser(VIEWER, site.dashboardId, "b")).roles).toEqual([]);
  }, db);
}

/** S11b — control: the same caller granted group B reads B's role summary. */
export async function assertReadableTabGroupCountsItsRole(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const roles = (await groupGrantedService(site, site.groupB).forUser(VIEWER, site.dashboardId, "b")).roles;
    expect(roles.map((role) => ({ code: role.code, count: role.count }))).toEqual([{ code: "wtp", count: 2 }]);
  }, db);
}

/** Retires `b1` (`active = false`); its uncleared critical alarm stays. */
async function retireB1(site: Site): Promise<void> {
  await site.txDb.execute(sql`UPDATE bms.assets SET active = false WHERE id = ${site.b1}`);
}

/**
 * S12 — one definition of a tab's members: a RETIRED member counts nowhere. `tabs[].status`
 * always read active members only; the rail, the summary and `scope.assetCount` came from
 * `resolveAssetScope`, whose group and location arms do not filter on `assets.active`, so tab
 * B's own rail showed a Critical its status called Normal.
 */
export async function assertRetiredMemberIsNotInTheScope(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    await retireB1(site);
    expect((await readAs(site, "b")).scope.assetCount).toBe(1);
  }, db);
}

/** S12b — the retired member's alarm is not on the rail; the active member's warning is. */
export async function assertRetiredMemberIsNotOnTheRail(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    await retireB1(site);
    expect((await readAs(site, "b")).alarms.active.map((alarm) => alarm.assetId)).toEqual([site.b2]);
  }, db);
}

/** S12c — the retired member's critical is not in the summary. */
export async function assertRetiredMemberIsNotInTheSummary(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    await retireB1(site);
    const summary = (await readAs(site, "b")).alarms.summary;
    expect({
      critical: summary.find((row) => row.code === "critical")?.count,
      warning: summary.find((row) => row.code === "warning")?.count,
    }).toEqual({ critical: 0, warning: 1 });
  }, db);
}

/** S12d — control: with no window, the tab's status agrees with its rail — warning, one alarm, one asset. */
export async function assertRetiredMemberTabStatusAgrees(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    await retireB1(site);
    const status = tabNamed(await readAs(site, "b"), "b").status;
    expect({ worst: status?.worstSeverity, alarms: status?.activeAlarms, assets: status?.assets }).toEqual({
      worst: "warning",
      alarms: 1,
      assets: 1,
    });
  }, db);
}

/**
 * S13 — AGENTS.md §4.3 / ADR 0043 Amendment 3: `read()` runs on the TENANT handle, under
 * `withTenant`. Only `forUser`'s by-id lookup needs the fleet handle. The fleet handle here
 * throws on `.transaction`, so a read opened on it fails the case.
 */
export async function assertTheReadRunsOnTheTenantHandle(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const fleet = new Proxy(site.txDb, {
      get(target, key, receiver) {
        if (key === "transaction") {
          return () => Promise.reject(new Error("the site-widgets read opened a FLEET transaction"));
        }
        return Reflect.get(target, key, receiver) as unknown;
      },
    });
    const dto = await readAs(site, "b", null, serviceOver(site, {}, fleet));
    expect(dto.scope.assetCount).toBe(2);
  }, db);
}

/**
 * S14 — `F4.360` defect 7 (owner ruling, 2026-11-14): a tab's status leaves out a suppressed alarm, as the
 * alarm bar does (ADR 0131 decision 6): `b1`'s critical alarm, stamped by an active window, leaves tab B with
 * `b2`'s warning only. The before read is the control. Mutation: drop `suppressed_at IS NULL` → red.
 */
export async function assertTheTabStatusLeavesOutSuppressedAlarms(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const statusOf = async () => {
      const status = tabNamed(await readAs(site, null), "b").status;
      return { activeAlarms: status?.activeAlarms, worstSeverity: status?.worstSeverity };
    };
    expect(await statusOf(), "control: both alarms count").toEqual({ activeAlarms: 2, worstSeverity: "critical" });
    const user = await site.txDb.execute<{ id: string }>(sql`SELECT id FROM bms.users ORDER BY created_at, id LIMIT 1`);
    const win = await site.txDb.execute<{ id: string }>(sql`
      INSERT INTO bms.maintenance_windows (organization_id, reason, starts_at, ends_at, created_by)
      VALUES (${site.organizationId}, 'F4.360 tab', now() - interval '1 minute', now() + interval '1 hour', ${user.rows[0]!.id})
      RETURNING id`);
    await site.txDb.execute(
      sql`UPDATE bms.alarms SET suppressed_at = now(), suppressed_by_window_id = ${win.rows[0]!.id} WHERE asset_id = ${site.b1} AND cleared_at IS NULL`,
    );
    expect(await statusOf()).toEqual({ activeAlarms: 1, worstSeverity: "warning" });
  }, db);
}

/** S15 — `F4.426`: another organization's open alarm on tab A's member is not counted. */
export async function assertTheTabStatusLeavesOutForeignAlarms(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    await site.txDb.execute(sql`
      INSERT INTO bms.alarms (organization_id, asset_id, severity, message, raised_at, cleared_at)
      VALUES (${site.foreignOrganizationId}, ${site.a1}, 'critical', 'F4.426 foreign', now(), NULL)`);
    const status = tabNamed(await readAs(site, null), "a").status;
    expect({ activeAlarms: status?.activeAlarms, worstSeverity: status?.worstSeverity }).toEqual({
      activeAlarms: 0,
      worstSeverity: null,
    });
  }, db);
}

/** S16 — `F4.426`: a member of two tabs' groups brings its alarms, and its live state, to each tab. */
export async function assertAMemberOfTwoGroupsCountsInBothTabs(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    await site.txDb.execute(
      sql`INSERT INTO bms.asset_group_members (asset_group_id, asset_id, role) VALUES (${site.groupA}, ${site.b1}, 'wtp')`,
    );
    const dto = await readAs(site, null);
    const of = (key: string) => {
      const status = tabNamed(dto, key).status;
      return [status?.assets, status?.activeAlarms, status?.offlineAssets, status?.worstSeverity];
    };
    expect({ a: of("a"), b: of("b") }).toEqual({ a: [2, 1, 1, "critical"], b: [2, 2, 2, "critical"] });
  }, db);
}

/** The scans of the tab-status statement, exactly as `read()` issued it. */
async function tabStatusScans(site: Site): Promise<PlanScans & { readonly text: string }> {
  const plans: ExplainRow[] = [];
  const texts: string[] = [];
  const recording = {
    transaction: (work: (tx: Tx) => Promise<unknown>) =>
      site.txDb.transaction((tx) =>
        work(
          new Proxy(tx, {
            get(target, key) {
              const value = Reflect.get(target, key, target) as unknown;
              if (typeof value !== "function") return value;
              if (key !== "execute") return value.bind(target);
              return async (query: ReturnType<typeof sql>) => {
                const text = new PgDialect().sqlToQuery(query).sql;
                // The tab-status statement is the one that builds `per_tab`.
                if (text.includes("per_tab AS (")) {
                  texts.push(text);
                  const plan = await target.execute(sql`EXPLAIN (FORMAT JSON) ${query}`);
                  plans.push(plan.rows[0] as unknown as ExplainRow);
                }
                return target.execute(query);
              };
            },
          }),
        ),
      ),
  } as unknown as BmsDb;
  // Only the tenant handle records: the role summary keeps the real one.
  const roles = new AssetRoleSummaryService(site.txDb, site.txDb);
  await readAs(site, null, null, new SiteWidgetsService(site.txDb, recording, {} as AccessControlService, roles));
  expect(plans, "one tab-status statement").toHaveLength(1);
  return { ...planScans(plans[0]), text: texts[0] ?? "" };
}

/** P1 — `F4.426`: the tab-status statement scans `bms.alarms` once, whatever the member count. */
export async function assertTabStatusScansAlarmsOnce(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    expect((await tabStatusScans(site)).relations.filter((name) => name === "alarms")).toEqual(["alarms"]);
  }, db);
}

/** P2 — `F4.426`: the learned interval and the live window are read for the tabs' members, not the fleet. */
export async function assertTabStatusReadsOnlyItsMembersWindows(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    const { text } = await tabStatusScans(site);
    expect(text.match(/IN \(SELECT asset_id FROM members\)/g)).toHaveLength(2);
  }, db);
}

/**
 * P3, P4 — `F4.426`: `live` and the `learned` interval inside it are each one CTE, and every
 * telemetry read is inside one, so none runs again per member. `forced` also takes away the joins that would hide it (hash, merge,
 * materialize), so a nested loop is all the planner has left, as when it expects one member row.
 */
export async function assertTabStatusReadsTelemetryOnce(db: BmsDb, forced: boolean): Promise<void> {
  await inSite(async (site) => {
    if (forced) {
      for (const join of ["hashjoin", "mergejoin", "material"]) {
        await site.txDb.execute(sql`SELECT set_config(${`enable_${join}`}, 'off', true)`);
      }
    }
    const scans = await tabStatusScans(site);
    expect(scans.telemetry.length, "control: the plan reads telemetry").toBeGreaterThan(0);
    expect(scans.telemetryOutsideCtes).toEqual([]);
    expect(scans.ctes).toEqual(expect.arrayContaining(["live", "learned"]));
  }, db);
}

/** T1 — `F4.426`: the read's statements run under the page-read time limit. */
export async function assertTheReadIsTimeLimited(db: BmsDb): Promise<void> {
  await inSite(async (site) => {
    await readAs(site, null);
    const { rows } = await site.txDb.execute<{ statement_timeout: string }>(sql`SHOW statement_timeout`);
    expect(rows[0]?.statement_timeout).toBe("20s");
  }, db);
}
