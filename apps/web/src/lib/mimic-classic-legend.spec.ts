import { expect } from "vitest";

import type { MimicClassicBinding, MimicClassicDrawing, MimicClassicItem } from "@bms/shared";

import { classicBreakerPaint, classicMainPaint } from "./mimic-classic";
import { classicLegend, type ClassicLegendEntry } from "./mimic-classic-legend";
import type { ClassicState } from "./mimic-classic-state";
import { CLASSIC_TEMPLATE } from "./mimic-classic-template";

/** `F4.427` / ADR 0145 — a drawing's legend. Entry point: `mimic-classic-legend.test.ts` (ADR 0014). */
const DRIVE = { kind: "drive", name: "drive", run: { point: "run" } } satisfies MimicClassicBinding;
const VALVE = { kind: "valve", name: "valve", open: { point: "o" }, closed: { point: "c" } } satisfies MimicClassicBinding;
const item = (state: string): MimicClassicItem => ({ type: "equipment", key: state, art: state === "valve" ? "motor_gate" : "motor", x: 0, y: 0, w: 40, h: 40, state, source: { unit: "u" } });
const drawing = (bindings: MimicClassicBinding[], items = bindings.map((b) => item(b.name)), palette: MimicClassicDrawing["palette"] = "customer"): MimicClassicDrawing => ({
  canvas: { x: 0, y: 0, w: 100, h: 100 }, palette, bindings, items, pipes: [],
});
const words = (d: MimicClassicDrawing): Record<string, string[]> => Object.fromEntries(classicLegend(d).map((g) => [g.title, g.entries.map((e) => e.text)]));
const entry = (d: MimicClassicDrawing, title: string, text: string): ClassicLegendEntry | undefined => classicLegend(d).find((g) => g.title === title)?.entries.find((e) => e.text === text);

export function onlyWhatTheDrawingCanShowIsExplained(): void {
  expect(words(drawing([DRIVE]))).toEqual({ "Pumps, motors": ["Running", "Stopped"], Alarm: ["Critical", "Warning"], Data: ["Signal lost", "No signal set"] });
  expect(words(drawing([VALVE]))["Gates, valves"]).toEqual(["Open", "Closed", "Position not known"]);
  expect(words(drawing([DRIVE, VALVE], [item("valve")]))["Pumps, motors"], "a rule nothing uses").toBeUndefined();
  expect(classicLegend(drawing([], []))).toEqual([]);
}

export function aRulesOwnSignalsAddTheirEntries(): void {
  const at = (point: string) => ({ point });
  const full = words(drawing([
    { ...DRIVE, trip: at("t"), local: at("l"), manual: at("m") },
    { ...VALVE, trip: at("t"), opening: at("x"), closing: at("y") },
  ]));
  expect(full["Pumps, motors"]).toEqual(["Running", "Stopped", "Tripped"]);
  expect(full["Gates, valves"]).toEqual(["Open", "Closed", "Position not known", "Motor tripped", "Opening", "Closing"]);
  expect(full.Mode).toEqual(["Local", "Manual remote"]);
}

export function anIdleBluePumpHasItsOwnEntry(): void {
  const blue: MimicClassicBinding = { ...DRIVE, name: "standby", idleLook: "blue" };
  expect(words(drawing([DRIVE, blue]))["Pumps, motors"]).toEqual(["Running", "Stopped", "Stopped (blue units)"]);
  expect(words(drawing([blue]))["Pumps, motors"]).toEqual(["Running", "Stopped (blue units)"]);
}

/** The legend and the drawing read one table, in both palettes. */
export function theColoursAreTheDrawings(): void {
  for (const palette of ["customer", "product"] as const) {
    const d = drawing([DRIVE], undefined, palette);
    const state = (main: ClassicState["main"]): ClassicState => ({ main, motor: null, local: false, manual: false, tripUnknown: false, idleBlue: false });
    expect(entry(d, "Pumps, motors", "Running")?.mark).toMatchObject({ paint: classicMainPaint(state("running"), palette), letter: "R" });
    expect(entry(d, "Pumps, motors", "Stopped")?.mark).toMatchObject({ paint: classicMainPaint(state("stopped"), palette), letter: "S" });
    const breaker: MimicClassicItem = { type: "breaker", key: "b", x: 0, y: 0, w: 40, h: 60 };
    expect(entry(drawing([], [breaker], palette), "Breakers", "ON")?.mark).toMatchObject({ paint: classicBreakerPaint("on", palette), letter: "I" });
  }
}

export function aLineSampleTakesTheDrawingsColour(): void {
  const electrical = CLASSIC_TEMPLATE.find((v) => v.slug === "electrical");
  if (electrical === undefined) throw new Error("no electrical view");
  expect(entry(electrical.drawing, "Lines", "Flowing")?.mark).toMatchObject({ line: "stroke-ink" });
}

export function everySampleViewHasALegend(): void {
  for (const view of CLASSIC_TEMPLATE) expect(classicLegend(view.drawing).length, view.slug).toBeGreaterThan(0);
  const inlet = CLASSIC_TEMPLATE.find((v) => v.slug === "inlet");
  expect(Object.keys(inlet === undefined ? {} : words(inlet.drawing))).toEqual(["Pumps, motors", "Gates, valves", "Mode", "Lines", "Alarm", "Data"]);
}

/** Where the drawing moves, its legend says what a blink means; where it stands still, it does not. */
export function aBlinkIsExplainedWhereItCanBeSeen(): void {
  const d = drawing([{ ...DRIVE, trip: { point: "t" } }, { ...VALVE, trip: { point: "t" } }]);
  const groups = classicLegend(d, true);
  const blinking = groups.flatMap((g) => g.entries.filter((e) => e.blink !== undefined).map((e) => e.text));
  expect(blinking).toEqual(["Tripped", "Motor tripped"]);
  expect(groups.find((g) => g.title === "Alarm")?.blink).toBe("(blinks until acknowledged)");
  expect(JSON.stringify(classicLegend(d))).not.toContain("blinks");
}
