import type { MimicClassicPlateRow } from "@bms/shared";

import {
  arrow,
  CLOSED,
  equipment,
  fedBy,
  FLOW,
  flows,
  IDLE_BLOWER,
  IDLE_DECANTER,
  IDLE_PUMP,
  label,
  motorValve,
  OPEN,
  pipe,
  plate,
  POINT,
  RUN_BLOWER,
  RUN_DECANTER,
  RUN_PUMP,
  vessel,
  view,
} from "./build";

/** Each basin and the roles round it: inlet, selector air and process air valves, return and waste pumps. */
const BASINS = [
  { n: 1, y: 236, basin: "stp-basin-1", inlet: "stp-gate-1", selector: "stp-gate-2", air: "stp-gate-3", ret: "stp-pump-1", waste: "stp-pump-2", dec: "stp-decanter-1" },
  { n: 2, y: 600, basin: "stp-basin-2", inlet: "stp-gate-4", selector: "stp-gate-5", air: "stp-gate-6", ret: "stp-pump-3", waste: "stp-pump-4", dec: "stp-decanter-2" },
] as const;

const BLOWERS = [
  { n: 1, role: "stp-blower-1", y: 222 },
  { n: 2, role: "stp-blower-2", y: 302 },
  { n: 3, role: "stp-blower-3", y: 382 },
] as const;

const PHASES: MimicClassicPlateRow[] = [
  { label: "FILL", point: "sbr_fill_active", lamp: "status" },
  { label: "AERATE", point: "sbr_aerate_active", lamp: "status" },
  { label: "SETTLE", point: "sbr_settle_active", lamp: "status" },
  { label: "DECANT", point: "sbr_decant_active", lamp: "status" },
];
/** The running phase of a cycle, as the four 0/1 points the controller gives. */
const inPhase = (label: string): Record<string, number> => Object.fromEntries(PHASES.map((p) => [p.point, p.label === label ? 1 : 0]));
const HZ = { point: POINT.hertz, decimals: 1 };

/** Tab 3 — two identical sequencing batch reactors and their three blowers. */
export const SBR = view({
  slug: "sbr",
  label: "SBR basins",
  cells: { w: 176, h: 111 },
  at: { x: 270, y: 112 },
  items: [
    arrow("EFFLUENT", "effluent", 288, 290, 86, "right"),
    ...BASINS.flatMap(({ n, y, basin, inlet, selector, air, ret, waste, dec }) => [
      vessel(`basin_${n}`, "tank", 550, y, 380, 102, {
        fluid: "liquor",
        source: { unit: `stp_basin_${n}` },
        level: { point: POINT.level, empty: 0, full: 6 },
        baffles: [0.14, 0.24],
        diffusers: true,
        airPipe: `air_${n}`,
      }),
      label(`basin_${n}_name`, `SBR BASIN ${n}`, 552, y + 118),
      plate(`CYCLE ${n}`, basin, 810, y - 104, 174, { across: true, rows: PHASES }, `phase_${n}`),
      plate(`INFLOW ${n}`, basin, 440, y - 62, 84, { rows: [{ point: POINT.inflow, unit: "m³/h", decimals: 1 }] }),
      motorValve(`IV-${n}`, inlet, 493, y + 54),
      plate(`LEVEL ${n}`, basin, 556, y - 96, 78, { rows: [{ point: POINT.level, unit: "m", decimals: 2 }] }),
      plate(`DO ${n}`, basin, 642, y - 96, 78, { rows: [{ point: POINT.oxygen, unit: "mg/l", decimals: 2 }] }),
      plate(`TEMP ${n}`, basin, 728, y - 96, 78, { rows: [{ point: POINT.temperature, unit: "°C", decimals: 1 }] }),
      motorValve(`AV-${n}`, selector, 846, y - 24),
      motorValve(`SV-${n}`, undefined, 898, y - 24, "solenoid_valve"),
      motorValve(`PV-${n}`, air, 950, y - 24),
      plate(`OUTFLOW ${n}`, basin, 1056, y - 104, 84, { rows: [{ point: POINT.outflow, unit: "m³/h", decimals: 1 }] }),
      equipment("submersible_pump", `RP-${n}`, 656, y + 60, 23, 46, { state: "pump", role: ret, labelAt: "right" }),
      equipment("submersible_pump", `WP-${n}`, 716, y + 60, 23, 46, { state: "pump", role: waste, labelAt: "right" }),
      plate(
        null,
        dec,
        786,
        y + 4,
        62,
        {
          rows: [
            { ...HZ, label: "Hz" },
            { point: "decanter_position_high", label: "HIGH", lamp: "status" },
            { point: "decanter_position_water", label: "WATER", lamp: "status" },
            { point: "decanter_position_low", label: "LOW", lamp: "status" },
            { point: "decanter_position_parked", label: "PARKED", lamp: "status" },
          ],
        },
        `decanter_${n}_position`,
      ),
      equipment("decanter", `DEC-${n}`, 886, y + 44, 64, 56, { state: "decanter", role: dec, unlabelled: true }),
    ]),
    ...BLOWERS.flatMap(({ n, role, y }) => [
      equipment("silencer", `BL-${n} silencer`, 1098, y, 32, 18, { unlabelled: true }),
      equipment("blower", `BL-${n}`, 1157, y, 56, 44, { state: "blower", role }),
      equipment("air_filter", `BL-${n} filter`, 1204, y, 20, 24, { unlabelled: true }),
      plate("VFD", role, 1228, y - 15, 60, { rows: [{ ...HZ, unit: "Hz" }] }, `vfd_${n}`),
    ]),
    plate("FT-1", "stp-flow-1", 1100, 566, 84, FLOW),
    arrow("CHLORINE", "to_chlorine", 1092, 640, 104, "right"),
    arrow("SLUDGE PIT", "to_sludge_pit", 1092, 700, 104, "right"),
  ],
  pipes: [
    pipe("effluent_main", "process", [374, 290, 410, 290], fedBy(["stp-gate-1", "stp-gate-4"], "valve")),
    pipe("effluent_1", "process", [410, 290, 550, 290], flows("stp-gate-1", "valve")),
    pipe("effluent_2", "process", [410, 290, 410, 654, 550, 654], flows("stp-gate-4", "valve")),
    pipe("air_header", "black", [1043, 212, 1043, 576], fedBy(BLOWERS.map((b) => b.role), "blower")),
    ...BLOWERS.map(({ n, role, y }) => pipe(`blower_${n}_air`, "black", [1130, y, 1043, y], flows(role, "blower"))),
    ...BLOWERS.map(({ n, role, y }) => pipe(`blower_${n}_suction`, "black", [1180, y, 1198, y], { width: 3, ...flows(role, "blower") })),
    // The aerate phase follows the process air valve; the selector air valve is not in series with it (ADR 0145).
    ...BASINS.flatMap(({ n, y, air, ret }) => [
      pipe(`air_${n}`, "black", [1043, y - 24, 580, y - 24, 580, y + 92], { width: 4, ...fedBy(BLOWERS.map((b) => b.role), "blower", [air]) }),
      pipe(`return_${n}`, "sludge", [656, y + 40, 656, y + 14, 566, y + 14], { width: 3, arrow: true, ...flows(ret, "pump") }),
    ]),
    pipe("waste_1", "sludge", [716, 276, 716, 248, 768, 248, 768, 372, 1020, 372, 1020, 700], { width: 4, ...flows("stp-pump-2", "pump") }),
    pipe("waste_2", "sludge", [716, 640, 716, 612, 768, 612, 768, 732, 1020, 732, 1020, 700], { width: 4, ...flows("stp-pump-4", "pump") }),
    pipe("sludge_out", "sludge", [1020, 700, 1092, 700], { width: 4, ...fedBy(BASINS.map((b) => b.waste), "pump") }),
    pipe("decant_1", "decant", [869, 294, 869, 354, 994, 354, 994, 640], flows("stp-decanter-1", "decanter")),
    pipe("decant_out", "decant", [994, 640, 1092, 640], fedBy(BASINS.map((b) => b.dec), "decanter")),
    pipe("decant_2", "decant", [869, 658, 869, 716, 994, 716, 994, 640], flows("stp-decanter-2", "decanter")),
  ],
  sample: {
    "stp-basin-1": { [POINT.level]: 3.9, [POINT.oxygen]: 1.86, [POINT.temperature]: 26.1, [POINT.inflow]: 264.2, [POINT.outflow]: 0, ...inPhase("AERATE") },
    "stp-basin-2": { [POINT.level]: 3.84, [POINT.oxygen]: 0.42, [POINT.temperature]: 26.3, [POINT.inflow]: 0, [POINT.outflow]: 412.7, ...inPhase("DECANT") },
    "stp-gate-1": OPEN,
    "stp-gate-2": OPEN,
    "stp-gate-3": OPEN,
    "stp-gate-4": CLOSED,
    "stp-gate-5": CLOSED,
    "stp-gate-6": CLOSED,
    "stp-pump-1": RUN_PUMP,
    "stp-pump-2": IDLE_PUMP,
    "stp-pump-3": IDLE_PUMP,
    "stp-pump-4": IDLE_PUMP,
    "stp-decanter-1": { ...IDLE_DECANTER, decanter_position_high: 1, decanter_position_water: 0, decanter_position_low: 0, decanter_position_parked: 1 },
    "stp-decanter-2": { ...RUN_DECANTER, decanter_position_high: 0, decanter_position_water: 1, decanter_position_low: 0, decanter_position_parked: 0 },
    "stp-blower-1": { ...RUN_BLOWER, [POINT.hertz]: 41.5 },
    "stp-blower-2": { ...IDLE_BLOWER, [POINT.hertz]: 0 },
    "stp-blower-3": { ...IDLE_BLOWER, blower_trip: 1, [POINT.hertz]: 0 },
    "stp-flow-1": { [POINT.flow]: 254.1 },
  },
});
