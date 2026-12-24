import { expect } from "vitest";

import type { MimicClassicBinding, MimicClassicLampCode, MimicOpenAlarm } from "@bms/shared";

import { classicAcknowledged, classicAlarmBlinks, classicBreakerMain, classicStateText, combineClassicFlow, isClassicTripped, deriveClassicFlow, deriveClassicState, plateLamps, type ClassicSample } from "./mimic-classic-state";

/**
 * `F4.427` / ADR 0145 — the classic drawing's state rules. A sample that is stale or missing is
 * never running, stopped, open or closed. Entry point: `mimic-classic-state.test.ts` (ADR 0014).
 */
const DRIVE: MimicClassicBinding = {
  kind: "drive",
  name: "pump",
  run: { point: "run" },
  trip: { point: "trip" },
  local: { point: "remote", on: 0 },
  manual: { point: "auto", on: 0 },
};
const VALVE: MimicClassicBinding = {
  kind: "valve",
  name: "gate",
  open: { point: "open" },
  closed: { point: "closed" },
  trip: { point: "trip" },
  opening: { point: "opening" },
  closing: { point: "closing" },
};
const NO_MOTION: MimicClassicBinding = { kind: "valve", name: "gate", open: { point: "open" }, closed: { point: "closed" } };

const live = (values: Record<string, number>) => (point: string): ClassicSample | null =>
  values[point] === undefined ? null : { value: values[point], stale: false };
const stale = (values: Record<string, number>) => (point: string): ClassicSample | null =>
  values[point] === undefined ? null : { value: values[point], stale: true };

const drive = (values: Record<string, number>) => deriveClassicState(DRIVE, live(values)).main;
const valve = (values: Record<string, number>) => {
  const { main, motor } = deriveClassicState(VALVE, live(values));
  return { main, motor };
};

export function aDriveRunsStopsAndTrips(): void {
  expect(drive({ run: 1, trip: 0 })).toBe("running");
  expect(drive({ run: 0, trip: 0 })).toBe("stopped");
  expect(drive({ run: 0, trip: 1 })).toBe("tripped");
}
export function aTripBeatsARun(): void {
  expect(drive({ run: 1, trip: 1 })).toBe("tripped");
}
export function aTripShowsEvenWithNoRunSample(): void {
  expect(drive({ trip: 1 })).toBe("tripped");
}
export function aMissingOrStaleRunIsNoData(): void {
  expect(drive({})).toBe("no-data");
  expect(drive({ trip: 0 })).toBe("no-data");
  for (const values of [{ run: 1, trip: 0 }, { run: 0, trip: 0 }, { run: 1, trip: 1 }]) {
    expect(deriveClassicState(DRIVE, stale(values)).main).toBe("no-data");
  }
}
export function aValueThatIsNotZeroOrOneIsNoData(): void {
  expect(drive({ run: 7, trip: 0 })).toBe("no-data");
  expect(drive({ run: Number.NaN, trip: 0 })).toBe("no-data");
}
export function anUnknownTripIsSaid(): void {
  const s = deriveClassicState(DRIVE, live({ run: 1 }));
  expect(s.main).toBe("running");
  expect(s.tripUnknown).toBe(true);
  expect(classicStateText(s)).toBe("running, trip signal unknown");
}
/** A stopped drive whose trip point is silent may be tripped, so it must not look stopped. */
export function aStopWithAnUnknownTripIsNoData(): void {
  expect(drive({ run: 0 })).toBe("no-data");
  const read = (point: string): ClassicSample | null => (point === "run" ? { value: 0, stale: false } : point === "trip" ? { value: 1, stale: true } : null);
  expect(deriveClassicState(DRIVE, read).main).toBe("no-data");
}
/** A bound motion signal with no sample is an unknown motor, in the circle and in words. */
export function anUnknownMotionSignalIsNoData(): void {
  expect(valve({ open: 0, closed: 0, trip: 0 })).toEqual({ main: "undefined", motor: "no-data" });
  expect(valve({ open: 1, closed: 0, trip: 0, opening: 0 })).toEqual({ main: "open", motor: "no-data" });
  expect(classicStateText(deriveClassicState(VALVE, live({ open: 1, closed: 0, trip: 0 })))).toContain("motor no data");
}
export function theOnValueIsConfiguration(): void {
  const inverted: MimicClassicBinding = { kind: "drive", name: "p", run: { point: "run", on: 0 } };
  expect(deriveClassicState(inverted, live({ run: 0 })).main).toBe("running");
  expect(deriveClassicState(inverted, live({ run: 1 })).main).toBe("stopped");
}
export function aValveReadsItsLimits(): void {
  expect(valve({ open: 1, closed: 0, trip: 0, opening: 0, closing: 0 })).toEqual({ main: "open", motor: "idle" });
  expect(valve({ open: 0, closed: 1, trip: 0, opening: 0, closing: 0 })).toEqual({ main: "closed", motor: "idle" });
}
export function bothOrNeitherLimitIsUndefined(): void {
  expect(valve({ open: 1, closed: 1, trip: 0, opening: 0, closing: 0 }).main).toBe("undefined");
  expect(valve({ open: 0, closed: 0, trip: 0, opening: 0, closing: 0 }).main).toBe("undefined");
}
export function oneUnknownLimitIsNoData(): void {
  expect(valve({ open: 1 }).main).toBe("no-data");
  expect(valve({ closed: 1 }).main).toBe("no-data");
  expect(deriveClassicState(VALVE, stale({ open: 1, closed: 0 })).main).toBe("no-data");
}
export function theMotorCircleReadsTripOpeningClosing(): void {
  const rest = { open: 0, closed: 0 };
  expect(valve({ ...rest, trip: 1, opening: 1, closing: 0 }).motor).toBe("tripped");
  expect(valve({ ...rest, trip: 0, opening: 1, closing: 0 }).motor).toBe("opening");
  expect(valve({ ...rest, trip: 0, opening: 0, closing: 1 }).motor).toBe("closing");
  expect(valve({ ...rest, trip: 0, opening: 1, closing: 1 }).motor).toBe("no-data");
  expect(valve({ ...rest, opening: 0, closing: 0 }).motor).toBe("no-data");
}
export function anUnboundMotorSignalIsIdle(): void {
  expect(deriveClassicState(NO_MOTION, live({ open: 1, closed: 0 })).motor).toBe("idle");
  // With no motor signal bound, an asset with no data must not show a healthy idle motor.
  expect(deriveClassicState(NO_MOTION, live({})).motor).toBe("no-data");
}
export function modeNeedsAFreshSample(): void {
  const mode = (values: Record<string, number>, read = live) => {
    const { local, manual } = deriveClassicState(DRIVE, read(values));
    return { local, manual };
  };
  expect(mode({ run: 1, remote: 0, auto: 0 })).toEqual({ local: true, manual: true });
  expect(mode({ run: 1, remote: 1, auto: 1 })).toEqual({ local: false, manual: false });
  expect(mode({ run: 1 })).toEqual({ local: false, manual: false });
  expect(mode({ run: 1, remote: 0 }, stale)).toEqual({ local: false, manual: false });
}
export function theStateIsSaidInWords(): void {
  expect(classicStateText(deriveClassicState(DRIVE, live({ run: 0, trip: 0, remote: 0, auto: 1 })))).toBe("stopped, local mode");
  expect(classicStateText(deriveClassicState(VALVE, live({ open: 0, closed: 1, trip: 1 })))).toBe("closed, motor tripped");
  expect(classicStateText(deriveClassicState(DRIVE, live({})))).toBe("no data");
}
/** A lamp is lit by an open alarm on its point, on the rule's side; a critical one takes the outer lamp. */
export function theLampsReadTheOpenAlarms(): void {
  const alarm = (operator: MimicOpenAlarm["operator"], tone: MimicOpenAlarm["tone"] = "warning", pointKey: string | null = "level"): MimicOpenAlarm => ({
    severity: tone, tone, label: tone, message: "m", raisedAt: "2026-12-23T09:00:00.000Z", pointKey, operator, acknowledged: false,
  });
  const all = ["LL", "L", "H", "HH"] as const;
  const lit = (alarms: MimicOpenAlarm[], lamps: readonly MimicClassicLampCode[] = all) => plateLamps(lamps, "level", alarms).filter((l) => l.lit).map((l) => l.code);
  expect(lit([])).toEqual([]);
  expect(lit([alarm("lt")])).toEqual(["L"]);
  expect(lit([alarm("lte", "critical")])).toEqual(["LL"]);
  expect(lit([alarm("gt"), alarm("gte", "critical")])).toEqual(["H", "HH"]);
  expect(lit([alarm("gt", "warning", "flow")]), "another point's alarm").toEqual([]);
  expect(lit([alarm("gt", "warning", null)]), "an alarm with no rule").toEqual([]);
  expect(lit([alarm("eq")]), "an equality rule has no side").toEqual([]);
  expect(lit([alarm("gt", "critical")], ["H"]), "one lamp on that side takes either severity").toEqual(["H"]);
  expect(plateLamps(["H", "LL"], "level", []).map((l) => l.code), "low to high").toEqual(["LL", "H"]);
}
/** A point the asset has not (`undefined`) is not a lost signal (`null`). */
export function aPointThatDoesNotExistIsNotConfigured(): void {
  const only = (values: Record<string, number | null>) => (point: string): ClassicSample | null | undefined => {
    const value = values[point];
    return value === undefined ? undefined : value === null ? null : { value, stale: false };
  };
  expect(deriveClassicState(DRIVE, only({})).main).toBe("not-configured");
  expect(deriveClassicState(VALVE, only({})).main).toBe("not-configured");
  expect(deriveClassicState(DRIVE, only({ run: null })).main).toBe("no-data");
  // No trip point on the asset: stopped reads stopped, and nothing is marked unknown.
  expect(deriveClassicState(DRIVE, only({ run: 0 }))).toMatchObject({ main: "stopped", tripUnknown: false });
  expect(deriveClassicState(DRIVE, only({ run: 0, trip: null })).main).toBe("no-data");
  expect(deriveClassicState(VALVE, only({ open: 1 })).main, "one limit of two proves nothing").toBe("no-data");
  expect(deriveClassicState(VALVE, only({ open: 1, closed: 0 }))).toMatchObject({ main: "open", motor: "idle" });
  expect(classicStateText(deriveClassicState(DRIVE, only({})))).toBe("no signal configured");
}
export function aDriveRunsEitherWay(): void {
  const both: MimicClassicBinding = { kind: "drive", name: "d", run: { point: "down" }, reverse: { point: "up" }, trip: { point: "trip" } };
  const main = (values: Record<string, number>) => deriveClassicState(both, live(values)).main;
  expect(main({ down: 0, up: 1, trip: 0 })).toBe("running");
  expect(main({ down: 0, up: 0, trip: 0 })).toBe("stopped");
  expect(main({ up: 1, trip: 0 }), "a known run is shown").toBe("running");
  expect(main({ down: 0, trip: 0 }), "an unknown way hides a stop").toBe("no-data");
  expect(main({ down: 1, up: 0, trip: 1 })).toBe("tripped");
  const unregistered = (point: string) => (point === "down" ? undefined : { value: 0, stale: false });
  expect(deriveClassicState(both, unregistered).main, "a way the asset has no point for").toBe("no-data");
}
export function aPipeFlowsOnlyWhenItIsKnownTo(): void {
  const source = { unit: "u" };
  const flow = (values: Record<string, number>) => deriveClassicFlow({ source, state: "pump" }, DRIVE, live(values));
  expect(flow({ run: 1, trip: 0 })).toBe("flowing");
  expect(flow({ run: 0, trip: 0 })).toBe("still");
  expect(flow({ run: 1, trip: 1 })).toBe("still");
  expect(flow({})).toBe("unknown");
  const gate = (values: Record<string, number>) => deriveClassicFlow({ source, state: "gate" }, NO_MOTION, live(values));
  expect(gate({ open: 1, closed: 0 })).toBe("flowing");
  expect(gate({ open: 0, closed: 1 })).toBe("still");
  expect(gate({ open: 0, closed: 0 }), "mid-way").toBe("unknown");
  const signal = (value: number, isStale = false) => deriveClassicFlow({ source, signal: { point: "f", on: 0 } }, undefined, () => ({ value, stale: isStale }));
  expect(signal(0)).toBe("flowing");
  expect(signal(1)).toBe("still");
  expect(signal(0, true)).toBe("unknown");
  const breaker = (state: Parameters<typeof classicBreakerMain>[0]) => deriveClassicFlow({ source, breaker: true }, undefined, () => null, state);
  expect([breaker("closed"), breaker("open"), breaker("tripped"), breaker("unknown"), breaker(null)]).toEqual(["flowing", "still", "still", "unknown", "unknown"]);
}

/** ADR 0145 Amendment 1: every gate open and at least one feeder running; one sure "no" beats a "not known". */
export function aSharedLineNeedsItsValveAndOnePump(): void {
  const of = (all: Parameters<typeof combineClassicFlow>[0], any: Parameters<typeof combineClassicFlow>[1]) => combineClassicFlow(all, any);
  expect(of([], []), "nothing bound keeps the fixed look").toBeNull();
  expect(of(["flowing"], []), "a gravity line follows its valve").toBe("flowing");
  expect(of(["flowing"], ["still", "flowing"])).toBe("flowing");
  expect(of(["flowing"], ["still", "still"]), "valve open, no pump").toBe("still");
  expect(of(["still"], ["flowing"]), "pump on, valve shut").toBe("still");
  expect(of(["flowing", "still"], ["flowing"]), "one valve of two shut").toBe("still");
  expect(of(["unknown"], ["flowing"])).toBe("unknown");
  expect(of(["flowing"], ["unknown", "still"]), "the silent pump may run").toBe("unknown");
  expect(of(["flowing"], ["unknown", "flowing"]), "one pump surely runs").toBe("flowing");
  expect(of(["still"], ["unknown"]), "a shut valve stops the line whatever the pump does").toBe("still");
  expect(of(["unknown"], ["still"]), "no pump runs, whatever the valve does").toBe("still");
  expect(of([], ["unknown"])).toBe("unknown");
}

/** A drive trips on its state, a valve on its motor; an item with no state never does. */
export function aTripIsADrivesOrAValveMotors(): void {
  const drive = (values: Record<string, number>) => isClassicTripped(deriveClassicState(DRIVE, live(values)));
  expect([drive({ run: 1, trip: 1 }), drive({ run: 1, trip: 0 }), drive({ run: 0, trip: 0 })]).toEqual([true, false, false]);
  expect(isClassicTripped(deriveClassicState(DRIVE, stale({ run: 1, trip: 1 }))), "a stale trip is not an active one").toBe(false);
  expect(isClassicTripped(deriveClassicState(VALVE, live({ open: 1, closed: 0, trip: 1, opening: 0, closing: 0 })))).toBe(true);
  expect(isClassicTripped(null)).toBe(false);
}

/** The mark blinks until every alarm it stands for is acknowledged, and the words name how far that is. */
export function oneUnacknowledgedAlarmIsEnough(): void {
  const alarm = (acknowledged: boolean): MimicOpenAlarm => ({ severity: "warning", tone: "warning", label: "W", message: "m", raisedAt: "2026-12-24T00:00:00.000Z", pointKey: null, operator: null, acknowledged });
  expect(classicAcknowledged([alarm(true), alarm(false)]), "the named one is, another is not").toBe("named");
  expect(classicAcknowledged([alarm(false), alarm(true)])).toBe("none");
  expect(classicAcknowledged([alarm(true)])).toBe("all");
  expect(classicAcknowledged([alarm(true)], 1), "one more is open than the answer holds").toBe("named");
  expect((["none", "named", "all", null] as const).map(classicAlarmBlinks)).toEqual([true, true, false, false]);
  expect(classicAcknowledged([]), "nothing to say").toBeNull();
}
