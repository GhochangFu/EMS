import { ServiceUnavailableException } from "@nestjs/common";
import type { Pool } from "pg";
import { expect } from "vitest";

import type { BmsDb } from "@bms/db";
import type { JwtPayload } from "@bms/shared";

import type { AssetRoleSummaryService } from "../assets/asset-role-summary.service";
import type { AccessControlService } from "../auth/access-control.service";
import type { ReadDb } from "../database/read-time-limit";
import { MimicNodesService } from "./mimic-nodes.service";
import { SiteWidgetsService } from "./site-widgets.service";

/**
 * `F4.426` — the wiring of the page-read time limit into the two site-page reads, over scripted
 * databases. The limit itself is proven on a real pool by `read-time-limit.integration.spec.ts`.
 */

const ORG = "11111111-1111-4111-8111-111111111111";
const LAYOUT = "22222222-2222-4222-8222-222222222222";
const GROUP = "33333333-3333-4333-8333-333333333333";
const ASSET = "44444444-4444-4444-8444-444444444444";
const DASHBOARD = "55555555-5555-4555-8555-555555555555";
const WIDGET = "66666666-6666-4666-8666-666666666666";

const canceled = () => Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" });

/** W1 — site-widgets answers a cancelled statement with 503, raw or wrapped in `cause`. */
export async function siteWidgetsAnswers503OnATimeout(): Promise<void> {
  for (const error of [canceled(), new Error("Failed query", { cause: canceled() })]) {
    const tenantDb = {
      transaction: async () => {
        throw error;
      },
    } as unknown as BmsDb;
    const service = new SiteWidgetsService({} as BmsDb, tenantDb, {} as AccessControlService, {} as AssetRoleSummaryService);
    const dashboard = { id: DASHBOARD, organizationId: ORG, locationId: null, assetGroupId: GROUP, assetId: null };
    await expect(service.read(dashboard, null, null, null, 0)).rejects.toBeInstanceOf(ServiceUnavailableException);
  }
}

/** W2 — the diagram read answers a cancelled statement with 503. */
export async function mimicNodesAnswers503OnATimeout(): Promise<void> {
  const rows = { limit: async () => [{ id: DASHBOARD, organizationId: ORG }] };
  const fleetDb = { select: () => ({ from: () => ({ where: () => rows }) }) } as unknown as BmsDb;
  const client = {
    query: async (text: string) => {
      if (text.includes("statement_timeout")) return { rows: [] };
      throw canceled();
    },
  } as unknown as Pool;
  const access = {
    readableOrganizationIds: async () => null,
    readableAssetIds: async () => null,
  } as unknown as AccessControlService;
  await expect(new MimicNodesService(fleetDb, client, access).forUser({} as JwtPayload, DASHBOARD)).rejects.toBeInstanceOf(
    ServiceUnavailableException,
  );
}

const layoutNode = {
  layout_id: LAYOUT, name: "Plant", canvas_w: 60, canvas_h: 40,
  classic: { canvas: { x: 0, y: 0, w: 400, h: 200 }, palette: "customer", bindings: [], items: [], pipes: [] },
  key: "a", kind: "unit", symbol: null, org_symbol_key: "custom", label: "A", role_code: "wtp", tone: null,
  x: 1, y: 1, w: 8, h: 8, z: 1, fan_out: false, is_source: false, is_switching: false, point_keys: [],
};
const member = {
  asset_group_id: GROUP, role: "wtp", rn: 1, asset_id: ASSET, asset_code: "A-1", asset_name: "A", rtu_display_name: null,
  location_name: null, domain: "water", member_count: 1, freshness_window_seconds: 150, active_alarms: 0,
  top_alarm_severity: null, top_alarm_tone: null, top_alarm_label: null, top_alarm_message: null, top_alarm_raised_at: null,
  top_alarm_rank: null,
};
const statePoint = {
  asset_id: ASSET, point_key: "run", name: null, unit: null, headline_rank: null, is_state: true, is_listed: false, value: null, time: null,
};

/** Every statement the diagram read can send, by a text only it holds, with a row that opens the next. */
const STATEMENTS: readonly (readonly [marker: string, rows: readonly object[]])[] = [
  ["FROM bms.dashboards d", [{ asset_group_id: GROUP, widget_id: WIDGET, config: { source: "layout", layoutId: LAYOUT } }]],
  ["FROM bms.mimic_layouts l", [layoutNode]],
  ["bms.mimic_layout_pipes", []],
  ["un.org_symbol_key IS NOT NULL", []],
  ["bms.asset_group_members", [member]],
  ["oa.acknowledged", []],
  ["array_agg(ap.point_key", []],
  ["AS is_state", [statePoint]],
  ["pks.point_key_code = ANY(", []],
];

/** W3 — every statement goes through the limited `db`; the service's own pool answers none. */
export async function everyDiagramStatementUsesTheLimitedClient(): Promise<void> {
  const reached = new Set<string>();
  const db = {
    query: async (text: string) => {
      const found = STATEMENTS.find(([marker]) => text.includes(marker));
      if (found === undefined) throw new Error(`unscripted statement: ${text.slice(0, 200)}`);
      reached.add(found[0]);
      return { rows: found[1] };
    },
  } as unknown as ReadDb;
  const ownPool = {
    query: async (text: string) => {
      throw new Error(`a statement escaped the time limit: ${text.slice(0, 80)}`);
    },
  } as unknown as Pool;
  await new MimicNodesService({} as BmsDb, ownPool, {} as AccessControlService).read(ORG, DASHBOARD, null, 0, db);
  expect([...reached].sort()).toEqual(STATEMENTS.map(([marker]) => marker).sort());
}
