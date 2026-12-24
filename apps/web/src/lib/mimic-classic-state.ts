import type { BreakerState, MimicClassicBinding, MimicClassicFlow, MimicClassicLampCode, MimicClassicSignal, MimicOpenAlarm } from "@bms/shared";

/**
 * `F4.427` / ADR 0145 — what a classic item's points say, as pure functions.
 *
 * One rule stands above the rest: a missing, stale or non-0/1 sample is unknown, and an unknown
 * run signal or limit answers `no-data`, never `stopped`, `running`, `open` or `closed`.
 *
 * A point the asset does not have at all is not a lost signal: `read` answers `undefined` for it, and
 * an item none of whose main points exist is `not-configured`. A trip point the asset does not have is
 * read as if the rule named none, or such a plant would never show "stopped".
 */

/** One point's newest sample, already judged for freshness. */
export type ClassicSample = { readonly value: number; readonly stale: boolean };

export type ClassicDriveState = "running" | "stopped" | "tripped" | "no-data" | "not-configured";
export type ClassicValveState = "open" | "closed" | "undefined" | "no-data" | "not-configured";
/** The motor circle on a gate or valve. */
export type ClassicMotorState = "idle" | "tripped" | "opening" | "closing" | "no-data";

export type ClassicState = {
  readonly main: ClassicDriveState | ClassicValveState;
  /** `null` for a drive, which has no separate motor circle. */
  readonly motor: ClassicMotorState | null;
  readonly local: boolean;
  readonly manual: boolean;
  /** A trip point is bound but has no fresh sample: a running drive shows a "?" mark. */
  readonly tripUnknown: boolean;
  /** A stopped drive is drawn blue (`idleLook: "blue"`). */
  readonly idleBlue: boolean;
};

/** A point's sample; `null` when it has none, `undefined` when the asset has no such point. */
export type ClassicRead = (pointKey: string) => ClassicSample | null | undefined;

/** The signal's yes or no; `null` when unbound, missing, stale or not 0/1. */
function readSignal(signal: MimicClassicSignal | undefined, read: ClassicRead): boolean | null {
  const sample = signal === undefined ? null : read(signal.point);
  if (signal === undefined || sample == null || sample.stale || (sample.value !== 0 && sample.value !== 1)) {
    return null;
  }
  return sample.value === (signal.on ?? 1);
}

/** Whether a rule names this signal and the asset has its point. */
const has = (signal: MimicClassicSignal | undefined, read: ClassicRead): signal is MimicClassicSignal =>
  signal !== undefined && read(signal.point) !== undefined;

function valveMotor(
  binding: Extract<MimicClassicBinding, { kind: "valve" }>,
  main: ClassicState["main"],
  read: ClassicRead,
): ClassicMotorState {
  const trip = readSignal(binding.trip, read);
  if (trip === true) {
    return "tripped";
  }
  const opening = readSignal(binding.opening, read);
  const closing = readSignal(binding.closing, read);
  const unknown =
    main === "no-data" ||
    main === "not-configured" ||
    (has(binding.trip, read) && trip === null) ||
    (has(binding.opening, read) && opening === null) ||
    (has(binding.closing, read) && closing === null) ||
    (opening === true && closing === true);
  if (unknown) {
    return "no-data";
  }
  return opening === true ? "opening" : closing === true ? "closing" : "idle";
}

/**
 * An item's state from its binding. A trip beats a run; both or neither limit is `undefined`. A drive
 * that is not running, with an unknown trip, may be tripped: that is `no-data`, never `stopped`.
 */
export function deriveClassicState(binding: MimicClassicBinding, read: ClassicRead): ClassicState {
  const trip = readSignal(binding.trip, read);
  const common = {
    local: readSignal(binding.local, read) === true,
    manual: readSignal(binding.manual, read) === true,
    tripUnknown: has(binding.trip, read) && trip === null,
  };
  if (binding.kind === "drive") {
    const configured = has(binding.run, read) || has(binding.reverse, read) || has(binding.trip, read);
    const ways = [binding.run, binding.reverse].flatMap((signal) => (signal === undefined ? [] : [readSignal(signal, read)]));
    // Either way round is running; one unknown way, or one the asset has no point for, hides a
    // "stopped", and never a known run.
    const run = ways.includes(true) ? true : ways.includes(null) ? null : false;
    const stopped = common.tripUnknown ? "no-data" : "stopped";
    const main = !configured ? "not-configured" : trip === true ? "tripped" : run === null ? "no-data" : run ? "running" : stopped;
    return { ...common, main, motor: null, idleBlue: binding.idleLook === "blue" };
  }
  const open = readSignal(binding.open, read);
  const closed = readSignal(binding.closed, read);
  const configured = has(binding.open, read) || has(binding.closed, read) || has(binding.trip, read);
  const main = !configured ? "not-configured" : open === null || closed === null ? "no-data" : open === closed ? "undefined" : open ? "open" : "closed";
  return { ...common, main, motor: valveMotor(binding, main, read), idleBlue: false };
}

/** The state in words, for the item's title and the drawing's accessible name. */
export function classicStateText(state: ClassicState): string {
  const words = [state.main === "no-data" ? "no data" : state.main === "not-configured" ? "no signal configured" : state.main];
  if (state.main === "not-configured") return words.join(", ");
  if (state.motor === "tripped" || state.motor === "opening" || state.motor === "closing") {
    words.push(`motor ${state.motor}`);
  }
  if (state.motor === "no-data" && state.main !== "no-data") words.push("motor no data");
  if (state.local) words.push("local mode");
  if (state.manual) words.push("manual remote mode");
  if (state.tripUnknown && state.main !== "no-data") words.push("trip signal unknown");
  return words.join(", ");
}

/** The letter in a drive's or valve's body: colour is never the only carrier. */
export const CLASSIC_STATE_LETTER: Readonly<Record<ClassicState["main"], string>> = {
  running: "R",
  stopped: "S",
  tripped: "T",
  open: "O",
  closed: "C",
  undefined: "U",
  "no-data": "?",
  "not-configured": "–",
};

/** The letter in a gate's or valve's motor circle. */
export const CLASSIC_MOTOR_LETTER: Readonly<Record<ClassicMotorState, string>> = {
  idle: "M",
  tripped: "T",
  opening: "O",
  closing: "C",
  "no-data": "?",
};

/** Whether a bound pipe carries flow. `unknown` is a missing or stale signal, or a valve mid-way. */
export type ClassicFlowState = "flowing" | "still" | "unknown";

/** A pipe's flow: its unit runs or is open, or its named point is on. Unknown is never "still". */
export function deriveClassicFlow(
  flow: MimicClassicFlow,
  binding: MimicClassicBinding | undefined,
  read: ClassicRead,
  breaker: BreakerState | null = null,
): ClassicFlowState {
  if (flow.breaker === true) {
    const main = classicBreakerMain(breaker);
    return main === "on" ? "flowing" : main === "off" || main === "tripped" ? "still" : "unknown";
  }
  if (flow.signal !== undefined) {
    const on = readSignal(flow.signal, read);
    return on === null ? "unknown" : on ? "flowing" : "still";
  }
  const main = binding === undefined ? "no-data" : deriveClassicState(binding, read).main;
  if (main === "no-data" || main === "undefined" || main === "not-configured") {
    return "unknown";
  }
  return main === "running" || main === "open" ? "flowing" : "still";
}

/**
 * A line's flow from all its sources (ADR 0145 Amendment 1): every one of `all` (its valves) and at
 * least one of `feeders` (the pumps that share it) must carry flow. `null`: nothing is bound.
 *
 * With known and unknown sources mixed, the answer is only what is sure: one closed valve, or no pump
 * running, is "still" whatever the others say; one running pump is enough beside a silent one; and
 * anything else that hangs on an unknown source is `unknown`.
 */
export function combineClassicFlow(all: readonly ClassicFlowState[], feeders: readonly ClassicFlowState[]): ClassicFlowState | null {
  const fed: readonly ClassicFlowState[] =
    feeders.length === 0 ? [] : feeders.includes("flowing") ? ["flowing"] : feeders.includes("unknown") ? ["unknown"] : ["still"];
  const parts = [...all, ...fed];
  if (parts.length === 0) return null;
  return parts.includes("still") ? "still" : parts.includes("unknown") ? "unknown" : "flowing";
}

/** Whether a trip is active now: a drive's own, or a gate's or valve's motor. */
export function isClassicTripped(state: ClassicState | null): boolean {
  return state !== null && (state.main === "tripped" || state.motor === "tripped");
}

/** How far an item's open alarms are acknowledged: every one, the named one but not surely the rest, or not the named one. */
export type ClassicAcknowledgement = "all" | "named" | "none";

/**
 * The acknowledgement of these open alarms, whose first is the one the item names; `null` when there
 * is none. `hidden` counts the open alarms the answer left out (it holds the first 20): nobody can say
 * those are acknowledged, so they never read "all".
 */
export function classicAcknowledged(alarms: readonly MimicOpenAlarm[], hidden = 0): ClassicAcknowledgement | null {
  const [named] = alarms;
  if (named === undefined) return null;
  if (!named.acknowledged) return "none";
  return hidden === 0 && alarms.every((a) => a.acknowledged) ? "all" : "named";
}

/** Whether the alarm mark blinks: until every open alarm it stands for is acknowledged. */
export const classicAlarmBlinks = (acknowledged: ClassicAcknowledgement | null): boolean => acknowledged === "none" || acknowledged === "named";

const ACKNOWLEDGED_TEXT: Readonly<Record<ClassicAcknowledgement, string>> = {
  all: " (acknowledged)",
  named: " (acknowledged; check the other alarms)",
  none: " (not acknowledged)",
};

/** The acknowledgement in words, after an alarm's message: a blink is never the only sign of it. */
export const classicAcknowledgedText = (acknowledged: ClassicAcknowledgement | null): string =>
  acknowledged === null ? "" : ACKNOWLEDGED_TEXT[acknowledged];

/** A breaker as the classic drawing shows it. */
export type ClassicBreakerState = "on" | "off" | "tripped" | "no-data" | "not-configured";

/** The platform's one breaker state (ADR 0088) in the drawing's words; `null` is an asset with no state point. */
export function classicBreakerMain(state: BreakerState | null): ClassicBreakerState {
  switch (state) {
    case null:
      return "not-configured";
    case "closed":
    case "flowing":
      return "on";
    case "open":
    case "shut":
      return "off";
    case "tripped":
      return "tripped";
    case "offline":
    case "unknown":
      return "no-data";
  }
}

/** A pipe's flow in words. */
export const CLASSIC_FLOW_TEXT: Readonly<Record<ClassicFlowState, string>> = {
  flowing: "flowing",
  still: "no flow",
  unknown: "flow unknown",
};

export type ClassicLamp = { readonly code: MimicClassicLampCode; readonly lit: boolean };

const LAMP_ORDER: readonly MimicClassicLampCode[] = ["LL", "L", "H", "HH"];

/** The lamp an open alarm lights: its rule's side, and HH / LL for a critical one. */
function lampOf({ operator, tone }: MimicOpenAlarm, shown: ReadonlySet<MimicClassicLampCode>): MimicClassicLampCode | null {
  const high = operator === "gt" || operator === "gte";
  if (!high && operator !== "lt" && operator !== "lte") {
    return null;
  }
  const [outer, inner]: readonly [MimicClassicLampCode, MimicClassicLampCode] = high ? ["HH", "H"] : ["LL", "L"];
  const [first, second] = tone === "critical" ? [outer, inner] : [inner, outer];
  // A plate with one lamp on that side lights it for either severity: an alarm is never dropped.
  return shown.has(first) ? first : shown.has(second) ? second : null;
}

/**
 * A plate's lamps, low to high, lit by the open alarms on its point. The alarm rules own every limit,
 * so a lamp is lit exactly while the platform holds that alarm open.
 */
export function plateLamps(
  lamps: readonly MimicClassicLampCode[],
  pointKey: string,
  openAlarms: readonly MimicOpenAlarm[],
): readonly ClassicLamp[] {
  const shown = new Set(lamps);
  const lit = new Set(openAlarms.flatMap((alarm) => (alarm.pointKey === pointKey ? [lampOf(alarm, shown)] : [])));
  return LAMP_ORDER.flatMap((code) => (shown.has(code) ? [{ code, lit: lit.has(code) }] : []));
}
