import { useMemo } from "react";

import type { DashboardWidgetDto, MimicConfig, MimicWidgetNodesDto } from "@bms/shared";

import { useMimicNodes } from "../../hooks/use-mimic-nodes";
import { useSiteLiveReadings } from "../../hooks/use-site-live-readings";
import { mimicViewFor } from "../../lib/mimic";
import { EMPTY_GEOMETRY, layoutGeometry, presetGeometry, type MimicGeometry } from "../../lib/mimic-geometry";
import type { WidgetStatus } from "../../lib/widget-catalog";
import { widgetTitle } from "../../lib/widget-value";
import { NO_STATE_MAPS } from "../widgets/mimic-scene";
import { MIMIC_FRAME_CHROME_PX, MimicWidget, NO_MIMIC_NODES } from "../widgets/mimic-widget";
import { useCanvasTileAspect } from "./dashboard-canvas";

type MimicWidgetLiveProps = {
  widget: Extract<DashboardWidgetDto, { widgetType: "mimic" }>;
  dashboardId: string;
};

/**
 * `F3.32c` (ADR 0081, plan D10) — what a mimic widget draws. The resolver's entry decides, by its
 * `source`: it carries the layout's geometry, and it answers for the config the server read. With
 * no entry (saved after the read, or skipped by the server) a preset config still draws its
 * preset, every node unresolved; a layout config has no geometry to draw until the read has one.
 */
function geometryFor(entry: MimicWidgetNodesDto | undefined, config: MimicConfig): MimicGeometry {
  if (entry !== undefined) {
    return entry.source === "layout" ? layoutGeometry(entry.layout) : presetGeometry(entry.preset, config.glyphSet);
  }
  // `F4.352`: the glyph set picks the preset's isometric node glyphs (the PHE tower and gateway).
  return config.source === "preset" ? presetGeometry(config.preset, config.glyphSet) : EMPTY_GEOMETRY;
}

/**
 * `F3.32` U4 — one `mimic` widget's live binding (ADR 0079, plan D1/D2).
 *
 * - **One read per dashboard** (`useMimicNodes`, keyed on `dashboardId`), refetched every 30 s;
 *   this widget picks its own entry by `widgetId`. A widget the response does not list (saved
 *   after the read, or a row the server could not parse) draws every node "Not assigned".
 * - **The geometry follows the entry's `source`** (`geometryFor`, `F3.32c`), memoised on the
 *   entry so a layout is not rebuilt each render.
 * - **F3.68's overlay, unchanged**: the assigned assets go to `useSiteLiveReadings` as a
 *   synthetic view, memoised on the read so the hook's clamp memo is not rerun each render. The
 *   socket is keyed on the widget, so two mimics each track their own assets.
 * - **`F3.74`**: the read's `stateMaps` and a preset config's `compact` go to the scene; the
 *   view (`mimicViewFor`) also tracks every fan-out member and every state point.
 * - The frame shows loading until the first answer and the error line only when there is none —
 *   a failed 30 s refetch keeps the last good drawing.
 */
export function MimicWidgetLive({ widget, dashboardId }: MimicWidgetLiveProps) {
  const query = useMimicNodes(dashboardId);
  const entry = query.data?.widgets.find((w) => w.widgetId === widget.id);
  const resolvedAt = query.data?.resolvedAt ?? "";
  const view = useMemo(() => mimicViewFor(entry, resolvedAt), [entry, resolvedAt]);
  const readings = useSiteLiveReadings(widget.id, view, query.dataUpdatedAt);
  const geometry = useMemo(() => geometryFor(entry, widget.config), [entry, widget.config]);
  // `F4.427` (ADR 0145, proposed): a layout's classic drawing replaces the cards. An absent one
  // leaves every line below as it was.
  const classic = entry?.source === "layout" ? entry.layout?.classic : undefined;
  const drawn = classic === undefined ? { width: geometry.width, height: geometry.height } : { width: classic.canvas.w, height: classic.canvas.h };
  // `F3.73` critique fixes — a view canvas gives this tile a minimum height from the drawing's
  // aspect (`F3.77` follow-up; it was rows), capped on the wall. The builder ignores the report.
  useCanvasTileAspect(
    drawn.width > 0 && drawn.height > 0
      ? { ratio: drawn.height / drawn.width, chromePx: MIMIC_FRAME_CHROME_PX }
      : null,
  );

  const status: WidgetStatus = query.data !== undefined ? "ready" : query.isError ? "error" : "loading";

  return (
    <MimicWidget
      title={widgetTitle(widget.title, widget.widgetType)}
      status={status}
      geometry={geometry}
      nodes={entry?.nodes ?? NO_MIMIC_NODES}
      readings={readings}
      stateMaps={query.data?.stateMaps ?? NO_STATE_MAPS}
      compact={widget.config.source === "preset" && widget.config.compact === true}
      expandable
      // F4.344 (ADR 0120 decision 5): the live tile is the one place the glyphs move; the
      // widget's switch turns them off. Absent or `true` is on, only `false` is off.
      motion={widget.config.motion !== false}
      // F4.345 (ADR 0121 decision 5): both arms carry the glyph set; absent is core.
      glyphSet={widget.config.glyphSet}
      classic={classic}
    />
  );
}
