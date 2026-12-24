import type {
  BreakerState,
  MimicClassicFluid,
  MimicClassicMedium,
  MimicClassicPalette,
  MimicClassicPipe,
  MimicClassicPlateRow,
  MimicClassicSource,
  MimicNodeAlarmDto,
  MimicNodeDto,
  MimicOpenAlarm,
  PointKeyStateMapDto,
} from "@bms/shared";

import type { SiteLiveReadings } from "../hooks/use-site-live-readings";
import { formatPointValue } from "./generated-site-view";
import type { MimicAlarmTone } from "./mimic";
import { membersOf, switchStatesOf } from "./mimic-breaker";
import type { ClassicBreakerState, ClassicMotorState, ClassicRead, ClassicSample, ClassicState } from "./mimic-classic-state";
import { freshWindowMs, isStale } from "./schematic-telemetry";

/**
 * `F4.427` / ADR 0145 — the classic drawing's lookups: reading a source's live points,
 * and the closed tables from a state, medium or fluid to role classes. Every class is a whole
 * literal, so Tailwind emits it and the colour-roles gate reads it.
 */

/** A shape's fill and the ink of the letter on it. */
export type ClassicPaint = { readonly fill: string; readonly ink: string };

/** Both greys: `no-data` is told apart by its "?" and its dashed edge, `undefined` by its "U". */
const NO_DATA: ClassicPaint = { fill: "fill-scada-unknown", ink: "fill-scrim" };
const UNDEFINED: ClassicPaint = NO_DATA;
/** Hollow, with a dash for a letter: there is no signal to lose. */
const NOT_CONFIGURED: ClassicPaint = { fill: "fill-surface", ink: "fill-ink" };
const NEUTRAL: ClassicPaint = { fill: "fill-well-deep", ink: "fill-ink" };
const RUN: ClassicPaint = { fill: "fill-scada-run", ink: "fill-on-dark" };
const STOP: ClassicPaint = { fill: "fill-scada-stop", ink: "fill-on-dark" };
const TRIP: ClassicPaint = { fill: "fill-scada-trip", ink: "fill-scrim" };
const PRODUCT_ON: ClassicPaint = { fill: "fill-ok", ink: "fill-scrim" };
const PRODUCT_OFF: ClassicPaint = { fill: "fill-surface", ink: "fill-ink" };
const PRODUCT_TRIP: ClassicPaint = { fill: "fill-critical", ink: "fill-on-dark" };
const PRODUCT_MOVE: ClassicPaint = { fill: "fill-info", ink: "fill-scrim" };

/** A stopped drive with `idleLook: "blue"`. */
export const CLASSIC_IDLE_BLUE: ClassicPaint = { fill: "fill-scada-motor", ink: "fill-on-dark" };

/** Main state → paint. `customer` is the old screens' legend; `product` is green = running. */
export const CLASSIC_MAIN_PAINT: Readonly<
  Record<MimicClassicPalette, Readonly<Record<ClassicState["main"], ClassicPaint>>>
> = {
  customer: {
    running: RUN,
    stopped: STOP,
    tripped: TRIP,
    open: STOP,
    closed: RUN,
    undefined: UNDEFINED,
    "no-data": NO_DATA,
    "not-configured": NOT_CONFIGURED,
  },
  product: {
    running: PRODUCT_ON,
    stopped: PRODUCT_OFF,
    tripped: PRODUCT_TRIP,
    open: PRODUCT_ON,
    closed: PRODUCT_OFF,
    undefined: UNDEFINED,
    "no-data": NO_DATA,
    "not-configured": NOT_CONFIGURED,
  },
};

/** The motor circle on a gate or valve → paint. */
export const CLASSIC_MOTOR_PAINT: Readonly<
  Record<MimicClassicPalette, Readonly<Record<ClassicMotorState, ClassicPaint>>>
> = {
  customer: { idle: NEUTRAL, tripped: TRIP, opening: STOP, closing: RUN, "no-data": NO_DATA },
  product: { idle: NEUTRAL, tripped: PRODUCT_TRIP, opening: PRODUCT_MOVE, closing: PRODUCT_MOVE, "no-data": NO_DATA },
};

/** An item's body paint; equipment with no binding is neutral. */
export function classicMainPaint(state: ClassicState | null, palette: MimicClassicPalette): ClassicPaint {
  if (state === null) {
    return NEUTRAL;
  }
  return state.main === "stopped" && state.idleBlue ? CLASSIC_IDLE_BLUE : CLASSIC_MAIN_PAINT[palette][state.main];
}

export const CLASSIC_MEDIUM: Readonly<Record<MimicClassicMedium, { readonly stroke: string; readonly fill: string }>> = {
  process: { stroke: "stroke-scada-process", fill: "fill-scada-process" },
  process_dark: { stroke: "stroke-scada-process-deep", fill: "fill-scada-process-deep" },
  chlorine: { stroke: "stroke-scada-chlorine", fill: "fill-scada-chlorine" },
  sludge: { stroke: "stroke-scada-sludge", fill: "fill-scada-sludge" },
  decant: { stroke: "stroke-scada-decant", fill: "fill-scada-decant" },
  black: { stroke: "stroke-ink", fill: "fill-ink" },
};

export const CLASSIC_FLUID: Readonly<Record<MimicClassicFluid, string>> = {
  water: "fill-scada-water",
  liquor: "fill-scada-liquor",
  sludge: "fill-scada-sludge",
  chlorine: "fill-scada-chlorine",
  decant: "fill-scada-decant",
};

/** What a source reads: its asset's code, open alarms and points. `null` when nothing resolved. */
export type ClassicReader = {
  readonly assetCode: string | null;
  readonly topAlarm: MimicNodeAlarmDto | null;
  /** Every open alarm with its rule's point, most severe first. */
  readonly openAlarms: readonly MimicOpenAlarm[];
  /** How many more are open than the answer holds. */
  readonly hiddenAlarms: number;
  /** `undefined`: the asset has no such point, or the item reads no asset ("no signal configured"). */
  readonly sample: ClassicRead;
  /** The asset's breaker state (ADR 0088); `null` when it has no state point. */
  readonly breaker: BreakerState | null;
};

/**
 * The open alarms one plate stands for: those on a point it shows, then those on a point no plate of
 * the asset shows. One on another plate's point is that plate's to mark.
 */
export function classicPlateAlarms({ openAlarms }: ClassicReader, shown: ReadonlySet<string>, plated: ReadonlySet<string>): readonly MimicOpenAlarm[] {
  return [
    ...openAlarms.filter((a) => a.pointKey !== null && shown.has(a.pointKey)),
    ...openAlarms.filter((a) => a.pointKey === null || !plated.has(a.pointKey)),
  ];
}

/** The reader of an item with no source, or whose unit did not resolve. */
export const NO_CLASSIC_READER: ClassicReader = { assetCode: null, topAlarm: null, openAlarms: [], hiddenAlarms: 0, sample: () => undefined, breaker: null };

/**
 * The live reader of one source. A sample is stale when its asset is silent past its window, or
 * when the sample itself is: one live point does not make an old run signal current.
 */
export function classicReader(
  source: MimicClassicSource | undefined,
  nodes: ReadonlyMap<string, MimicNodeDto>,
  readings: SiteLiveReadings,
  stateMaps: readonly PointKeyStateMapDto[] = [],
): ClassicReader {
  const node = source === undefined ? undefined : nodes.get(source.unit);
  const place = source?.member ?? 0;
  const member = membersOf(node)[place];
  if (member === undefined) {
    return NO_CLASSIC_READER;
  }
  const { asset } = member;
  const window = freshWindowMs(asset.freshnessWindowSeconds);
  const silent = isStale(readings.assetLastSeenMs(asset), readings.nowMs, window);
  const bound = member.boundPoints === undefined ? null : new Set(member.boundPoints);
  return {
    assetCode: asset.code,
    topAlarm: member.topAlarm,
    openAlarms: member.openAlarms ?? [],
    hiddenAlarms: member.openAlarms === undefined ? 0 : Math.max(0, member.activeAlarms - member.openAlarms.length),
    sample: (pointKey) => {
      if (bound !== null && !bound.has(pointKey)) return undefined;
      const latest = readings.pointLatest(asset.id, { pointKey });
      return latest === null
        ? null
        : { value: latest.value, stale: silent || isStale(latest.atMs, readings.nowMs, window) };
    },
    breaker: member.statePoints.length === 0 ? null : (switchStatesOf(node, readings, stateMaps, readings.nowMs)[place]?.state ?? null),
  };
}

/** The old screens' text for a value that is not there. */
export const CLASSIC_MISSING = "##.##";

/** A cell whose point nobody configured: not a lost value. */
export const CLASSIC_NOT_CONFIGURED = "- - -";

/**
 * A plate cell's text: the value and its unit, a 0/1 word, `##.##` for a missing value or `- - -` for
 * a point that is not configured; a stale one ends in " ?".
 */
export function plateText(row: MimicClassicPlateRow, sample: ClassicSample | null | undefined): string {
  if (sample === undefined) {
    return CLASSIC_NOT_CONFIGURED;
  }
  if (sample === null || !Number.isFinite(sample.value)) {
    return CLASSIC_MISSING;
  }
  const { value, stale } = sample;
  if (row.words !== undefined && value !== 0 && value !== 1) {
    return CLASSIC_MISSING;
  }
  const shown =
    row.words !== undefined
      ? value === 1
        ? row.words.one
        : row.words.zero
      : `${row.decimals === undefined ? formatPointValue(value) : value.toFixed(row.decimals)}${row.unit === undefined ? "" : ` ${row.unit}`}`;
  return stale ? `${shown} ?` : shown;
}

/** A pipe's SVG path; with an arrowhead the line stops short, so the head's tip is the end. */
export function classicPipePath(pipe: MimicClassicPipe): { readonly d: string; readonly head: string | null } {
  const pts = pipe.points.map((p) => ({ x: p.x, y: p.y }));
  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  let head: string | null = null;
  if (pipe.arrow === true && last !== undefined && prev !== undefined) {
    const tip = { ...last };
    const dx = Math.sign(tip.x - prev.x);
    const dy = Math.sign(tip.y - prev.y);
    const half = (pipe.width ?? CLASSIC_PIPE_W) + 2;
    const len = half * 2;
    last.x -= dx * len * 0.8;
    last.y -= dy * len * 0.8;
    const bx = tip.x - dx * len;
    const by = tip.y - dy * len;
    head = `M${tip.x} ${tip.y} L${bx - dy * half} ${by + dx * half} L${bx + dy * half} ${by - dx * half} Z`;
  }
  return { d: pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" "), head };
}

/** A pipe's drawn width when it names none. */
export const CLASSIC_PIPE_W = 5;

/** An open alarm's outline and marker, by its severity's tone. */
export const CLASSIC_ALARM: Readonly<Record<MimicAlarmTone, { readonly stroke: string; readonly paint: ClassicPaint }>> = {
  critical: { stroke: "stroke-critical", paint: { fill: "fill-critical", ink: "fill-on-dark" } },
  warning: { stroke: "stroke-warning", paint: { fill: "fill-warning", ink: "fill-scrim" } },
  info: { stroke: "stroke-info", paint: { fill: "fill-info", ink: "fill-scrim" } },
  neutral: { stroke: "stroke-line-strong", paint: UNDEFINED },
};

/** Whether a label sits left, right, above or below its box, as an SVG text anchor. */
export function classicLabelPlace(
  box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  side: "above" | "below" | "left" | "right",
): { readonly x: number; readonly y: number; readonly textAnchor: "start" | "middle" | "end" } {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2 + 3;
  switch (side) {
    case "above":
      return { x: cx, y: box.y - 4, textAnchor: "middle" };
    case "below":
      return { x: cx, y: box.y + box.h + 11, textAnchor: "middle" };
    case "left":
      return { x: box.x - 4, y: cy, textAnchor: "end" };
    case "right":
      return { x: box.x + box.w + 4, y: cy, textAnchor: "start" };
  }
}

/** The label size, in drawing pixels. */
export const CLASSIC_LABEL_SIZE = 9.5;

/** A breaker's paint. On is the running colour of the palette and off the stopped one. */
export function classicBreakerPaint(state: ClassicBreakerState, palette: MimicClassicPalette): ClassicPaint {
  const main = CLASSIC_MAIN_PAINT[palette];
  return state === "on" ? main.running : state === "off" ? main.stopped : main[state];
}

/** A plate cell's phase colour: the electrical red, yellow and blue. */
export const CLASSIC_PHASE: Readonly<Record<NonNullable<MimicClassicPlateRow["phase"]>, ClassicPaint>> = { r: RUN, y: TRIP, b: CLASSIC_IDLE_BLUE };
