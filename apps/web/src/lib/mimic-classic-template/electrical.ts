import type { MimicClassicItem, MimicClassicPipe, MimicClassicPlateRow } from "@bms/shared";

import { pipe, plate, unitOf, view } from "./build";

/** A supply meter's points; only the power differs from panel to panel. */
const METER = { ry: "voltage_vry", yb: "voltage_vyb", br: "voltage_vbr", pf: "pf", kwh: "energy_total_kwh", kw: "kw", hz: "frequency_hz" } as const;
const OUTPUT = { ...METER, kw: "output_kw" } as const;
const GENERATOR = { ...METER, kw: "gen_kw" } as const;
type Points = Readonly<Record<keyof typeof METER, string>>;
const PHASES = { r: "voltage_vrn", y: "voltage_vyn", b: "voltage_vbn" } as const;

/** One supply: a title bar, an incoming triangle, the breaker and the meter's plates on one vertical line. */
type Line = { readonly title: string; readonly meter: string; readonly breaker: string; readonly points: Points; readonly from: string };

const SUPPLIES: readonly Line[] = [
  { title: "11 kV METERING", meter: "ht-panel", breaker: "ht-incomer-breaker", points: METER, from: "GRID" },
  { title: "TF-1 INCOMER 1", meter: "stp-transformer-1", breaker: "main-breaker", points: OUTPUT, from: "11 kV" },
  { title: "TF-2 INCOMER 2", meter: "stp-transformer-2", breaker: "mains-feeder-breaker", points: OUTPUT, from: "11 kV" },
  { title: "DG-1 INCOMER 3", meter: "stp-dg-1", breaker: "dg-breaker", points: GENERATOR, from: "DG" },
  { title: "SYNC PANEL", meter: "lt-panel", breaker: "lt-panel", points: OUTPUT, from: "LV BUS" },
];

const lamp = (label: string, point: string, look: "status" | "alarm" = "alarm"): MimicClassicPlateRow => ({ label, point, lamp: look });

/** A standby set or a load: it has no breaker of its own, so lamps say its state. */
type Unit = { readonly title: string; readonly role: string; readonly rows: readonly MimicClassicPlateRow[] };

const DG_2: Unit = { title: "DG-2 STANDBY", role: "stp-dg-2", rows: [lamp("RUNNING", "dg_status", "status"), lamp("TRIPPED", "dg_trip")] };

const LOADS: readonly Unit[] = [
  ...["MAIN UPS", "UPS 1", "UPS 2"].map((title, i) => ({
    title,
    role: `stp-ups-${i + 1}`,
    rows: [
      lamp("RUNNING", "ups_status", "status"),
      lamp("TRIPPED", "ups_trip"),
      lamp("LINE MODE", "on_line_mode", "status"),
      lamp("ON BATTERY", "on_battery"),
      lamp("MAINS FAIL", "mains_fail"),
      lamp("BATT LOW", "battery_low"),
    ],
  })),
  ...[1, 2, 3, 4].map((n) => ({
    title: `MOTOR ${n}`,
    role: `stp-motor-${n}`,
    rows: [
      { label: "Volts", point: "motor_voltage_v", unit: "V", decimals: 0 },
      { label: "Amps", point: "motor_current_a", unit: "A", decimals: 1 },
      { label: "Speed", point: "motor_speed_rpm", unit: "rpm", decimals: 0 },
      { label: "PF", point: "pf", decimals: 2 },
      { label: "Energy", point: "energy_total_kwh", unit: "kWh", decimals: 0 },
    ],
  })),
];

/** A unit's column: title bar, incoming triangle, one plate. */
const unitItems = ({ title, role, rows }: Unit, x: number, y: number, w: number): MimicClassicItem[] => [
  { type: "box", key: `${unitOf(role)}_title`, x, y, w, h: 22, label: title, solid: true },
  { type: "arrow", key: `${unitOf(role)}_in`, text: "LV BUS", x: x + 30, y: y + 32, w: 20, h: 16, direction: "down" },
  plate(null, role, x, y + 60, w, { rows: [...rows] }, `${unitOf(role)}_values`),
];

const volts = (point: string, name: string, phase: "r" | "y" | "b"): MimicClassicPlateRow => ({ point, label: name, phase, decimals: 0 });

/** A line at `x`, `w` wide, from `y` down. The single line stands 40 px in, behind the plates. */
function lineItems({ title, meter, breaker, points, from }: Line, x: number, y: number, w: number): MimicClassicItem[] {
  const key = unitOf(meter);
  return [
    { type: "box", key: `${key}_title`, x, y, w, h: 22, label: title, solid: true },
    { type: "arrow", key: `${key}_in`, text: from, x: x + 30, y: y + 32, w: 20, h: 16, direction: "down" },
    { type: "breaker", key: `${key}_breaker`, x: x + 24, y: y + 60, w: 92, h: 62, lamps: true, source: { unit: unitOf(breaker) } },
    plate("LINE V", meter, x, y + 138, w, { across: true, rows: [volts(points.ry, "RY", "r"), volts(points.yb, "YB", "y"), volts(points.br, "BR", "b")] }, `${key}_line`),
    plate(
      null,
      meter,
      x,
      y + 190,
      w,
      {
        rows: [
          { label: "PF", point: points.pf, decimals: 2 },
          { label: "Energy", point: points.kwh, unit: "kWh", decimals: 0 },
          { label: "Power", point: points.kw, unit: "kW", decimals: 1 },
          { label: "Freq", point: points.hz, unit: "Hz", decimals: 2 },
        ],
      },
      `${key}_power`,
    ),
    plate("PHASE V", meter, x, y + 266, w, { across: true, rows: [volts(PHASES.r, "R", "r"), volts(PHASES.y, "Y", "y"), volts(PHASES.b, "B", "b")] }, `${key}_phase`),
  ];
}

/** The line itself: down to its breaker, and past it while the breaker is closed. */
const linePipes = ({ meter, breaker }: Line, x: number, y: number, end: number): MimicClassicPipe[] => [
  pipe(`${unitOf(meter)}_supply`, "black", [x + 40, y + 48, x + 40, y + 60], { width: 2 }),
  pipe(`${unitOf(meter)}_load`, "black", [x + 40, y + 122, x + 40, end], { width: 2, flow: { source: { unit: unitOf(breaker) }, breaker: true } }),
];

const SUPPLY = { x: (i: number) => 9 + i * 194, y: 40, w: 186, end: 430 };
const LOAD = { x: (i: number) => 9 + i * 121, y: 560, w: 114 };
const CLOSED_BREAKER = { breaker_main: 1, breaker_off: 0, breaker_trip: 0 } as const;
const OPEN_BREAKER = { breaker_main: 0, breaker_off: 1, breaker_trip: 0 } as const;
const PHASE_VOLTS = { [PHASES.r]: 239, [PHASES.y]: 241, [PHASES.b]: 240 };
const meterOf = (p: Points, v: number, kw: number): Readonly<Record<string, number>> => ({
  [p.ry]: v,
  [p.yb]: v === 0 ? 0 : v + 2,
  [p.br]: v === 0 ? 0 : v + 1,
  [p.pf]: v === 0 ? 0 : 0.96,
  [p.kwh]: 184220,
  [p.kw]: kw,
  [p.hz]: v === 0 ? 0 : 49.98,
});

/** Tab 6 — the supplies as vertical single lines side by side, down to the LV bus; the standby set and the loads under it. */
export const ELECTRICAL = view({
  slug: "electrical",
  label: "Electrical",
  cells: { w: 164, h: 133 },
  items: [
    ...SUPPLIES.flatMap((line, i) => lineItems(line, SUPPLY.x(i), SUPPLY.y, SUPPLY.w)),
    ...[DG_2, ...LOADS].flatMap((unit, i) => unitItems(unit, LOAD.x(i), LOAD.y, LOAD.w)),
    { type: "text", key: "bus_name", text: "LV BUS", x: 60, y: 500, anchor: "start" },
  ],
  pipes: [
    pipe("bus", "black", [SUPPLY.x(1) + 40, SUPPLY.end, SUPPLY.x(4) + 40, SUPPLY.end], { width: 6 }),
    pipe("load_bus", "black", [LOAD.x(0) + 40, 510, LOAD.x(7) + 40, 510], { width: 6 }),
    pipe("bus_tie", "black", [SUPPLY.x(4) + 40, SUPPLY.end, SUPPLY.x(4) + 40, 510], { width: 6 }),
    ...SUPPLIES.flatMap((line, i) => linePipes(line, SUPPLY.x(i), SUPPLY.y, i === 0 ? 400 : SUPPLY.end)),
    ...[DG_2, ...LOADS].map((unit, i) => pipe(`${unitOf(unit.role)}_drop`, "black", [LOAD.x(i) + 40, 510, LOAD.x(i) + 40, LOAD.y], { width: 2 })),
  ],
  sample: {
    "ht-panel": { ...meterOf(METER, 11020, 142.6), [PHASES.r]: 6362, [PHASES.y]: 6364, [PHASES.b]: 6363 },
    "ht-incomer-breaker": CLOSED_BREAKER,
    "stp-transformer-1": { ...meterOf(OUTPUT, 415, 138.2), [PHASES.r]: 239, [PHASES.b]: 240 },
    "main-breaker": CLOSED_BREAKER,
    "stp-transformer-2": { ...meterOf(OUTPUT, 416, 0), ...PHASE_VOLTS },
    "mains-feeder-breaker": OPEN_BREAKER,
    "stp-dg-1": { voltage_vry: 0, voltage_vyb: 0, voltage_vbr: 0, energy_total_kwh: 5120, gen_kw: 0, frequency_hz: 0, [PHASES.r]: 0, [PHASES.y]: 0, [PHASES.b]: 0 },
    "dg-breaker": { ...OPEN_BREAKER, breaker_trip: 1 },
    "lt-panel": { ...meterOf(OUTPUT, 415, 137.9), ...PHASE_VOLTS, ...CLOSED_BREAKER },
    "stp-dg-2": { dg_status: 0, dg_trip: 0 },
    ...Object.fromEntries([2, 3].map((n) => [`stp-ups-${n}`, { ups_status: 1, ups_trip: 0, battery_low: 0, mains_fail: 0, on_battery: 0, on_line_mode: 1 }])),
    // The main UPS has no point for the last three rows: they show a dash.
    "stp-ups-1": { ups_status: 1, ups_trip: 0, battery_low: 0 },
    ...Object.fromEntries(
      [1, 2, 3, 4].map((n) => [
        `stp-motor-${n}`,
        { motor_voltage_v: 415, motor_current_a: n === 1 ? 24.6 : 0, motor_speed_rpm: n === 1 ? 1452 : 0, pf: n === 1 ? 0.86 : 0, energy_total_kwh: 8120 + n },
      ]),
    ),
  },
});
