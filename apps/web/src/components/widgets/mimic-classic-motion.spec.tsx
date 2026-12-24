import { cleanup, render, screen, within } from "@testing-library/react";
import { expect } from "vitest";

import type { MimicClassicDrawing, MimicClassicEquipment, MimicClassicItem } from "@bms/shared";

import type { ClassicState } from "../../lib/mimic-classic-state";
import { equipment, plate, TEMPLATE_BINDINGS, vessel } from "../../lib/mimic-classic-template/build";
import { CLASSIC_FIXTURE_STATE_MAPS, classicFixture, type ClassicFixtureOptions } from "../../lib/mimic-classic-template/readings";
import { ClassicEquipment } from "./mimic-classic-equipment";
import { ClassicLegend } from "./mimic-classic-legend";
import { MimicClassicScene } from "./mimic-classic-scene";

/**
 * `F4.427` / ADR 0145 Amendment 1 — what moves on a classic drawing, and what never does. jsdom runs
 * no animation, so a claim is the motion class; `tests/f4.427-classic-motion-gate.test.ts` holds that
 * each class moves only without a reduced-motion setting. Entry point: the sibling `.test` (ADR 0014).
 */
const MOVING_ART = [
  "centrifugal_pump", "submersible_pump", "screw_pump", "centrifuge", "agitator", "motor", "blower", "conveyor", "inclined_screen", "classifier", "decanter",
] as const satisfies readonly MimicClassicEquipment["art"][];
const STILL: ClassicState = { main: "stopped", motor: null, local: false, manual: false, tripUnknown: false, idleBlue: false };

function art(kind: MimicClassicEquipment["art"], state: Partial<ClassicState> | null, motion = true): HTMLElement {
  cleanup();
  render(
    <svg>
      <ClassicEquipment item={{ type: "equipment", key: "x", art: kind, x: 0, y: 0, w: 40, h: 56 }} state={state === null ? null : { ...STILL, ...state }} topAlarm={null} palette="customer" motion={motion} />
    </svg>,
  );
  return screen.getByTestId("classic-equipment");
}
const moves = (el: HTMLElement): boolean => el.querySelector(".classic-spin, .classic-turn, .classic-belt, .classic-slide") !== null;
const blinks = (el: Element | null): boolean => el !== null && (el.classList.contains("classic-blink") || el.querySelector(".classic-blink") !== null);

/** Every kind of drive moves while it runs, and only then. */
export function onlyARunningDriveMoves(): void {
  for (const kind of MOVING_ART) {
    expect(moves(art(kind, { main: "running" })), `${kind} running`).toBe(true);
    for (const main of ["stopped", "tripped", "no-data", "not-configured"] as const) expect(moves(art(kind, { main })), `${kind} ${main}`).toBe(false);
    expect(moves(art(kind, null)), `${kind} with no state`).toBe(false);
    expect(moves(art(kind, { main: "running" }, false)), `${kind} with motion off`).toBe(false);
  }
}

/** The letter stays while the unit turns or blinks. */
export function theLetterNeverMoves(): void {
  for (const main of ["running", "tripped"] as const) {
    const letter = within(art("centrifugal_pump", { main })).getByTestId("classic-letter");
    expect(letter.closest(".classic-spin, .classic-blink")).toBeNull();
    expect(letter.textContent).toBe(main === "running" ? "R" : "T");
  }
}

/** A tripped drive or valve motor blinks; a running or stopped one does not. */
export function onlyATrippedUnitBlinks(): void {
  expect(blinks(art("motor", { main: "tripped" }))).toBe(true);
  expect(blinks(art("motor_valve", { main: "open", motor: "tripped" })), "a valve's motor trip").toBe(true);
  expect(blinks(art("motor", { main: "tripped" }, false)), "motion off").toBe(false);
  for (const main of ["running", "stopped", "no-data", "not-configured"] as const) expect(blinks(art("motor", { main })), main).toBe(false);
}

/** A viewer with reduced motion sees no blink, so the legend must not tell them a still mark is acknowledged. */
export function theLegendHidesItsBlinkWordsWithReducedMotion(): void {
  cleanup();
  const drawing: MimicClassicDrawing = {
    canvas: { x: 0, y: 0, w: 100, h: 60 }, palette: "customer", bindings: TEMPLATE_BINDINGS, pipes: [],
    items: [equipment("motor", "M", 10, 10, 40, 40, { state: "motor", role: "m" })],
  };
  render(<ClassicLegend drawing={drawing} motion />);
  const words = screen.getAllByText(/blinks/);
  expect(words.map((w) => w.textContent?.trim())).toEqual(["(blinks)", "(blinks until acknowledged)"]);
  for (const w of words) expect(w.classList.contains("motion-reduce:hidden")).toBe(true);
}

type Options = ClassicFixtureOptions & { readonly pipes?: MimicClassicDrawing["pipes"]; readonly motion?: boolean };
function draw(items: MimicClassicItem[], sample: Record<string, Record<string, number>>, { pipes = [], motion, ...rest }: Options = {}): void {
  cleanup();
  const drawing: MimicClassicDrawing = { canvas: { x: 0, y: 0, w: 420, h: 200 }, palette: "customer", bindings: TEMPLATE_BINDINGS, items, pipes };
  const roles = Object.fromEntries(Object.keys(sample).map((unit) => [unit, unit]));
  const { nodes, readings } = classicFixture({ slug: "t", label: "t", cells: { w: 70, h: 34 }, roles, drawing, sample }, rest);
  render(<MimicClassicScene title="Plant" drawing={drawing} nodes={nodes} readings={readings} motion={motion} stateMaps={CLASSIC_FIXTURE_STATE_MAPS} />);
}
const said = (): string => screen.getByRole("img").getAttribute("aria-label") ?? "";

/** Equipment, tank, plate and breaker alike: the mark blinks, then stands still, and the words say which. */
export function anAlarmMarkBlinksUntilItIsAcknowledged(): void {
  const items: MimicClassicItem[] = [
    equipment("trolley", "WT", 40, 40, 56, 36, { role: "u" }),
    vessel("t", "tank", 100, 10, 80, 60, { fluid: "water", fill: 0.5, source: { unit: "u" } }),
    plate("PL", "u", 220, 10, 80, { rows: [{ point: "level" }] }),
    { type: "breaker", key: "b", x: 320, y: 10, w: 60, h: 62, source: { unit: "u" } },
  ];
  const ALARM = { severity: "critical", tone: "critical", label: "Critical", message: "High", raisedAt: "2026-12-24T09:00:00.000Z" } as const;
  const marks = (): Element[] => [...screen.getAllByTestId("classic-alarm"), screen.getByTestId("classic-vessel-alarm"), screen.getByTestId("classic-plate-alarm")];
  draw(items, { u: { level: 1 } }, { alarms: { u: { ...ALARM, acknowledged: false } } });
  expect(marks().map(blinks)).toEqual([true, true, true, true]);
  expect(said()).toContain("not acknowledged");
  draw(items, { u: { level: 1 } }, { alarms: { u: { ...ALARM, acknowledged: true } } });
  expect(marks().map(blinks)).toEqual([false, false, false, false]);
  expect(said()).toContain("(acknowledged)");
  draw(items, { u: { level: 1 } }, { alarms: { u: { ...ALARM, acknowledged: false } }, motion: false });
  expect(marks().map(blinks), "motion off").toEqual([false, false, false, false]);
  expect(said()).toContain("not acknowledged");
}

/** A tripped breaker blinks; a closed or open one does not. */
export function aTrippedBreakerBlinks(): void {
  const items: MimicClassicItem[] = [{ type: "breaker", key: "b", x: 20, y: 10, w: 60, h: 62, source: { unit: "b" } }];
  const breaker = (): HTMLElement => screen.getByTestId("classic-breaker");
  draw(items, { b: { breaker_main: 0, breaker_trip: 1 } });
  expect([blinks(breaker()), screen.getByTestId("classic-letter").closest(".classic-blink")]).toEqual([true, null]);
  draw(items, { b: { breaker_main: 1, breaker_trip: 0 } });
  expect(blinks(breaker())).toBe(false);
  draw(items, { b: { breaker_main: 0, breaker_trip: 1 } }, { motion: false });
  expect(blinks(breaker())).toBe(false);
}

const OPEN = { valve_open: 1, valve_closed: 0 };
const SHUT = { valve_open: 0, valve_closed: 1 };
const ON = { blower_status: 1 };
const OFF = { blower_status: 0 };
/** One basin: its air line has a valve and two blowers. */
const BASIN: MimicClassicItem[] = [vessel("basin", "tank", 10, 10, 200, 100, { fluid: "liquor", fill: 0.6, diffusers: true, airPipe: "air" })];
const AIR: MimicClassicDrawing["pipes"] = [
  {
    key: "air",
    medium: "black",
    points: [{ x: 300, y: 5 }, { x: 100, y: 5 }],
    flow: { source: { unit: "v" }, state: "valve" },
    flowAny: [{ source: { unit: "b1" }, state: "blower" }, { source: { unit: "b2" }, state: "blower" }],
  },
];

/** The line and the bubbles are one answer: air valve open and a blower running. */
export function aSharedAirLineAndItsBubblesMoveTogether(): void {
  const look = (v: Record<string, number>, b1: Record<string, number>, b2: Record<string, number>, options: Options = {}): readonly unknown[] => {
    draw(BASIN, { v, b1, b2 }, { pipes: AIR, ...options });
    return [screen.getByTestId("classic-pipe").getAttribute("data-flow"), screen.queryByTestId("classic-bubbles") !== null];
  };
  expect(look(OPEN, OFF, ON)).toEqual(["flowing", true]);
  expect(look(OPEN, OFF, OFF)).toEqual(["still", false]);
  expect(look(SHUT, ON, ON)).toEqual(["still", false]);
  expect(look(OPEN, ON, ON, { stale: true })).toEqual(["unknown", false]);
  expect(screen.getByTestId("classic-vessel").querySelector("title")?.textContent).toContain("air flow unknown");
  expect(look(OPEN, ON, ON, { motion: false }), "the words and colours stay").toEqual(["flowing", false]);
  expect(said()).toContain("air flowing");
}

/** A drawing saved before the amendment: no `airPipe`, no bubbles, and its one source decides the line. */
export function anOlderDrawingBehavesAsBefore(): void {
  const [air] = AIR;
  if (air === undefined) throw new Error("no pipe");
  const { flowAny: _any, ...pipe } = air;
  draw([vessel("basin", "tank", 10, 10, 200, 100, { fluid: "liquor", fill: 0.6, diffusers: true })], { v: OPEN }, { pipes: [pipe] });
  expect(screen.getByTestId("classic-pipe").getAttribute("data-flow")).toBe("flowing");
  expect(screen.queryByTestId("classic-bubbles")).toBeNull();
}

/** Two alarms: the words speak of the one they name, and a plate's name agrees with its own mark. */
export function theWordsSpeakOfTheAlarmTheyName(): void {
  cleanup();
  const items: MimicClassicItem[] = [
    equipment("trolley", "WT", 40, 40, 56, 36, { role: "u" }),
    plate("A", "u", 220, 10, 80, { rows: [{ point: "a" }] }),
    plate("B", "u", 220, 90, 80, { rows: [{ point: "b" }] }),
  ];
  const drawing: MimicClassicDrawing = { canvas: { x: 0, y: 0, w: 420, h: 200 }, palette: "customer", bindings: TEMPLATE_BINDINGS, items, pipes: [] };
  const { nodes, readings } = classicFixture({ slug: "t", label: "t", cells: { w: 70, h: 34 }, roles: { u: "u" }, drawing, sample: { u: { a: 1, b: 2 } } });
  const high = { severity: "critical", tone: "critical", label: "Critical", message: "High", raisedAt: "2026-12-24T09:00:00.000Z", pointKey: "a", operator: "gt", acknowledged: true } as const;
  const low = { ...high, severity: "warning", tone: "warning", label: "Warning", message: "Low", pointKey: "b", acknowledged: false } as const;
  const two = nodes.map((n) => ({ ...n, activeAlarms: 2, topAlarm: high, openAlarms: [high, low] }));
  render(<MimicClassicScene title="Plant" drawing={drawing} nodes={two} readings={readings} />);
  expect(said()).toContain("WT: Critical, High (acknowledged; check the other alarms)");
  expect(said()).toContain("A: Critical, High (acknowledged)");
  expect(said()).toContain("B: Warning, Low (not acknowledged)");
  const marks = screen.getAllByTestId("classic-plate-alarm").map((m) => m.classList.contains("classic-blink"));
  expect(marks, "plate A stands still, plate B blinks").toEqual([false, true]);
  expect(blinks(screen.getByTestId("classic-alarm")), "another alarm of the asset waits").toBe(true);
}

/** Bubbles rise in the fluid only: none in a tank that is empty or nearly so. */
export function bubblesStayInTheFluid(): void {
  const basin = (level: number): boolean => {
    draw(
      [vessel("basin", "tank", 10, 10, 200, 100, { fluid: "liquor", diffusers: true, airPipe: "air", source: { unit: "b" }, level: { point: "level", empty: 0, full: 10 } })],
      { v: OPEN, b1: ON, b2: OFF, b: { level } },
      { pipes: AIR },
    );
    return screen.queryByTestId("classic-bubbles") !== null;
  };
  expect([basin(0), basin(1), basin(6)]).toEqual([false, false, true]);
}
