import type { MimicClassicDrawing, MimicLayoutWidgetNodesDto, PointKeyStateMapDto } from "@bms/shared";

import type { SiteLiveReadings } from "../../hooks/use-site-live-readings";
import { classicItemBox } from "../../lib/mimic-classic-editor-geometry";
import { ClassicLegend } from "../widgets/mimic-classic-legend";
import { MimicClassicScene } from "../widgets/mimic-classic-scene";

export type ClassicPreviewCanvasProps = {
  entry: MimicLayoutWidgetNodesDto;
  drawing: MimicClassicDrawing;
  readings: SiteLiveReadings;
  stateMaps: readonly PointKeyStateMapDto[];
  /** The selected unit's key. */
  selected: string | null;
  onSelect: (key: string | null) => void;
};

/**
 * `F4.427` — "Preview with site" for a classic drawing: the dashboard's own scene over the site's live
 * values, read-only. As in `mimic-preview-canvas.tsx`, each item that reads an asset is a button in the
 * Tab order over the image, and picks the unit the inspector then describes.
 */
export function ClassicPreviewCanvas({ entry, drawing, readings, stateMaps, selected, onSelect }: ClassicPreviewCanvasProps) {
  const { canvas } = drawing;
  const live = drawing.items.flatMap((item) => ("source" in item && item.source !== undefined ? [{ item, unit: item.source.unit }] : []));
  return (
    <>
    <div data-testid="classic-preview-canvas" className="surface-pressed relative w-full" style={{ aspectRatio: `${canvas.w} / ${canvas.h}` }}>
      <MimicClassicScene title="Layout preview" drawing={drawing} nodes={entry.nodes} readings={readings} stateMaps={stateMaps} />
      <svg
        viewBox={`${canvas.x} ${canvas.y} ${canvas.w} ${canvas.h}`}
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label="Items in the layout preview"
        className="absolute inset-0 h-full w-full"
      >
        <rect x={canvas.x} y={canvas.y} width={canvas.w} height={canvas.h} fill="none" pointerEvents="all" onClick={() => onSelect(null)} />
        {live.map(({ item, unit }) => {
          const box = classicItemBox(item);
          const name = item.type === "plate" ? item.tag : item.label;
          return (
            <rect
              key={item.key}
              data-testid="classic-preview-hit"
              data-item-key={item.key}
              role="button"
              tabIndex={0}
              aria-label={name ?? item.key}
              aria-pressed={unit === selected}
              x={box.x}
              y={box.y}
              width={box.w}
              height={box.h}
              fill="none"
              pointerEvents="all"
              vectorEffect="non-scaling-stroke"
              strokeWidth={unit === selected ? 2 : undefined}
              className={`cursor-pointer outline-none focus-visible:stroke-focus focus-visible:stroke-2 ${unit === selected ? "stroke-accent" : ""}`}
              onClick={() => onSelect(unit)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(unit);
                } else if (event.key === "Escape") {
                  onSelect(null);
                }
              }}
            />
          );
        })}
      </svg>
    </div>
    <ClassicLegend drawing={drawing} motion />
    </>
  );
}
