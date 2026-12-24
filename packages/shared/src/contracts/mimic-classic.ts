import { z } from "zod";

import { CATALOG_CODE_MESSAGE, CATALOG_CODE_PATTERN } from "../constants";

/**
 * `F4.427` / ADR 0145 — the classic-SCADA
 * drawing a mimic layout may carry (`bms.mimic_layouts.classic`) in place of the unit cards.
 *
 * The drawing is a picture; the layout's units stay the source of data. An item names a layout
 * unit by `key`, and reads the live points of the asset that unit's role resolved. Which points
 * give a state is a named entry of `bindings`, never code. Coordinates are drawing pixels, in the
 * viewBox `canvas`. No item carries a colour value: a pipe names its medium, a vessel its fluid.
 *
 * Every object is `.strict()` here because the write surface's own `.strict()` does not descend.
 */
export const MIMIC_CLASSIC_BOUNDS = {
  coord: { min: -1200, max: 2400 },
  size: { min: 1, max: 2400 },
  maxItems: 240,
  maxPipes: 200,
  maxPipePoints: 24,
  /** Further flow sources in each of a pipe's two lists. */
  maxFlowSources: 8,
  maxBindings: 24,
  /** Points one unit may read, and one drawing in all: each is read again on every refresh. */
  maxUnitPoints: 40,
  maxPoints: 400,
  maxPlateRows: 8,
  /** The canvas sets the tile's height, so its sides have a floor and a largest ratio. */
  minCanvas: 100,
  maxCanvasRatio: 8,
  value: { min: -1e9, max: 1e9 },
} as const;

const KEY = /^[a-z][a-z0-9_]{0,31}$/;
const { coord, size } = MIMIC_CLASSIC_BOUNDS;
const at = z.number().int().min(coord.min).max(coord.max);
const extent = z.number().int().min(size.min).max(size.max);
const key = z.string().regex(KEY);
/** Printable words: Postgres refuses a NUL inside `jsonb`, which would be a 500. */
const words = (max: number) => z.string().trim().min(1).max(max).regex(/^\P{Cc}*$/u, "Control characters are not allowed");
const text = words(64);
const point = z.string().min(1).max(128).regex(CATALOG_CODE_PATTERN, CATALOG_CODE_MESSAGE);
const fraction = z.number().min(0).max(1);
/** A process value. Finite: `1e999` parses to Infinity and would be stored as `null`. */
const reading = z.number().finite().min(MIMIC_CLASSIC_BOUNDS.value.min).max(MIMIC_CLASSIC_BOUNDS.value.max);

/** One 0/1 point, and the value that means "yes" (absent is 1). */
export const mimicClassicSignalSchema = z
  .object({ point, on: z.union([z.literal(0), z.literal(1)]).optional() })
  .strict();

const modeSignals = {
  /** Local mode: the red crossed box. */
  local: mimicClassicSignalSchema.optional(),
  /** Manual remote mode: the hand. */
  manual: mimicClassicSignalSchema.optional(),
};

/** How a drive (pump, motor, blower, conveyor …) reads its state. A trip beats a run. */
export const mimicClassicDriveBindingSchema = z
  .object({
    kind: z.literal("drive"),
    name: key,
    run: mimicClassicSignalSchema,
    /** A second run signal, for a drive that runs both ways (a decanter going up). Either one runs it. */
    reverse: mimicClassicSignalSchema.optional(),
    trip: mimicClassicSignalSchema.optional(),
    ...modeSignals,
    /** `blue`: a stopped drive is drawn blue, not in the palette's stopped colour. */
    idleLook: z.enum(["state", "blue"]).optional(),
  })
  .strict();

/** How a gate or valve reads its position (two limits) and its motor. */
export const mimicClassicValveBindingSchema = z
  .object({
    kind: z.literal("valve"),
    name: key,
    open: mimicClassicSignalSchema,
    closed: mimicClassicSignalSchema,
    trip: mimicClassicSignalSchema.optional(),
    opening: mimicClassicSignalSchema.optional(),
    closing: mimicClassicSignalSchema.optional(),
    ...modeSignals,
  })
  .strict();

export const mimicClassicBindingSchema = z.discriminatedUnion("kind", [
  mimicClassicDriveBindingSchema,
  mimicClassicValveBindingSchema,
]);

/** Where an item reads: a layout unit's key and, on a fan-out unit, the member's place (0 first). */
export const mimicClassicSourceSchema = z
  .object({ unit: key, member: z.number().int().min(0).max(15).optional() })
  .strict();

/** The equipment artwork, drawn in code (`mimic-classic-equipment.tsx`). */
export const mimicClassicArtSchema = z.enum([
  "centrifugal_pump",
  "submersible_pump",
  "screw_pump",
  "centrifuge",
  "agitator",
  "motor",
  "blower",
  "motor_gate",
  "manual_gate",
  "motor_valve",
  "solenoid_valve",
  "manual_valve",
  "check_valve",
  "conveyor",
  "inclined_screen",
  "classifier",
  "decanter",
  "trolley",
  "chlorine_tonner",
  "caustic_tank",
  "silencer",
  "air_filter",
  "gauge",
]);

/**
 * The artwork that can show each kind of state. Every other artwork has no state look, so a `state`
 * on it is refused: a tripped valve drawn as plain artwork would hide the trip.
 */
const DRIVE_ART: ReadonlySet<string> = new Set([
  "centrifugal_pump",
  "submersible_pump",
  "screw_pump",
  "centrifuge",
  "agitator",
  "motor",
  "blower",
  "conveyor",
  "inclined_screen",
  "classifier",
  "decanter",
]);
const MOTOR_VALVE_ART: ReadonlySet<string> = new Set(["motor_gate", "motor_valve", "solenoid_valve"]);
const HAND_VALVE_ART: ReadonlySet<string> = new Set(["manual_gate", "manual_valve"]);

const labelAt = z.enum(["above", "below", "left", "right"]).optional();

export const mimicClassicEquipmentSchema = z
  .object({
    type: z.literal("equipment"),
    key,
    art: mimicClassicArtSchema,
    x: at,
    y: at,
    w: extent,
    h: extent,
    label: text.optional(),
    labelAt,
    /** Mirrored left to right. */
    flip: z.boolean().optional(),
    /** Clockwise turn about the box's centre — a valve on a vertical pipe. */
    turn: z.union([z.literal(90), z.literal(180), z.literal(270)]).optional(),
    source: mimicClassicSourceSchema.optional(),
    /** The `bindings` entry that gives the state. With no `source` it reads "no signal configured". */
    state: key.optional(),
  })
  .strict();

export const mimicClassicFluidSchema = z.enum(["water", "liquor", "sludge", "chlorine", "decant"]);

/** A vessel: walls, and a fluid at a fixed `fill` or at a live `level`. */
export const mimicClassicVesselSchema = z
  .object({
    type: z.literal("vessel"),
    key,
    shape: z.enum(["tank", "hopper", "channel"]),
    x: at,
    y: at,
    w: extent,
    h: extent,
    label: text.optional(),
    labelAt,
    hatched: z.boolean().optional(),
    fluid: mimicClassicFluidSchema.optional(),
    fill: fraction.optional(),
    source: mimicClassicSourceSchema.optional(),
    level: z.object({ point, empty: reading, full: reading }).strict().optional(),
    /** Full-height inner walls, as fractions of the width. */
    dividers: z.array(fraction).max(8).optional(),
    /** Part-height baffles, as fractions of the width. */
    baffles: z.array(fraction).max(16).optional(),
    diffusers: z.boolean().optional(),
    /** The key of the pipe that brings its air: bubbles rise from the diffusers while that pipe flows. */
    airPipe: key.optional(),
  })
  .strict();

/** A plate's limit lamp. Which are lit comes from the open alarms, never from a limit stored here. */
export const mimicClassicLampSchema = z.enum(["LL", "L", "H", "HH"]);

export const mimicClassicPlateRowSchema = z
  .object({
    point,
    label: words(12).optional(),
    unit: words(12).optional(),
    decimals: z.number().int().min(0).max(4).optional(),
    /** Words for a 0/1 point ("LOW", "HIGH") in place of the number. */
    words: z.object({ zero: text, one: text }).strict().optional(),
    /** A 0/1 point drawn as a lamp: the cell shows `label`, lit while the point is 1 (`alarm`: in the warning colour). */
    lamp: z.enum(["status", "alarm"]).optional(),
    /** The cell's phase colour on an electrical plate: red, yellow or blue. */
    phase: z.enum(["r", "y", "b"]).optional(),
  })
  .strict();

/** A value plate; with no `source` it reads "no signal configured". `lamps` draws those lamps; the open alarms on the first row's point light them. */
export const mimicClassicPlateSchema = z
  .object({
    type: z.literal("plate"),
    key,
    x: at,
    y: at,
    w: extent,
    tag: text.optional(),
    source: mimicClassicSourceSchema.optional(),
    /** The rows stand side by side as cells, each under its label, in place of one below another. */
    across: z.boolean().optional(),
    rows: z.array(mimicClassicPlateRowSchema).min(1).max(MIMIC_CLASSIC_BOUNDS.maxPlateRows),
    lamps: z.array(mimicClassicLampSchema).min(1).max(4).optional(),
  })
  .strict();

/**
 * A breaker on a vertical line, with ON / OFF / TRIP lamps beside it when `lamps` is set. Its state is
 * the platform's one breaker state (ADR 0088, `deriveBreakerState`): it names no point here.
 */
export const mimicClassicBreakerSchema = z
  .object({
    type: z.literal("breaker"),
    key,
    x: at,
    y: at,
    w: extent,
    h: extent,
    label: text.optional(),
    labelAt,
    source: mimicClassicSourceSchema.optional(),
    lamps: z.boolean().optional(),
  })
  .strict();

export const mimicClassicMediumSchema = z.enum([
  "process",
  "process_dark",
  "chlorine",
  "sludge",
  "decant",
  "black",
]);

export const mimicClassicArrowSchema = z
  .object({
    type: z.literal("arrow"),
    key,
    text,
    x: at,
    y: at,
    w: extent,
    h: extent,
    direction: z.enum(["left", "right", "up", "down"]),
  })
  .strict();

export const mimicClassicTextSchema = z
  .object({
    type: z.literal("text"),
    key,
    text,
    x: at,
    y: at,
    anchor: z.enum(["start", "middle", "end"]).optional(),
  })
  .strict();

/** A frame; `solid` makes it a dark title bar with its label in the middle. */
export const mimicClassicBoxSchema = z
  .object({ type: z.literal("box"), key, x: at, y: at, w: extent, h: extent, label: text.optional(), solid: z.boolean().optional() })
  .strict();

export const mimicClassicItemSchema = z.discriminatedUnion("type", [
  mimicClassicEquipmentSchema,
  mimicClassicVesselSchema,
  mimicClassicPlateSchema,
  mimicClassicBreakerSchema,
  mimicClassicArrowSchema,
  mimicClassicTextSchema,
  mimicClassicBoxSchema,
]);

/**
 * What says a pipe carries flow: a unit read through a `bindings` entry (a drive that runs, a valve
 * that is open), one named 0/1 point of a unit, or a unit's breaker (closed). A pipe with no `flow` keeps its fixed look.
 */
export const mimicClassicFlowSchema = z
  .object({ source: mimicClassicSourceSchema, state: key.optional(), signal: mimicClassicSignalSchema.optional(), breaker: z.literal(true).optional() })
  .strict();

const furtherFlows = z.array(mimicClassicFlowSchema).min(1).max(MIMIC_CLASSIC_BOUNDS.maxFlowSources).optional();

/** A routed pipe: horizontal and vertical runs through `points`, in flow direction. */
export const mimicClassicPipeSchema = z
  .object({
    key,
    medium: mimicClassicMediumSchema,
    points: z
      .array(z.object({ x: at, y: at }).strict())
      .min(2)
      .max(MIMIC_CLASSIC_BOUNDS.maxPipePoints),
    dashed: z.boolean().optional(),
    /** An arrowhead at the last point. */
    arrow: z.boolean().optional(),
    width: z.number().int().min(1).max(12).optional(),
    flow: mimicClassicFlowSchema.optional(),
    /** Further sources that must all carry flow as well: a second valve on the line. */
    flowAll: furtherFlows,
    /** At least one of these must carry flow as well: the pumps that share the line. */
    flowAny: furtherFlows,
  })
  .strict();

/** `customer`: running red, stopped green. `product`: the platform's green = running. */
export const mimicClassicPaletteSchema = z.enum(["customer", "product"]);

type MimicClassicBindingValue = z.infer<typeof mimicClassicBindingSchema>;

/** Whether an artwork can draw every state the binding can give; a hand valve has no motor. */
function canShow(art: string, binding: MimicClassicBindingValue): boolean {
  if (binding.kind === "drive") {
    return DRIVE_ART.has(art);
  }
  const motor = [binding.trip, binding.opening, binding.closing].some((signal) => signal !== undefined);
  return MOTOR_VALVE_ART.has(art) || (HAND_VALVE_ART.has(art) && !motor);
}

export const mimicClassicDrawingSchema = z
  .object({
    canvas: z
      .object({ x: at, y: at, w: extent.min(MIMIC_CLASSIC_BOUNDS.minCanvas), h: extent.min(MIMIC_CLASSIC_BOUNDS.minCanvas) })
      .strict(),
    palette: mimicClassicPaletteSchema,
    bindings: z.array(mimicClassicBindingSchema).max(MIMIC_CLASSIC_BOUNDS.maxBindings),
    items: z.array(mimicClassicItemSchema).max(MIMIC_CLASSIC_BOUNDS.maxItems),
    pipes: z.array(mimicClassicPipeSchema).max(MIMIC_CLASSIC_BOUNDS.maxPipes),
  })
  .strict()
  .superRefine((drawing, ctx) => {
    const refuse = (path: (string | number)[], message: string): void => {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
    };
    const { w, h } = drawing.canvas;
    if (Math.max(w / h, h / w) > MIMIC_CLASSIC_BOUNDS.maxCanvasRatio) {
      refuse(["canvas"], `One side is at most ${MIMIC_CLASSIC_BOUNDS.maxCanvasRatio} times the other`);
    }
    const bindings = new Map<string, MimicClassicBindingValue>();
    drawing.bindings.forEach((b, i) => {
      if (bindings.has(b.name)) refuse(["bindings", i, "name"], `Binding "${b.name}" is listed twice`);
      bindings.set(b.name, b);
    });
    const keys = new Set<string>();
    const claim = (k: string, path: (string | number)[]): void => {
      if (keys.has(k)) refuse(path, `Key "${k}" is used twice`);
      keys.add(k);
    };
    drawing.items.forEach((item, i) => {
      claim(item.key, ["items", i, "key"]);
      if (item.type === "equipment" && item.state !== undefined) {
        const binding = bindings.get(item.state);
        if (binding === undefined) refuse(["items", i, "state"], `No binding is named "${item.state}"`);
        else if (!canShow(item.art, binding)) refuse(["items", i, "state"], `"${item.art}" cannot show this binding`);
      }
      if (item.type === "vessel" && item.level !== undefined) {
        if (item.source === undefined) refuse(["items", i, "source"], "A live level needs a source");
        if (item.fluid === undefined) refuse(["items", i, "fluid"], "A live level needs a fluid to draw");
        if (item.level.full <= item.level.empty) refuse(["items", i, "level"], "full must be above empty");
      }
      if (item.type === "plate" && item.lamps !== undefined && new Set(item.lamps).size !== item.lamps.length) {
        refuse(["items", i, "lamps"], "A lamp is listed twice");
      }
    });
    const pipeKeys = new Set(drawing.pipes.map((p) => p.key));
    drawing.items.forEach((item, i) => {
      if (item.type === "vessel" && item.airPipe !== undefined && !pipeKeys.has(item.airPipe)) {
        refuse(["items", i, "airPipe"], `No pipe has the key "${item.airPipe}"`);
      }
    });
    const checkFlow = ({ state, signal, breaker }: z.infer<typeof mimicClassicFlowSchema>, path: (string | number)[]): void => {
      if ([state, signal, breaker].filter((v) => v !== undefined).length !== 1) refuse(path, "A flow names one of a state, a signal or a breaker");
      if (state !== undefined && !bindings.has(state)) refuse([...path, "state"], `No binding is named "${state}"`);
    };
    drawing.pipes.forEach((pipe, i) => {
      claim(pipe.key, ["pipes", i, "key"]);
      if (pipe.flow !== undefined) checkFlow(pipe.flow, ["pipes", i, "flow"]);
      for (const list of ["flowAll", "flowAny"] as const) pipe[list]?.forEach((flow, j) => checkFlow(flow, ["pipes", i, list, j]));
      pipe.points.forEach((p, j) => {
        const prev = pipe.points[j - 1];
        if (prev !== undefined && (prev.x === p.x) === (prev.y === p.y)) {
          refuse(["pipes", i, "points", j], "A pipe run is horizontal or vertical, and has a length");
        }
      });
    });
    let total = 0;
    for (const [unit, points] of mimicClassicPointKeys(drawing)) {
      total += points.length;
      if (points.length > MIMIC_CLASSIC_BOUNDS.maxUnitPoints) {
        refuse(["items"], `Unit "${unit}" reads more than ${MIMIC_CLASSIC_BOUNDS.maxUnitPoints} points`);
      }
    }
    if (total > MIMIC_CLASSIC_BOUNDS.maxPoints) refuse(["items"], `The drawing reads more than ${MIMIC_CLASSIC_BOUNDS.maxPoints} points`);
  })
  .describe(
    "ADR 0145. A classic-SCADA drawing in place of the unit cards. Item and " +
      "pipe keys are unique; an equipment item's `state` names an entry of `bindings` and needs " +
      "an artwork that can show it; a vessel's `level` needs a `source`, a `fluid` and " +
      "`full` above `empty`; the canvas is at most 8 to 1; every pipe run is " +
      "horizontal or vertical; one unit reads at most 40 points and the drawing 400; a pipe's `flow`, and each entry of its `flowAll` and `flowAny`, names one of a `state`, a `signal` or a `breaker`; a vessel's `airPipe` is a pipe of the drawing.",
  );

/** What `mimicClassicPointKeys` reads of a drawing; the drawing's own rules call it, so not inferred from them. */
type DrawingValue = {
  readonly bindings: readonly MimicClassicBindingValue[];
  readonly items: readonly z.infer<typeof mimicClassicItemSchema>[];
  readonly pipes: readonly z.infer<typeof mimicClassicPipeSchema>[];
};

/** Every flow source a pipe names: its own, those it needs all of, and those it needs one of. */
export function mimicClassicPipeFlows(pipe: z.infer<typeof mimicClassicPipeSchema>): readonly z.infer<typeof mimicClassicFlowSchema>[] {
  return [...(pipe.flow === undefined ? [] : [pipe.flow]), ...(pipe.flowAll ?? []), ...(pipe.flowAny ?? [])];
}

/** The point keys a binding reads. */
function bindingPoints(binding: MimicClassicBindingValue | undefined): string[] {
  if (binding === undefined) return [];
  const { trip, local, manual } = binding;
  const own = binding.kind === "drive" ? [binding.run, binding.reverse] : [binding.open, binding.closed, binding.opening, binding.closing];
  return [...own, trip, local, manual].flatMap((signal) => (signal === undefined ? [] : [signal.point]));
}

/**
 * The point keys a drawing reads, per layout unit, each once: what the resolver must answer for that
 * unit in place of its headline points.
 */
export function mimicClassicPointKeys(drawing: DrawingValue): ReadonlyMap<string, readonly string[]> {
  const bindings = new Map(drawing.bindings.map((b) => [b.name, b]));
  const read = new Map<string, Set<string>>();
  const add = (unit: string | undefined, points: readonly string[]): void => {
    if (unit === undefined) return;
    const set = read.get(unit) ?? new Set<string>();
    points.forEach((p) => set.add(p));
    read.set(unit, set);
  };
  for (const item of drawing.items) {
    if (item.type === "equipment") add(item.source?.unit, item.state === undefined ? [] : bindingPoints(bindings.get(item.state)));
    if (item.type === "vessel") add(item.source?.unit, item.level === undefined ? [] : [item.level.point]);
    if (item.type === "breaker") add(item.source?.unit, []);
    if (item.type === "plate") add(item.source?.unit, item.rows.map((row) => row.point));
  }
  for (const { state, signal, source } of drawing.pipes.flatMap(mimicClassicPipeFlows)) {
    add(source.unit, state !== undefined ? bindingPoints(bindings.get(state)) : signal === undefined ? [] : [signal.point]);
  }
  return new Map([...read].map(([unit, points]) => [unit, [...points]]));
}
