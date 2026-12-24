import type { GeneratedSiteAssetDto, MimicNodeAlarmDto, MimicNodeDto, MimicOpenAlarm, PointKeyStateMapDto } from "@bms/shared";

import type { SiteLiveReadings } from "../../hooks/use-site-live-readings";
import type { ClassicTemplateView } from "./build";

/** How the specs bend the fixture values. */
export type ClassicFixtureOptions = {
  /** Replaces a unit's fixture points; `null` removes every sample. */
  readonly override?: (unit: string, points: Readonly<Record<string, number>>) => Readonly<Record<string, number>> | null;
  readonly stale?: boolean;
  /** One point's own age in milliseconds, while its asset stays live. */
  readonly ages?: Readonly<Record<string, number>>;
  readonly alarms?: Readonly<Record<string, MimicNodeAlarmDto & Partial<Pick<MimicOpenAlarm, "pointKey" | "operator" | "acknowledged">>>>;
};

/** What the platform's breaker points mean (`bms.point_key_states`), which map no OFF contact. */
export const CLASSIC_FIXTURE_STATE_MAPS: readonly PointKeyStateMapDto[] = [
  { pointKey: "breaker_main", states: [{ value: 0, label: "Open", tone: "open" }, { value: 1, label: "Closed", tone: "closed" }] },
  { pointKey: "breaker_trip", states: [{ value: 1, label: "Tripped", tone: "tripped" }] },
];

const NOW = Date.parse("2026-12-23T10:00:00.000Z");

function fixtureAsset(unit: string, index: number): GeneratedSiteAssetDto {
  return {
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    code: unit,
    name: unit,
    assetRtuName: null,
    assetLocationName: null,
    domain: "water",
    latestTelemetryAt: null,
    freshness: "live",
    points: [],
  };
}

/** A view's fixture values as the resolved nodes and live readings the real scene takes. */
export function classicFixture(
  view: ClassicTemplateView,
  { override, stale = false, ages = {}, alarms = {} }: ClassicFixtureOptions = {},
): { readonly nodes: readonly MimicNodeDto[]; readonly readings: SiteLiveReadings } {
  const byAsset = new Map<string, Readonly<Record<string, number>>>();
  const nodes = Object.entries(view.roles).map(([unit, roleCode], i): MimicNodeDto => {
    const points = view.sample[unit] ?? {};
    const asset = fixtureAsset(unit, i);
    const shown = override === undefined ? points : override(unit, points);
    if (shown !== null) {
      byAsset.set(asset.id, shown);
    }
    const alarm = alarms[unit];
    const topAlarm = alarm ?? null;
    return {
      key: unit,
      label: unit,
      roleCode,
      asset,
      memberCount: 1,
      activeAlarms: topAlarm === null ? 0 : 1,
      topAlarm,
      statePoints: CLASSIC_FIXTURE_STATE_MAPS.flatMap(({ pointKey }) =>
        points[pointKey] === undefined ? [] : [{ pointKey, name: null, unit: null, headlineRank: null, latest: null }],
      ),
      members: [],
      openAlarms: alarm === undefined ? [] : [{ pointKey: null, operator: null, acknowledged: false, ...alarm }],
      boundPoints: Object.keys(points),
    };
  });
  const atMs = stale ? NOW - 3_600_000 : NOW;
  const readings: SiteLiveReadings = {
    nowMs: NOW,
    pointLatest: (assetId, { pointKey }) => {
      const value = byAsset.get(assetId)?.[pointKey];
      const at = atMs - (ages[pointKey] ?? 0);
      return value === undefined ? null : { value, time: new Date(at).toISOString(), atMs: at };
    },
    assetLastSeenMs: (asset) => (byAsset.has(asset.id) ? atMs : null),
  };
  return { nodes, readings };
}
