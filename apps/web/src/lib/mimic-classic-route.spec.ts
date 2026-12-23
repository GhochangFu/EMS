import { expect } from "vitest";

import { movePoint, moveRun, removePoint, tidyRoute, type RoutePoint } from "./mimic-classic-route";

/** `F4.427` / ADR 0145 (proposed) — a pipe's route. Entry point: `mimic-classic-route.test.ts` (ADR 0014). */
const route = (...xy: number[]): RoutePoint[] => Array.from({ length: xy.length / 2 }, (_, i) => ({ x: xy[i * 2] ?? 0, y: xy[i * 2 + 1] ?? 0 }));
const L = route(0, 0, 100, 0, 100, 50, 200, 50);

/** The contract's rule, restated: every run is horizontal or vertical and has a length. */
function square(points: readonly RoutePoint[]): void {
  points.slice(1).forEach((p, i) => {
    const a = points[i] as RoutePoint;
    expect((a.x === p.x) !== (a.y === p.y), JSON.stringify(points)).toBe(true);
  });
}

export function aSlantedRunGetsAnElbow(): void {
  expect(tidyRoute(route(0, 0, 50, 30))).toEqual(route(0, 0, 50, 0, 50, 30));
}

export function repeatedAndStraightPointsAreDropped(): void {
  expect(tidyRoute(route(0, 0, 0, 0, 40, 0, 100, 0, 100, 50))).toEqual(route(0, 0, 100, 0, 100, 50));
  expect(tidyRoute(route(0, 0, 0, 0))).toEqual(route(0, 0));
}

export function aMovedCornerKeepsTheRunsSquareAndTheEndsStill(): void {
  const moved = movePoint(L, 1, { x: 80, y: 20 });
  square(moved);
  // The first point is an end, so the corner beside it moves along its own run only.
  expect(moved).toEqual(route(0, 0, 80, 0, 80, 50, 200, 50));
}

export function aMovedEndTakesItsCornerAlong(): void {
  expect(movePoint(L, 3, { x: 220, y: 70 })).toEqual(route(0, 0, 100, 0, 100, 70, 220, 70));
}

export function aMovedRunSlidesAcrossItself(): void {
  expect(moveRun(L, 1, { dx: 10, dy: 99 })).toEqual(route(0, 0, 110, 0, 110, 50, 200, 50));
  const first = moveRun(L, 0, { dx: 99, dy: -20 });
  square(first);
  expect(first[0], "an end stays on its equipment").toEqual({ x: 0, y: 0 });
}

export function aDroppedCornerLeavesARoute(): void {
  const dropped = removePoint(L, 1);
  square(dropped);
  expect([dropped[0], dropped.at(-1)]).toEqual([L[0], L[3]]);
  const two = route(0, 0, 10, 0);
  expect(removePoint(two, 1), "two points are the least a pipe has").toEqual(two);
}
