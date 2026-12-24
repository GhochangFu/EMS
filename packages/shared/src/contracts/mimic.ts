import { z } from "zod";

import { generatedSiteAssetSchema, generatedSitePointSchema } from "./generated-site-view";
import { mimicPresetSchema } from "./mimic-config";
import { mimicLayoutGeometrySchema } from "./mimic-layouts";
import { alarmSeverityCodeSchema, automationRuleOperatorSchema, pillToneSchema } from "./operations";
import { pointKeyStateMapSchema } from "./point-key-states";

/**
 * `F3.32` / ADR 0079 — `GET /api/v1/dashboards/:id/mimic-nodes` (plan D1).
 *
 * One read answers every `mimic` widget on a dashboard, each with its preset's nodes resolved
 * against the dashboard's asset group at read time. Plain `z.object` throughout — no
 * `.merge()`, no `.extend()`, no `.pick()`, no `.readonly()` (plan D4, ADR 0030 decision 2).
 *
 * A node's `asset` reuses F3.68's `generatedSiteAssetSchema` so the web can hand the renderer a
 * synthetic `GeneratedSiteViewDto` and reuse the live-overlay machinery unchanged (plan D2).
 */

/**
 * How many of a node's points, ordered `headline_rank ASC NULLS LAST, point_key ASC`, a node
 * shows. The server's `LIMIT` reads this. `F4.307` (ADR 0081 Amendment 1): a layout unit with a
 * point list answers its list instead, at most this many keys, in list order.
 */
export const MIMIC_HEADLINE_POINTS = 3;

/**
 * `F3.74` / ADR 0088 OQ6 — how many members a fan-out node answers, by asset code. `memberCount`
 * stays the true count; the web draws "+N more" past this many.
 */
export const MIMIC_FANOUT_MAX = 16;

/**
 * `F3.32b` (ADR 0079 Amendment 2) — the shown asset's most severe open alarm, drawn as a
 * callout under the unit that raised it, as the client's reference does. Most severe first by
 * the severity vocabulary's rank, then newest. `message` is the alarm's own stored text.
 *
 * `tone` and `label` are the severity's own `bms.alarm_severities` row, read in the same
 * statement (ADR 0032 decision 9: behaviour is read from the vocabulary, never from a list of
 * codes), so a level added by an `INSERT` draws in its declared colour with its declared name.
 */
export const mimicNodeAlarmSchema = z.object({
  severity: alarmSeverityCodeSchema,
  tone: pillToneSchema,
  label: z.string(),
  message: z.string(),
  raisedAt: z.string(),
});

/** `F4.427` — the most open alarms one asset answers, most severe first. */
export const MIMIC_OPEN_ALARMS_MAX = 20;

/**
 * `F4.427` / ADR 0145 — one open alarm of a shown asset, with its rule's point key and
 * operator, so a classic plate can light the lamp of the value that raised it. Both are `null` when
 * no rule raised the alarm. Answered only for a layout that carries a classic drawing.
 */
export const mimicOpenAlarmSchema = z.object({
  severity: alarmSeverityCodeSchema,
  tone: pillToneSchema,
  label: z.string(),
  message: z.string(),
  raisedAt: z.string(),
  pointKey: z.string().nullable(),
  operator: automationRuleOperatorSchema.nullable(),
  /** Whether somebody acknowledged it: its mark blinks until then (ADR 0145 Amendment 1). */
  acknowledged: z.boolean(),
});

/**
 * `F3.74` / ADR 0088 plan D4 — one member of a fan-out node: its asset (F3.68's shape), its
 * open-alarm count and most severe open alarm, and its state points — the latest sample of each
 * active `asset_points` key that has a row in `bms.point_key_states` (data-driven; no key name
 * is written in code). The web derives the member's switch state from these and the response's
 * `stateMaps` (`deriveBreakerState`, D12); the API never answers a derived state.
 */
export const mimicNodeMemberSchema = z.object({
  asset: generatedSiteAssetSchema,
  activeAlarms: z.number().int().min(0),
  topAlarm: mimicNodeAlarmSchema.nullable(),
  statePoints: z.array(generatedSitePointSchema),
  /** `F4.427` (ADR 0145): both on a layout with a classic drawing only. */
  openAlarms: z.array(mimicOpenAlarmSchema).optional(),
  /** Which of the points the drawing reads this asset has registered; any other is "not configured". */
  boundPoints: z.array(z.string()).optional(),
});

/**
 * One preset node, resolved.
 *
 * `asset` is `null` when no member of the group carries `roleCode`, or when the caller cannot
 * read the member that does (plan D6) — both read "Not assigned". `memberCount` is how many
 * members carry the role; above one, the node shows the first by code and a `+N` badge.
 * `activeAlarms` counts the shown asset's open alarms, and drives the alarm status (plan D5).
 *
 * `asset.points` is the asset's top `MIMIC_HEADLINE_POINTS`; for a layout unit with a point list
 * (`F4.307`), the list instead, in list order, a fan-out member's too — a key the asset does not
 * hold active answers its catalog name and `latest: null`. `asset.freshness` stays the asset's.
 */
export const mimicNodeSchema = z.object({
  key: z.string(),
  label: z.string(),
  roleCode: z.string(),
  asset: generatedSiteAssetSchema.nullable(),
  memberCount: z.number().int().min(0),
  activeAlarms: z.number().int().min(0),
  /** `null` when the node has no asset or the asset has no open alarm. */
  topAlarm: mimicNodeAlarmSchema.nullable(),
  /**
   * `F3.74` plan D4 — the shown asset's state points (`[]` when it has none, or no asset).
   * For a fan-out node, the first member's.
   */
  statePoints: z.array(generatedSitePointSchema),
  /**
   * `F3.74` plan D4 — `[]` for a node that does not fan out. For a fan-out node (a preset node's
   * `fanOut`, a layout unit's `fan_out`), every readable member up to `MIMIC_FANOUT_MAX`, by
   * asset code; then `asset` is the first member's, `activeAlarms` the sum across these members
   * and `topAlarm` the most severe among them.
   */
  members: z.array(mimicNodeMemberSchema),
  /** `F4.427` (ADR 0145): the shown asset's, as on a member; on a layout with a classic drawing only. */
  openAlarms: z.array(mimicOpenAlarmSchema).optional(),
  boundPoints: z.array(z.string()).optional(),
});

/** One preset `mimic` widget and its nodes, in the preset's declared order. */
export const mimicPresetWidgetNodesSchema = z.object({
  source: z.literal("preset"),
  widgetId: z.string().uuid(),
  preset: mimicPresetSchema,
  nodes: z.array(mimicNodeSchema),
});

/**
 * `F3.32c` / ADR 0081 — one layout `mimic` widget: the layout's geometry, and every unit that
 * carries a role resolved exactly as a preset node is (plan D9). A passive unit (no role) is in
 * `layout.nodes` and absent from `nodes` (plan D6).
 */
export const mimicLayoutWidgetNodesSchema = z.object({
  source: z.literal("layout"),
  widgetId: z.string().uuid(),
  layoutId: z.string().uuid(),
  layout: mimicLayoutGeometrySchema,
  nodes: z.array(mimicNodeSchema),
});

/** One `mimic` widget and its nodes — a union on `source`, as the widget's config is (plan D3). */
export const mimicWidgetNodesSchema = z.discriminatedUnion("source", [
  mimicPresetWidgetNodesSchema,
  mimicLayoutWidgetNodesSchema,
]);

/**
 * The whole response: every mimic widget on one dashboard. `stateMaps` (`F3.74` plan D4) holds
 * the `bms.point_key_states` rows of the state keys of every member the read loaded. A role fans
 * out when any widget's node of that role does, so this can include keys of members that a
 * non-fan-out node of another widget does not show.
 */
export const dashboardMimicNodesResponseSchema = z.object({
  dashboardId: z.string().uuid(),
  resolvedAt: z.string(),
  widgets: z.array(mimicWidgetNodesSchema),
  stateMaps: z.array(pointKeyStateMapSchema),
});
