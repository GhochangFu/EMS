import { expect } from "vitest";

import { mimicClassicDrawingSchema, putMimicLayoutBodySchema } from "@bms/shared/contracts";
import type { MimicClassicDrawing, MimicClassicEquipment, MimicClassicPipe, MimicClassicPlate, MimicClassicVessel } from "@bms/shared";

import {
  addBinding,
  addClassicItem,
  addClassicPipe,
  classicKeyEdit,
  classicWarnings,
  deleteClassic,
  duplicateClassicItem,
  fanOutUnit,
  moveClassicItem,
  patchClassic,
  removeBinding,
  removeClassic,
  removeUnreadUnits,
  replaceBinding,
  replaceClassicItem,
  replaceClassicPipe,
  resizeClassicItem,
  setItemRole,
  setPipeFlow,
  startBlankClassic,
  startFromTemplate,
  unreadUnits,
  UNSET_POINT,
  type ClassicNewItem,
} from "./mimic-classic-editor";
import { CLASSIC_TEMPLATE } from "./mimic-classic-template";
import { editorReducer, emptyEditorLayout, initialEditorState, toWriteBody, type EditorLayout } from "./mimic-editor";

/** `F4.427` / ADR 0145 — the builder's edits. Entry point: `mimic-classic-editor.test.ts` (ADR 0014). */
const blank = (): EditorLayout => startBlankClassic({ ...emptyEditorLayout(), name: "Plant", slug: "plant" });
const drawing = (layout: EditorLayout): MimicClassicDrawing => {
  if (layout.classic === undefined) throw new Error("no classic drawing");
  return layout.classic;
};
function added(layout: EditorLayout, spec: ClassicNewItem): { layout: EditorLayout; key: string } {
  const out = addClassicItem(layout, spec);
  if (out.key === null) throw new Error("the item was not added");
  return { layout: out.layout, key: out.key };
}
const itemOf = <T>(layout: EditorLayout, key: string): T => drawing(layout).items.find((i) => i.key === key) as T;
const pipeOf = (layout: EditorLayout, key: string): MimicClassicPipe => drawing(layout).pipes.find((p) => p.key === key) as MimicClassicPipe;
/** What is on the screen can always be saved. */
function saves(layout: EditorLayout): void {
  const parsed = putMimicLayoutBodySchema.safeParse({ ...toWriteBody(layout), version: 1 });
  expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
}

/** A pump with a rule and a role, and a pipe from its right side. */
function pumped(): { layout: EditorLayout; pump: string; pipe: string } {
  const start = added(addBinding(blank(), "drive"), { type: "equipment", art: "centrifugal_pump" });
  const withRole = setItemRole(start.layout, start.key, "raw-pump");
  const item = itemOf<MimicClassicEquipment>(withRole, start.key);
  const ruled = replaceClassicItem(withRole, { ...item, state: drawing(withRole).bindings[0]?.name });
  const y = item.y + 20;
  const end = item.x + item.w;
  const piped = addClassicPipe(ruled, [{ x: end, y }, { x: end + 100, y }]);
  if (piped.key === null) throw new Error("the pipe was not added");
  return { layout: piped.layout, pump: start.key, pipe: piped.key };
}

export function everyPaletteEntryAddsAnItemThatSaves(): void {
  const specs: ClassicNewItem[] = [
    { type: "equipment", art: "blower" }, { type: "vessel", shape: "tank" }, { type: "vessel", shape: "hopper" }, { type: "vessel", shape: "channel" },
    { type: "plate" }, { type: "breaker" }, { type: "arrow" }, { type: "text" }, { type: "box" },
  ];
  const all = specs.reduce((layout, spec) => added(layout, spec).layout, blank());
  expect(drawing(all).items.map((i) => i.type)).toEqual(specs.map((s) => s.type));
  saves(all);
}

export function aRoleGivesOneUnitHoweverManyItemsReadIt(): void {
  const a = added(blank(), { type: "plate" });
  const b = added(a.layout, { type: "vessel", shape: "tank" });
  const layout = setItemRole(setItemRole(b.layout, a.key, "raw-level"), b.key, "raw-level");
  expect(layout.nodes.map((n) => [n.key, n.roleCode])).toEqual([["raw_level", "raw-level"]]);
  expect([itemOf<MimicClassicPlate>(layout, a.key).source, itemOf<MimicClassicVessel>(layout, b.key).source]).toEqual([{ unit: "raw_level" }, { unit: "raw_level" }]);
  saves(layout);
  const none = setItemRole(layout, a.key, null);
  expect(itemOf<MimicClassicPlate>(none, a.key).source).toBeUndefined();
  saves(none);
}

/** A tank cannot keep a live level with no asset, and its asset can still be taken away. */
export function aTankThatLosesItsRoleLosesItsLiveLevel(): void {
  const t = added(blank(), { type: "vessel", shape: "tank" });
  const roled = setItemRole(t.layout, t.key, "raw-level");
  const live = replaceClassicItem(roled, { ...itemOf<MimicClassicVessel>(roled, t.key), level: { point: "level", empty: 0, full: 4 } });
  expect(itemOf<MimicClassicVessel>(live, t.key).level).toBeDefined();
  const bare = setItemRole(live, t.key, null);
  expect(itemOf<MimicClassicVessel>(bare, t.key)).toMatchObject({ source: undefined, level: undefined });
}

/** An edit the contract refuses changes nothing, so it makes no Undo step and no failing save. */
export function aRefusedEditChangesNothing(): void {
  const { layout, pump } = pumped();
  const item = itemOf<MimicClassicEquipment>(layout, pump);
  expect(replaceClassicItem(layout, { ...item, art: "trolley" })).toBe(layout);
  expect(replaceClassicItem(layout, { ...item, w: 0 })).toBe(layout);
  expect(patchClassic(layout, { canvas: { ...drawing(layout).canvas, w: 1 } })).toBe(layout);
}

/** Equipment takes the pipe ends that stand on it along; the far end stays and the route stays square. */
export function aMoveTakesThePipeEndAlong(): void {
  const { layout, pump, pipe } = pumped();
  const before = pipeOf(layout, pipe).points;
  const moved = moveClassicItem(layout, pump, 30, 40);
  const after = pipeOf(moved, pipe).points;
  expect(after[0]).toEqual({ x: (before[0]?.x ?? 0) + 30, y: (before[0]?.y ?? 0) + 40 });
  expect(after.at(-1)).toEqual(before.at(-1));
  expect(mimicClassicDrawingSchema.safeParse(moved.classic).success).toBe(true);
}

export function aMoveStaysOnTheCanvas(): void {
  const { layout, pump } = pumped();
  const far = itemOf<MimicClassicEquipment>(moveClassicItem(layout, pump, -99_999, 99_999), pump);
  const { canvas } = drawing(layout);
  expect(far.x).toBe(canvas.x);
  expect(far.y + far.h).toBeLessThanOrEqual(canvas.y + canvas.h + 40);
}

export function aResizeFollowsTheItemsKind(): void {
  const p = added(blank(), { type: "plate" });
  const wide = itemOf<MimicClassicPlate>(resizeClassicItem(p.layout, p.key, 20, 50), p.key);
  expect(wide.w).toBe(104);
  const t = added(blank(), { type: "text" });
  expect(itemOf(resizeClassicItem(t.layout, t.key, 20, 20), t.key)).toEqual(itemOf(t.layout, t.key));
}

export function aCopyHasItsOwnKeyAndTheSameSource(): void {
  const { layout, pump } = pumped();
  const { layout: two, key } = duplicateClassicItem(layout, pump);
  expect(key).not.toBe(pump);
  expect(itemOf<MimicClassicEquipment>(two, key ?? "").source).toEqual(itemOf<MimicClassicEquipment>(two, pump).source);
  saves(two);
}

/** A delete leaves the unit, and says so; one press removes what nothing reads. */
export function aDeleteLeavesAnUnusedUnitThatCanGo(): void {
  const { layout, pump, pipe } = pumped();
  const bare = deleteClassic(deleteClassic(layout, { kind: "item", key: pump }), { kind: "pipe", key: pipe });
  expect([drawing(bare).items.length, drawing(bare).pipes.length, unreadUnits(bare)]).toEqual([0, 0, ["raw_pump"]]);
  expect(classicWarnings(bare, null).map((w) => w.key)).toContain("unread-unit");
  expect(removeUnreadUnits(bare).nodes).toEqual([]);
  expect(unreadUnits(layout)).toEqual([]);
}

/** Renaming a rule keeps every item and pipe on it; removing it takes their state and flow. */
export function aRuleIsRenamedAndRemovedEverywhere(): void {
  const { layout, pump, pipe } = pumped();
  const rule = drawing(layout).bindings[0];
  if (rule === undefined) throw new Error("no rule");
  const flowing = replaceClassicPipe(layout, { ...pipeOf(layout, pipe), flow: { source: { unit: "raw_pump" }, state: rule.name } });
  const renamed = replaceBinding(flowing, rule.name, { ...rule, name: "my_pump" });
  expect([itemOf<MimicClassicEquipment>(renamed, pump).state, pipeOf(renamed, pipe).flow?.state]).toEqual(["my_pump", "my_pump"]);
  saves(renamed);
  const removed = removeBinding(renamed, "my_pump");
  expect([itemOf<MimicClassicEquipment>(removed, pump).state, pipeOf(removed, pipe).flow]).toEqual([undefined, undefined]);
  saves(removed);
}

export function theSecondAssetOfARoleFansItsUnitOut(): void {
  const { layout } = pumped();
  expect(fanOutUnit(layout, "raw_pump").nodes.map((n) => n.fanOut)).toEqual([true]);
}

/** A role the vocabulary does not hold is left empty and named, since the save would refuse it. */
export function aSampleViewStartsWithTheRolesThatExist(): void {
  const view = CLASSIC_TEMPLATE.find((v) => v.slug === "electrical");
  if (view === undefined) throw new Error("no electrical view");
  const layout = startFromTemplate(blank(), view, new Set(["ht-panel"]));
  expect(layout.nodes).toHaveLength(Object.keys(view.roles).length);
  expect(layout.nodes.filter((n) => n.roleCode !== null).map((n) => n.roleCode)).toEqual(["ht-panel"]);
  expect(classicWarnings(layout, null).map((w) => w.key)).toContain("no-role");
  saves(layout);
  const full = startFromTemplate(blank(), view, new Set(Object.values(view.roles)));
  expect(classicWarnings(full, null)).toEqual([]);
}

export function warningsNameWhatIsMissing(): void {
  const { layout, pump } = pumped();
  expect(classicWarnings(layout, null).map((w) => w.key)).toEqual(["unset-point"]);
  const rule = drawing(layout).bindings[0];
  if (rule?.kind !== "drive") throw new Error("no drive rule");
  const set = replaceBinding(layout, rule.name, { ...rule, run: { point: "pump_status" } });
  expect(classicWarnings(set, new Set(["pump_status"]))).toEqual([]);
  expect(classicWarnings(set, new Set())[0]?.text).toContain("pump_status");
  expect(JSON.stringify(drawing(layout).bindings)).toContain(UNSET_POINT);
  expect(itemOf<MimicClassicEquipment>(layout, pump).state).toBe(rule.name);
}

export function theKeyboardMovesAndDeletes(): void {
  const { layout, pump, pipe } = pumped();
  const press = (key: string, shiftKey = false) => classicKeyEdit({ key, shiftKey }, { kind: "item", key: pump });
  const x = itemOf<MimicClassicEquipment>(layout, pump).x;
  expect(itemOf<MimicClassicEquipment>(press("ArrowRight")?.(layout) ?? layout, pump).x).toBe(x + 1);
  expect(itemOf<MimicClassicEquipment>(press("ArrowRight", true)?.(layout) ?? layout, pump).x).toBe(x + 10);
  expect(itemOf(press("Delete")?.(layout) ?? layout, pump)).toBeUndefined();
  expect(press("a")).toBeNull();
  expect(classicKeyEdit({ key: "ArrowUp", shiftKey: false }, { kind: "pipe", key: pipe })).toBeNull();
}

/** One edit is one Undo step, a drag is one, and going back to cards can be undone too. */
export function everyEditIsOneUndoStep(): void {
  const { layout, pump } = pumped();
  let state = initialEditorState(layout);
  for (const dx of [1, 2, 3]) state = editorReducer(state, { type: "edit", edit: (l) => moveClassicItem(l, pump, dx, 0), drag: true });
  state = editorReducer(state, { type: "edit", edit: (l) => moveClassicItem(l, pump, 3, 0) });
  expect(state.past).toHaveLength(1);
  const x = itemOf<MimicClassicEquipment>(layout, pump).x;
  expect(itemOf<MimicClassicEquipment>(state.layout, pump).x, "a drag moves from where it began").toBe(x + 3);
  state = editorReducer(state, { type: "edit", edit: removeClassic });
  expect("classic" in state.layout).toBe(false);
  state = editorReducer(editorReducer(state, { type: "undo" }), { type: "undo" });
  expect(itemOf<MimicClassicEquipment>(state.layout, pump).x).toBe(x);
}

/** Absent, kept and cleared are three different saves. */
export function theBodySaysWhetherADrawingIsKeptOrCleared(): void {
  const { layout } = pumped();
  expect("classic" in toWriteBody(emptyEditorLayout())).toBe(false);
  expect(toWriteBody(layout).classic?.items).toHaveLength(1);
  expect(toWriteBody(removeClassic(layout), drawing(layout)).classic).toBeNull();
}

/** A sample view never reads a unit that stands for another role: it takes a unit of its own. */
export function aSampleViewReadsItsOwnRoles(): void {
  const view = CLASSIC_TEMPLATE[0];
  if (view === undefined) throw new Error("no sample view");
  const roles = new Set(Object.values(view.roles));
  const first = startFromTemplate(emptyEditorLayout(), view, new Set());
  const filled = startFromTemplate(first, view, roles);
  expect(filled.nodes.length).toBe(first.nodes.length);
  expect(filled.nodes.filter((n) => n.roleCode === null)).toEqual([]);
  const other = { ...filled, nodes: filled.nodes.map((n) => (n.key === "stp_pump_1" ? { ...n, roleCode: "stp-pump-9" } : n)) };
  const again = startFromTemplate(other, view, roles);
  const pump = again.classic?.items.find((i) => i.key === "p_1");
  const unit = pump !== undefined && "source" in pump ? pump.source?.unit : undefined;
  expect(unit).not.toBe("stp_pump_1");
  expect(again.nodes.find((n) => n.key === unit)?.roleCode).toBe("stp-pump-1");
  const flows = again.classic?.pipes.map((p) => p.flow?.source.unit) ?? [];
  expect(flows).toContain(unit);
  expect(flows).not.toContain("stp_pump_1");
}

/** A stored drawing the server cannot read is cleared by a save of the cards, never refused for good. */
export function aSaveClearsAnUnreadableDrawing(): void {
  expect(toWriteBody(emptyEditorLayout(), "unreadable").classic).toBeNull();
}

/** ADR 0145 Amendment 1: a line's further sources count as read, move with their units, and follow their rule. */
export function furtherFlowSourcesAreEditedLikeTheFirst(): void {
  const inlet = CLASSIC_TEMPLATE.find((v) => v.slug === "inlet");
  if (inlet === undefined) throw new Error("no inlet view");
  const started = startFromTemplate(emptyEditorLayout(), inlet, new Set(Object.values(inlet.roles)));
  const header = (layout: EditorLayout) => pipeOf(layout, "header_out");
  expect(unreadUnits(started)).toEqual([]);
  const renamed = replaceBinding(started, "pump", { kind: "drive", name: "my_pump", run: { point: "x" } });
  expect(header(renamed).flowAny?.map((f) => f.state)).toEqual(["my_pump", "my_pump", "my_pump", "my_pump"]);
  // Without its pumps' rule the line would move on the valve alone: it goes back to its plain colour.
  expect(header(removeBinding(started, "pump"))).toEqual({ ...header(started), flow: undefined, flowAll: undefined, flowAny: undefined });
  const one = setPipeFlow(started, "header_out", { list: "flowAny", at: 0 }, undefined);
  expect(header(one).flowAny).toHaveLength(3);
  const none = [0, 0, 0].reduce((l) => setPipeFlow(l, "header_out", { list: "flowAny", at: 0 }, undefined), one);
  expect(header(none).flowAny).toBeUndefined();
}

/** A tank forgets an air line that is deleted, so the drawing still saves. */
export function aDeletedAirLineLeavesTheTank(): void {
  const sbr = CLASSIC_TEMPLATE.find((v) => v.slug === "sbr");
  if (sbr === undefined) throw new Error("no SBR view");
  const cut = deleteClassic(startFromTemplate(emptyEditorLayout(), sbr, new Set(Object.values(sbr.roles))), { kind: "pipe", key: "air_1" });
  const air = drawing(cut).items.flatMap((i) => (i.type === "vessel" ? [i.airPipe] : []));
  expect(air).toEqual([undefined, "air_2"]);
  expect(mimicClassicDrawingSchema.safeParse(drawing(cut)).success).toBe(true);
}
