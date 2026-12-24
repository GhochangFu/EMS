import { MIMIC_CLASSIC_BOUNDS, MIMIC_LAYOUT_BOUNDS, mimicClassicDrawingSchema, mimicClassicPipeFlows, mimicClassicPointKeys } from "@bms/shared/contracts";
import type {
  MimicClassicArt,
  MimicClassicBinding,
  MimicClassicDrawing,
  MimicClassicFlow,
  MimicClassicItem,
  MimicClassicPipe,
  MimicClassicSource,
} from "@bms/shared";

import { classicItemBox, resizable } from "./mimic-classic-editor-geometry";
import { movePoint, tidyRoute, type RoutePoint } from "./mimic-classic-route";
import type { ClassicTemplateView } from "./mimic-classic-template";
import { nextNodeKey, type Box, type EditorLayout, type EditorNode } from "./mimic-editor";

/**
 * `F4.427` / ADR 0145 — the edits of a classic drawing, each a pure `layout → layout`.
 * The editor's reducer runs one through its `edit` action, so every edit is one Undo step and a drag
 * is one too. An edit that cannot apply returns the layout it was given, which pushes no history.
 *
 * The drawing's items read the layout's **units**: a unit carries the asset role, as on a card
 * layout, so the live values, the save, the version check and the preview are the ones the cards use.
 */

export type ClassicSelection = { readonly kind: "item" | "pipe"; readonly key: string };

/** What the palette can add. */
export type ClassicNewItem =
  | { readonly type: "equipment"; readonly art: MimicClassicArt }
  | { readonly type: "vessel"; readonly shape: "tank" | "hopper" | "channel" }
  | { readonly type: "plate" }
  | { readonly type: "breaker" }
  | { readonly type: "arrow" }
  | { readonly type: "text" }
  | { readonly type: "box" };

/** A blank drawing's canvas. */
const BLANK_CANVAS = { x: 0, y: 0, w: 1000, h: 500 } as const;

/** A hidden unit's box in the cards view, in cells. */
const UNIT_BOX = { w: 10, h: 10 } as const;

const bounded = (value: number, { min, max }: { readonly min: number; readonly max: number }): number =>
  Math.min(max, Math.max(min, Math.round(value)));

function withDrawing(layout: EditorLayout, change: (drawing: MimicClassicDrawing) => MimicClassicDrawing): EditorLayout {
  if (layout.classic === undefined) {
    return layout;
  }
  const next = change(layout.classic);
  return next === layout.classic ? layout : { ...layout, classic: next };
}

/** A blank classic drawing on the layout; its units stay as they are. */
export function startBlankClassic(layout: EditorLayout): EditorLayout {
  return { ...layout, classic: { canvas: BLANK_CANVAS, palette: "customer", bindings: [], items: [], pipes: [] } };
}

/** The layout without its classic drawing: it draws unit cards again. */
export function removeClassic(layout: EditorLayout): EditorLayout {
  if (layout.classic === undefined) return layout;
  const { classic: _dropped, ...cards } = layout;
  return cards;
}

function unitNode(key: string, label: string, box: Box, roleCode: string | null): EditorNode {
  return {
    key,
    kind: "unit",
    symbol: "unit",
    label: label.slice(0, 64),
    roleCode,
    tone: null,
    ...box,
    z: 10,
    fanOut: false,
    isSource: false,
    isSwitching: false,
    pointKeys: [],
  };
}

/** The layout with a unit `key`; it is placed on the card grid in rows, and drawn only on cards. */
function ensureUnit(layout: EditorLayout, key: string, label: string, roleCode: string | null = null): EditorLayout {
  if (layout.nodes.some((n) => n.key === key) || layout.nodes.length >= MIMIC_LAYOUT_BOUNDS.maxNodes) {
    return layout;
  }
  const w = Math.min(UNIT_BOX.w, layout.canvasW);
  const h = Math.min(UNIT_BOX.h, layout.canvasH);
  const cols = Math.max(1, Math.floor(layout.canvasW / w));
  const rows = Math.max(1, Math.floor(layout.canvasH / h));
  const i = layout.nodes.filter((n) => n.kind === "unit").length % (cols * rows);
  const node = unitNode(key, label, { x: (i % cols) * w, y: Math.floor(i / cols) * h, w, h }, roleCode);
  return {
    ...layout,
    nodes: [...layout.nodes, node],
    symbolLibraries: layout.symbolLibraries.includes("core") ? layout.symbolLibraries : ["core", ...layout.symbolLibraries],
  };
}

/** The label a drawing gives a unit: the tag of the first item that reads it. */
function unitLabels(drawing: MimicClassicDrawing): ReadonlyMap<string, string> {
  const labels = new Map<string, string>();
  for (const item of drawing.items) {
    const unit = "source" in item ? item.source?.unit : undefined;
    if (unit === undefined || labels.has(unit)) continue;
    const said = item.type === "plate" ? item.tag : item.type === "equipment" || item.type === "vessel" ? item.label : undefined;
    if (said !== undefined) labels.set(unit, said);
  }
  return labels;
}

/**
 * Start from a sample view: its drawing, its canvas, and one unit per role it reads. A role the
 * vocabulary does not hold is left empty, because a save refuses it; `classicWarnings` then says so.
 * With no room for its units the layout stays as it is.
 */
export function startFromTemplate(layout: EditorLayout, view: ClassicTemplateView, knownRoles: ReadonlySet<string>): EditorLayout {
  const labels = unitLabels(view.drawing);
  const reach = (side: (n: EditorNode) => number): number => Math.max(0, ...layout.nodes.map(side));
  const sized: EditorLayout = {
    ...layout,
    canvasW: Math.max(view.cells.w, reach((n) => n.x + n.w)),
    canvasH: Math.max(view.cells.h, reach((n) => n.y + n.h)),
  };
  let started = sized;
  const moved = new Map<string, string>();
  for (const [unit, code] of Object.entries(view.roles)) {
    const role = knownRoles.has(code) ? code : null;
    const there = started.nodes.find((n) => n.key === unit);
    if (there?.kind === "unit" && (there.roleCode === null || there.roleCode === code)) {
      started = { ...started, nodes: started.nodes.map((n) => (n === there ? { ...n, roleCode: there.roleCode ?? role } : n)) };
      continue;
    }
    // The key is taken by something that reads another role: the drawing reads a unit of its own.
    const key = there === undefined ? unit : nextNodeKey(started.nodes, unit.slice(0, 24));
    if (key !== unit) moved.set(unit, key);
    const next = ensureUnit(started, key, labels.get(unit) ?? unit, role);
    if (next === started) return layout;
    started = next;
  }
  return { ...started, classic: moved.size === 0 ? view.drawing : withUnits(view.drawing, moved) };
}

/** The drawing with each named unit read under its new key. */
function withUnits(drawing: MimicClassicDrawing, moved: ReadonlyMap<string, string>): MimicClassicDrawing {
  const at = (source: MimicClassicSource): MimicClassicSource => ({ ...source, unit: moved.get(source.unit) ?? source.unit });
  return {
    ...drawing,
    items: drawing.items.map((i) => (canRead(i) && i.source !== undefined ? { ...i, source: at(i.source) } : i)),
    pipes: drawing.pipes.map((p) => mapFlows(p, (f) => ({ ...f, source: at(f.source) }))),
  };
}

/** A pipe with each of its flow sources changed. */
function mapFlows(pipe: MimicClassicPipe, change: (flow: MimicClassicFlow) => MimicClassicFlow): MimicClassicPipe {
  return {
    ...pipe,
    ...(pipe.flow === undefined ? {} : { flow: change(pipe.flow) }),
    ...(pipe.flowAll === undefined ? {} : { flowAll: pipe.flowAll.map(change) }),
    ...(pipe.flowAny === undefined ? {} : { flowAny: pipe.flowAny.map(change) }),
  };
}

/** Which of a pipe's flow sources: its own, or a place in one of its two lists. */
export type PipeFlowPlace = { readonly list: "flow" } | { readonly list: "flowAll" | "flowAny"; readonly at: number };

/** Sets one flow source of a pipe; `undefined` removes it, and a place past the end adds one. */
export function setPipeFlow(layout: EditorLayout, key: string, place: PipeFlowPlace, next: MimicClassicFlow | undefined): EditorLayout {
  const pipe = layout.classic?.pipes.find((p) => p.key === key);
  if (pipe === undefined) return layout;
  if (place.list === "flow") return replaceClassicPipe(layout, { ...pipe, flow: next });
  const list = [...(pipe[place.list] ?? [])];
  list.splice(place.at, 1, ...(next === undefined ? [] : [next]));
  return replaceClassicPipe(layout, { ...pipe, [place.list]: list.length === 0 ? undefined : list });
}

/** The next free key for a prefix over the drawing's items and pipes. */
function freeKey(drawing: MimicClassicDrawing, prefix: string): string {
  return nextNodeKey([...drawing.items, ...drawing.pipes], prefix.slice(0, 24));
}

const NEW_SIZE: Readonly<Partial<Record<MimicClassicArt, { readonly w: number; readonly h: number }>>> = {
  submersible_pump: { w: 30, h: 60 },
  agitator: { w: 28, h: 56 },
  motor_gate: { w: 24, h: 56 },
  manual_gate: { w: 24, h: 56 },
  motor_valve: { w: 36, h: 40 },
  solenoid_valve: { w: 36, h: 40 },
  conveyor: { w: 96, h: 23 },
  chlorine_tonner: { w: 100, h: 46 },
  gauge: { w: 16, h: 16 },
};

/** An artwork's name in the palette and the inspector. */
export const artLabel = (art: MimicClassicArt): string => {
  const words = art.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Adds an item in the middle of the canvas. It reads nothing until the author gives it a role. */
export function addClassicItem(layout: EditorLayout, spec: ClassicNewItem): { readonly layout: EditorLayout; readonly key: string | null } {
  const drawing = layout.classic;
  if (drawing === undefined || drawing.items.length >= MIMIC_CLASSIC_BOUNDS.maxItems) {
    return { layout, key: null };
  }
  const key = freeKey(drawing, spec.type === "equipment" ? spec.art : spec.type);
  const at = (w: number, h: number) => ({
    x: Math.round(drawing.canvas.x + (drawing.canvas.w - w) / 2),
    y: Math.round(drawing.canvas.y + (drawing.canvas.h - h) / 2),
  });
  let item: MimicClassicItem;
  switch (spec.type) {
    case "equipment": {
      const size = NEW_SIZE[spec.art] ?? { w: 48, h: 40 };
      item = { type: "equipment", key, art: spec.art, ...at(size.w, size.h), ...size, label: artLabel(spec.art) };
      break;
    }
    case "vessel":
      item = { type: "vessel", key, shape: spec.shape, ...at(160, 80), w: 160, h: 80, label: artLabel(spec.shape as MimicClassicArt), fluid: "water", fill: 0.6 };
      break;
    case "plate":
      item = { type: "plate", key, ...at(84, 30), w: 84, tag: "TAG", rows: [{ point: UNSET_POINT }] };
      break;
    case "breaker":
      item = { type: "breaker", key, ...at(92, 62), w: 92, h: 62, label: "BREAKER", lamps: true };
      break;
    case "arrow":
      item = { type: "arrow", key, text: "TO", ...at(90, 28), w: 90, h: 28, direction: "right" };
      break;
    case "text":
      item = { type: "text", key, text: "Text", ...at(0, 0) };
      break;
    case "box":
      item = { type: "box", key, ...at(200, 120), w: 200, h: 120 };
      break;
  }
  return { layout: withDrawing(layout, (d) => ({ ...d, items: [...d.items, item] })), key };
}

/** A new plate row's or signal's point, until the author picks one. No catalog key has this name. */
export const UNSET_POINT = "choose_a_point";

/** The API takes a JSON body of 100 kB, and the units and pipes of the cards need their share. */
const MAX_DRAWING_CHARS = 75_000;

const mapItem = (drawing: MimicClassicDrawing, key: string, change: (item: MimicClassicItem) => MimicClassicItem): MimicClassicDrawing => ({
  ...drawing,
  items: drawing.items.map((item) => (item.key === key ? change(item) : item)),
});

/**
 * Replaces an item. A change the drawing's own contract refuses (a state its artwork cannot show, an
 * empty label) returns the layout untouched, so what is on screen can always be saved.
 */
export function replaceClassicItem(layout: EditorLayout, item: MimicClassicItem): EditorLayout {
  return accepted(layout, withDrawing(layout, (d) => mapItem(d, item.key, () => item)));
}

function accepted(before: EditorLayout, after: EditorLayout): EditorLayout {
  if (after.classic === undefined || after === before) return after;
  return mimicClassicDrawingSchema.safeParse(after.classic).success ? after : before;
}

/** Replaces the canvas, the palette or the state rules, if the contract takes the result. */
export function patchClassic(layout: EditorLayout, patch: Partial<Pick<MimicClassicDrawing, "canvas" | "palette" | "bindings">>): EditorLayout {
  return accepted(layout, withDrawing(layout, (d) => ({ ...d, ...patch })));
}

/** The source that reads a role: the unit that already stands for it, or a new one. */
export function readRole(layout: EditorLayout, roleCode: string): { readonly layout: EditorLayout; readonly source: MimicClassicSource | null } {
  const found = layout.nodes.find((n) => n.kind === "unit" && n.roleCode === roleCode);
  if (found !== undefined) return { layout, source: { unit: found.key } };
  const own = roleCode.replace(/[^a-z0-9]+/g, "_").slice(0, 28);
  // A sample view's unit for this role, waiting because the vocabulary did not hold the role then.
  if (layout.nodes.some((n) => n.key === own && n.kind === "unit" && n.roleCode === null)) {
    return { layout: { ...layout, nodes: layout.nodes.map((n) => (n.key === own ? { ...n, roleCode } : n)) }, source: { unit: own } };
  }
  const key = layout.nodes.some((n) => n.key === own) ? nextNodeKey(layout.nodes, own.slice(0, 24)) : own;
  const next = ensureUnit(layout, key, roleCode, roleCode);
  return next === layout ? { layout, source: null } : { layout: next, source: { unit: key } };
}

/** Lets a source name the second or a later asset of its role: its unit then answers every member. */
export function fanOutUnit(layout: EditorLayout, unit: string): EditorLayout {
  return { ...layout, nodes: layout.nodes.map((n) => (n.key === unit ? { ...n, fanOut: true } : n)) };
}

/** Changes what an item or a pipe's flow reads; `null` reads nothing ("no signal configured"). */
export function setItemRole(layout: EditorLayout, itemKey: string, roleCode: string | null): EditorLayout {
  const read = roleCode === null ? { layout, source: null } : readRole(layout, roleCode);
  const item = read.layout.classic?.items.find((i) => i.key === itemKey);
  if (item === undefined || !("source" in item || canRead(item))) return layout;
  const sourced = { ...item, source: read.source ?? undefined } as MimicClassicItem;
  // A live level needs an asset, so a tank that loses its asset loses the level with it.
  const next = replaceClassicItem(read.layout, sourced.type === "vessel" && read.source === null ? { ...sourced, level: undefined } : sourced);
  return next === read.layout ? layout : next;
}

/** Whether an item can read an asset. */
export const canRead = (item: MimicClassicItem): item is Extract<MimicClassicItem, { type: "equipment" | "vessel" | "plate" | "breaker" }> =>
  item.type === "equipment" || item.type === "vessel" || item.type === "plate" || item.type === "breaker";

/** The edit a key makes on the selected item or pipe, or `null` for a key the drawing does not take. */
export function classicKeyEdit(
  { key, shiftKey }: { readonly key: string; readonly shiftKey: boolean },
  selection: ClassicSelection,
): ((layout: EditorLayout) => EditorLayout) | null {
  if (key === "Delete" || key === "Backspace") return (layout) => deleteClassic(layout, selection);
  const step = shiftKey ? 10 : 1;
  const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[key];
  if (by === undefined || selection.kind !== "item") return null;
  return (layout) => moveClassicItem(layout, selection.key, by[0] ?? 0, by[1] ?? 0);
}

/** The units no item, pipe or card pipe reads any more, left behind by a delete. */
export function unreadUnits(layout: EditorLayout): readonly string[] {
  if (layout.classic === undefined) return [];
  const read = new Set<string>([
    ...layout.classic.items.flatMap((i) => ("source" in i && i.source !== undefined ? [i.source.unit] : [])),
    ...layout.classic.pipes.flatMap(mimicClassicPipeFlows).map((f) => f.source.unit),
    ...layout.pipes.flatMap((p) => [p.fromKey, p.toKey]),
  ]);
  return layout.nodes.filter((n) => n.kind === "unit" && !read.has(n.key)).map((n) => n.key);
}

/** Drops the units `unreadUnits` names. */
export function removeUnreadUnits(layout: EditorLayout): EditorLayout {
  const drop = new Set(unreadUnits(layout));
  return drop.size === 0 ? layout : { ...layout, nodes: layout.nodes.filter((n) => !drop.has(n.key)) };
}

/** Deletes the selected item or pipe. Its unit stays: another item, or a card, may read it. */
export function deleteClassic(layout: EditorLayout, { kind, key }: ClassicSelection): EditorLayout {
  return withDrawing(layout, (d) =>
    kind === "item"
      ? { ...d, items: d.items.filter((i) => i.key !== key) }
      : {
          ...d,
          items: d.items.map((i) => (i.type === "vessel" && i.airPipe === key ? { ...i, airPipe: undefined } : i)),
          pipes: d.pipes.filter((p) => p.key !== key),
        },
  );
}

/** A copy of an item, a little down and right, reading the same unit. */
export function duplicateClassicItem(layout: EditorLayout, key: string): { readonly layout: EditorLayout; readonly key: string | null } {
  const drawing = layout.classic;
  const item = drawing?.items.find((i) => i.key === key);
  if (drawing === undefined || item === undefined || drawing.items.length >= MIMIC_CLASSIC_BOUNDS.maxItems) {
    return { layout, key: null };
  }
  const copy = { ...item, key: freeKey(drawing, item.key.replace(/_\d+$/, "")), x: item.x + 12, y: item.y + 12 };
  return { layout: withDrawing(layout, (d) => ({ ...d, items: [...d.items, copy] })), key: copy.key };
}

/** Whether a pipe end stands on an item: within its box, give or take a pipe's width. */
function touches(box: Box, p: RoutePoint): boolean {
  const slack = 6;
  return p.x >= box.x - slack && p.x <= box.x + box.w + slack && p.y >= box.y - slack && p.y <= box.y + box.h + slack;
}

/** Moves an item by whole pixels, inside the canvas; the pipe ends that stand on equipment follow it. */
export function moveClassicItem(layout: EditorLayout, key: string, dx: number, dy: number): EditorLayout {
  return withDrawing(layout, (d) => {
    const item = d.items.find((i) => i.key === key);
    if (item === undefined) return d;
    const box = classicItemBox(item);
    const { canvas } = d;
    const cx = bounded(box.x + dx, { min: canvas.x, max: Math.max(canvas.x, canvas.x + canvas.w - box.w) }) - box.x;
    const cy = bounded(box.y + dy, { min: canvas.y, max: Math.max(canvas.y, canvas.y + canvas.h - box.h) }) - box.y;
    if (cx === 0 && cy === 0) return d;
    const moved = mapItem(d, key, (i) => ({ ...i, x: i.x + cx, y: i.y + cy }));
    if (item.type !== "equipment" && item.type !== "arrow") return moved;
    const follow = (pipe: MimicClassicPipe): MimicClassicPipe => {
      const last = pipe.points.length - 1;
      let points: readonly RoutePoint[] = pipe.points;
      const first = pipe.points[0];
      const end = pipe.points[last];
      if (end !== undefined && touches(box, end)) points = movePoint(points, last, { x: end.x + cx, y: end.y + cy });
      if (first !== undefined && touches(box, first)) points = movePoint(points, 0, { x: first.x + cx, y: first.y + cy });
      return withRoute(pipe, points);
    };
    return { ...moved, pipes: moved.pipes.map(follow) };
  });
}

/** Resizes an item from its top-left corner. */
export function resizeClassicItem(layout: EditorLayout, key: string, dw: number, dh: number): EditorLayout {
  const size = MIMIC_CLASSIC_BOUNDS.size;
  return withDrawing(layout, (d) =>
    mapItem(d, key, (i) => {
      const side = resizable(i);
      const w = "w" in i && side !== "none" ? { w: bounded(i.w + dw, { ...size, min: 8 }) } : {};
      const h = "h" in i && side === "both" ? { h: bounded(i.h + dh, { ...size, min: 8 }) } : {};
      return { ...i, ...w, ...h } as MimicClassicItem;
    }),
  );
}

/** A pipe with a new route; a route too short, too long or outside the bounds keeps the old one. */
function withRoute(pipe: MimicClassicPipe, points: readonly RoutePoint[]): MimicClassicPipe {
  const tidy = tidyRoute(points).map((p) => ({ x: bounded(p.x, MIMIC_CLASSIC_BOUNDS.coord), y: bounded(p.y, MIMIC_CLASSIC_BOUNDS.coord) }));
  return tidy.length < 2 || tidy.length > MIMIC_CLASSIC_BOUNDS.maxPipePoints ? pipe : { ...pipe, points: tidy };
}

/** Adds a pipe through `route`, with the medium of the last pipe drawn. */
export function addClassicPipe(layout: EditorLayout, route: readonly RoutePoint[]): { readonly layout: EditorLayout; readonly key: string | null } {
  const drawing = layout.classic;
  const points = tidyRoute(route);
  if (drawing === undefined || drawing.pipes.length >= MIMIC_CLASSIC_BOUNDS.maxPipes || points.length < 2) {
    return { layout, key: null };
  }
  const key = freeKey(drawing, "pipe");
  const pipe = withRoute({ key, medium: drawing.pipes.at(-1)?.medium ?? "process", points: [] }, points);
  if (pipe.points.length < 2) {
    return { layout, key: null };
  }
  return { layout: withDrawing(layout, (d) => ({ ...d, pipes: [...d.pipes, pipe] })), key };
}

/** Replaces a pipe's look, flow or route, if the contract takes the result. */
export function replaceClassicPipe(layout: EditorLayout, pipe: MimicClassicPipe): EditorLayout {
  return accepted(layout, withDrawing(layout, (d) => ({ ...d, pipes: d.pipes.map((p) => (p.key === pipe.key ? pipe : p)) })));
}

/** Reroutes a pipe: `route` takes its points and gives the new ones. */
export function rerouteClassicPipe(layout: EditorLayout, key: string, route: (points: readonly RoutePoint[]) => readonly RoutePoint[]): EditorLayout {
  return withDrawing(layout, (d) => ({ ...d, pipes: d.pipes.map((p) => (p.key === key ? withRoute(p, route(p.points)) : p)) }));
}

/** Renames a state rule everywhere it is used, or changes its points. */
export function replaceBinding(layout: EditorLayout, name: string, next: MimicClassicBinding): EditorLayout {
  return accepted(
    layout,
    withDrawing(layout, (d) => ({
      ...d,
      bindings: d.bindings.map((b) => (b.name === name ? next : b)),
      items: d.items.map((i) => (i.type === "equipment" && i.state === name ? { ...i, state: next.name } : i)),
      pipes: d.pipes.map((p) => mapFlows(p, (f) => (f.state === name ? { ...f, state: next.name } : f))),
    })),
  );
}

/** Adds a state rule for a drive or a valve. */
export function addBinding(layout: EditorLayout, kind: MimicClassicBinding["kind"]): EditorLayout {
  return withDrawing(layout, (d) => {
    if (d.bindings.length >= MIMIC_CLASSIC_BOUNDS.maxBindings) return d;
    const name = nextNodeKey(d.bindings.map((b) => ({ key: b.name })), kind);
    const unset = { point: UNSET_POINT };
    const binding: MimicClassicBinding = kind === "drive" ? { kind, name, run: unset } : { kind, name, open: unset, closed: unset };
    return { ...d, bindings: [...d.bindings, binding] };
  });
}

/** Removes a state rule; the items and pipes that used it lose their state and their flow. */
export function removeBinding(layout: EditorLayout, name: string): EditorLayout {
  return withDrawing(layout, (d) => ({
    ...d,
    bindings: d.bindings.filter((b) => b.name !== name),
    items: d.items.map((i) => (i.type === "equipment" && i.state === name ? { ...i, state: undefined } : i)),
    pipes: d.pipes.map((p) => (mimicClassicPipeFlows(p).some((f) => f.state === name) ? { ...p, flow: undefined, flowAll: undefined, flowAny: undefined } : p)),
  }));
}

/** What the drawing still needs, for the editor to say. None of these blocks a save. */
export function classicWarnings(layout: EditorLayout, catalog: ReadonlySet<string> | null): readonly { readonly key: string; readonly text: string }[] {
  if (layout.classic === undefined) return [];
  const read = mimicClassicPointKeys(layout.classic);
  const byKey = new Map(layout.nodes.map((n) => [n.key, n]));
  const waiting = [...read.keys()].filter((unit) => (byKey.get(unit)?.roleCode ?? null) === null);
  const points = [...new Set([...read.values()].flat())];
  const unset = points.includes(UNSET_POINT);
  const unknown = catalog === null ? [] : points.filter((p) => p !== UNSET_POINT && !catalog.has(p)).sort();
  const unread = unreadUnits(layout).length;
  const large = JSON.stringify(layout.classic).length > MAX_DRAWING_CHARS;
  return [
    ...(large ? [{ key: "too-large", text: "This drawing is close to the largest the server takes, so a save may be refused. Remove some items." }] : []),
    ...(waiting.length === 0
      ? []
      : [{ key: "no-role", text: `${waiting.length} unit(s) have no asset role yet, so they show no data: ${waiting.slice(0, 6).map((k) => byKey.get(k)?.label ?? k).join(", ")}${waiting.length > 6 ? " and more" : ""}.` }]),
    ...(unset ? [{ key: "unset-point", text: "A plate row or state rule has no point chosen yet." }] : []),
    ...(unknown.length === 0 ? [] : [{ key: "unknown-point", text: `Not in the active point catalog, so they show no data: ${unknown.join(", ")}.` }]),
    ...(unread === 0 ? [] : [{ key: "unread-unit", text: `${unread} unit(s) of this layout are not used by the drawing.` }]),
  ];
}
