import type { MimicClassicDrawing, MimicClassicItem, MimicClassicPlate } from "@bms/shared";

import type { RenderedRect } from "./mimic-editor-geometry";
import type { Box } from "./mimic-editor";

/** A plate's fixed heights, in drawing pixels, which the plate draws from too. */
export const CLASSIC_PLATE = { head: 14, row: 16, lamps: 12, cellLabel: 11 } as const;

/** How an item can be resized: a plate's height comes from its rows, and a text has no box. */
export function resizable(item: MimicClassicItem): "both" | "width" | "none" {
  return item.type === "text" ? "none" : item.type === "plate" ? "width" : "both";
}

/** A plate's rows: their height, and the height of the labels over side-by-side cells. */
export function plateRowsHeight(item: Pick<MimicClassicPlate, "across" | "rows">): { readonly labels: number; readonly rows: number } {
  if (item.across !== true) return { labels: 0, rows: item.rows.length * CLASSIC_PLATE.row };
  return { labels: item.rows.some((r) => r.label !== undefined && r.lamp === undefined) ? CLASSIC_PLATE.cellLabel : 0, rows: CLASSIC_PLATE.row };
}

/** `F4.427` — an item's box as the editor's hit area. A text's is estimated from its length. */
export function classicItemBox(item: MimicClassicItem): Box {
  if (item.type === "plate") {
    const { labels, rows } = plateRowsHeight(item);
    const h = (item.tag === undefined ? 0 : CLASSIC_PLATE.head) + labels + rows + (item.lamps === undefined ? 0 : CLASSIC_PLATE.lamps);
    return { x: item.x, y: item.y, w: item.w, h };
  }
  if (item.type === "text") {
    const w = Math.max(12, Math.round(item.text.length * 6.6));
    const x = item.anchor === "middle" ? item.x - Math.round(w / 2) : item.anchor === "end" ? item.x - w : item.x;
    return { x, y: item.y - 11, w, h: 15 };
  }
  return { x: item.x, y: item.y, w: item.w, h: item.h };
}

/** Screen pixels per drawing pixel for a canvas drawn `meet` in `rect`; `0` when unmeasured. */
export function classicScale(rect: RenderedRect, canvas: MimicClassicDrawing["canvas"]): number {
  return rect.width > 0 && rect.height > 0 ? Math.min(rect.width / canvas.w, rect.height / canvas.h) : 0;
}

/** A pointer's movement in client pixels as whole drawing pixels. */
export function clientDelta(dx: number, dy: number, rect: RenderedRect, canvas: MimicClassicDrawing["canvas"]): { readonly dx: number; readonly dy: number } {
  const scale = classicScale(rect, canvas);
  return scale === 0 ? { dx: 0, dy: 0 } : { dx: Math.round(dx / scale) + 0, dy: Math.round(dy / scale) + 0 };
}

/** A pointer's place on the drawing, from its offset inside the canvas element. */
export function clientPoint(offsetX: number, offsetY: number, rect: RenderedRect, canvas: MimicClassicDrawing["canvas"]): { readonly x: number; readonly y: number } | null {
  const scale = classicScale(rect, canvas);
  if (scale === 0) return null;
  const left = (rect.width - canvas.w * scale) / 2;
  const top = (rect.height - canvas.h * scale) / 2;
  return { x: Math.round(canvas.x + (offsetX - left) / scale), y: Math.round(canvas.y + (offsetY - top) / scale) };
}
