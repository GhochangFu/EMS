import type { MimicClassicBreaker, MimicClassicPalette } from "@bms/shared";

import { mimicAlarmTone } from "../../lib/mimic";
import { CLASSIC_ALARM, CLASSIC_LABEL_SIZE, classicBreakerPaint, classicLabelPlace, type ClassicReader } from "../../lib/mimic-classic";
import { classicAcknowledged, classicAcknowledgedText, classicAlarmBlinks, classicBreakerMain, type ClassicBreakerState } from "../../lib/mimic-classic-state";

type ClassicBreakerProps = { readonly item: MimicClassicBreaker; readonly reader: ClassicReader; readonly palette: MimicClassicPalette; readonly motion?: boolean };

/** A breaker's state in words. */
export const CLASSIC_BREAKER_TEXT: Readonly<Record<ClassicBreakerState, string>> = {
  on: "closed, ON",
  off: "open, OFF",
  tripped: "tripped",
  "no-data": "no data",
  "not-configured": "no signal configured",
};

const LETTER: Readonly<Record<ClassicBreakerState, string>> = { on: "I", off: "O", tripped: "T", "no-data": "?", "not-configured": "\u2013" };
const LAMPS: readonly { readonly text: string; readonly of: ClassicBreakerState }[] = [
  { text: "ON", of: "on" },
  { text: "OFF", of: "off" },
  { text: "TRIP", of: "tripped" },
];

/** The width the switch takes when lamps stand beside it, in drawing pixels. */
const SWITCH_W = 32;

/**
 * `F4.427` / ADR 0145 — a breaker on a vertical line: a straight contact when closed, swung
 * off when open, swung off with a cross when tripped, dashed grey when nobody knows. The state is the
 * platform's one breaker state (ADR 0088); this only draws it. The lamps light from that state too.
 */
export function ClassicBreaker({ item, reader, palette, motion = false }: ClassicBreakerProps) {
  const { x, y, w, h } = item;
  const state = classicBreakerMain(reader.breaker);
  const paint = classicBreakerPaint(state, palette);
  const cx = item.lamps === true ? x + SWITCH_W / 2 : x + w / 2;
  const mid = y + h / 2;
  const alarm = reader.topAlarm;
  const acknowledged = classicAcknowledged(reader.openAlarms, reader.hiddenAlarms);
  const name = item.label ?? item.key;
  const lampH = Math.min(15, h / LAMPS.length);
  const lampX = x + SWITCH_W + 6;
  const unknown = state === "no-data" || state === "not-configured";
  return (
    <g data-testid="classic-breaker" data-item-key={item.key} data-state={state}>
      <title>
        {`${name}: ${reader.assetCode === null ? "" : `asset ${reader.assetCode}. `}${CLASSIC_BREAKER_TEXT[state]}${alarm === null ? "" : `. ${alarm.label}: ${alarm.message}${classicAcknowledgedText(acknowledged)}`}`}
      </title>
      <g data-testid="classic-switch" className={motion && state === "tripped" ? "classic-blink" : undefined}>
      <rect x={cx - 15} y={mid - 21} width={30} height={42} strokeWidth={1.4} strokeDasharray={unknown ? "3 2" : undefined} className={`${paint.fill} stroke-ink`} />
      <g fill="none" strokeWidth={2.4} strokeLinecap="round" className={paint.ink === "fill-on-dark" ? "stroke-on-dark" : paint.ink === "fill-scrim" ? "stroke-scrim" : "stroke-ink"}>
        <path d={`M${cx} ${y} V${mid - 21}`} className="stroke-ink" />
        <path d={`M${cx} ${mid + 21} V${y + h}`} className="stroke-ink" />
        <path d={`M${cx + 4} ${mid - 17} V${mid - 11} M${cx + 4} ${mid + 11} V${mid + 17}`} />
        <path data-testid="classic-blade" d={state === "off" || state === "tripped" ? `M${cx + 4} ${mid + 11} L${cx - 6} ${mid - 9}` : `M${cx + 4} ${mid + 11} V${mid - 11}`} strokeDasharray={unknown ? "2 4" : undefined} />
        {state === "tripped" ? <path d={`M${cx + 1} ${mid - 14} l6 6 M${cx + 7} ${mid - 14} l-6 6`} /> : null}
      </g>
      </g>
      <text data-testid="classic-letter" x={cx - 8} y={mid + 17} textAnchor="middle" fontSize={11} fontWeight={700} className={paint.ink}>
        {LETTER[state]}
      </text>
      {item.lamps !== true
        ? null
        : LAMPS.map((lamp, i) => {
            const lit = lamp.of === state;
            const look = classicBreakerPaint(lamp.of, palette);
            const ly = mid + (i - 1.5) * lampH;
            return (
              <g key={lamp.text} data-testid="classic-breaker-lamp" data-lamp={lamp.text} data-lit={lit ? "true" : "false"}>
                <rect x={lampX} y={ly} width={w - SWITCH_W - 6} height={lampH} strokeWidth={lit ? 1.6 : 0.8} className={`${lit ? look.fill : "fill-surface"} stroke-ink`} />
                <text x={lampX + (w - SWITCH_W - 6) / 2} y={ly + lampH / 2 + 3.4} textAnchor="middle" fontSize={9.5} fontWeight={lit ? 700 : 400} className={lit ? look.ink : "fill-ink-muted"}>
                  {lamp.text}
                </text>
              </g>
            );
          })}
      {alarm === null ? null : (
        <g data-testid="classic-alarm" transform={`translate(${cx + 12} ${mid - 28})`} className={motion && classicAlarmBlinks(acknowledged) ? "classic-blink" : undefined}>
          <path d="M5.5 0 L11 11 H0 Z" className={CLASSIC_ALARM[mimicAlarmTone(alarm.tone)].paint.fill} />
          <text x={5.5} y={9.8} textAnchor="middle" fontSize={8.5} fontWeight={700} className={CLASSIC_ALARM[mimicAlarmTone(alarm.tone)].paint.ink}>
            !
          </text>
        </g>
      )}
      {item.label === undefined ? null : (
        <text data-testid="classic-label" {...classicLabelPlace(item, item.labelAt ?? "above")} fontSize={CLASSIC_LABEL_SIZE} fontWeight={600} className="fill-ink">
          {item.label}
        </text>
      )}
    </g>
  );
}
