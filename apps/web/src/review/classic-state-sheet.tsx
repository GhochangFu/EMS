import type { BreakerState, MimicClassicArt, MimicClassicPalette } from "@bms/shared";

import { ClassicBreaker } from "../components/widgets/mimic-classic-breaker";
import { ClassicEquipment } from "../components/widgets/mimic-classic-equipment";
import { NO_CLASSIC_READER } from "../lib/mimic-classic";
import type { ClassicState } from "../lib/mimic-classic-state";

const BASE: ClassicState = { main: "no-data", motor: null, local: false, manual: false, tripUnknown: false, idleBlue: false };

const ENTRIES: readonly { readonly text: string; readonly art: MimicClassicArt; readonly state: ClassicState }[] = [
  { text: "Running", art: "centrifugal_pump", state: { ...BASE, main: "running" } },
  { text: "Stopped", art: "centrifugal_pump", state: { ...BASE, main: "stopped" } },
  { text: "Tripped", art: "centrifugal_pump", state: { ...BASE, main: "tripped" } },
  { text: "No data", art: "centrifugal_pump", state: BASE },
  { text: "No signal set", art: "centrifugal_pump", state: { ...BASE, main: "not-configured" } },
  { text: "Open", art: "motor_gate", state: { ...BASE, main: "open", motor: "idle" } },
  { text: "Closed", art: "motor_gate", state: { ...BASE, main: "closed", motor: "idle" } },
  { text: "Undefined", art: "motor_gate", state: { ...BASE, main: "undefined", motor: "idle" } },
  { text: "Motor tripped", art: "motor_gate", state: { ...BASE, main: "closed", motor: "tripped" } },
  { text: "Opening", art: "motor_gate", state: { ...BASE, main: "undefined", motor: "opening" } },
  { text: "Closing", art: "motor_gate", state: { ...BASE, main: "undefined", motor: "closing" } },
  { text: "Local mode", art: "centrifugal_pump", state: { ...BASE, main: "stopped", local: true } },
  { text: "Manual remote", art: "centrifugal_pump", state: { ...BASE, main: "stopped", manual: true } },
];

const BREAKERS: readonly { readonly text: string; readonly state: BreakerState }[] = [
  { text: "Breaker ON", state: "closed" },
  { text: "Breaker OFF", state: "open" },
  { text: "Breaker TRIP", state: "tripped" },
  { text: "Breaker no data", state: "unknown" },
];

const CELL = 92;

/** `F4.427` — every state on the full artwork, drawn by the same component as the views. */
export function ClassicStateSheet({ palette }: { readonly palette: MimicClassicPalette }) {
  return (
    <svg
      viewBox={`0 0 ${9 * CELL} 168`}
      role="img"
      aria-label={`Every state: ${[...ENTRIES, ...BREAKERS].map((e) => e.text).join(", ")}`}
      className="w-full"
    >
      {ENTRIES.map(({ text, art, state }, i) => (
        <g key={text} transform={`translate(${(i % 9) * CELL} ${Math.floor(i / 9) * 84})`}>
          <ClassicEquipment
            item={{ type: "equipment", key: `legend_${i}`, art, x: 20, y: 10, w: 52, h: 50 }}
            state={state}
            topAlarm={null}
            palette={palette}
          />
          <text x={CELL / 2} y={77} textAnchor="middle" fontSize={11} fontWeight={600} className="fill-ink">
            {text}
          </text>
        </g>
      ))}
      {BREAKERS.map(({ text, state }, i) => (
        <g key={text} transform={`translate(${(i + ENTRIES.length - 9) * CELL} 84)`}>
          <ClassicBreaker item={{ type: "breaker", key: `legend_b${i}`, x: 28, y: 5, w: 36, h: 56 }} reader={{ ...NO_CLASSIC_READER, breaker: state }} palette={palette} />
          <text x={CELL / 2} y={77} textAnchor="middle" fontSize={11} fontWeight={600} className="fill-ink">
            {text}
          </text>
        </g>
      ))}
    </svg>
  );
}
