import { expect } from "vitest";

import { MIMIC_LAYOUT_BOUNDS, mimicClassicDrawingSchema, putMimicLayoutBodySchema } from "@bms/shared/contracts";

import { startFromTemplate } from "./mimic-classic-editor";
import { CLASSIC_TEMPLATE, classicRoleItems } from "./mimic-classic-template";
import { emptyEditorLayout, toWriteBody } from "./mimic-editor";

/** `F4.427` / ADR 0145 (proposed) — the seven sample views. Entry point: `mimic-classic-template.test.ts` (ADR 0014). */
const range = (role: string, count: number): string[] => Array.from({ length: count }, (_, i) => `${role}-${i + 1}`);

/** Every role today's seven drawings read, per dashboard tab, and each tab's size in cells. Written by hand, never from the views. */
const TODAY: readonly { readonly slug: string; readonly cells: readonly [number, number]; readonly roles: readonly string[] }[] = [
  {
    slug: "overview",
    cells: [172, 86],
    roles: [
      "stp-analyser-1", "stp-level-1", ...range("stp-pump", 4), "stp-pressure-5", "stp-flow-1", "stp-flow-2", ...range("stp-basin", 2), "stp-blower-3",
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
