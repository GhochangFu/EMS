import { useMemo, useState } from "react";

import type { MimicClassicDrawing, MimicClassicPalette, MimicNodeAlarmDto, MimicOpenAlarm } from "@bms/shared";

import { ClassicDiagram } from "../components/widgets/mimic-classic-diagram";
import { CLASSIC_TEMPLATE, classicRoleItems } from "../lib/mimic-classic-template";
import { CLASSIC_FIXTURE_STATE_MAPS, classicFixture } from "../lib/mimic-classic-template/readings";
import { ClassicStateSheet } from "./classic-state-sheet";

type Points = Readonly<Record<string, number>>;

const DRIVES = ["As sample", "Running", "Stopped", "Tripped", "No data"] as const;
const VALVES = ["As sample", "Open", "Closed", "Undefined", "Tripped", "No data"] as const;
const MODES = ["As sample", "Local", "Manual remote"] as const;
const DATA = ["Live", "Signal lost (stale)", "Signal lost (no sample)", "No signal configured"] as const;
const BREAKERS = ["As sample", "On", "Off", "Tripped", "No data"] as const;
const FLOWS = ["As sample", "All flowing", "None flowing", "No data"] as const;
const ALARMS = ["None", "Warning", "Critical"] as const;

/** The dashboard tile each tab gives its mimic: 12 columns, this many rows (72 px and a 12 px gap). */
const TILE_ROWS: Readonly<Record<string, number>> = { overview: 8, inlet: 10, sbr: 10, sludge: 9, chlorination: 8, electrical: 13, analog: 6 };
const tileHeight = (slug: string): number => (TILE_ROWS[slug] ?? 8) * 84 - 12;

/** Labels a private build renames, by view; empty in the repository. */
declare const __CLASSIC_REVIEW_TAGS__: Readonly<Record<string, Readonly<Record<string, string>>>>;

function renamed(drawing: MimicClassicDrawing, slug: string): MimicClassicDrawing {
  const tags = typeof __CLASSIC_REVIEW_TAGS__ === "undefined" ? undefined : __CLASSIC_REVIEW_TAGS__[slug];
  if (tags === undefined) return drawing;
  const say = (text: string): string => tags[text] ?? text;
  return {
    ...drawing,
    items: drawing.items.map((item) =>
      item.type === "text" || item.type === "arrow"
        ? { ...item, text: say(item.text) }
        : item.type === "plate"
          ? { ...item, ...(item.tag === undefined ? {} : { tag: say(item.tag) }) }
          : { ...item, ...(item.label === undefined ? {} : { label: say(item.label) }) },
    ),
  };
}
const PALETTES: Readonly<Record<string, MimicClassicPalette>> = {
  "Old SCADA (running red)": "customer",
  "Product (running green)": "product",
};

const RUN_KEYS = ["pump_status", "drive_running", "blower_status"];
const DRIVE_TRIPS = ["pump_trip", "drive_trip", "blower_trip"];
const VALVE_KEYS = ["valve_open", "valve_closed", "valve_trip"];

const without = (points: Points, keys: readonly string[]): Points =>
  Object.fromEntries(Object.entries(points).filter(([k]) => !keys.includes(k)));
const set = (points: Points, keys: readonly string[], value: number): Points =>
  Object.fromEntries(Object.entries(points).map(([k, v]) => [k, keys.includes(k) ? value : v]));

function bendDrive(points: Points, choice: (typeof DRIVES)[number]): Points {
  switch (choice) {
    case "As sample":
      return points;
    case "Running":
      return set(set(points, RUN_KEYS, 1), DRIVE_TRIPS, 0);
    case "Stopped":
      return set(set(points, RUN_KEYS, 0), DRIVE_TRIPS, 0);
    case "Tripped":
      return set(set(points, RUN_KEYS, 0), DRIVE_TRIPS, 1);
    case "No data":
      return without(points, [...RUN_KEYS, ...DRIVE_TRIPS]);
  }
}

function bendValve(points: Points, choice: (typeof VALVES)[number]): Points {
  if (points.valve_open === undefined || choice === "As sample") {
    return points;
  }
  if (choice === "No data") {
    return without(points, VALVE_KEYS);
  }
  return {
    ...points,
    valve_open: choice === "Open" ? 1 : 0,
    valve_closed: choice === "Closed" || choice === "Tripped" ? 1 : 0,
    valve_trip: choice === "Tripped" ? 1 : 0,
  };
}

function bendMode(points: Points, choice: (typeof MODES)[number]): Points {
  return choice === "Local"
    ? set(points, ["remote_selected"], 0)
    : choice === "Manual remote"
      ? set(points, ["auto_manual_state"], 0)
      : points;
}

function bendBreaker(points: Points, choice: (typeof BREAKERS)[number]): Points {
  if (points.breaker_main === undefined || choice === "As sample") return points;
  if (choice === "No data") return without(points, ["breaker_main", "breaker_off", "breaker_trip"]);
  return { ...points, breaker_main: choice === "On" ? 1 : 0, breaker_off: choice === "On" ? 0 : 1, breaker_trip: choice === "Tripped" ? 1 : 0 };
}

/** Bends the points of the units that drive a pipe, so its flow turns on, off or unknown. */
function bendFlow(points: Points, choice: (typeof FLOWS)[number]): Points {
  if (choice === "As sample") return points;
  const known = choice !== "No data";
  const on = choice === "All flowing";
  const drives = bendDrive(points, known ? (on ? "Running" : "Stopped") : "No data");
  const turned = known ? set(drives, ["decanter_running_down"], on ? 1 : 0) : without(drives, ["decanter_running_down", "decanter_running_up"]);
  return bendBreaker(bendValve(turned, known ? (on ? "Open" : "Closed") : "No data"), known ? (on ? "On" : "Off") : "No data");
}

/** A value point an alarm is raised on, so its plate's lamp lights as it would from a rule. */
const alarmFor = (tone: "warning" | "critical", pointKey: string | undefined): MimicNodeAlarmDto & Pick<MimicOpenAlarm, "pointKey" | "operator"> => ({
  severity: tone,
  tone,
  label: tone === "critical" ? "Critical" : "Warning",
  message: tone === "critical" ? "Sample: value above the critical limit" : "Sample: value above the warning limit",
  raisedAt: "2026-12-23T09:58:00.000Z",
  pointKey: pointKey ?? null,
  operator: "gt",
});

function Choice<T extends string>({
  name,
  value,
  options,
  onChange,
}: {
  readonly name: string;
  readonly value: T;
  readonly options: readonly T[];
  readonly onChange: (next: T) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
      {name}
      <select
        className="surface-field px-2 py-1 text-sm text-ink"
        value={value}
        onChange={(e) => {
          const next = options.find((o) => o === e.target.value);
          if (next !== undefined) onChange(next);
        }}
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

/**
 * `F4.427` / ADR 0145 (proposed) — the owner's review page: the sample template's seven views through
 * the real scene, with a control for every state. Built to one HTML file by
 * `scripts/build-classic-review.mjs`; no route of the app reaches it.
 */
export function ClassicReview() {
  const [slug, setSlug] = useState(CLASSIC_TEMPLATE[0]?.slug ?? "");
  const [drives, setDrives] = useState<(typeof DRIVES)[number]>("As sample");
  const [valves, setValves] = useState<(typeof VALVES)[number]>("As sample");
  const [mode, setMode] = useState<(typeof MODES)[number]>("As sample");
  const [data, setData] = useState<(typeof DATA)[number]>("Live");
  const [breakers, setBreakers] = useState<(typeof BREAKERS)[number]>("As sample");
  const [flows, setFlows] = useState<(typeof FLOWS)[number]>("As sample");
  const [alarm, setAlarm] = useState<(typeof ALARMS)[number]>("None");
  const [paletteName, setPaletteName] = useState(Object.keys(PALETTES)[0] ?? "");
  const [theme, setTheme] = useState<"Light" | "Dark">("Light");
  const palette = PALETTES[paletteName] ?? "customer";
  const view = CLASSIC_TEMPLATE.find((v) => v.slug === slug);

  const fixture = useMemo(() => {
    if (view === undefined) {
      return null;
    }
    const tone = alarm === "Critical" ? "critical" : "warning";
    // One value plate with lamps and one piece of equipment, so both marks can be seen at once.
    const plates = view.drawing.items.flatMap((i) => (i.type === "plate" && i.lamps !== undefined && i.source !== undefined ? [[i.source.unit, i.rows[0]?.point] as const] : []));
    const machines = view.drawing.items.flatMap((i) => ((i.type === "equipment" || i.type === "breaker") && i.source !== undefined ? [[i.source.unit, undefined] as const] : []));
    const marked = alarm === "None" ? [] : [...machines.slice(0, 1), ...plates.slice(0, 1)];
    return classicFixture(view, {
      stale: data === "Signal lost (stale)",
      override: (_unit, points) =>
        data === "Signal lost (no sample)" ? null : bendMode(bendBreaker(bendValve(bendDrive(bendFlow(points, flows), drives), valves), breakers), mode),
      alarms: Object.fromEntries(marked.map(([unit, point]) => [unit, alarmFor(tone, point)])),
    });
  }, [view, drives, valves, mode, data, alarm, breakers, flows]);
  const nodes = fixture === null ? [] : data === "No signal configured" ? fixture.nodes.map((n) => ({ ...n, boundPoints: [], statePoints: [] })) : fixture.nodes;

  return (
    <main className="min-h-screen bg-canvas p-4 text-ink">
      <h1 className="text-lg font-bold">Classic SCADA drawing style: review</h1>
      <p className="mb-3 text-sm text-ink-muted">Prototype with made-up sample values. Nothing here is live. Each tab is drawn at the size of its dashboard tile (1200 px wide).</p>
      <div role="group" aria-label="View" className="mb-3 flex flex-wrap gap-2">
        {CLASSIC_TEMPLATE.map((v) => (
          <button
            key={v.slug}
            type="button"
            aria-pressed={v.slug === slug}
            onClick={() => setSlug(v.slug)}
            className={`px-3 py-1 text-sm font-semibold ${v.slug === slug ? "surface-button-primary bg-accent text-on-accent" : "surface-field text-ink"}`}
          >
            {v.label}
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-3">
        <Choice name="Pumps, motors, blowers" value={drives} options={DRIVES} onChange={setDrives} />
        <Choice name="Gates, valves" value={valves} options={VALVES} onChange={setValves} />
        <Choice name="Breakers" value={breakers} options={BREAKERS} onChange={setBreakers} />
        <Choice name="Pipe flow" value={flows} options={FLOWS} onChange={setFlows} />
        <Choice name="Mode" value={mode} options={MODES} onChange={setMode} />
        <Choice name="Data" value={data} options={DATA} onChange={setData} />
        <Choice name="Open alarm" value={alarm} options={ALARMS} onChange={setAlarm} />
        <Choice name="Colours" value={paletteName} options={Object.keys(PALETTES)} onChange={setPaletteName} />
        <Choice
          name="Theme"
          value={theme}
          options={["Light", "Dark"]}
          onChange={(next) => {
            setTheme(next);
            document.documentElement.dataset.theme = next.toLowerCase();
          }}
        />
      </div>
      {view === undefined || fixture === null ? null : (
        <section
          aria-label={view.label}
          data-testid="review-view"
          className="mb-3 w-full max-w-[1200px] overflow-hidden rounded border border-line-strong"
          style={{ height: tileHeight(view.slug) }}
        >
          <ClassicDiagram
            title={view.label}
            drawing={{ ...renamed(view.drawing, view.slug), palette }}
            nodes={nodes}
            readings={fixture.readings}
            stateMaps={CLASSIC_FIXTURE_STATE_MAPS}
          />
        </section>
      )}
      <section aria-label="Every state" data-testid="review-states" className="surface-raised-sm p-2">
        <h2 className="mb-1 text-sm font-bold">Every state, enlarged</h2>
        <ClassicStateSheet palette={palette} />
      </section>
      {view === undefined ? null : (
        <section aria-label="Role table" className="mt-3 surface-raised-sm p-3">
          <h2 className="mb-2 text-sm font-bold">Where each asset role of this tab is drawn</h2>
          <table className="text-xs">
            <thead>
              <tr>
                <th className="pr-6 text-left">Asset role</th>
                <th className="text-left">Drawn as</th>
              </tr>
            </thead>
            <tbody>
              {[...classicRoleItems({ ...view, drawing: renamed(view.drawing, view.slug) })].map(([role, items]) => (
                <tr key={role} className="border-t border-line">
                  <td className="pr-6">{role}</td>
                  <td>{items.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}
