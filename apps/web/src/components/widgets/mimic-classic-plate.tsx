import type { MimicClassicPlate, MimicClassicPlateRow } from "@bms/shared";

import { mimicAlarmTone } from "../../lib/mimic";
import { classicPlateAlarms, CLASSIC_ALARM, CLASSIC_PHASE, plateText, type ClassicPaint, type ClassicReader } from "../../lib/mimic-classic";
import { CLASSIC_PLATE, plateRowsHeight } from "../../lib/mimic-classic-editor-geometry";
import { classicAcknowledged, classicAcknowledgedText, classicAlarmBlinks, plateLamps, type ClassicSample } from "../../lib/mimic-classic-state";

const { head: HEAD_H, row: ROW_H, lamps: LAMP_H } = CLASSIC_PLATE;
const VALUE: ClassicPaint = { fill: "fill-scada-plate", ink: "fill-on-dark" };
const LOST: ClassicPaint = { fill: "fill-scada-unknown", ink: "fill-scrim" };
const HOLLOW: ClassicPaint = { fill: "fill-surface", ink: "fill-ink-muted" };
const LAMP_ON: ClassicPaint = { fill: "fill-warning", ink: "fill-scrim" };

type ClassicPlateProps = {
  readonly item: MimicClassicPlate;
  readonly reader: ClassicReader;
  /** The points the drawing's plates show for this asset, this plate's included. */
  readonly platedPoints?: ReadonlySet<string>;
  readonly motion?: boolean;
};

const NO_POINTS: ReadonlySet<string> = new Set();

/** A cell's colours and text: hollow when nothing is configured, grey when the signal is lost. */
function cellOf(row: MimicClassicPlateRow, sample: ClassicSample | null | undefined): { readonly paint: ClassicPaint; readonly text: string } {
  const stale = sample?.stale === true;
  if (row.lamp !== undefined) {
    const name = row.label ?? row.point;
    if (sample === undefined) return { paint: HOLLOW, text: `${name} \u2013` };
    if (sample === null || stale || (sample.value !== 0 && sample.value !== 1)) return { paint: LOST, text: `${name} ?` };
    return { paint: sample.value !== 1 ? HOLLOW : row.lamp === "alarm" ? LAMP_ON : VALUE, text: name };
  }
  const paint = sample === undefined ? HOLLOW : sample === null || stale ? LOST : row.phase === undefined ? VALUE : CLASSIC_PHASE[row.phase];
  return { paint, text: plateText(row, sample) };
}

/** A row in words; a lamp says on or off, since its text is only its name. */
function said(row: MimicClassicPlateRow, sample: ClassicSample | null | undefined): string {
  const name = row.label === undefined ? "" : `${row.label} `;
  if (sample === undefined) return `${name}no signal configured`;
  const known = sample !== null && !sample.stale && (sample.value === 0 || sample.value === 1);
  return `${name}${row.lamp !== undefined ? (known ? (sample.value === 1 ? "on" : "off") : "no data") : plateText(row, sample)}`;
}

/**
 * `F4.427` / ADR 0145 — a value plate: the tag over its value cells, one below another or
 * side by side, and an optional LL L H HH row lit by the open alarms on the first row's point. A
 * missing value reads `##.##` on grey, a stale one ends in "?", and a point nobody configured is a
 * hollow `- - -`. An open alarm outlines the plate in its severity's tone and adds a "!" mark: the most
 * severe one on a point the plate shows, or else one that no plate of the asset shows.
 */
export function ClassicPlate({ item, reader, platedPoints = NO_POINTS, motion = false }: ClassicPlateProps) {
  const { x, y, w } = item;
  const across = item.across === true;
  const head = item.tag === undefined ? 0 : HEAD_H;
  const { labels: labelsH, rows: rowsH } = plateRowsHeight(item);
  const first = item.rows[0];
  const lamps = item.lamps === undefined || first === undefined ? [] : plateLamps(item.lamps, first.point, reader.openAlarms);
  const h = head + labelsH + rowsH + (lamps.length === 0 ? 0 : LAMP_H);
  const shown = new Set(item.rows.map((r) => r.point));
  // An alarm on a point another plate of this asset shows is that plate's to mark, not this one's.
  const alarms = classicPlateAlarms(reader, shown, platedPoints);
  // The mark stands for all of these, so one that nobody acknowledged keeps it blinking.
  const acknowledged = classicAcknowledged(alarms, reader.hiddenAlarms);
  const alarm = alarms[0] ?? (reader.openAlarms.length === 0 ? reader.topAlarm : null);
  const alarmLook = alarm === null ? null : CLASSIC_ALARM[mimicAlarmTone(alarm.tone)];
  const labelW = !across && item.rows.some((r) => r.label !== undefined && r.lamp === undefined) ? Math.round(w * 0.36) : 0;
  const cellW = across ? w / item.rows.length : w - labelW;
  const lampW = lamps.length === 0 ? 0 : w / lamps.length;
  const name = item.tag ?? item.key;
  const values = item.rows.map((r) => said(r, reader.sample(r.point)));
  const litCodes = lamps.filter((l) => l.lit).map((l) => l.code);
  const lampY = y + head + labelsH + rowsH;

  return (
    <g data-testid="classic-plate" data-item-key={item.key}>
      <title>
        {`${name}: ${reader.assetCode === null ? "" : `asset ${reader.assetCode}. `}${values.join(", ")}${litCodes.length === 0 ? "" : `. Limit ${litCodes.join(", ")}`}${alarm === null ? "" : `. ${alarm.label}: ${alarm.message}${classicAcknowledgedText(acknowledged)}`}`}
      </title>
      <rect x={x} y={y} width={w} height={h} strokeWidth={1} className="fill-surface stroke-ink" />
      {item.tag === undefined ? null : (
        <text x={x + w / 2} y={y + 10.5} textAnchor="middle" fontSize={9.5} fontWeight={700} className="fill-ink">
          {item.tag}
        </text>
      )}
      {item.rows.map((row, i) => {
        const sample = reader.sample(row.point);
        const { paint, text } = cellOf(row, sample);
        // A lamp says its own name, so it takes the label's column too.
        const wide = !across && row.lamp !== undefined;
        const rx = across ? x + i * cellW : wide ? x : x + labelW;
        const rw = wide ? w : cellW;
        const ry = y + head + labelsH + (across ? 0 : i * ROW_H);
        const state = sample === undefined ? "not-configured" : sample === null ? "missing" : undefined;
        return (
          <g key={`${row.point}:${i}`} data-testid="classic-plate-row" data-stale={sample?.stale === true ? "true" : undefined} data-signal={state}>
            {row.label === undefined || row.lamp !== undefined ? null : (
              <text
                x={across ? rx + cellW / 2 : x + 4}
                y={across ? ry - 2.5 : ry + 11.5}
                textAnchor={across ? "middle" : "start"}
                fontSize={across ? 8.5 : 9.5}
                fontWeight={600}
                className="fill-ink"
              >
                {row.label}
              </text>
            )}
            <rect x={rx} y={ry} width={rw} height={ROW_H} strokeWidth={0.8} className={`${paint.fill} stroke-ink`} />
            <text data-testid="classic-value" x={rx + rw / 2} y={ry + 11.8} textAnchor="middle" fontSize={10} fontWeight={700} className={paint.ink}>
              {text}
            </text>
          </g>
        );
      })}
      {lamps.map((lamp, i) => {
        const paint = CLASSIC_ALARM[lamp.code.length === 2 ? "critical" : "warning"].paint;
        return (
          <g key={lamp.code} data-testid="classic-lamp" data-lamp={lamp.code} data-lit={lamp.lit ? "true" : "false"}>
            <rect x={x + i * lampW} y={lampY} width={lampW} height={LAMP_H} strokeWidth={0.8} className={`${lamp.lit ? paint.fill : "fill-surface"} stroke-ink`} />
            <text
              x={x + (i + 0.5) * lampW}
              y={lampY + 9}
              textAnchor="middle"
              fontSize={8}
              fontWeight={lamp.lit ? 700 : 400}
              className={lamp.lit ? paint.ink : "fill-ink-muted"}
            >
              {lamp.code}
            </text>
          </g>
        );
      })}
      {alarmLook === null ? null : (
        <g data-testid="classic-plate-alarm" className={motion && classicAlarmBlinks(acknowledged) ? "classic-blink" : undefined}>
          <rect x={x - 2} y={y - 2} width={w + 4} height={h + 4} fill="none" strokeWidth={2.5} className={alarmLook.stroke} />
          <path d={`M${x + w} ${y - 9} l7 13 h-14 Z`} strokeWidth={0.8} className={`${alarmLook.paint.fill} stroke-ink`} />
          <text x={x + w} y={y + 2.6} textAnchor="middle" fontSize={9} fontWeight={700} className={alarmLook.paint.ink}>
            !
          </text>
        </g>
      )}
    </g>
  );
}
