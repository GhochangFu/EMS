import type { MimicClassicDrawing } from "@bms/shared";

import { mimicClassicPipeFlows } from "@bms/shared/contracts";

import { CLASSIC_ALARM, CLASSIC_IDLE_BLUE, CLASSIC_MAIN_PAINT, CLASSIC_MEDIUM, CLASSIC_MOTOR_PAINT, classicBreakerPaint, type ClassicPaint } from "./mimic-classic";
import { CLASSIC_MOTOR_LETTER, CLASSIC_STATE_LETTER } from "./mimic-classic-state";

/** What stands beside an entry's words. `round` is a drive or a motor circle, `square` a gate or a breaker. */
export type ClassicLegendMark =
  | { readonly kind: "round" | "square"; readonly paint: ClassicPaint; readonly letter: string; readonly dashed?: boolean }
  | { readonly kind: "alarm"; readonly paint: ClassicPaint }
  /** `line` is the stroke of the drawing's own first live pipe: a black power line is not shown green. */
  | { readonly kind: "flowing" | "still"; readonly line: string }
  | { readonly kind: "local" | "manual" | "flow-unknown" };

/** One entry: its mark and its words. */
/** `blink` is what a moving drawing adds to them; a viewer with reduced motion sees no blink, so the page hides it. */
export type ClassicLegendEntry = { readonly text: string; readonly blink?: string; readonly mark: ClassicLegendMark };
/** The entries of one kind of thing. */
export type ClassicLegendGroup = { readonly title: string; readonly blink?: string; readonly entries: readonly ClassicLegendEntry[] };

/**
 * `F4.427` / ADR 0145 — a drawing's own legend: only what this drawing can show, in its
 * own palette and from the same paint and letter tables, so it cannot disagree with what it explains.
 * A state no rule reads (a plant with no "opening" point) is left out. With `motion` it says what a blink means.
 */
export function classicLegend(drawing: MimicClassicDrawing, motion = false): readonly ClassicLegendGroup[] {
  const { palette } = drawing;
  const blinks = (entry: ClassicLegendEntry): ClassicLegendEntry => (motion ? { ...entry, blink: "(blinks)" } : entry);
  const paint = CLASSIC_MAIN_PAINT[palette];
  const motor = CLASSIC_MOTOR_PAINT[palette];
  const used = new Set(drawing.items.flatMap((i) => (i.type === "equipment" && i.state !== undefined ? [i.state] : [])));
  const rules = drawing.bindings.filter((b) => used.has(b.name));
  const drives = rules.flatMap((b) => (b.kind === "drive" ? [b] : []));
  const valves = rules.flatMap((b) => (b.kind === "valve" ? [b] : []));
  const breakers = drawing.items.some((i) => i.type === "breaker");
  const live = drawing.pipes.find((p) => mimicClassicPipeFlows(p).length > 0);
  const line = CLASSIC_MEDIUM[live?.medium ?? "process"].stroke;
  const reads = drawing.items.some((i) => "source" in i && i.source !== undefined);
  const when = (shown: boolean, ...entries: ClassicLegendEntry[]): ClassicLegendEntry[] => (shown ? entries : []);
  const main = (kind: "round" | "square", state: keyof typeof paint, text: string): ClassicLegendEntry => ({
    text,
    mark: { kind, paint: paint[state], letter: CLASSIC_STATE_LETTER[state] },
  });
  const motorEntry = (state: "tripped" | "opening" | "closing", text: string): ClassicLegendEntry => ({
    text,
    mark: { kind: "round", paint: motor[state], letter: CLASSIC_MOTOR_LETTER[state] },
  });
  const breaker = (state: "on" | "off" | "tripped", letter: string, text: string): ClassicLegendEntry => ({
    text,
    mark: { kind: "square", paint: classicBreakerPaint(state, palette), letter },
  });

  const groups: ClassicLegendGroup[] = [
    {
      title: "Pumps, motors",
      entries: [
        ...when(drives.length > 0, main("round", "running", "Running")),
        ...when(drives.some((d) => d.idleLook !== "blue"), main("round", "stopped", "Stopped")),
        ...when(
          drives.some((d) => d.idleLook === "blue"),
          { text: "Stopped (blue units)", mark: { kind: "round", paint: CLASSIC_IDLE_BLUE, letter: CLASSIC_STATE_LETTER.stopped } },
        ),
        ...when(drives.some((d) => d.trip !== undefined), blinks(main("round", "tripped", "Tripped"))),
      ],
    },
    {
      title: "Gates, valves",
      entries: [
        ...when(valves.length > 0, main("square", "open", "Open"), main("square", "closed", "Closed"), main("square", "undefined", "Position not known")),
        ...when(valves.some((v) => v.trip !== undefined), blinks(motorEntry("tripped", "Motor tripped"))),
        ...when(valves.some((v) => v.opening !== undefined), motorEntry("opening", "Opening")),
        ...when(valves.some((v) => v.closing !== undefined), motorEntry("closing", "Closing")),
      ],
    },
    { title: "Breakers", entries: when(breakers, breaker("on", "I", "ON"), breaker("off", "O", "OFF"), blinks(breaker("tripped", "T", "Tripped"))) },
    {
      title: "Mode",
      entries: [
        ...when(rules.some((r) => r.local !== undefined), { text: "Local", mark: { kind: "local" } }),
        ...when(rules.some((r) => r.manual !== undefined), { text: "Manual remote", mark: { kind: "manual" } }),
      ],
    },
    {
      title: "Lines",
      entries: when(
        live !== undefined,
        { text: "Flowing", mark: { kind: "flowing", line } },
        { text: "Not flowing", mark: { kind: "still", line } },
        { text: "Flow not known", mark: { kind: "flow-unknown" } },
      ),
    },
    {
      title: "Alarm",
      ...(motion ? { blink: "(blinks until acknowledged)" } : {}),
      entries: when(
        reads,
        { text: "Critical", mark: { kind: "alarm", paint: CLASSIC_ALARM.critical.paint } },
        { text: "Warning", mark: { kind: "alarm", paint: CLASSIC_ALARM.warning.paint } },
      ),
    },
    {
      title: "Data",
      entries: when(
        reads,
        { text: "Signal lost", mark: { kind: "round", paint: paint["no-data"], letter: CLASSIC_STATE_LETTER["no-data"], dashed: true } },
        { text: "No signal set", mark: { kind: "round", paint: paint["not-configured"], letter: CLASSIC_STATE_LETTER["not-configured"], dashed: true } },
      ),
    },
  ];
  return groups.filter((g) => g.entries.length > 0);
}
