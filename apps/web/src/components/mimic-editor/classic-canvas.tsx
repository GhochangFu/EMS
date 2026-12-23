import type { MimicClassicItem, MimicClassicPipe } from "@bms/shared";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { classicItemBox, clientDelta, clientPoint, resizable } from "../../lib/mimic-classic-editor-geometry";
import {
  addClassicPipe,
  moveClassicItem,
  rerouteClassicPipe,
  resizeClassicItem,
  type ClassicSelection,
} from "../../lib/mimic-classic-editor";
import { movePoint, moveRun, tidyRoute, type RoutePoint } from "../../lib/mimic-classic-route";
import type { EditorAction, EditorLayout } from "../../lib/mimic-editor";
import { NO_READINGS } from "../../lib/mimic-no-readings";
import { ClassicLegend } from "../widgets/mimic-classic-legend";
import { MimicClassicScene } from "../widgets/mimic-classic-scene";

type Delta = { readonly dx: number; readonly dy: number };
type Drag = { readonly startX: number; readonly startY: number; readonly edit: (delta: Delta) => (layout: EditorLayout) => EditorLayout; last: Delta };

export type ClassicCanvasProps = {
  layout: EditorLayout;
  dispatch: (action: EditorAction) => void;
  selected: ClassicSelection | null;
  onSelect: (selection: ClassicSelection | null) => void;
  /** Each click adds a corner; a double click or Enter ends the pipe, Escape drops it. */
  drawing: boolean;
  onDrawingDone: () => void;
};

const HANDLE = 9;
const NO_MOVE: Delta = { dx: 0, dy: 0 };

/** Drawn over by plates and equipment, so boxes and tanks take a click last. */
const DEPTH: Readonly<Record<MimicClassicItem["type"], number>> = { box: 0, vessel: 1, equipment: 2, breaker: 2, arrow: 3, text: 3, plate: 4 };

const runsOf = (pipe: MimicClassicPipe) => pipe.points.slice(1).map((to, i) => ({ from: pipe.points[i] as RoutePoint, to, i }));

/**
 * `F4.427` / ADR 0145 (proposed) — the classic drawing's editing surface: the dashboard's own scene
 * with an overlay of hit areas. An item moves by its box and resizes from its corner; a selected
 * pipe shows a handle on each corner, and any of its runs drags sideways.
 *
 * As in `canvas.tsx`, a drag captures the pointer, previews every frame from the layout it began
 * on, and ends as one history entry; hit areas are unpainted with `pointerEvents="all"`. jsdom has
 * no layout, so its specs give the element a measured rect.
 */
export function ClassicCanvas({ layout, dispatch, selected, onSelect, drawing: pipeMode, onDrawingDone }: ClassicCanvasProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const surface = useRef<SVGSVGElement | null>(null);
  const drag = useRef<Drag | null>(null);
  const [route, setRoute] = useState<readonly RoutePoint[]>([]);
  const drawing = layout.classic;

  useEffect(() => {
    if (!pipeMode) setRoute([]);
  }, [pipeMode]);

  function finish(points: readonly RoutePoint[]): void {
    const { layout: next, key } = addClassicPipe(layout, points);
    if (key !== null) {
      dispatch({ type: "edit", edit: () => next });
      onSelect({ kind: "pipe", key });
    }
    setRoute([]);
    onDrawingDone();
  }

  useEffect(() => {
    if (!pipeMode) return undefined;
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === "Enter" && !(event.target instanceof HTMLButtonElement)) finish(route);
      if (event.key === "Escape") {
        setRoute([]);
        onDrawingDone();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (drawing === undefined) return null;
  const { canvas } = drawing;
  const rectOf = () => ref.current?.getBoundingClientRect() ?? { width: 0, height: 0, left: 0, top: 0 };

  function begin(event: ReactPointerEvent<SVGElement>, selection: ClassicSelection, edit: Drag["edit"]): void {
    event.stopPropagation();
    onSelect(selection);
    // The surface holds the pointer, never the handle: a corner that straightens away mid-drag unmounts.
    if (typeof surface.current?.setPointerCapture === "function") surface.current.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startY: event.clientY, edit, last: NO_MOVE };
  }

  function onPointerMove(event: ReactPointerEvent<SVGElement>): void {
    const current = drag.current;
    if (current === null) return;
    const delta = clientDelta(event.clientX - current.startX, event.clientY - current.startY, rectOf(), canvas);
    if (delta.dx === current.last.dx && delta.dy === current.last.dy) return;
    current.last = delta;
    dispatch({ type: "edit", edit: current.edit(delta), drag: true });
  }

  function end(keep: boolean): void {
    const current = drag.current;
    drag.current = null;
    if (current === null || (current.last.dx === 0 && current.last.dy === 0 && keep)) {
      // A plain click, or a drag that came back: the no-change arm restores and pushes nothing.
      if (current !== null) dispatch({ type: "edit", edit: (l) => l });
      return;
    }
    dispatch({ type: "edit", edit: keep ? current.edit(current.last) : (l) => l });
  }

  /** A click takes the focus nowhere by itself, so a label still being typed is committed first. */
  function commitDraft(): void {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  function addCorner(event: ReactPointerEvent<SVGElement>): void {
    const rect = rectOf();
    const p = clientPoint(event.clientX - rect.left, event.clientY - rect.top, rect, canvas);
    if (p === null) return;
    const last = route.at(-1);
    // A click close to straight from the last corner is meant straight.
    const snapped = last === undefined ? p : Math.abs(p.x - last.x) <= 5 ? { x: last.x, y: p.y } : Math.abs(p.y - last.y) <= 5 ? { x: p.x, y: last.y } : p;
    setRoute(tidyRoute([...route, snapped]));
  }

  const items = [...drawing.items].sort((a, b) => DEPTH[a.type] - DEPTH[b.type]);
  const item = selected?.kind === "item" ? drawing.items.find((i) => i.key === selected.key) : undefined;
  const pipe = selected?.kind === "pipe" ? drawing.pipes.find((p) => p.key === selected.key) : undefined;
  const box = item === undefined ? null : classicItemBox(item);

  return (
    <>
    <div
      ref={ref}
      data-testid="classic-editor-canvas"
      data-pipe-mode={pipeMode ? "true" : "false"}
      className="surface-pressed relative w-full"
      style={{ aspectRatio: `${canvas.w} / ${canvas.h}` }}
    >
      <MimicClassicScene title="Classic drawing editor" drawing={drawing} nodes={[]} readings={NO_READINGS} motion={false} />
      <svg
        ref={surface}
        data-testid="classic-editor-surface"
        onPointerDownCapture={commitDraft}
        onPointerMove={onPointerMove}
        onPointerUp={() => end(true)}
        onLostPointerCapture={() => end(true)}
        onPointerCancel={() => end(false)}
        viewBox={`${canvas.x} ${canvas.y} ${canvas.w} ${canvas.h}`}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
        className="absolute inset-0 h-full w-full"
      >
        <rect
          data-testid="classic-editor-background"
          x={canvas.x}
          y={canvas.y}
          width={canvas.w}
          height={canvas.h}
          fill="none"
          pointerEvents="all"
          onPointerDown={() => onSelect(null)}
        />
        {drawing.pipes.map((p) => (
          <path
            key={p.key}
            data-testid="classic-editor-pipe-hit"
            data-pipe-key={p.key}
            d={`M${p.points.map((q) => `${q.x} ${q.y}`).join(" L")}`}
            fill="none"
            strokeWidth={Math.max(12, (p.width ?? 5) + 6)}
            pointerEvents="stroke"
            className="cursor-pointer"
            onPointerDown={(event) => {
              event.stopPropagation();
              onSelect({ kind: "pipe", key: p.key });
            }}
          />
        ))}
        {items.map((i) => {
          const b = classicItemBox(i);
          return (
            <rect
              key={i.key}
              data-testid="classic-editor-hit"
              data-item-key={i.key}
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              fill="none"
              strokeWidth={6}
              // A frame is taken by its edge, so what stands inside it stays in reach.
              pointerEvents={i.type === "box" && i.solid !== true ? "stroke" : "all"}
              className="cursor-move"
              onPointerDown={(event) => begin(event, { kind: "item", key: i.key }, ({ dx, dy }) => (l) => moveClassicItem(l, i.key, dx, dy))}
            />
          );
        })}
        {item !== undefined && box !== null ? (
          <>
            <rect
              data-testid="classic-editor-selection"
              x={box.x - 3}
              y={box.y - 3}
              width={box.w + 6}
              height={box.h + 6}
              fill="none"
              strokeWidth={2}
              strokeDasharray="5 3"
              pointerEvents="none"
              className="stroke-accent"
            />
            {resizable(item) === "none" ? null : (
              <rect
                data-testid="classic-editor-resize"
                x={box.x + box.w - 3}
                y={box.y + box.h - 3}
                width={HANDLE}
                height={HANDLE}
                pointerEvents="all"
                className="cursor-se-resize fill-accent"
                onPointerDown={(event) => begin(event, { kind: "item", key: item.key }, ({ dx, dy }) => (l) => resizeClassicItem(l, item.key, dx, dy))}
              />
            )}
          </>
        ) : null}
        {pipe === undefined ? null : (
          <g data-testid="classic-editor-pipe-selection">
            {runsOf(pipe).map(({ from, to, i }) => (
              <path
                key={`run-${i}`}
                data-testid="classic-editor-run"
                d={`M${from.x} ${from.y} L${to.x} ${to.y}`}
                fill="none"
                strokeWidth={10}
                pointerEvents="stroke"
                className={from.y === to.y ? "cursor-ns-resize stroke-accent opacity-40" : "cursor-ew-resize stroke-accent opacity-40"}
                onPointerDown={(event) =>
                  begin(event, { kind: "pipe", key: pipe.key }, (delta) => (l) => rerouteClassicPipe(l, pipe.key, (points) => moveRun(points, i, delta)))
                }
              />
            ))}
            {pipe.points.map((p, i) => (
              <rect
                key={`corner-${i}`}
                data-testid="classic-editor-corner"
                x={p.x - HANDLE / 2}
                y={p.y - HANDLE / 2}
                width={HANDLE}
                height={HANDLE}
                strokeWidth={1.5}
                pointerEvents="all"
                className="cursor-move fill-surface stroke-accent"
                onPointerDown={(event) =>
                  begin(event, { kind: "pipe", key: pipe.key }, ({ dx, dy }) => (l) =>
                    rerouteClassicPipe(l, pipe.key, (points) => movePoint(points, i, { x: (points[i]?.x ?? 0) + dx, y: (points[i]?.y ?? 0) + dy })),
                  )
                }
              />
            ))}
          </g>
        )}
        {pipeMode ? (
          <>
            <rect
              data-testid="classic-editor-draw"
              x={canvas.x}
              y={canvas.y}
              width={canvas.w}
              height={canvas.h}
              fill="none"
              pointerEvents="all"
              className="cursor-crosshair"
              onPointerDown={addCorner}
              // Its two presses have added the last corner once: the second stands on the first.
              onDoubleClick={() => {
                if (route.length >= 2) finish(route);
              }}
            />
            {route.length === 0 ? null : (
              <g pointerEvents="none">
                <path data-testid="classic-editor-route" d={`M${route.map((q) => `${q.x} ${q.y}`).join(" L")}`} fill="none" strokeWidth={3} strokeDasharray="6 4" className="stroke-info" />
                {route.map((q, i) => (
                  <circle key={i} cx={q.x} cy={q.y} r={4} className="fill-info" />
                ))}
              </g>
            )}
          </>
        ) : null}
      </svg>
    </div>
    <ClassicLegend drawing={drawing} />
    </>
  );
}
