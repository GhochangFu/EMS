import type { MimicClassicItem, MimicClassicPlateRow } from "@bms/shared";

import { label, OUTLET_QUALITY, OUTLET_SAMPLE, plate, POINT, view } from "./build";

type Row = { readonly name: string; readonly role: string; readonly row: MimicClassicPlateRow };

const level = (name: string, n: number): Row => ({ name, role: `stp-level-${n}`, row: { point: POINT.level, unit: "m", decimals: 2 } });
const flow = (name: string, n: number): Row => ({ name, role: `stp-flow-${n}`, row: { point: POINT.flow, unit: "m³/h", decimals: 1 } });
const pressure = (name: string, n: number): Row => ({ name, role: `stp-pressure-${n}`, row: { point: POINT.pressure, unit: "kg/cm²", decimals: 2 } });
const quality = (name: string, point: string, unit?: string): Row => ({
  name,
  role: "stp-analyser-2",
  row: { point, decimals: unit === "mg/l" ? 0 : 1, ...(unit === undefined ? {} : { unit }) },
});

const PANELS: readonly { readonly title: string; readonly rows: readonly Row[] }[] = [
  { title: "LEVEL", rows: [level("Raw sump", 1), level("Sludge sump", 2), level("Supernatant", 3), level("Contact tank", 4)] },
  { title: "FLOW", rows: [flow("Raw sewage", 1), flow("Decant", 2), flow("Outlet", 3)] },
  { title: "PRESSURE", rows: [pressure("Pump 1", 1), pressure("Pump 2", 2), pressure("Pump 3", 3), pressure("Pump 4", 4), pressure("Header", 5)] },
  {
    title: "OUTLET QUALITY",
    rows: [quality("COD", OUTLET_QUALITY.cod, "mg/l"), quality("TSS", OUTLET_QUALITY.tss, "mg/l"), quality("BOD", OUTLET_QUALITY.bod, "mg/l"), quality("pH", OUTLET_QUALITY.ph), quality("Temperature", POINT.temperature, "°C")],
  },
];

/** Tab 7 — every analog value as a row: its name, its value plate and its limit lamps. */
export const ANALOG = view({
  slug: "analog",
  label: "Analog values",
  cells: { w: 148, h: 54 },
  items: [
    { type: "box", key: "title", x: 9, y: 8, w: 870, h: 24, label: "ANALOG VALUES", solid: true },
    ...PANELS.flatMap(({ title, rows }, p): MimicClassicItem[] => {
      const x = 9 + p * 219;
      return [
        { type: "box", key: `panel_${p}`, x, y: 42, w: 213, h: 274, label: title },
        ...rows.flatMap(({ name, role, row }, i) => [
          label(`name_${p}_${i}`, name, x + 10, 86 + i * 48),
          plate(null, role, x + 102, 68 + i * 48, 102, { rows: [row], lamps: ["LL", "L", "H", "HH"] }, `value_${p}_${i}`),
        ]),
      ];
    }),
  ],
  pipes: [],
  sample: {
    "stp-level-1": { [POINT.level]: 3.3 },
    "stp-level-2": { [POINT.level]: 3.35 },
    "stp-level-3": { [POINT.level]: 2.1 },
    "stp-level-4": { [POINT.level]: 2.6 },
    "stp-flow-1": { [POINT.flow]: 268.5 },
    "stp-flow-2": { [POINT.flow]: 254.1 },
    "stp-flow-3": { [POINT.flow]: 251.8 },
    "stp-pressure-1": { [POINT.pressure]: 1.42 },
    "stp-pressure-2": { [POINT.pressure]: 0.03 },
    "stp-pressure-3": { [POINT.pressure]: 1.38 },
    "stp-pressure-4": { [POINT.pressure]: 0.02 },
    "stp-pressure-5": { [POINT.pressure]: 1.31 },
    "stp-analyser-2": OUTLET_SAMPLE,
  },
});
