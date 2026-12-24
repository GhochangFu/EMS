import type { CSSProperties, ReactNode } from "react";

type ClassicRotorProps = {
  readonly by: "spin" | "turn" | "belt" | "slide";
  /** For `slide`: how far one cycle moves, in the artwork's own units. */
  readonly dx?: number;
  readonly dy?: number;
  /** The window the moving part is seen through, `[x, y, w, h]`: a nested SVG clips without an id. */
  readonly window?: readonly [number, number, number, number];
  readonly children: ReactNode;
};

const MOTION: Readonly<Record<ClassicRotorProps["by"], string>> = {
  spin: "classic-spin",
  turn: "classic-turn",
  belt: "classic-belt",
  slide: "classic-slide",
};

/**
 * `F4.427` / ADR 0145 Amendment 1 — the part of an artwork that moves while its drive runs. The motion
 * is CSS alone (`index.css`), so it costs no render, and reduced motion holds it still. `spin` and
 * `turn` go round the part's own box, so what is inside must be even about its centre.
 */
export function ClassicRotor({ by, dx = 0, dy = 0, window, children }: ClassicRotorProps) {
  const style = by === "slide" ? ({ "--classic-dx": `${dx}px`, "--classic-dy": `${dy}px` } as CSSProperties) : undefined;
  const part = (
    <g data-testid="classic-rotor" className={MOTION[by]} style={style}>
      {children}
    </g>
  );
  if (window === undefined) return part;
  const [x, y, w, h] = window;
  return (
    <svg x={x} y={y} width={w} height={h} viewBox={`${x} ${y} ${w} ${h}`} overflow="hidden">
      {part}
    </svg>
  );
}
