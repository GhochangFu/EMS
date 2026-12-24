import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useReducer, useState } from "react";
import { expect, vi } from "vitest";

import type { MimicClassicEquipment, MimicClassicPipe, MimicClassicPlate, MimicClassicVessel, MimicLayoutWidgetNodesDto, VocabulariesResponse } from "@bms/shared";

import * as pointKeyApi from "../../api/admin/point-keys";
import * as vocabApi from "../../api/vocabularies";
import { addBinding, addClassicItem, addClassicPipe, replaceClassicItem, setItemRole, startBlankClassic, type ClassicNewItem, type ClassicSelection } from "../../lib/mimic-classic-editor";
import { CLASSIC_TEMPLATE } from "../../lib/mimic-classic-template";
import { CLASSIC_FIXTURE_STATE_MAPS, classicFixture } from "../../lib/mimic-classic-template/readings";
import { editorReducer, emptyEditorLayout, initialEditorState, type EditorLayout, type EditorState } from "../../lib/mimic-editor";
import { ClassicCanvas } from "./classic-canvas";
import { ClassicInspector } from "./classic-inspector";
import { ClassicPreviewCanvas } from "./classic-preview-canvas";

/**
 * `F4.427` / ADR 0145 — the classic drawing's canvas and inspector over the real reducer:
 * what a person does on the screen, and what the layout then holds. Entry: `classic-editor.test.tsx`.
 *
 * jsdom measures nothing, so the canvas element is given the drawing's own size: 1 px is 1 pixel.
 */
let state: EditorState;

function Editor({ initial, pick, pipeMode }: { initial: EditorLayout; pick: ClassicSelection | null; pipeMode: boolean }) {
  const [current, dispatch] = useReducer(editorReducer, initial, initialEditorState);
  const [selected, setSelected] = useState(pick);
  const [drawing, setDrawing] = useState(pipeMode);
  state = current;
  return (
    <>
      <ClassicCanvas layout={current.layout} dispatch={dispatch} selected={selected} onSelect={setSelected} drawing={drawing} onDrawingDone={() => setDrawing(false)} />
      <ClassicInspector
        layout={current.layout}
        selected={selected}
        onEdit={(edit) => dispatch({ type: "edit", edit })}
        onLayoutChange={(patch) => dispatch({ type: "update-layout", patch })}
      />
    </>
  );
}

const point = (code: string) => ({
  id: code, code, name: `Name of ${code}`, domain: null, unit: null, description: null, active: true,
  createdAt: new Date(0).toISOString(), headlineRank: null, trendDefault: false,
});

function show(initial: EditorLayout, pick: ClassicSelection | null = null, pipeMode = false): void {
  vi.spyOn(vocabApi, "fetchVocabularies").mockResolvedValue({
    assetRoles: [
      { code: "raw-pump", label: "Raw pump", sortOrder: 1, active: true },
      { code: "raw-level", label: "Raw level", sortOrder: 2, active: true },
    ],
  } as unknown as VocabulariesResponse);
  vi.spyOn(pointKeyApi, "fetchAdminPointKeys").mockResolvedValue({ items: ["pump_status", "pump_trip", "level", "flow"].map(point) });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width: initial.classic?.canvas.w ?? 0, height: initial.classic?.canvas.h ?? 0, left: 0, top: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}),
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Editor initial={initial} pick={pick} pipeMode={pipeMode} />
    </QueryClientProvider>,
  );
}

const blank = (): EditorLayout => startBlankClassic({ ...emptyEditorLayout(), name: "Plant", slug: "plant" });
function withItem(spec: ClassicNewItem, layout = blank()): { layout: EditorLayout; key: string; pick: ClassicSelection } {
  const out = addClassicItem(layout, spec);
  if (out.key === null) throw new Error("not added");
  return { layout: out.layout, key: out.key, pick: { kind: "item", key: out.key } };
}
function withPipe(layout = blank()): { layout: EditorLayout; key: string; pick: ClassicSelection } {
  const out = addClassicPipe(layout, [{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 200 }]);
  if (out.key === null) throw new Error("not added");
  return { layout: out.layout, key: out.key, pick: { kind: "pipe", key: out.key } };
}
const item = <T,>(): T => state.layout.classic?.items[0] as T;
const pipe = (): MimicClassicPipe => state.layout.classic?.pipes[0] as MimicClassicPipe;
/** Selects a value once the list that fills the select has loaded. */
async function choose(label: string, value: string): Promise<void> {
  const select = await screen.findByLabelText<HTMLSelectElement>(label, { selector: "select" });
  await waitFor(() => expect([...select.options].map((o) => o.value)).toContain(value));
  await userEvent.selectOptions(select, value);
}
async function type(label: string, value: string): Promise<void> {
  const field = screen.getByLabelText(label);
  await userEvent.clear(field);
  await userEvent.type(field, `${value}{Enter}`);
}
function drag(el: Element, dx: number, dy: number): void {
  fireEvent.pointerDown(el, { clientX: 0, clientY: 0 });
  fireEvent.pointerMove(el, { clientX: dx / 2, clientY: dy / 2 });
  fireEvent.pointerMove(el, { clientX: dx, clientY: dy });
  fireEvent.pointerUp(el);
}

export function aDragMovesAnItemInOneUndoStep(): void {
  const { layout } = withItem({ type: "vessel", shape: "tank" });
  const { x, y } = layout.classic?.items[0] as MimicClassicVessel;
  show(layout);
  drag(screen.getByTestId("classic-editor-hit"), 40, -20);
  expect(item<MimicClassicVessel>()).toMatchObject({ x: x + 40, y: y - 20 });
  expect(state.past).toHaveLength(1);
  expect(screen.getByTestId("classic-editor-selection")).toBeInTheDocument();
}

export function aCancelledDragPutsTheItemBack(): void {
  const { layout } = withItem({ type: "vessel", shape: "tank" });
  show(layout);
  const hit = screen.getByTestId("classic-editor-hit");
  fireEvent.pointerDown(hit, { clientX: 0, clientY: 0 });
  fireEvent.pointerMove(hit, { clientX: 40, clientY: 0 });
  fireEvent.pointerCancel(hit);
  expect(item()).toEqual(layout.classic?.items[0]);
  expect(state.past).toHaveLength(0);
}

export function aClickOnlySelects(): void {
  const { layout } = withItem({ type: "vessel", shape: "tank" });
  show(layout);
  const hit = screen.getByTestId("classic-editor-hit");
  fireEvent.pointerDown(hit);
  fireEvent.pointerUp(hit);
  expect(state.past).toHaveLength(0);
  expect(screen.getByTestId("classic-item-fields")).toBeInTheDocument();
  fireEvent.pointerDown(screen.getByTestId("classic-editor-background"));
  expect(screen.queryByTestId("classic-item-fields")).toBeNull();
}

export function theCornerResizes(): void {
  const { layout, pick } = withItem({ type: "vessel", shape: "tank" });
  show(layout, pick);
  drag(screen.getByTestId("classic-editor-resize"), 30, 10);
  expect(item<MimicClassicVessel>()).toMatchObject({ w: 190, h: 90 });
}

export function clicksDrawASquarePipe(): void {
  show(blank(), null, true);
  const draw = screen.getByTestId("classic-editor-draw");
  fireEvent.pointerDown(draw, { clientX: 100, clientY: 100 });
  // Two pixels off straight is meant straight.
  fireEvent.pointerDown(draw, { clientX: 300, clientY: 102 });
  fireEvent.pointerDown(draw, { clientX: 400, clientY: 220 });
  fireEvent.keyDown(window, { key: "Enter" });
  expect(pipe().points).toEqual([{ x: 100, y: 100 }, { x: 400, y: 100 }, { x: 400, y: 220 }]);
  expect(screen.getByTestId("classic-pipe-fields")).toBeInTheDocument();
  expect(screen.queryByTestId("classic-editor-draw")).toBeNull();
}

export function escapeDropsTheRoute(): void {
  show(blank(), null, true);
  const draw = screen.getByTestId("classic-editor-draw");
  fireEvent.pointerDown(draw, { clientX: 100, clientY: 100 });
  fireEvent.pointerDown(draw, { clientX: 300, clientY: 100 });
  fireEvent.keyDown(window, { key: "Escape" });
  expect(state.layout.classic?.pipes).toEqual([]);
  expect(screen.queryByTestId("classic-editor-draw")).toBeNull();
}

export function aRunAndACornerReroute(): void {
  const { layout, pick } = withPipe();
  show(layout, pick);
  drag(screen.getAllByTestId("classic-editor-run")[1] as Element, 50, 0);
  expect(pipe().points).toEqual([{ x: 100, y: 100 }, { x: 350, y: 100 }, { x: 350, y: 200 }, { x: 300, y: 200 }]);
  drag(screen.getAllByTestId("classic-editor-corner")[0] as Element, 0, 30);
  expect(pipe().points[0]).toEqual({ x: 100, y: 130 });
  expect(state.past).toHaveLength(2);
}

export async function anItemTakesItsLabelRoleAndRule(): Promise<void> {
  const { layout, pick } = withItem({ type: "equipment", art: "centrifugal_pump" }, addBinding(blank(), "drive"));
  show(layout, pick);
  await type("Label", "P-1");
  await choose("Reads asset role", "raw-pump");
  await choose("State rule", "drive_1");
  expect(item<MimicClassicEquipment>()).toMatchObject({ label: "P-1", source: { unit: "raw_pump" }, state: "drive_1" });
  expect(state.layout.nodes).toMatchObject([{ key: "raw_pump", roleCode: "raw-pump" }]);
  await type("Which asset of the role (1 first)", "2");
  expect(item<MimicClassicEquipment>().source).toEqual({ unit: "raw_pump", member: 1 });
  expect(state.layout.nodes[0]?.fanOut).toBe(true);
}

/** A trolley shows no state, so the rule goes with the old artwork, and only fitting rules are offered. */
export async function changingTheArtworkDropsARuleItCannotShow(): Promise<void> {
  const { layout, pick } = withItem({ type: "equipment", art: "centrifugal_pump" }, addBinding(addBinding(blank(), "drive"), "valve"));
  show(layout, pick);
  const rules = (): string[] => [...screen.getByLabelText<HTMLSelectElement>("State rule").options].map((o) => o.value);
  expect(rules()).toEqual(["", "drive_1"]);
  await choose("State rule", "drive_1");
  await choose("Artwork", "trolley");
  expect(item<MimicClassicEquipment>()).toMatchObject({ art: "trolley" });
  expect(item<MimicClassicEquipment>().state).toBeUndefined();
  expect(rules()).toEqual([""]);
}

export async function aPlateTakesRowsPointsAndLamps(): Promise<void> {
  const { layout, pick } = withItem({ type: "plate" });
  show(layout, pick);
  await choose("Row 1 point", "level");
  await type("Row 1 unit", "m");
  await type("Row 1 decimals", "2");
  for (const n of [2, 3, 4]) {
    await userEvent.click(screen.getByRole("button", { name: "Add row" }));
    await choose(`Row ${n} point`, "flow");
  }
  await choose("Row 4 shows", "alarm");
  await userEvent.click(screen.getByRole("checkbox", { name: "HH" }));
  const plate = item<MimicClassicPlate>();
  expect(plate.rows).toHaveLength(4);
  expect(plate.rows[0]).toMatchObject({ point: "level", unit: "m", decimals: 2 });
  expect(plate.rows[3]).toMatchObject({ point: "flow", lamp: "alarm" });
  expect(plate.lamps).toEqual(["HH"]);
  await userEvent.click(screen.getByRole("button", { name: "Move row 2 up" }));
  expect(item<MimicClassicPlate>().rows.map((r) => r.point)).toEqual(["flow", "level", "flow", "flow"]);
  await userEvent.click(screen.getByRole("button", { name: "Remove row 1" }));
  expect(item<MimicClassicPlate>().rows).toHaveLength(3);
}

export async function aTankTakesALiveLevel(): Promise<void> {
  const { layout, pick } = withItem({ type: "vessel", shape: "tank" });
  show(layout, pick);
  expect(screen.queryByLabelText("Live level point"), "no asset, no live level").toBeNull();
  await choose("Reads asset role", "raw-level");
  await choose("Live level point", "level");
  await type("Reading when full", "4");
  await type("Baffles (0 to 1, with commas)", "0.25, 0.5");
  expect(item<MimicClassicVessel>()).toMatchObject({ level: { point: "level", empty: 0, full: 4 }, baffles: [0.25, 0.5] });
  await choose("Reads asset role", "");
  expect(item<MimicClassicVessel>().level).toBeUndefined();
}

export async function aPipeTakesItsColourAndFlow(): Promise<void> {
  const { layout, pick } = withPipe(addBinding(blank(), "drive"));
  show(layout, pick);
  await choose("Pipe colour", "sludge");
  await userEvent.click(screen.getByRole("checkbox", { name: "Dashed" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "Arrowhead at the end" }));
  await choose("Reads asset role", "raw-pump");
  expect(pipe()).toMatchObject({ medium: "sludge", dashed: true, arrow: true, flow: { source: { unit: "raw_pump" }, state: "drive_1" } });
  await choose("Flows while", "signal");
  await choose("Flow point", "flow");
  await choose("Flow is on at", "0");
  expect(pipe().flow).toEqual({ source: { unit: "raw_pump" }, signal: { point: "flow", on: 0 } });
  await choose("Flows while", "breaker");
  expect(pipe().flow).toEqual({ source: { unit: "raw_pump" }, breaker: true });
  await choose("Reads asset role", "");
  expect(pipe().flow).toBeUndefined();
}

export async function cornersCanBeTypedAddedAndRemoved(): Promise<void> {
  const { layout, pick } = withPipe();
  show(layout, pick);
  await type("3 y", "250");
  expect(pipe().points.at(-1)).toEqual({ x: 300, y: 250 });
  await userEvent.click(screen.getByRole("button", { name: "Extend pipe" }));
  expect(pipe().points).toHaveLength(4);
  await userEvent.click(screen.getByRole("button", { name: "Remove corner 4" }));
  expect(pipe().points).toHaveLength(3);
}

export async function aRuleTakesItsPointsAndMeanings(): Promise<void> {
  show(addBinding(blank(), "drive"));
  const rules = within(screen.getByTestId("classic-rules"));
  expect(rules.getByText("A rule still needs a point.")).toBeInTheDocument();
  await choose("Running point", "pump_status");
  await choose("Tripped point", "pump_trip");
  await choose("Tripped at", "0");
  await type("Rule name", "raw_pump");
  expect(state.layout.classic?.bindings).toEqual([{ kind: "drive", name: "raw_pump", run: { point: "pump_status" }, trip: { point: "pump_trip", on: 0 } }]);
  await choose("Tripped point", "");
  expect(state.layout.classic?.bindings[0]?.trip).toBeUndefined();
  await userEvent.click(screen.getByRole("button", { name: "Remove rule" }));
  expect(state.layout.classic?.bindings).toEqual([]);
}

export async function thePaletteAndTheSizeAreChoices(): Promise<void> {
  show(blank());
  await choose("State colours", "product");
  await type("Drawing width", "1200");
  expect(state.layout.classic).toMatchObject({ palette: "product", canvas: { w: 1200 } });
  await type("Name", "New name");
  expect(state.layout.name).toBe("New name");
}

/** A role that is gone from the vocabulary keeps its option, so opening the inspector changes nothing. */
export async function anUnknownRoleIsShownNotDropped(): Promise<void> {
  const { layout, key, pick } = withItem({ type: "plate" });
  show(setItemRole(layout, key, "old-role"), pick);
  expect((await screen.findByLabelText<HTMLSelectElement>("Reads asset role")).value).toBe("old-role");
}

/** "Preview with site": the live states, read-only, and each item that reads an asset is a named button. */
export async function thePreviewIsLiveAndPicksAUnit(): Promise<void> {
  const view = CLASSIC_TEMPLATE.find((v) => v.slug === "chlorination");
  if (view === undefined) throw new Error("no chlorination view");
  const { nodes, readings } = classicFixture(view);
  const onSelect = vi.fn<(key: string | null) => void>();
  const entry = { nodes } as unknown as MimicLayoutWidgetNodesDto;
  render(<ClassicPreviewCanvas entry={entry} drawing={view.drawing} readings={readings} stateMaps={CLASSIC_FIXTURE_STATE_MAPS} selected={null} onSelect={onSelect} />);
  const stateOf = (key: string) => screen.getAllByTestId("classic-equipment").find((e) => e.getAttribute("data-item-key") === key)?.getAttribute("data-state");
  expect([stateOf("p_1"), stateOf("p_2")]).toEqual(["running", "stopped"]);
  const pump = screen.getByRole("button", { name: "P-1" });
  await userEvent.click(pump);
  pump.focus();
  await userEvent.keyboard("{Escape}");
  expect(onSelect.mock.calls).toEqual([["stp_pump_1"], [null]]);
}

/** A scale end moved past the other takes it along, so the fields always show what a save stores. */
export async function aLevelScaleShowsWhatIsSaved(): Promise<void> {
  const { layout, pick } = withItem({ type: "vessel", shape: "tank" });
  const tank = layout.classic?.items[0] as MimicClassicVessel;
  show(replaceClassicItem(layout, { ...tank, fluid: "water", source: { unit: "raw_pump" }, level: { point: "level_m", empty: 0, full: 5 } }), pick);
  await type("Reading when empty", "10");
  await type("Reading when full", "20");
  expect(item<MimicClassicVessel>().level).toMatchObject({ empty: 10, full: 20 });
  expect(screen.getByLabelText("Reading when empty")).toHaveValue(10);
  expect(screen.getByLabelText("Reading when full")).toHaveValue(20);
}

export async function aRefusedValueIsPutBackAndNamed(): Promise<void> {
  const { layout, pick } = withPipe();
  show(layout, pick);
  await type("Pipe width", "99");
  expect(screen.getByLabelText("Pipe width")).toHaveValue(5);
  expect(screen.getByText(/was not taken/)).toBeInTheDocument();
  await type("Pipe width", "8");
  expect(pipe().width).toBe(8);
  expect(screen.queryByText(/was not taken/)).toBeNull();
}

/** A press on the canvas unmounts the field; the label being typed is committed before that. */
export async function aLabelBeingTypedSurvivesAClickOnTheCanvas(): Promise<void> {
  const { layout, pick } = withItem({ type: "vessel", shape: "tank" });
  show(layout, pick);
  const field = screen.getByLabelText("Label");
  await userEvent.clear(field);
  await userEvent.type(field, "SUMP 9");
  fireEvent.pointerDown(screen.getByTestId("classic-editor-background"));
  expect(screen.queryByLabelText("Label")).toBeNull();
  expect(item<MimicClassicVessel>().label).toBe("SUMP 9");
}

/** The author sees the legend the dashboard will show, and it follows the rules an item uses. */
export function theLegendFollowsTheRules(): void {
  const { layout, key } = withItem({ type: "equipment", art: "centrifugal_pump" }, addBinding(blank(), "drive"));
  const pump = layout.classic?.items.find((i) => i.key === key) as MimicClassicEquipment;
  show(replaceClassicItem(layout, { ...pump, state: "drive_1", source: { unit: "raw_pump" } }));
  expect(within(screen.getByLabelText("Legend")).getByText("Running")).toBeInTheDocument();
  expect(within(screen.getByLabelText("Legend")).queryByText("Open")).toBeNull();
}

export function aDoubleClickEndsThePipe(): void {
  show(blank(), null, true);
  const draw = screen.getByTestId("classic-editor-draw");
  fireEvent.pointerDown(draw, { clientX: 100, clientY: 100 });
  fireEvent.pointerDown(draw, { clientX: 300, clientY: 100 });
  fireEvent.pointerDown(draw, { clientX: 300, clientY: 100 });
  fireEvent.doubleClick(draw);
  expect(pipe().points).toEqual([{ x: 100, y: 100 }, { x: 300, y: 100 }]);
  expect(screen.queryByTestId("classic-editor-draw")).toBeNull();
}

/** The corner under the pointer goes when the pipe straightens; the surface still ends the drag. */
export function aCornerThatStraightensAwayEndsItsDrag(): void {
  const { layout, pick } = withPipe();
  show(layout, pick);
  const corners = screen.getAllByTestId("classic-editor-corner");
  const { points } = pipe();
  const rise = (points.at(-1)?.y ?? 0) - (points[0]?.y ?? 0);
  fireEvent.pointerDown(corners.at(-1) as Element, { clientX: 0, clientY: 0 });
  const surface = screen.getByTestId("classic-editor-surface");
  fireEvent.pointerMove(surface, { clientX: 0, clientY: -rise });
  expect(screen.getAllByTestId("classic-editor-corner").length).toBeLessThan(corners.length);
  fireEvent.pointerUp(surface);
  const after = pipe();
  fireEvent.pointerMove(surface, { clientX: 200, clientY: 200 });
  expect(pipe()).toEqual(after);
  expect(state.past).toHaveLength(1);
}

export async function aRefusedRuleNameStaysOnItsRule(): Promise<void> {
  show(addBinding(blank(), "drive"));
  await userEvent.click(screen.getByRole("button", { name: "Add valve rule" }));
  expect(screen.getByLabelText("Edit rule")).toHaveValue("valve_1");
  await type("Rule name", "Inlet Gate");
  expect(screen.getByLabelText("Edit rule")).toHaveValue("valve_1");
  await type("Rule name", "inlet_gate");
  expect(screen.getByLabelText("Edit rule")).toHaveValue("inlet_gate");
  expect(state.layout.classic?.bindings.map((b) => b.name)).toEqual(["drive_1", "inlet_gate"]);
}

export async function aPipeTakesFurtherSources(): Promise<void> {
  const { layout, pick } = withPipe(addBinding(blank(), "drive"));
  show(layout, pick);
  await userEvent.click(screen.getByRole("button", { name: "Add a source that can feed it" }));
  const row = (name: string) => within(screen.getByRole("group", { name }));
  await userEvent.selectOptions(row("Can be fed by 1").getByLabelText("Reads asset role"), "raw-pump");
  expect(pipe().flowAny).toEqual([{ source: { unit: "raw_pump" }, state: "drive_1" }]);
  expect(screen.getAllByRole("group", { name: "Can be fed by 1" })).toHaveLength(1);
  expect(screen.queryByRole("group", { name: "Can be fed by 2" }), "the empty row closes once it is stored").toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Add a source it also needs" }));
  await userEvent.selectOptions(row("It also needs 1").getByLabelText("Reads asset role"), "raw-level");
  await userEvent.selectOptions(row("It also needs 1").getByLabelText("Flows while"), "breaker");
  expect(pipe().flowAll).toEqual([{ source: { unit: "raw_level" }, breaker: true }]);
  await userEvent.selectOptions(row("Can be fed by 1").getByLabelText("Reads asset role"), "");
  expect(pipe().flowAny).toBeUndefined();
}

export async function aTankTakesItsAirLine(): Promise<void> {
  const piped = withPipe();
  const { layout, pick } = withItem({ type: "vessel", shape: "tank" }, piped.layout);
  show(layout, pick);
  expect(screen.queryByLabelText("Bubbles while this pipe flows"), "only a tank with diffusers bubbles").toBeNull();
  await userEvent.click(screen.getByRole("checkbox", { name: "Air diffusers on the floor" }));
  const key = piped.layout.classic?.pipes[0]?.key ?? "";
  await choose("Bubbles while this pipe flows", key);
  expect(item<MimicClassicVessel>()).toMatchObject({ diffusers: true, airPipe: key });
  await userEvent.click(screen.getByRole("checkbox", { name: "Air diffusers on the floor" }));
  expect(item<MimicClassicVessel>().airPipe).toBeUndefined();
}
