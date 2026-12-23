import { cleanup, render, screen, within } from "@testing-library/react";
import { expect } from "vitest";

import type { MimicClassicDrawing, MimicClassicEquipment, MimicClassicItem, MimicNodeAlarmDto } from "@bms/shared";
import { mimicClassicDrawingSchema } from "@bms/shared/contracts";

import { membersOf } from "../../lib/mimic-breaker";
import { classicPipePath, plateText } from "../../lib/mimic-classic";
import type { ClassicState } from "../../lib/mimic-classic-state";
import { CLASSIC_TEMPLATE } from "../../lib/mimic-classic-template";
import { equipment, plate, TEMPLATE_BINDINGS, vessel } from "../../lib/mimic-classic-template/build";
import { CLASSIC_FIXTURE_STATE_MAPS, classicFixture, type ClassicFixtureOptions } from "../../lib/mimic-classic-template/readings";
import { ClassicEquipment } from "./mimic-classic-equipment";
import { MimicClassicScene } from "./mimic-classic-scene";

/**
 * `F4.427` / ADR 0145 (proposed) — what a person sees on a classic drawing. Colours are asserted as
 * role classes; each case also asserts the letter or the words, so colour is never the only carrier.
 */
const ITEMS: MimicClassicItem[] = [
  equipment("centrifugal_pump", "P1", 40, 40, 48, 40, { state: "pump", role: "p1" }),
  equipment("motor_gate", "G1", 120, 40, 24, 56, { state: "valve", role: "g1" }),
  equipment("trolley", "WT", 180, 40, 56, 36),
  vessel("t1", "tank", 220, 10, 80, 60, { fluid: "water", source: { unit: "t1" }, level: { point: "level", empty: 0, full: 4 } }),
  plate("LIT", "t1", 320, 10, 80, { rows: [{ point: "level", unit: "m", decimals: 2 }], lamps: ["LL", "L", "H", "HH"] }),
];
const DRAWING: MimicClassicDrawing = {
  canvas: { x: 0, y: 0, w: 420, h: 100 },
  palette: "customer",
  bindings: TEMPLATE_BINDINGS,
  items: ITEMS,
  pipes: [
    { key: "dashed", medium: "chlorine", dashed: true, points: [{ x: 0, y: 90 }, { x: 50, y: 90 }] },
    { key: "arrowed", medium: "sludge", arrow: true, points: [{ x: 60, y: 90 }, { x: 160, y: 90 }] },
  ],
};
const PUMP = { pump_status: 1, pump_trip: 0, remote_selected: 1, auto_manual_state: 1 };
const GATE = { valve_open: 1, valve_closed: 0, valve_trip: 0, remote_selected: 1, auto_manual_state: 1 };
const ALARM: MimicNodeAlarmDto = { severity: "critical", tone: "critical", label: "Critical", message: "Level high", raisedAt: "2026-12-23T09:58:00.000Z" };

type Shown = {
  readonly p1?: Record<string, number>;
  readonly g1?: Record<string, number>;
  readonly t1?: Record<string, number>;
  readonly palette?: MimicClassicDrawing["palette"];
} & ClassicFixtureOptions;

function show({ p1 = PUMP, g1 = GATE, t1 = { level: 2 }, palette = "customer", ...options }: Shown = {}): void {
  cleanup();
  const { nodes, readings } = classicFixture({ slug: "t", label: "t", cells: { w: 70, h: 17 }, roles: { p1: "p1", g1: "g1", t1: "t1" }, drawing: DRAWING, sample: { p1, g1, t1 } }, options);
  render(<MimicClassicScene title="Plant" drawing={{ ...DRAWING, palette }} nodes={nodes} readings={readings} />);
}

function item(key: string): HTMLElement {
  const el = screen.getAllByTestId("classic-equipment").find((e) => e.getAttribute("data-item-key") === key);
  expect(el, `no item ${key}`).toBeDefined();
  return el as HTMLElement;
}
const has = (el: HTMLElement, cls: string): boolean => el.querySelector(`.${cls}`) !== null;
const letterOf = (key: string): string | null => within(item(key)).getByTestId("classic-letter").textContent;
const titleOf = (el: HTMLElement): string => el.querySelector("title")?.textContent ?? "";

export function theCustomerPaletteDrawsADrive(): void {
  for (const [points, cls, letter, word] of [
    [PUMP, "fill-scada-run", "R", "running"],
    [{ ...PUMP, pump_status: 0 }, "fill-scada-stop", "S", "stopped"],
    [{ ...PUMP, pump_trip: 1 }, "fill-scada-trip", "T", "tripped"],
  ] as const) {
    show({ p1: points });
    expect(has(item("p1"), cls), `${word} paints ${cls}`).toBe(true);
    expect(letterOf("p1")).toBe(letter);
    expect(titleOf(item("p1")).toLowerCase()).toContain(word);
  }
}

export function theProductPaletteIsGreenRunning(): void {
  show({ palette: "product" });
  expect(has(item("p1"), "fill-ok")).toBe(true);
  expect(has(item("p1"), "fill-scada-run")).toBe(false);
  expect(letterOf("p1")).toBe("R");
}

export function aGateDrawsItsPositionAndItsMotor(): void {
  for (const [points, cls, letter] of [
    [GATE, "fill-scada-stop", "O"],
    [{ ...GATE, valve_open: 0, valve_closed: 1 }, "fill-scada-run", "C"],
    [{ ...GATE, valve_closed: 1 }, "fill-scada-unknown", "U"],
    [{ ...GATE, valve_open: 0 }, "fill-scada-unknown", "U"],
  ] as const) {
    show({ g1: points });
    expect(has(item("g1"), cls)).toBe(true);
    expect(letterOf("g1")).toBe(letter);
  }
  show({ g1: { ...GATE, valve_trip: 1 } });
  expect(item("g1").getAttribute("data-motor")).toBe("tripped");
  expect(has(item("g1"), "fill-scada-trip")).toBe(true);
  expect(within(item("g1")).getByTestId("classic-motor-letter").textContent).toBe("T");
  show();
  expect(within(item("g1")).getByTestId("classic-motor-letter").textContent).toBe("M");
}

/** One live point does not make an old run signal current. */
export function anOldSignalOnALiveAssetIsNoData(): void {
  show({ ages: { pump_status: 3_600_000, valve_open: 3_600_000 } });
  expect(letterOf("p1")).toBe("?");
  expect(letterOf("g1")).toBe("?");
  expect(screen.getByTestId("classic-value").textContent).toBe("2.00 m");
}

/** A running drive with a silent trip point is marked; a stopped one is no data. */
export function anUnknownTripIsMarked(): void {
  show();
  expect(screen.queryByTestId("classic-trip-unknown")).toBeNull();
  // The trip point exists and has no sample.
  const silent: ClassicFixtureOptions["override"] = (_unit, { pump_trip: _trip, ...rest }) => rest;
  show({ override: silent });
  expect(letterOf("p1")).toBe("R");
  expect(within(item("p1")).getByTestId("classic-trip-unknown").textContent).toBe("?");
  show({ p1: { ...PUMP, pump_status: 0 }, override: silent });
  expect(letterOf("p1")).toBe("?");
  show({ p1: { pump_status: 0 } });
  expect(letterOf("p1"), "an asset with no trip point at all still stops").toBe("S");
}

/** Every manual, blue-idle and product-palette look: a class and its letter. */
export function theOtherLooksAreDistinct(): void {
  const look = (art: MimicClassicEquipment["art"], state: Partial<ClassicState>, palette: MimicClassicDrawing["palette"]): HTMLElement => {
    cleanup();
    const full: ClassicState = { main: "no-data", motor: null, local: false, manual: false, tripUnknown: false, idleBlue: false, ...state };
    render(
      <svg>
        <ClassicEquipment item={{ type: "equipment", key: "x", art, x: 0, y: 0, w: 40, h: 56 }} state={full} topAlarm={null} palette={palette} />
      </svg>,
    );
    return screen.getByTestId("classic-equipment");
  };
  for (const [art, state, palette, cls, letter] of [
    ["manual_gate", { main: "open" }, "customer", "fill-scada-stop", "O"],
    ["manual_valve", { main: "closed" }, "customer", "fill-scada-run", "C"],
    ["submersible_pump", { main: "stopped", idleBlue: true }, "customer", "fill-scada-motor", "S"],
    ["motor", { main: "tripped" }, "product", "fill-critical", "T"],
    ["motor", { main: "stopped" }, "product", "fill-surface", "S"],
    ["motor_valve", { main: "open", motor: "idle" }, "product", "fill-ok", "O"],
    ["motor_valve", { main: "closed", motor: "idle" }, "product", "fill-surface", "C"],
  ] as const) {
    const el = look(art, state, palette);
    expect(has(el, cls), `${art} ${state.main} ${palette}`).toBe(true);
    expect(within(el).getByTestId("classic-letter").textContent).toBe(letter);
  }
}

/** Missing and stale alike: grey, dashed, "?", and no state colour from either palette. */
export function noDataNeverLooksLikeAState(): void {
  for (const options of [{ override: () => null }, { stale: true }] satisfies ClassicFixtureOptions[]) {
    for (const palette of ["customer", "product"] as const) {
      show({ ...options, palette });
      for (const key of ["p1", "g1"]) {
        const el = item(key);
        expect(el.getAttribute("data-state")).toBe("no-data");
        expect(letterOf(key)).toBe("?");
        expect(within(el).getByTestId("classic-art").getAttribute("stroke-dasharray")).not.toBeNull();
        for (const cls of ["fill-scada-run", "fill-scada-stop", "fill-scada-trip", "fill-ok", "fill-critical"]) {
          expect(has(el, cls), `${key} must not carry ${cls}`).toBe(false);
        }
      }
      expect(screen.getByTestId("classic-vessel").getAttribute("data-level")).toBe("unknown");
      expect(screen.queryByTestId("classic-fluid")).toBeNull();
      expect(screen.getByTestId("classic-level-unknown").textContent).toBe("?");
    }
  }
}

export function modesDrawTheirMarkers(): void {
  show();
  expect(screen.queryByTestId("classic-local")).toBeNull();
  expect(screen.queryByTestId("classic-manual")).toBeNull();
  show({ p1: { ...PUMP, remote_selected: 0 }, g1: { ...GATE, auto_manual_state: 0 } });
  expect(within(item("p1")).getByTestId("classic-local")).toBeDefined();
  expect(within(item("p1")).queryByTestId("classic-manual")).toBeNull();
  expect(within(item("g1")).getByTestId("classic-manual")).toBeDefined();
}

export function anItemWithNoStateSaysNone(): void {
  show();
  expect(item("wt").getAttribute("data-state")).toBeNull();
  expect(within(item("wt")).queryByTestId("classic-letter")).toBeNull();
  expect(titleOf(item("wt"))).toBe("WT");
  expect(titleOf(item("p1")), "the title names the asset it reads").toContain("asset p1");
}

/** The fluid stands at the live level: 2 of 0..4 on a 60-high tank at y 10 starts at y 40. */
export function theFluidFollowsTheLevel(): void {
  show();
  expect(screen.getByTestId("classic-fluid").getAttribute("y")).toBe("40");
  show({ t1: { level: 9 } });
  expect(screen.getByTestId("classic-fluid").getAttribute("y")).toBe("10");
  show({ t1: { level: 0 } });
  expect(screen.queryByTestId("classic-fluid")).toBeNull();
  expect(screen.queryByTestId("classic-level-unknown")).toBeNull();
}

export function thePlateReadsItsValueAndLamps(): void {
  const lit = (): (string | null)[] =>
    screen.getAllByTestId("classic-lamp").filter((l) => l.getAttribute("data-lit") === "true").map((l) => l.getAttribute("data-lamp"));
  show({ t1: { level: 3.2 } });
  expect(screen.getByTestId("classic-value").textContent).toBe("3.20 m");
  expect(lit(), "no open alarm, no lamp, whatever the value").toEqual([]);
  show({ t1: { level: 3.2 }, alarms: { t1: { ...ALARM, pointKey: "level", operator: "gt" } } });
  expect(lit()).toEqual(["HH"]);
  show({ t1: { level: 3.2 }, stale: true });
  expect(screen.getByTestId("classic-value").textContent).toBe("3.20 m ?");
  expect(lit()).toEqual([]);
  show({ override: () => null });
  expect(screen.getByTestId("classic-value").textContent).toBe("##.##");
  expect(lit()).toEqual([]);
}

export function anOpenAlarmIsMarkedAndSaid(): void {
  show();
  expect(screen.queryByTestId("classic-alarm")).toBeNull();
  expect(screen.queryByTestId("classic-plate-alarm")).toBeNull();
  expect(screen.queryByTestId("classic-vessel-alarm")).toBeNull();
  show({ alarms: { p1: ALARM, t1: ALARM } });
  expect(within(item("p1")).getByTestId("classic-alarm")).toBeDefined();
  expect(screen.getByTestId("classic-plate-alarm")).toBeDefined();
  expect(screen.getByTestId("classic-vessel-alarm")).toBeDefined();
  expect(screen.getByRole("img").getAttribute("aria-label")).toContain("Level high");
}

/** The accessible name says every state, for a reader who gets no colour or letter. */
export function theNameSaysEveryState(): void {
  show({ g1: { ...GATE, valve_open: 0, valve_closed: 1 } });
  const name = (screen.getByRole("img").getAttribute("aria-label") ?? "").toLowerCase();
  expect(name).toContain("p1 running");
  expect(name).toContain("g1 closed");
}

export function pipesCarryTheirMediumDashAndHead(): void {
  show();
  const pipe = (key: string): HTMLElement => screen.getAllByTestId("classic-pipe").find((p) => p.getAttribute("data-pipe-key") === key) as HTMLElement;
  expect(has(pipe("dashed"), "stroke-scada-chlorine")).toBe(true);
  expect(pipe("dashed").querySelector("path")?.getAttribute("stroke-dasharray")).toBe("7 4");
  expect(within(pipe("dashed")).queryByTestId("classic-arrowhead")).toBeNull();
  expect(has(pipe("arrowed"), "stroke-scada-sludge")).toBe(true);
  expect(within(pipe("arrowed")).getByTestId("classic-arrowhead").getAttribute("d")).toMatch(/^M160 90 /);
}

/** An arrowed line stops inside its head; a plain one runs to its last point. */
export function thePipePathStopsInsideItsHead(): void {
  const points = [{ x: 0, y: 0 }, { x: 0, y: 50 }];
  expect(classicPipePath({ key: "a", medium: "black", points })).toEqual({ d: "M0 0 L0 50", head: null });
  const arrowed = classicPipePath({ key: "a", medium: "black", points, arrow: true, width: 3 });
  expect(arrowed).toEqual({ d: "M0 0 L0 42", head: "M0 50 L-5 40 L5 40 Z" });
}

export function aPlateTextIsNeverAGuess(): void {
  const words = { point: "p", words: { zero: "LOW", one: "HIGH" } };
  const at = (value: number, stale = false) => ({ value, stale });
  expect(plateText(words, at(0))).toBe("LOW");
  expect(plateText(words, at(1))).toBe("HIGH");
  expect(plateText(words, at(2))).toBe("##.##");
  expect(plateText({ point: "p" }, null)).toBe("##.##");
  expect(plateText({ point: "p" }, at(Number.NaN))).toBe("##.##");
  expect(plateText({ point: "p", unit: "m", decimals: 1 }, at(0))).toBe("0.0 m");
}

/** Every template view passes the contract, and each fixture unit is one the drawing reads. */
export function everyTemplateViewParsesAndDraws(): void {
  for (const view of CLASSIC_TEMPLATE) {
    cleanup();
    const parsed = mimicClassicDrawingSchema.safeParse(view.drawing);
    expect(parsed.success ? [] : parsed.error.issues, view.slug).toEqual([]);
    expect(Object.keys(view.sample).filter((unit) => !(unit in view.roles)), `${view.slug}: unread fixture units`).toEqual([]);
    const { nodes, readings } = classicFixture(view);
    render(<MimicClassicScene title={view.label} drawing={view.drawing} nodes={nodes} readings={readings} stateMaps={CLASSIC_FIXTURE_STATE_MAPS} />);
    const stateful = view.drawing.items.filter((i) => i.type === "breaker" || (i.type === "equipment" && i.state !== undefined)).length;
    expect(screen.queryAllByTestId("classic-letter")).toHaveLength(stateful);
    expect(screen.queryAllByTestId("classic-letter").filter((l) => l.textContent === "?"), `${view.slug}: a unit with no fixture`).toEqual([]);
  }
}

/** One small drawing of its own, with whatever its units answer. */
function draw(items: MimicClassicItem[], sample: Record<string, Record<string, number>>, options: ClassicFixtureOptions & { pipes?: MimicClassicDrawing["pipes"]; motion?: boolean } = {}): void {
  cleanup();
  const { pipes = [], motion, ...rest } = options;
  const drawing = { ...DRAWING, items, pipes };
  const roles = Object.fromEntries(Object.keys(sample).map((unit) => [unit, unit]));
  const { nodes, readings } = classicFixture({ slug: "t", label: "t", cells: { w: 70, h: 17 }, roles, drawing, sample }, rest);
  render(<MimicClassicScene title="Plant" drawing={drawing} nodes={nodes} readings={readings} motion={motion} stateMaps={CLASSIC_FIXTURE_STATE_MAPS} />);
}

/** Nothing bound is hollow and says so; it is never the grey "?" of a lost signal, nor a state. */
export function noSignalConfiguredIsItsOwnLook(): void {
  draw(
    [equipment("solenoid_valve", "SV", 40, 40, 36, 40, { state: "valve" }), plate("DLT", undefined, 100, 10, 80, { rows: [{ point: "x" }] }), { type: "breaker", key: "b", x: 200, y: 10, w: 92, h: 62 }],
    {},
  );
  expect(item("sv").getAttribute("data-state")).toBe("not-configured");
  expect(letterOf("sv")).toBe("\u2013");
  expect(within(item("sv")).getByTestId("classic-motor-letter").textContent).not.toBe("?");
  expect(has(item("sv"), "fill-scada-unknown")).toBe(false);
  expect(screen.getByTestId("classic-value").textContent).toBe("- - -");
  expect(screen.getByTestId("classic-breaker").getAttribute("data-state")).toBe("not-configured");
  const name = screen.getByRole("img").getAttribute("aria-label") ?? "";
  expect(name).toContain("SV no signal configured");
}

/** ADR 0088's one breaker state, drawn: contact, letter, lamp and words agree. */
export function aBreakerDrawsThePlatformsState(): void {
  const breaker: MimicClassicItem = { type: "breaker", key: "b", x: 200, y: 10, w: 92, h: 62, label: "CB", source: { unit: "b" }, lamps: true };
  const lit = (): (string | null)[] => screen.getAllByTestId("classic-breaker-lamp").filter((l) => l.getAttribute("data-lit") === "true").map((l) => l.getAttribute("data-lamp"));
  for (const [points, state, letter, lamp] of [
    [{ breaker_main: 1, breaker_trip: 0 }, "on", "I", "ON"],
    [{ breaker_main: 0, breaker_trip: 0 }, "off", "O", "OFF"],
    [{ breaker_main: 0, breaker_trip: 1 }, "tripped", "T", "TRIP"],
  ] as const) {
    draw([breaker], { b: points });
    expect(screen.getByTestId("classic-breaker").getAttribute("data-state")).toBe(state);
    expect(screen.getByTestId("classic-letter").textContent).toBe(letter);
    expect(lit()).toEqual([lamp]);
  }
  draw([breaker], { b: { breaker_main: 1, breaker_trip: 0 } }, { stale: true });
  expect(screen.getByTestId("classic-breaker").getAttribute("data-state")).toBe("no-data");
  expect(lit(), "a lost signal lights no lamp").toEqual([]);
}

/** Flowing moves, still is pale, unknown is grey dashes; motion off keeps the words. */
export function aPipeShowsItsFlow(): void {
  const pipes: MimicClassicDrawing["pipes"] = [{ key: "line", medium: "process", points: [{ x: 0, y: 90 }, { x: 50, y: 90 }], flow: { source: { unit: "p1" }, state: "pump" } }];
  const pump = [equipment("centrifugal_pump", "P1", 40, 40, 48, 40, { state: "pump", role: "p1" })];
  const pipe = (): HTMLElement => screen.getByTestId("classic-pipe");
  const moving = (): boolean => pipe().querySelector('[data-testid="mimic-flow"]') !== null;
  draw(pump, { p1: PUMP }, { pipes });
  expect([pipe().getAttribute("data-flow"), moving()]).toEqual(["flowing", true]);
  draw(pump, { p1: PUMP }, { pipes, motion: false });
  expect([pipe().getAttribute("data-flow"), moving()]).toEqual(["flowing", false]);
  draw(pump, { p1: { ...PUMP, pump_status: 0 } }, { pipes });
  expect([pipe().getAttribute("data-flow"), moving(), has(pipe(), "opacity-40")]).toEqual(["still", false, true]);
  draw(pump, { p1: PUMP }, { pipes, stale: true });
  expect([pipe().getAttribute("data-flow"), moving(), has(pipe(), "stroke-scada-unknown")]).toEqual(["unknown", false, true]);
  expect(screen.getByRole("img").getAttribute("aria-label")).toContain("line flow unknown");
}

/** Side-by-side cells, lamps and phase colours; every row is live, also past the third. */
export function aPlateShowsEveryRowAndLamp(): void {
  const rows = ["a", "b", "c", "d", "e"].map((point) => ({ point, label: point.toUpperCase() }));
  draw([plate("AT", "at", 100, 10, 90, { rows })], { at: { a: 1, b: 2, c: 3, d: 4, e: 5 } });
  expect(screen.getAllByTestId("classic-value").map((v) => v.textContent)).toEqual(["1", "2", "3", "4", "5"]);
  const lamps = plate("PH", "at", 100, 10, 90, { rows: [{ point: "a", label: "FILL", lamp: "status" }, { point: "b", label: "LOW", lamp: "alarm" }, { point: "z", label: "NONE", lamp: "status" }] });
  draw([lamps], { at: { a: 1, b: 1 } });
  const cells = screen.getAllByTestId("classic-plate-row");
  expect([has(cells[0] as HTMLElement, "fill-scada-plate"), has(cells[1] as HTMLElement, "fill-warning")]).toEqual([true, true]);
  expect(cells[2]?.getAttribute("data-signal")).toBe("not-configured");
  draw([lamps], { at: { a: 0, b: 0 } });
  expect(screen.getAllByTestId("classic-plate-row").some((c) => has(c, "fill-warning") || has(c, "fill-scada-plate"))).toBe(false);
}

/** Two plates of one asset: the alarm marks the plate that shows its point, and no alarm is lost. */
export function anAlarmMarksThePlateThatShowsItsPoint(): void {
  const items = [plate("A", "at", 10, 10, 80, { rows: [{ point: "a" }] }), plate("B", "at", 110, 10, 80, { rows: [{ point: "b" }] })];
  const marked = (pointKey: string | null): (string | null)[] => {
    draw(items, { at: { a: 1, b: 2 } }, { alarms: { at: { ...ALARM, pointKey, operator: "gt" } } });
    return screen.getAllByTestId("classic-plate").filter((p) => p.querySelector('[data-testid="classic-plate-alarm"]') !== null).map((p) => p.getAttribute("data-item-key"));
  };
  expect(marked("b")).toEqual(["plate_b"]);
  expect(marked("other"), "a point on no plate marks both").toEqual(["plate_a", "plate_b"]);
  expect(marked(null)).toEqual(["plate_a", "plate_b"]);
}

/** Two assets of one unit: an alarm on the second is marked by its own plate, whatever the first one's shows. */
export function anAlarmOnASecondAssetIsMarked(): void {
  cleanup();
  const items = [
    plate("A", "at", 10, 10, 80, { rows: [{ point: "a" }] }),
    { ...plate("B", "at", 110, 10, 80, { rows: [{ point: "b" }] }), source: { unit: "at", member: 1 } },
  ];
  const drawing = { ...DRAWING, items, pipes: [] };
  const view = { slug: "t", label: "t", cells: { w: 70, h: 17 }, roles: { at: "at" }, drawing, sample: { at: { a: 1, b: 2 } } };
  const { nodes, readings } = classicFixture(view, { alarms: { at: { ...ALARM, pointKey: "a", operator: "gt" } } });
  const [first] = nodes;
  if (first === undefined) throw new Error("no node");
  const [member] = membersOf(first);
  if (member === undefined) throw new Error("no asset");
  const two = { ...first, members: [{ ...member, topAlarm: null, openAlarms: [] }, member] as (typeof first)["members"] };
  render(<MimicClassicScene title="Plant" drawing={drawing} nodes={[two]} readings={readings} />);
  const marked = screen.getAllByTestId("classic-plate").filter((p) => p.querySelector('[data-testid="classic-plate-alarm"]') !== null);
  expect(marked.map((p) => p.getAttribute("data-item-key"))).toEqual(["plate_b"]);
}
