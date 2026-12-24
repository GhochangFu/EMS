import type { ReactNode } from "react";

import type { MimicClassicDrawing } from "@bms/shared";

import { classicLegend, type ClassicLegendMark } from "../../lib/mimic-classic-legend";
import { ClassicModeMark } from "./mimic-classic-mode-mark";

const LINE = "M0 8 H26";

function draw(mark: ClassicLegendMark): ReactNode {
  switch (mark.kind) {
    case "round":
    case "square":
      return (
        <>
          {mark.kind === "round" ? (
            <circle cx={8} cy={8} r={7} strokeDasharray={mark.dashed === true ? "3 2" : undefined} className={`${mark.paint.fill} stroke-ink`} />
          ) : (
            <rect x={1} y={1} width={14} height={14} className={`${mark.paint.fill} stroke-ink`} />
          )}
          <text x={8} y={11.6} textAnchor="middle" fontSize={10} fontWeight={700} className={mark.paint.ink}>
            {mark.letter}
          </text>
        </>
      );
    case "alarm":
      return (
        <>
          <path d="M8 1 L15 15 H1 Z" className={mark.paint.fill} />
          <text x={8} y={13.4} textAnchor="middle" fontSize={10} fontWeight={700} className={mark.paint.ink}>
            !
          </text>
        </>
      );
    case "local":
    case "manual":
      return (
        <g transform="translate(1 1) scale(1.25)">
          <ClassicModeMark mode={mark.kind} />
        </g>
      );
    case "flowing":
    case "still":
      return (
        <>
          <path d={LINE} strokeWidth={7} className="stroke-ink" />
          <path d={LINE} strokeWidth={5} className="stroke-surface" />
          <path d={LINE} strokeWidth={5} className={mark.kind === "still" ? `${mark.line} opacity-40` : mark.line} />
          {mark.kind === "still" ? null : <path d={LINE} strokeWidth={3} strokeDasharray="5 5" className="stroke-surface" />}
        </>
      );
    case "flow-unknown":
      return <path d={LINE} strokeWidth={5} strokeDasharray="3 4" className="stroke-scada-unknown" />;
  }
}

/** What a blink means, only for a viewer who sees one. */
const blinkWords = (words: string | undefined): ReactNode => (words === undefined ? null : <span className="motion-reduce:hidden"> {words}</span>);

/**
 * `F4.427` / ADR 0145 — the legend under every classic drawing (owner, 2026-12-23): what its
 * colours, letters and marks mean. It is text beside the image, so it keeps its size when the drawing
 * is small, and it wraps; in a very low tile it scrolls and the drawing keeps most of the height.
 */
export function ClassicLegend({ drawing, motion = false }: { readonly drawing: MimicClassicDrawing; readonly motion?: boolean }) {
  const groups = classicLegend(drawing, motion);
  if (groups.length === 0) return null;
  return (
    <dl
      data-testid="classic-legend"
      aria-label="Legend"
      className="flex max-h-[35%] shrink-0 flex-wrap items-center justify-center gap-x-4 gap-y-1 overflow-y-auto px-2 py-1 text-3xs text-ink"
    >
      {groups.map(({ title, blink, entries }) => (
        <div key={title} className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <dt className="font-semibold text-ink-muted">
            {title}
            {blinkWords(blink)}
          </dt>
          {entries.map(({ text, blink: says, mark }) => {
            const wide = mark.kind === "flowing" || mark.kind === "still" || mark.kind === "flow-unknown";
            return (
              <dd key={text} className="flex items-center gap-1 whitespace-nowrap">
                <svg viewBox={wide ? "0 0 26 16" : "0 0 16 16"} width={wide ? 24 : 15} height={15} aria-hidden="true" strokeWidth={1}>
                  {draw(mark)}
                </svg>
                <span>
                  {text}
                  {blinkWords(says)}
                </span>
              </dd>
            );
          })}
        </div>
      ))}
    </dl>
  );
}
