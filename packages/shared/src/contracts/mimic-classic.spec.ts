import { mimicClassicDrawingSchema, mimicClassicPointKeys } from "./mimic-classic";
import { putMimicLayoutBodySchema } from "./mimic-layout-writes";

/**
 * `F4.427` / ADR 0145 — the classic drawing contract. Assertions live here;
 * `mimic-classic.test.ts` is the Vitest entry point (ADR 0014).
 */
function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

const PUMP = { type: "equipment", key: "p1", art: "centrifugal_pump", x: 0, y: 0, w: 48, h: 40, source: { unit: "p1" }, state: "pump" };
const TANK = { type: "vessel", key: "t1", shape: "tank", fluid: "water", x: 60, y: 0, w: 80, h: 60, source: { unit: "t1" }, level: { point: "level", empty: 0, full: 4 } };
const PIPE = { key: "line", medium: "process", points: [{ x: 48, y: 20 }, { x: 60, y: 20 }] };
const DRAWING = {
  canvas: { x: 0, y: 0, w: 200, h: 100 },
  palette: "customer",
  bindings: [{ kind: "drive", name: "pump", run: { point: "pump_status" }, local: { point: "remote_selected", on: 0 } }],
  items: [PUMP, TANK],
  pipes: [PIPE],
};

const parses = (over: Record<string, unknown>): boolean => mimicClassicDrawingSchema.safeParse({ ...DRAWING, ...over }).success;
/** The refusal's paths, so a case cannot pass on an unrelated issue. */
const refusedAt = (over: Record<string, unknown>): string => {
  const result = mimicClassicDrawingSchema.safeParse({ ...DRAWING, ...over });
  return result.success ? "accepted" : result.error.issues.map((i) => i.path.join(".")).join(" ");
};
function refuses(over: Record<string, unknown>, path: string): void {
  const got = refusedAt(over);
  assert(got.split(" ").includes(path), `expected a refusal at ${path}, got: ${got}`);
}

export function aDrawingParses(): void {
  assert(parses({}), `the base drawing must parse, refused at ${refusedAt({})}`);
}

/** A layout body takes a drawing, `null` (clear it) or nothing (keep it), and refuses a unit it does not hold. */
export function theWriteSurfaceTakesADrawing(): void {
  const node = (key: string) => ({ key, kind: "unit", symbol: "unit", label: key, roleCode: "wtp", tone: null, x: 0, y: 0, w: 10, h: 10, z: 0 });
  const body = { name: "Plant", slug: "plant", canvasW: 80, canvasH: 40, symbolLibraries: ["core"], nodes: [node("p1"), node("t1")], pipes: [], version: 1 };
  const read = (over: Record<string, unknown>) => putMimicLayoutBodySchema.safeParse({ ...body, ...over });
  const plain = read({});
  assert(plain.success && !("classic" in plain.data), `a body with no drawing stays so: ${JSON.stringify(plain.error?.issues)}`);
  const cleared = read({ classic: null });
  assert(cleared.success && cleared.data.classic === null, "null must survive the parse: it clears the stored drawing");
  const kept = read({ classic: DRAWING });
  assert(kept.success && kept.data.classic?.items.length === 2, `a drawing must survive the parse: ${JSON.stringify(kept.error?.issues)}`);
  assert(!read({ classic: DRAWING, nodes: [node("p1")] }).success, "a drawing that reads a unit the layout has not must be refused");
}

/** No limit is stored: a plate names lamps, and the alarm rules own the numbers. */
export function aPlateStoresNoLimit(): void {
  const plate = { type: "plate", key: "pl", x: 0, y: 0, w: 60, source: { unit: "t1" }, rows: [{ point: "level" }] };
  assert(parses({ items: [{ ...plate, lamps: ["L", "HH"] }] }), "lamps must parse");
  refuses({ items: [{ ...plate, lamps: ["L", "L"] }] }, "items.0.lamps");
  refuses({ items: [{ ...plate, limits: { hh: 3 } }] }, "items.0");
}

/** A flow names exactly one of a rule, a point and a breaker. */
export function aFlowNamesOneThing(): void {
  const flow = (over: Record<string, unknown>) => ({ pipes: [{ ...PIPE, flow: { source: { unit: "p1" }, ...over } }] });
  assert(parses(flow({ state: "pump" })) && parses(flow({ signal: { point: "x" } })) && parses(flow({ breaker: true })), "each one alone must parse");
  refuses(flow({}), "pipes.0.flow");
  refuses(flow({ state: "pump", breaker: true }), "pipes.0.flow");
  refuses(flow({ state: "nope" }), "pipes.0.flow.state");
}

/** The resolver asks for these, so a point left out here is a value that never shows. */
export function everyPointTheDrawingReadsIsListedPerUnit(): void {
  const drawing = mimicClassicDrawingSchema.parse({
    ...DRAWING,
    bindings: [{ kind: "drive", name: "pump", run: { point: "run" }, reverse: { point: "back" }, trip: { point: "trip" }, local: { point: "loc" }, manual: { point: "man" } }],
    items: [PUMP, TANK, { type: "plate", key: "pl", x: 0, y: 0, w: 60, source: { unit: "t1" }, rows: ["a", "b", "c", "d", "e"].map((point) => ({ point })) }],
    pipes: [{ ...PIPE, flow: { source: { unit: "t1" }, signal: { point: "flowing" } } }],
  });
  const read = mimicClassicPointKeys(drawing);
  const of = (unit: string): string => [...(read.get(unit) ?? [])].sort().join(" ");
  assert(of("p1") === "back loc man run trip", `p1: ${of("p1")}`);
  assert(of("t1") === "a b c d e flowing level", `t1: ${of("t1")}`);
}

export function aStateNeedsABinding(): void {
  refuses({ items: [{ ...PUMP, state: "motor" }] }, "items.0.state");
  assert(parses({ items: [{ ...PUMP, source: undefined }] }), "a state with no source reads \"no signal configured\"");
}

export function aLiveLevelNeedsASourceAndARange(): void {
  refuses({ items: [{ ...TANK, source: undefined }] }, "items.0.source");
  refuses({ items: [{ ...TANK, level: { point: "level", empty: 4, full: 4 } }] }, "items.0.level");
  refuses({ items: [{ ...TANK, fluid: undefined }] }, "items.0.fluid");
}

/** JSON's `1e999` is Infinity, which would be stored as `null` and light a lamp. */
export function aProcessValueIsFinite(): void {
  refuses({ items: [{ ...TANK, level: { point: "level", empty: 0, full: JSON.parse("1e999") } }] }, "items.0.level.full");
}

/** A state is refused on artwork that would not show it. */
export function artworkMustBeAbleToShowItsState(): void {
  const valve = { kind: "valve", name: "gate", open: { point: "o" }, closed: { point: "c" } };
  const tripped = { ...valve, trip: { point: "t" } };
  const on = (art: string, binding: Record<string, unknown>) => ({
    bindings: [binding],
    items: [{ ...PUMP, art, state: String(binding.name) }],
  });
  for (const art of ["motor_gate", "manual_gate", "manual_valve"]) assert(parses(on(art, valve)), `${art} shows a position`);
  assert(parses(on("motor_valve", tripped)), "a motor valve shows a trip");
  refuses(on("manual_gate", tripped), "items.0.state");
  refuses(on("agitator", valve), "items.0.state");
  refuses(on("check_valve", valve), "items.0.state");
  refuses(on("gauge", DRAWING.bindings[0] ?? {}), "items.0.state");
  refuses(on("motor_valve", DRAWING.bindings[0] ?? {}), "items.0.state");
}

/** The canvas sets the tile's height, so a sliver is refused. */
export function theCanvasIsNotASliver(): void {
  refuses({ canvas: { x: 0, y: 0, w: 1, h: 2400 } }, "canvas.w");
  refuses({ canvas: { x: 0, y: 0, w: 100, h: 801 } }, "canvas");
  assert(parses({ canvas: { x: 0, y: 0, w: 100, h: 800 } }), "8 to 1 must parse");
}

export function keysAreUnique(): void {
  refuses({ items: [PUMP, { ...TANK, key: "p1" }] }, "items.1.key");
  refuses({ pipes: [{ ...PIPE, key: "p1" }] }, "pipes.0.key");
  refuses({ bindings: [...DRAWING.bindings, ...DRAWING.bindings] }, "bindings.1.name");
}

export function aPipeRunIsOrthogonalAndHasALength(): void {
  refuses({ pipes: [{ ...PIPE, points: [{ x: 0, y: 0 }, { x: 5, y: 5 }] }] }, "pipes.0.points.1");
  refuses({ pipes: [{ ...PIPE, points: [{ x: 5, y: 5 }, { x: 5, y: 5 }] }] }, "pipes.0.points.1");
}

/** No colour, style or markup can enter: the vocabulary is closed and every object is strict. */
export function noColourOrMarkupEnters(): void {
  refuses({ palette: "#ff0000" }, "palette");
  refuses({ pipes: [{ ...PIPE, medium: "red" }] }, "pipes.0.medium");
  refuses({ items: [{ ...PUMP, fill: "red" }] }, "items.0");
  refuses({ items: [{ ...PUMP, art: "<svg/>" }] }, "items.0.art");
  refuses({ bindings: [{ ...DRAWING.bindings[0], colour: "red" }] }, "bindings.0");
}

/** Every viewer's refresh reads each point again, so one unit and one drawing may name only so many. */
export function theDrawingBoundsItsPoints(): void {
  const plates = (count: number, unitOf: (i: number) => string) =>
    Array.from({ length: count }, (_, i) => ({
      type: "plate", key: `pl${i}`, x: 0, y: 0, w: 60, source: { unit: unitOf(i) },
      rows: Array.from({ length: 8 }, (_r, j) => ({ point: `k_${i}_${j}` })),
    }));
  assert(parses({ items: plates(5, () => "u"), pipes: [] }), "40 points of one unit must parse");
  refuses({ items: plates(6, () => "u"), pipes: [] }, "items");
  assert(parses({ items: plates(50, (i) => `u${i}`), pipes: [] }), "400 points in all must parse");
  refuses({ items: plates(51, (i) => `u${i}`), pipes: [] }, "items");
}

/** Postgres refuses a NUL inside `jsonb`; the contract refuses it first, as a 400. */
export function aLabelHoldsNoControlCharacter(): void {
  assert(parses({ items: [{ ...PUMP, label: "P-1 (m³/h)" }, TANK] }), "printable words must parse");
  refuses({ items: [{ ...PUMP, label: "P\u00001" }, TANK] }, "items.0.label");
}

/** Amendment 1: a pipe may need more sources, all of them or any of them; each follows the one-thing rule. */
export function aPipeTakesFurtherFlowSources(): void {
  const pump = { source: { unit: "p1" }, state: "pump" };
  const tank = { source: { unit: "t1" }, signal: { point: "open" } };
  const pipe = (over: Record<string, unknown>) => ({ pipes: [{ ...PIPE, ...over }] });
  assert(parses(pipe({ flow: tank, flowAll: [tank], flowAny: [pump, pump] })), "a gated, shared line must parse");
  assert(parses(pipe({ flowAny: [pump] })), "a shared line with no valve must parse");
  refuses(pipe({ flowAny: [] }), "pipes.0.flowAny");
  refuses(pipe({ flowAny: Array.from({ length: 9 }, () => pump) }), "pipes.0.flowAny");
  refuses(pipe({ flowAll: [tank, { source: { unit: "t1" } }] }), "pipes.0.flowAll.1");
  refuses(pipe({ flowAny: [{ ...pump, state: "nope" }] }), "pipes.0.flowAny.0.state");
  refuses(pipe({ flowAny: [{ ...pump, colour: "red" }] }), "pipes.0.flowAny.0");
  const read = mimicClassicPointKeys(mimicClassicDrawingSchema.parse({ ...DRAWING, items: [], ...pipe({ flowAll: [tank], flowAny: [pump] }) }));
  assert((read.get("t1") ?? []).join() === "open" && (read.get("p1") ?? []).includes("pump_status"), "the resolver must answer every source's points");
}

/** Amendment 1: a tank's bubbles follow a pipe of the same drawing. */
export function aTanksAirNamesAPipe(): void {
  const tank = { ...TANK, diffusers: true };
  assert(parses({ items: [{ ...tank, airPipe: "line" }] }), "a pipe of the drawing must parse");
  refuses({ items: [{ ...tank, airPipe: "gone" }] }, "items.0.airPipe");
}
