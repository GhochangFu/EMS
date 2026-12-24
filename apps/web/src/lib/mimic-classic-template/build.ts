import type {
  MimicClassicArt,
  MimicClassicBinding,
  MimicClassicDrawing,
  MimicClassicEquipment,
  MimicClassicFlow,
  MimicClassicItem,
  MimicClassicLampCode,
  MimicClassicMedium,
  MimicClassicPipe,
  MimicClassicPlate,
  MimicClassicVessel,
} from "@bms/shared";
import { mimicClassicPipeFlows } from "@bms/shared/contracts";

/**
 * `F4.427` / ADR 0145 — short builders for the sample template: one drawing per dashboard
 * tab. The template is a code fixture: no layout, organisation or seed uses it. A drawing names assets
 * by **role** only, so it reads whatever a tab's asset group holds.
 */
export type ClassicTemplateView = {
  readonly slug: string;
  readonly label: string;
  /** The layout's canvas in cells: the size of the tab's present mimic, so the tile keeps its shape. */
  readonly cells: { readonly w: number; readonly h: number };
  /** Each layout unit's key and the asset role it stands for. */
  readonly roles: Readonly<Record<string, string>>;
  readonly drawing: MimicClassicDrawing;
  /** Fixture values, `sample[unit][pointKey]`, for the specs. */
  readonly sample: Readonly<Record<string, Readonly<Record<string, number>>>>;
};

/** Drawing pixels per canvas cell: about one screen pixel each when a 12-column tile is 1200 px wide. */
const CELL = 6;

/** The layout unit of a role: "stp-pump-1" is `stp_pump_1`. */
export const unitOf = (role: string): string => role.replace(/-/g, "_");

/** A view from its parts: the canvas from the cells, and the units, roles and rules from what is read. */
export function view(
  of: Pick<ClassicTemplateView, "slug" | "label" | "cells"> & {
    readonly at?: { readonly x: number; readonly y: number };
    readonly items: MimicClassicItem[];
    readonly pipes: MimicClassicPipe[];
    /** By role code. */
    readonly sample: Readonly<Record<string, Readonly<Record<string, number>>>>;
  },
): ClassicTemplateView {
  const { slug, label: name, cells, at = { x: 0, y: 0 }, items, pipes, sample } = of;
  const flowsOf = pipes.flatMap(mimicClassicPipeFlows);
  const units = [
    ...items.flatMap((i) => ("source" in i && i.source !== undefined ? [i.source.unit] : [])),
    ...flowsOf.map((f) => f.source.unit),
  ];
  const used = new Set([...items.flatMap((i) => (i.type === "equipment" ? [i.state] : [])), ...flowsOf.map((f) => f.state)]);
  return {
    slug,
    label: name,
    cells,
    roles: Object.fromEntries([...new Set(units)].map((unit) => [unit, unit.replace(/_/g, "-")])),
    drawing: {
      canvas: { ...at, w: cells.w * CELL, h: cells.h * CELL },
      palette: "customer",
      bindings: TEMPLATE_BINDINGS.filter((b) => used.has(b.name)),
      items,
      pipes,
    },
    sample: Object.fromEntries(Object.entries(sample).map(([role, points]) => [unitOf(role), points])),
  };
}

/** The value points the plates read. The editor can change every one. */
export const POINT = {
  level: "level_m",
  flow: "flow_klh",
  pressure: "line_pressure_kgcm2",
  temperature: "water_temp_c",
  oxygen: "aeration_do_mgl",
  hertz: "vfd_output_freq_hz",
  inflow: "inlet_flow_klh",
  outflow: "decant_flow_klh",
  leak: "chlorine_leak_alarm",
  high: "level_high_alarm",
  chlorineLow: "chlorine_level_low",
  chlorinePressureLow: "chlorine_tonner_low_pressure",
} as const;
export const INLET_QUALITY = { cod: "influent_cod_mgl", tss: "influent_tss_mgl", bod: "influent_bod_mgl", ph: "influent_ph" } as const;
export const OUTLET_QUALITY = { cod: "effluent_cod_mgl", tss: "effluent_tss_mgl", bod: "effluent_bod_mgl", ph: "effluent_ph" } as const;

const LAMPS: MimicClassicLampCode[] = ["LL", "L", "H", "HH"];
export const LEVEL: PlateLook = { rows: [{ point: POINT.level, unit: "m", decimals: 2 }], lamps: LAMPS };
export const FLOW: PlateLook = { rows: [{ point: POINT.flow, unit: "m³/h", decimals: 1 }] };
export const PRESSURE: PlateLook = { rows: [{ point: POINT.pressure, unit: "kg/cm²", decimals: 2 }] };
/** The five-row analyser plate over the inlet's or the outlet's points. */
export const analyser = (of: Readonly<Record<"cod" | "tss" | "bod" | "ph", string>>): PlateLook => ({
  rows: [
    { label: "COD", point: of.cod, unit: "mg/l" },
    { label: "TSS", point: of.tss, unit: "mg/l" },
    { label: "BOD", point: of.bod, unit: "mg/l" },
    { label: "pH", point: of.ph, decimals: 1 },
    { label: "Temp", point: POINT.temperature, unit: "°C", decimals: 1 },
  ],
});
export const CHLORINE_SUPPLY: PlateLook = {
  rows: [
    { label: "LEVEL LOW", point: POINT.chlorineLow, lamp: "alarm" },
    { label: "PRESS LOW", point: POINT.chlorinePressureLow, lamp: "alarm" },
  ],
};
export const INLET_SAMPLE = { influent_cod_mgl: 412, influent_tss_mgl: 236, influent_bod_mgl: 188, influent_ph: 7.2, water_temp_c: 26.4 } as const;
export const OUTLET_SAMPLE = { effluent_cod_mgl: 38, effluent_tss_mgl: 8, effluent_bod_mgl: 7, effluent_ph: 7.4, water_temp_c: 26 } as const;

/** The point keys that give each state. Here 0 is local and 0 is manual (ADR 0145, owner's answer 2). */
const MODE = {
  local: { point: "remote_selected", on: 0 as const },
  manual: { point: "auto_manual_state", on: 0 as const },
};
export const TEMPLATE_BINDINGS: MimicClassicBinding[] = [
  { kind: "drive", name: "pump", run: { point: "pump_status" }, trip: { point: "pump_trip" }, ...MODE },
  { kind: "drive", name: "pump_blue", run: { point: "pump_status" }, trip: { point: "pump_trip" }, idleLook: "blue", ...MODE },
  { kind: "drive", name: "motor", run: { point: "drive_running" }, trip: { point: "drive_trip" }, ...MODE },
  { kind: "drive", name: "motor_blue", run: { point: "drive_running" }, trip: { point: "drive_trip" }, idleLook: "blue", ...MODE },
  { kind: "drive", name: "blower", run: { point: "blower_status" }, trip: { point: "blower_trip" }, ...MODE },
  {
    kind: "drive",
    name: "decanter",
    run: { point: "decanter_running_down" },
    reverse: { point: "decanter_running_up" },
    trip: { point: "decanter_trip" },
    ...MODE,
  },
  { kind: "valve", name: "valve", open: { point: "valve_open" }, closed: { point: "valve_closed" }, trip: { point: "valve_trip" }, ...MODE },
];

export const RUN_PUMP = { pump_status: 1, pump_trip: 0, remote_selected: 1, auto_manual_state: 1 } as const;
export const IDLE_PUMP = { ...RUN_PUMP, pump_status: 0 } as const;
/** A pump with no auto or manual signal: it can show local, and never the hand. */
export const RUN_PUMP_NO_MODE = { pump_status: 1, pump_trip: 0, remote_selected: 1 } as const;
export const IDLE_PUMP_NO_MODE = { ...RUN_PUMP_NO_MODE, pump_status: 0 } as const;
export const RUN_MOTOR = { drive_running: 1, drive_trip: 0, remote_selected: 1, auto_manual_state: 1 } as const;
export const IDLE_MOTOR = { ...RUN_MOTOR, drive_running: 0 } as const;
export const RUN_BLOWER = { blower_status: 1, blower_trip: 0, remote_selected: 1, auto_manual_state: 1 } as const;
export const IDLE_BLOWER = { ...RUN_BLOWER, blower_status: 0 } as const;
export const RUN_DECANTER = { decanter_running_down: 1, decanter_running_up: 0, decanter_trip: 0, remote_selected: 1, auto_manual_state: 1 } as const;
export const IDLE_DECANTER = { ...RUN_DECANTER, decanter_running_down: 0 } as const;
export const OPEN = { valve_open: 1, valve_closed: 0, valve_trip: 0, remote_selected: 1, auto_manual_state: 1 } as const;
export const CLOSED = { ...OPEN, valve_open: 0, valve_closed: 1 } as const;

/** An item key from its tag: "MG-1" is `mg_1`. */
export function keyOf(tag: string): string {
  return tag.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

type EquipmentOptions = Partial<Pick<MimicClassicEquipment, "labelAt" | "flip" | "turn" | "state">> & {
  readonly key?: string;
  readonly unlabelled?: boolean;
  readonly role?: string;
};

/** An artwork centred on `(cx, cy)`. A `state` with no `role` draws "no signal configured". */
export function equipment(
  art: MimicClassicArt,
  tag: string,
  cx: number,
  cy: number,
  w: number,
  h: number,
  { key = keyOf(tag), unlabelled = false, role, ...rest }: EquipmentOptions = {},
): MimicClassicItem {
  return {
    type: "equipment",
    key,
    art,
    x: Math.round(cx - w / 2),
    y: Math.round(cy - h / 2),
    w,
    h,
    ...(unlabelled ? {} : { label: tag }),
    ...(role === undefined ? {} : { source: { unit: unitOf(role) } }),
    ...rest,
  };
}

/** A motor gate whose plate stands on a horizontal pipe at `pipeY`. */
export const motorGate = (tag: string, role: string, cx: number, pipeY: number): MimicClassicItem =>
  equipment("motor_gate", tag, cx, pipeY - 11, 24, 56, { state: "valve", role });

/** A hand gate whose plate stands on a horizontal pipe at `pipeY`. */
export const handGate = (tag: string, cx: number, pipeY: number): MimicClassicItem =>
  equipment("manual_gate", tag, cx, pipeY - 11, 24, 56);

/** A motor (or solenoid) valve on a horizontal pipe at `pipeY`. */
export const motorValve = (
  tag: string,
  role: string | undefined,
  cx: number,
  pipeY: number,
  art: "motor_valve" | "solenoid_valve" = "motor_valve",
): MimicClassicItem => equipment(art, tag, cx, pipeY - 11, 36, 40, { state: "valve", role });

/** A motor valve on a vertical pipe at `pipeX`, its motor to the named side. */
export const uprightValve = (tag: string, role: string, pipeX: number, cy: number, motorSide: "left" | "right"): MimicClassicItem =>
  equipment("motor_valve", tag, pipeX + (motorSide === "left" ? -11 : 11), cy, 36, 40, {
    state: "valve",
    role,
    turn: motorSide === "left" ? 270 : 90,
    labelAt: motorSide,
  });

/** A vessel, by its top-left corner. */
export function vessel(
  key: string,
  shape: MimicClassicVessel["shape"],
  x: number,
  y: number,
  w: number,
  h: number,
  rest: Partial<MimicClassicVessel> = {},
): MimicClassicItem {
  return { type: "vessel", key, shape, x, y, w, h, ...rest };
}

type PlateLook = Pick<MimicClassicPlate, "rows" | "lamps" | "across">;

/** A value plate by its top-left corner. With no `role` it draws "no signal configured". */
export function plate(tag: string | null, role: string | undefined, x: number, y: number, w: number, look: PlateLook, key = `plate_${keyOf(tag ?? role ?? "")}`): MimicClassicItem {
  return { type: "plate", key, x, y, w, ...(role === undefined ? {} : { source: { unit: unitOf(role) } }), ...look, ...(tag === null ? {} : { tag }) };
}

/** A tank whose fluid stands at a role's live level. */
export const liveTank = (
  key: string,
  role: string,
  [x, y, w, h]: readonly [number, number, number, number],
  full: number,
  rest: Partial<MimicClassicVessel> = {},
  empty = 0,
): MimicClassicItem => vessel(key, "tank", x, y, w, h, { fluid: "water", source: { unit: unitOf(role) }, level: { point: POINT.level, empty, full }, ...rest });

/** A direction arrow, centred on `y`. */
export const arrow = (text: string, key: string, x: number, y: number, w: number, direction: "left" | "right"): MimicClassicItem => ({
  type: "arrow",
  key,
  text,
  x,
  y: y - 14,
  w,
  h: 28,
  direction,
});

/** Free text on its baseline. */
export const label = (key: string, text: string, x: number, y: number, anchor: "start" | "middle" | "end" = "start"): MimicClassicItem => ({
  type: "text",
  key,
  text,
  x,
  y,
  anchor,
});

const flowOf = (role: string, state: string): MimicClassicFlow => ({ source: { unit: unitOf(role) }, state });

/** A pipe that flows while a role's asset is running or open, as its `state` binding says. */
export const flows = (role: string, state: string): Pick<MimicClassicPipe, "flow"> => ({ flow: flowOf(role, state) });

/** A line that several drives share: it flows while at least one runs and every one of `valves` is open. */
export function fedBy(drives: readonly string[], state: string, valves: readonly string[] = []): Pick<MimicClassicPipe, "flow" | "flowAll" | "flowAny"> {
  const [first, ...more] = valves.map((role) => flowOf(role, "valve"));
  return {
    ...(first === undefined ? {} : { flow: first }),
    ...(more.length === 0 ? {} : { flowAll: more }),
    flowAny: drives.map((role) => flowOf(role, state)),
  };
}

/** A pipe through `points`, given as a flat `x, y, x, y …` list. */
export function pipe(
  key: string,
  medium: MimicClassicMedium,
  points: readonly number[],
  rest: Partial<Pick<MimicClassicPipe, "arrow" | "dashed" | "width" | "flow" | "flowAll" | "flowAny">> = {},
): MimicClassicPipe {
  const pairs = Array.from({ length: points.length / 2 }, (_, i) => ({ x: points[i * 2] ?? 0, y: points[i * 2 + 1] ?? 0 }));
  return { key, medium, points: pairs, ...rest };
}
