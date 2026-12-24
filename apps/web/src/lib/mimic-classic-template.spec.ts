import { expect } from "vitest";

import type { MimicClassicFlow, MimicClassicPipe } from "@bms/shared";
import { MIMIC_LAYOUT_BOUNDS, mimicClassicDrawingSchema, mimicClassicPipeFlows, putMimicLayoutBodySchema } from "@bms/shared/contracts";

import { startFromTemplate } from "./mimic-classic-editor";
import { combineClassicFlow } from "./mimic-classic-state";
import { CLASSIC_TEMPLATE, classicRoleItems } from "./mimic-classic-template";
import { emptyEditorLayout, toWriteBody } from "./mimic-editor";

/** `F4.427` / ADR 0145 — the seven sample views. Entry point: `mimic-classic-template.test.ts` (ADR 0014). */
const range = (role: string, count: number): string[] => Array.from({ length: count }, (_, i) => `${role}-${i + 1}`);

/** Every role today's seven drawings read, per dashboard tab, and each tab's size in cells. Written by hand, never from the views. */
const TODAY: readonly { readonly slug: string; readonly cells: readonly [number, number]; readonly roles: readonly string[] }[] = [
  {
    slug: "overview",
    cells: [172, 86],
    roles: [
      "stp-analyser-1", "stp-level-1", ...range("stp-pump", 4), "stp-pressure-5", "stp-flow-1", "stp-flow-2", ...range("stp-basin", 2), ...range("stp-blower", 3),
      "stp-level-4", "stp-chlorine-supply", "stp-flow-3", "stp-analyser-2", "stp-drive-1", "stp-level-3", "stp-level-2", "stp-drive-2", "stp-drive-3", "ht-panel",
    ],
  },
  {
    slug: "inlet",
    cells: [192, 131],
    roles: [
      ...range("stp-gate", 11), ...range("stp-screen", 2), "stp-level-1", ...range("stp-pump", 6), ...range("stp-pressure", 5), "stp-analyser-1", "stp-flow-1",
      ...range("stp-drive", 4), ...range("stp-conveyor", 2),
    ],
  },
  { slug: "sbr", cells: [176, 111], roles: [...range("stp-gate", 6), ...range("stp-blower", 3), "stp-flow-1", ...range("stp-pump", 4), ...range("stp-basin", 2), ...range("stp-decanter", 2)] },
  { slug: "sludge", cells: [176, 105], roles: [...range("stp-drive", 7), ...range("stp-gate", 5), ...range("stp-level", 2), ...range("stp-pump", 8), ...range("stp-level-switch", 2)] },
  {
    slug: "chlorination",
    cells: [172, 81],
    roles: [
      "stp-chlorine-supply", ...range("stp-gas-leak", 2), ...range("stp-pump", 6), ...range("stp-blower", 2), "stp-level-1", "stp-level-switch-1", "stp-flow-1",
      "stp-analyser-1", "load-feeder-breaker",
    ],
  },
  {
    slug: "electrical",
    cells: [164, 133],
    roles: [
      "ht-panel", "ht-incomer-breaker", ...range("stp-transformer", 2), "main-breaker", "mains-feeder-breaker", ...range("stp-dg", 2), "dg-breaker", "lt-panel",
      ...range("stp-ups", 3), ...range("stp-motor", 4),
    ],
  },
  { slug: "analog", cells: [148, 54], roles: [...range("stp-level", 4), ...range("stp-flow", 3), ...range("stp-pressure", 5), "stp-analyser-2"] },
];

const viewOf = (slug: string) => {
  const view = CLASSIC_TEMPLATE.find((v) => v.slug === slug);
  if (view === undefined) throw new Error(`no view ${slug}`);
  return view;
};

export function thereIsOneViewPerTabInTabOrder(): void {
  expect(CLASSIC_TEMPLATE.map((v) => v.slug)).toEqual(TODAY.map((t) => t.slug));
}

/** No current item is lost: each role has at least one item, and the view reads no other role. */
export function everyRoleOfTodayHasAnItem(): void {
  for (const { slug, roles } of TODAY) {
    const items = classicRoleItems(viewOf(slug));
    expect(roles.filter((role) => (items.get(role) ?? []).filter((name) => name !== "pipe flow").length === 0), `${slug}: roles with no item`).toEqual([]);
    expect([...items.keys()].filter((role) => !roles.includes(role)), `${slug}: roles today's drawing has not`).toEqual([]);
  }
}

export function everyViewKeepsItsTilesShape(): void {
  for (const { slug, cells } of TODAY) {
    const { cells: own, drawing } = viewOf(slug);
    expect([own.w, own.h], slug).toEqual(cells);
    expect([drawing.canvas.w, drawing.canvas.h], slug).toEqual([own.w * 6, own.h * 6]);
  }
}

/** The contract takes each view, and everything in it stands on its canvas. */
export function everyViewParsesAndStaysOnItsCanvas(): void {
  for (const { slug, drawing } of CLASSIC_TEMPLATE) {
    const parsed = mimicClassicDrawingSchema.safeParse(drawing);
    expect(parsed.success ? [] : parsed.error.issues, slug).toEqual([]);
    const { x, y, w, h } = drawing.canvas;
    const at = [...drawing.items, ...drawing.pipes.flatMap((p) => p.points.map((q) => ({ key: p.key, ...q })))];
    expect(at.filter((p) => p.x < x || p.y < y || p.x > x + w || p.y > y + h).map((p) => p.key), `${slug}: off the canvas`).toEqual([]);
  }
}

/** A view started in the builder is a body the save takes, under the default JSON limit (100 kB). */
export function everyViewCanBeSaved(): void {
  for (const view of CLASSIC_TEMPLATE) {
    const layout = startFromTemplate({ ...emptyEditorLayout(), name: view.label, slug: view.slug }, view, new Set(Object.values(view.roles)));
    const body = toWriteBody(layout);
    const parsed = putMimicLayoutBodySchema.safeParse({ ...body, version: 1 });
    expect(parsed.success ? [] : parsed.error.issues, view.slug).toEqual([]);
    expect(body.nodes.length, view.slug).toBeLessThanOrEqual(MIMIC_LAYOUT_BOUNDS.maxNodes);
    expect(JSON.stringify(body).length, `${view.slug}: bytes`).toBeLessThan(80_000);
  }
}

/** The repository is public: a sample view carries neutral tags only. */
export function noViewNamesAPlace(): void {
  const said = CLASSIC_TEMPLATE.flatMap((v) => v.drawing.items.flatMap((i) => (i.type === "plate" ? [i.tag] : i.type === "arrow" || i.type === "text" ? [i.text] : [i.label])));
  expect(said.filter((t) => t !== undefined && /\briver\b|\b[A-Z]{2,5}-?1\d{2}[A-Z]?\b/i.test(t))).toEqual([]);
}

/** What the imported plant has: the main UPS lacks three points, and two pump pairs have no auto/manual point. */
export function theSamplesHoldOnlyThePointsTheAssetsHave(): void {
  const points = (slug: string, unit: string): string[] => Object.keys(viewOf(slug).sample[unit.replace(/-/g, "_")] ?? {}).sort();
  expect(points("electrical", "stp-ups-1")).toEqual(["battery_low", "ups_status", "ups_trip"]);
  for (const n of [2, 3]) expect(points("electrical", `stp-ups-${n}`)).toEqual(expect.arrayContaining(["mains_fail", "on_battery", "on_line_mode"]));
  for (const slug of ["sludge", "chlorination"])
    for (const n of [5, 6]) expect(points(slug, `stp-pump-${n}`)).toEqual(["pump_status", "pump_trip", "remote_selected"]);
}

/** ADR 0145 Amendment 1, by hand: `valves + one of pumps` for each line with more than one source. */
const SHARED: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  overview: {
    header: "+ stp-pump-1 stp-pump-2 stp-pump-3 stp-pump-4",
    air_header: "+ stp-blower-1 stp-blower-2 stp-blower-3",
    feed_main: "+ stp-drive-2 stp-drive-3",
    cake_main: "+ stp-drive-2 stp-drive-3",
  },
  inlet: {
    chamber_out: "+ stp-gate-1 stp-gate-2 stp-gate-3",
    sump_in: "+ stp-gate-1 stp-gate-2 stp-gate-3",
    pretreat_out: "+ stp-gate-6 stp-gate-8",
    to_sbr_pipe: "+ stp-gate-10 stp-gate-11",
    header: "+ stp-pump-1 stp-pump-2 stp-pump-3 stp-pump-4",
    header_out: "stp-gate-5 + stp-pump-1 stp-pump-2 stp-pump-3 stp-pump-4",
    bypass_line: "stp-gate-4 + stp-pump-1 stp-pump-2 stp-pump-3 stp-pump-4",
  },
  sbr: {
    effluent_main: "+ stp-gate-1 stp-gate-4",
    air_header: "+ stp-blower-1 stp-blower-2 stp-blower-3",
    air_1: "stp-gate-3 + stp-blower-1 stp-blower-2 stp-blower-3",
    air_2: "stp-gate-6 + stp-blower-1 stp-blower-2 stp-blower-3",
    sludge_out: "+ stp-pump-2 stp-pump-4",
    decant_out: "+ stp-decanter-1 stp-decanter-2",
  },
  sludge: {
    chamber_header: "stp-gate-4 + stp-pump-1 stp-pump-2 stp-pump-3 stp-pump-4",
    sump_out: "+ stp-pump-5 stp-pump-6",
    feed_1: "stp-gate-2 + stp-pump-5",
    feed_2: "stp-gate-3 + stp-pump-6",
    dose_suction: "+ stp-pump-7 stp-pump-8",
    dose_main: "+ stp-pump-7 stp-pump-8",
    dose_up: "+ stp-pump-7 stp-pump-8",
  },
  chlorination: {
    caustic_suction: "+ stp-pump-3 stp-pump-4",
    caustic_main: "+ stp-pump-3 stp-pump-4",
    booster_suction: "+ stp-pump-1 stp-pump-2",
    booster_main: "+ stp-pump-1 stp-pump-2",
    utility_suction: "+ stp-pump-5 stp-pump-6",
    utility_main: "+ stp-pump-5 stp-pump-6",
  },
};

/** Each line more than one unit feeds or stops reads exactly those units, and no other line does. */
export function everySharedLineNamesItsValvesAndPumps(): void {
  for (const { slug, roles, drawing } of CLASSIC_TEMPLATE) {
    const said = drawing.pipes.flatMap((p) => {
      if (p.flowAll === undefined && p.flowAny === undefined) return [];
      const names = (flows: typeof p.flowAny): string => (flows ?? []).map((f) => roles[f.source.unit]).join(" ");
      return [[p.key, `${names([...(p.flow === undefined ? [] : [p.flow]), ...(p.flowAll ?? [])])} + ${names(p.flowAny)}`.trim()]];
    });
    expect(Object.fromEntries(said), slug).toEqual(SHARED[slug] ?? {});
  }
}

/** Each basin's bubbles follow its own air line. */
export function eachBasinNamesItsAirLine(): void {
  const basins = viewOf("sbr").drawing.items.flatMap((i) => (i.type === "vessel" ? [[i.key, i.airPipe]] : []));
  expect(basins).toEqual([["basin_1", "air_1"], ["basin_2", "air_2"]]);
}

/** A site puts five-letter tags on the overview's four pumps: at 33 px apart they do not touch. */
export function theOverviewPumpsLeaveRoomForASitesTags(): void {
  const at = viewOf("overview").drawing.items.flatMap((i) => (i.type === "equipment" && i.art === "submersible_pump" ? [i.x] : []));
  expect(at.slice(1).map((x, i) => x - (at[i] ?? 0))).toEqual([33, 33, 33]);
}

/** The electrical view heads its three supplies MAIN UPS, UPS 1 and UPS 2. */
export function theUpsHeadingsNameTheMainOneFirst(): void {
  const { drawing } = viewOf("electrical");
  const title = (n: number): string | undefined => drawing.items.flatMap((i) => (i.type === "box" && i.key === `stp_ups_${n}_title` ? [i.label] : []))[0];
  expect([1, 2, 3].map(title)).toEqual(["MAIN UPS", "UPS 1", "UPS 2"]);
}

/** The pumps enter this line before its valve, which may be shut while one runs. */
const HELD_PAST_THE_JOINT: readonly string[] = ["sludge chamber_header"];
/** The risers cross this header up to their gauges, so none ends on it. */
const FED_BY_CROSSING: readonly string[] = ["inlet header"];
type Point = { readonly x: number; readonly y: number };
const between = (a: number, b: number, c: number): boolean => Math.min(a, b) <= c && c <= Math.max(a, b);
const lies = (p: Point, pipe: MimicClassicPipe): boolean =>
  pipe.points.slice(1).some((b, i) => {
    const a = pipe.points[i] ?? b;
    return a.x === b.x ? p.x === a.x && between(a.y, b.y, p.y) : p.y === a.y && between(a.x, b.x, p.x);
  });
const same = (a: Point | undefined, b: Point | undefined): boolean => a?.x === b?.x && a?.y === b?.y;

/**
 * No joint may show a flow that comes from nowhere or goes nowhere, for any state of the drives and
 * valves: a line that flows out of a joint has a flowing line behind it, and one that flows into a
 * joint has a flowing line ahead. Valves of the line ahead count as open: they may stop it.
 */
export function noLineFlowsOutOfOrIntoAStillOne(): void {
  const wrong: string[] = [];
  let joints = 0;
  for (const { slug, drawing } of CLASSIC_TEMPLATE) {
    const bound = drawing.pipes.filter((p) => mimicClassicPipeFlows(p).length > 0);
    const holds = (from: MimicClassicPipe, into: readonly MimicClassicPipe[], openAhead: boolean): boolean => {
      const units = [...new Set([from, ...into].flatMap(mimicClassicPipeFlows).map((f) => f.source.unit))];
      const own = new Set(mimicClassicPipeFlows(from).map((f) => f.source.unit));
      const flowing = (pipe: MimicClassicPipe, on: number): boolean => {
        const say = (f: MimicClassicFlow) =>
          ((on >> units.indexOf(f.source.unit)) & 1) === 1 || (openAhead && f.state === "valve" && !own.has(f.source.unit)) ? "flowing" : "still";
        return combineClassicFlow([...(pipe.flow === undefined ? [] : [pipe.flow]), ...(pipe.flowAll ?? [])].map(say), (pipe.flowAny ?? []).map(say)) === "flowing";
      };
      joints += 1;
      return Array.from({ length: 2 ** units.length }, (_, on) => on).every((on) => !flowing(from, on) || into.some((p) => flowing(p, on)));
    };
    for (const pipe of bound) {
      const [start, end] = [pipe.points[0] as Point, pipe.points.at(-1) as Point];
      const others = bound.filter((p) => p !== pipe && p.medium === pipe.medium);
      const behind = others.filter((p) => lies(start, p) && !same(start, p.points[0]));
      // A header is also fed by the lines that end along it.
      const along = others.filter((p) => !behind.includes(p) && lies(p.points.at(-1) as Point, pipe) && !same(p.points.at(-1), end));
      if (behind.length > 0 && !FED_BY_CROSSING.includes(`${slug} ${pipe.key}`) && !holds(pipe, [...behind, ...along], false)) wrong.push(`${slug}: ${pipe.key} flows out of a still joint`);
      const ahead = others.filter((p) => lies(end, p) && !same(end, p.points.at(-1)) && !HELD_PAST_THE_JOINT.includes(`${slug} ${p.key}`));
      const series = ahead.every((p) => same(end, p.points[0]));
      if (ahead.length > 0 && !holds(pipe, ahead, series)) wrong.push(`${slug}: ${pipe.key} flows into a still joint`);
      const twin = others.find((p) => pipe.key < p.key && same(start, p.points[0]) && lies(p.points[1] as Point, { ...pipe, points: pipe.points.slice(0, 2) }));
      if (twin !== undefined) wrong.push(`${slug}: ${pipe.key} and ${twin.key} share a piece`);
    }
  }
  expect(wrong).toEqual([]);
  expect(joints, "the check found the joints").toBeGreaterThan(40);
}

/** The overview shows no air valve, so its two basin branches keep their plain colour: a flow there would be a guess. */
export function theOverviewClaimsNoAirForABasin(): void {
  const { drawing } = viewOf("overview");
  const read = drawing.pipes.filter((p) => p.key.startsWith("air_") || p.key.endsWith("_air")).map((p) => [p.key, mimicClassicPipeFlows(p).length]);
  expect(read).toEqual([["blower_1_air", 1], ["blower_2_air", 1], ["blower_3_air", 1], ["air_header", 3], ["air_1", 0], ["air_2", 0]]);
  expect(drawing.items.filter((i) => i.type === "vessel" && i.airPipe !== undefined), "and no bubbles").toEqual([]);
}
