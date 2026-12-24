import { randomUUID } from "node:crypto";

import type pg from "pg";
import { expect } from "vitest";

import { mimicLayoutWidgetNodesSchema } from "@bms/shared";
import type { MimicClassicDrawing, MimicLayoutWidgetNodesDto, MimicNodeDto } from "@bms/shared";

import { countingClient } from "../control-room/generated-site-view.integration.spec";
import { one, readService, seedAsset, seedDashboard, seedMimicWidget, seedSite, txNowMs } from "./mimic-nodes.service.integration.spec";

/**
 * `F4.427` / ADR 0145 — a classic drawing's live answer against a real database: every
 * point the drawing names, which of them the asset has, and its open alarms with their rules' points.
 * Entry point: `mimic-nodes.classic.integration.test.ts` (ADR 0014). Every case runs in one
 * transaction that is rolled back. Needs migration `0166`.
 */
type Site = Awaited<ReturnType<typeof seedSite>>;
interface Fixture {
  readonly site: Site;
  readonly dashboardId: string;
  readonly assetId: string;
  /** Five sampled keys, one inactive on the asset, one the catalog holds and the asset has not. */
  readonly keys: readonly string[];
  readonly inactive: string;
  readonly absent: string;
}

async function seed(client: pg.PoolClient): Promise<Fixture> {
  const site = await seedSite(client);
  const group = await one<{ id: string }>(
    client,
    `INSERT INTO bms.asset_groups (location_id, code, name, description, organization_id) VALUES ($1, $2, 'F4.427 group', NULL, $3) RETURNING id`,
    [site.locationId, `${site.tag}-GRP`.toLowerCase(), site.organizationId],
    "the group",
  );
  const assetId = await seedAsset(client, site, `${site.tag}-PUMP`);
  await client.query("INSERT INTO bms.asset_group_members (asset_group_id, asset_id, role) VALUES ($1, $2, 'wtp')", [group.id, assetId]);
  const prefix = `f4427_${site.tag.slice(-8).toLowerCase()}`;
  const keys = ["a", "b", "c", "d", "e"].map((k) => `${prefix}_${k}`);
  const [inactive, absent] = [`${prefix}_inactive`, `${prefix}_absent`];
  for (const code of [...keys, inactive, absent]) {
    await client.query("INSERT INTO bms.point_keys (code, name, unit, active) VALUES ($1, $1, 'u', true)", [code]);
  }
  for (const [i, key] of [...keys, inactive].entries()) {
    await client.query(
      `INSERT INTO bms.asset_points (organization_id, asset_id, point_key, source_data_key, unit, active) VALUES ($1, $2, $3, $3, NULL, $4)`,
      [site.organizationId, assetId, key, key !== inactive],
    );
    await client.query(
      `INSERT INTO telemetry.point_values (time, asset_id, point_key, value, unit) VALUES (now() - interval '10 seconds', $1, $2, $3, 'u')`,
      [assetId, key, i + 1],
    );
  }
  return { site, dashboardId: await seedDashboard(client, site, group.id), assetId, keys, inactive, absent };
}

function drawingOf({ keys, inactive, absent }: Fixture): MimicClassicDrawing {
  const [a, b, c, d, e] = keys as [string, string, string, string, string];
  return {
    canvas: { x: 0, y: 0, w: 400, h: 200 },
    palette: "customer",
    bindings: [{ kind: "drive", name: "pump", run: { point: a }, trip: { point: absent } }],
    items: [
      { type: "equipment", key: "p1", art: "centrifugal_pump", x: 0, y: 0, w: 48, h: 40, source: { unit: "w" }, state: "pump" },
      { type: "plate", key: "at", x: 100, y: 0, w: 80, source: { unit: "w" }, rows: [b, c, d, e, inactive].map((point) => ({ point })) },
    ],
    // No catalog row has this key: the read must answer the rest, not fail.
    pipes: [{ key: "line", medium: "process", points: [{ x: 0, y: 90 }, { x: 50, y: 90 }], flow: { source: { unit: "w" }, signal: { point: "choose_a_point" } } }],
  };
}

async function layoutWith(client: pg.PoolClient, fixture: Fixture, classic: unknown): Promise<string> {
  const { organizationId } = fixture.site;
  const layout = await one<{ id: string }>(
    client,
    `INSERT INTO bms.mimic_layouts (organization_id, name, slug, canvas_w, canvas_h, classic) VALUES ($1, 'F4.427 plant', $2, 60, 40, $3) RETURNING id`,
    [organizationId, `f4427-${randomUUID().slice(0, 8)}`, classic === null ? null : JSON.stringify(classic)],
    "the layout",
  );
  await client.query(
    `INSERT INTO bms.mimic_layout_nodes (organization_id, layout_id, key, kind, symbol, label, role_code, tone, x, y, w, h, z, fan_out)
     VALUES ($1, $2, 'w', 'unit', 'tank', 'W', 'wtp', NULL, 0, 0, 8, 8, 1, false)`,
    [organizationId, layout.id],
  );
  await seedMimicWidget(client, organizationId, fixture.dashboardId, { source: "layout", layoutId: layout.id }, 0);
  return layout.id;
}

async function read(client: pg.PoolClient, fixture: Fixture, pool = client as unknown as pg.Pool): Promise<MimicLayoutWidgetNodesDto> {
  const dto = await readService(pool).read(fixture.site.organizationId, fixture.dashboardId, null, await txNowMs(client));
  const widget = dto.widgets.find((w) => w.source === "layout");
  if (widget === undefined || widget.source !== "layout") throw new Error("no layout widget in the answer");
  return mimicLayoutWidgetNodesSchema.parse(widget);
}
function unit(widget: MimicLayoutWidgetNodesDto): MimicNodeDto {
  const node = widget.nodes.find((n) => n.key === "w");
  if (node === undefined) throw new Error("unit w is absent");
  return node;
}

/** CL1 — all five sampled points answer (a card shows three), and `boundPoints` names just the active ones. */
export async function assertEveryPointOfTheDrawingAnswers(client: pg.PoolClient): Promise<void> {
  const fixture = await seed(client);
  const drawing = drawingOf(fixture);
  await layoutWith(client, fixture, drawing);
  const widget = await read(client, fixture);
  expect(widget.layout.classic).toEqual(drawing);
  const node = unit(widget);
  const values = new Map((node.asset?.points ?? []).map((p) => [p.pointKey, p.latest?.value ?? null]));
  expect(fixture.keys.map((k) => values.get(k))).toEqual([1, 2, 3, 4, 5]);
  expect(values.get(fixture.inactive) ?? null, "an inactive asset point has no live value").toBeNull();
  expect(node.boundPoints).toEqual([...fixture.keys].sort());
}

async function seedAlarm(client: pg.PoolClient, fixture: Fixture, organizationId: string, severity: string, message: string, operator: string | null): Promise<void> {
  let ruleId: string | null = null;
  if (operator !== null) {
    const rule = await one<{ id: string }>(
      client,
      `INSERT INTO bms.automation_rules (organization_id, code, name, rule_type, enabled, asset_id, point_key, operator, threshold_value, lifecycle_status)
       VALUES ($1, $2, 'F4.427 rule', 'threshold', true, $3, $4, $5, 3, 'published') RETURNING id`,
      [organizationId, `f4427-${randomUUID().slice(0, 8)}`, fixture.assetId, fixture.keys[1], operator],
      "the rule",
    );
    ruleId = rule.id;
  }
  await client.query(`INSERT INTO bms.alarms (organization_id, asset_id, severity, message, raised_at, rule_id) VALUES ($1, $2, $3, $4, now(), $5)`, [
    organizationId,
    fixture.assetId,
    severity,
    message,
    ruleId,
  ]);
}

/** CL2 — every open alarm, most severe first, with its rule's point and side; a cleared or another organization's one never. */
export async function assertOpenAlarmsCarryTheirRulesPoint(client: pg.PoolClient): Promise<void> {
  const fixture = await seed(client);
  const other = await seedSite(client);
  await layoutWith(client, fixture, drawingOf(fixture));
  await seedAlarm(client, fixture, fixture.site.organizationId, "warning", "level high", "gt");
  await seedAlarm(client, fixture, fixture.site.organizationId, "critical", "by hand", null);
  await seedAlarm(client, fixture, other.organizationId, "critical", "foreign", null);
  await client.query(`INSERT INTO bms.alarms (organization_id, asset_id, severity, message, raised_at, cleared_at) VALUES ($1, $2, 'critical', 'cleared', now(), now())`, [
    fixture.site.organizationId,
    fixture.assetId,
  ]);
  await client.query("UPDATE bms.alarms SET acknowledged_at = now() WHERE organization_id = $1 AND message = 'level high'", [fixture.site.organizationId]);
  const alarms = unit(await read(client, fixture)).openAlarms ?? [];
  expect(alarms.map((a) => [a.message, a.severity, a.pointKey, a.operator, a.acknowledged])).toEqual([
    ["by hand", "critical", null, null, false],
    ["level high", "warning", fixture.keys[1], "gt", true],
  ]);
}

/** CL3 — a card layout runs the five statements it always ran and answers neither new field; a drawing adds two. */
export async function assertACardLayoutCostsNothingMore(client: pg.PoolClient): Promise<void> {
  const fixture = await seed(client);
  await layoutWith(client, fixture, null);
  const cards = countingClient(client);
  const widget = await read(client, fixture, cards.pool);
  expect(cards.count()).toBe(5);
  expect("classic" in widget.layout).toBe(false);
  expect(unit(widget)).not.toHaveProperty("openAlarms");
  expect(unit(widget)).not.toHaveProperty("boundPoints");
  await client.query("UPDATE bms.mimic_layouts SET classic = $2 WHERE organization_id = $1", [fixture.site.organizationId, JSON.stringify(drawingOf(fixture))]);
  const drawn = countingClient(client);
  await read(client, fixture, drawn.pool);
  expect(drawn.count()).toBe(7);
}

/** CL4 — a stored document the contract refuses is dropped: the layout draws its cards. */
export async function assertABrokenDrawingFallsBackToCards(client: pg.PoolClient): Promise<void> {
  const fixture = await seed(client);
  await layoutWith(client, fixture, { ...drawingOf(fixture), palette: "#ff0000" });
  const widget = await read(client, fixture);
  expect("classic" in widget.layout).toBe(false);
  expect(unit(widget).asset?.id).toBe(fixture.assetId);
}
