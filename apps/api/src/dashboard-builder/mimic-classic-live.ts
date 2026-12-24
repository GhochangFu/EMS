import type { MimicOpenAlarm } from "@bms/shared";
import { MIMIC_OPEN_ALARMS_MAX } from "@bms/shared";

import type { ReadDb } from "../database/read-time-limit";
import { toIsoString } from "./mimic-nodes.pure";

interface OpenAlarmRow {
  asset_id: string;
  severity: string;
  tone: string;
  label: string;
  message: string;
  raised_at: Date | string;
  point_key: string | null;
  operator: string | null;
  acknowledged: boolean;
}

/** What a classic drawing needs of one shown asset, over what a card layout reads. */
export type ClassicLive = { readonly openAlarms: MimicOpenAlarm[]; readonly boundPoints: string[] };

/**
 * `F4.427` / ADR 0145 — per shown asset, its open alarms and which of `pointKeys` (the
 * points the drawings read) it has registered and active: a point it has not reads "no signal
 * configured", never "no data". Every asset in `assetIds` has an entry.
 *
 * Its own file and its own statements, so a dashboard with no classic drawing runs exactly the
 * statements it ran before.
 */
export async function readClassicLive(
  db: ReadDb,
  organizationId: string,
  assetIds: readonly string[],
  pointKeys: readonly string[],
): Promise<ReadonlyMap<string, ClassicLive>> {
  if (assetIds.length === 0) {
    return new Map();
  }
  // One after the other: `db` may be the single client of a time-limited transaction (`F4.426`).
  const alarms = await readOpenAlarms(db, organizationId, assetIds);
  const bound = await db.query<{ asset_id: string; keys: string[] }>(
    `
    SELECT ap.asset_id, array_agg(ap.point_key ORDER BY ap.point_key) AS keys
    FROM bms.asset_points ap
    WHERE ap.asset_id = ANY($1::uuid[])
      AND ap.organization_id = $2
      AND ap.active = true
      AND ap.point_key = ANY($3::text[])
    GROUP BY ap.asset_id
    `,
    [assetIds, organizationId, [...new Set(pointKeys)]],
  );
  const keys = new Map(bound.rows.map((row) => [row.asset_id, row.keys]));
  return new Map(assetIds.map((id) => [id, { openAlarms: alarms.get(id) ?? [], boundPoints: keys.get(id) ?? [] }]));
}

/**
 * The open alarms of the assets a classic drawing shows, most severe
 * first and at most `MIMIC_OPEN_ALARMS_MAX` per asset, each with its rule's point key and operator
 * and whether it is acknowledged.
 * A plate lights its limit lamps from these, so the alarm rules stay the one source of a limit.
 *
 * `FLEET_POOL` bypasses row security, so `organization_id = $2` on both
 * tables is the isolation (ADR 0043 Amendment 3), and the ids are already the caller's readable ones.
 */
async function readOpenAlarms(
  db: ReadDb,
  organizationId: string,
  assetIds: readonly string[],
): Promise<ReadonlyMap<string, MimicOpenAlarm[]>> {
  const byAsset = new Map<string, MimicOpenAlarm[]>();
  const { rows } = await db.query<OpenAlarmRow>(
    `
    SELECT sa.id AS asset_id, oa.severity, oa.tone, oa.label, oa.message, oa.raised_at, oa.point_key, oa.operator, oa.acknowledged
    FROM unnest($1::uuid[]) AS sa(id)
    CROSS JOIN LATERAL (
      SELECT al.id, al.severity, s.tone, s.label, al.message, al.raised_at, s.rank, r.point_key, r.operator,
             al.acknowledged_at IS NOT NULL AS acknowledged
      FROM bms.alarms al
      INNER JOIN bms.alarm_severities s ON s.code = al.severity
      LEFT JOIN bms.automation_rules r ON r.id = al.rule_id AND r.organization_id = $2
      WHERE al.asset_id = sa.id
        AND al.organization_id = $2
        AND al.cleared_at IS NULL
      ORDER BY s.rank DESC, al.raised_at DESC, al.id ASC
      LIMIT ${MIMIC_OPEN_ALARMS_MAX}
    ) oa
    ORDER BY sa.id, oa.rank DESC, oa.raised_at DESC, oa.id ASC
    `,
    [assetIds, organizationId],
  );
  for (const row of rows) {
    const raisedAt = toIsoString(row.raised_at);
    if (raisedAt === null) continue;
    byAsset.set(row.asset_id, [
      ...(byAsset.get(row.asset_id) ?? []),
      {
        severity: row.severity,
        // The two casts restate `alarm_severities_tone_check` and the rule write contract.
        tone: row.tone as MimicOpenAlarm["tone"],
        label: row.label,
        message: row.message,
        raisedAt,
        pointKey: row.point_key,
        operator: row.operator as MimicOpenAlarm["operator"],
        acknowledged: row.acknowledged,
      },
    ]);
  }
  return byAsset;
}
