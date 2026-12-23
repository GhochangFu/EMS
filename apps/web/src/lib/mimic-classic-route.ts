/**
 * `F4.427` / ADR 0145 (proposed) — the arithmetic of a pipe's route. Every run is horizontal or
 * vertical, so each edit here ends in a route the contract takes: a moved corner takes its
 * neighbours along, and an end that is not moved never moves.
 */

export type RoutePoint = { readonly x: number; readonly y: number };

const same = (a: RoutePoint, b: RoutePoint): boolean => a.x === b.x && a.y === b.y;

/** The route with an elbow in every slanted run, no repeated point and no corner on a straight run. */
export function tidyRoute(points: readonly RoutePoint[]): readonly RoutePoint[] {
  const out: RoutePoint[] = [];
  const push = (p: RoutePoint): void => {
    const last = out.at(-1);
    if (last !== undefined && same(last, p)) return;
    const before = out.at(-2);
    const straight = before !== undefined && last !== undefined && ((before.x === last.x && last.x === p.x) || (before.y === last.y && last.y === p.y));
    if (straight) out.pop();
    // Popping the middle of a run that doubled back can leave `p` on the point before it.
    const now = out.at(-1);
    if (now === undefined || !same(now, p)) out.push({ x: p.x, y: p.y });
  };
  for (const p of points) {
    const last = out.at(-1);
    if (last !== undefined && last.x !== p.x && last.y !== p.y) {
      push({ x: p.x, y: last.y });
    }
    push(p);
  }
  return out;
}

/** Moves one point. A corner beside it slides along so its other run stays straight; an end stays put. */
export function movePoint(points: readonly RoutePoint[], index: number, to: RoutePoint): readonly RoutePoint[] {
  const at = points[index];
  if (at === undefined) return points;
  const out = points.map((p) => ({ ...p }));
  out[index] = { ...to };
  const slide = (beside: number): void => {
    const other = points[beside];
    if (other === undefined || beside === 0 || beside === points.length - 1) return;
    out[beside] = other.y === at.y ? { x: other.x, y: to.y } : { x: to.x, y: other.y };
  };
  slide(index - 1);
  slide(index + 1);
  return tidyRoute(out);
}

/** Moves the run from `index` to the next point across itself; an end run gets an elbow. */
export function moveRun(points: readonly RoutePoint[], index: number, delta: { readonly dx: number; readonly dy: number }): readonly RoutePoint[] {
  const a = points[index];
  const b = points[index + 1];
  if (a === undefined || b === undefined) return points;
  const [dx, dy] = a.y === b.y ? [0, delta.dy] : [delta.dx, 0];
  if (dx === 0 && dy === 0) return points;
  const shift = (p: RoutePoint): RoutePoint => ({ x: p.x + dx, y: p.y + dy });
  return tidyRoute([
    ...points.slice(0, index),
    ...(index === 0 ? [a] : []),
    shift(a),
    shift(b),
    ...(index + 1 === points.length - 1 ? [b] : []),
    ...points.slice(index + 2),
  ]);
}

/** Drops a corner; its neighbours join through an elbow. An end cannot be dropped below two points. */
export function removePoint(points: readonly RoutePoint[], index: number): readonly RoutePoint[] {
  const next = tidyRoute(points.filter((_, i) => i !== index));
  return next.length < 2 ? points : next;
}
