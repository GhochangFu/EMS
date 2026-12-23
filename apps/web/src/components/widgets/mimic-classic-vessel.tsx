import type { MimicClassicVessel, MimicNodeAlarmDto } from "@bms/shared";

import { mimicAlarmTone } from "../../lib/mimic";
import { CLASSIC_ALARM, CLASSIC_FLUID, CLASSIC_LABEL_SIZE, classicLabelPlace } from "../../lib/mimic-classic";
import type { ClassicSample } from "../../lib/mimic-classic-state";

type ClassicVesselProps = {
  readonly item: MimicClassicVessel;
  /** The live level's sample; `null` when it has none; `undefined` when no level point is configured. */
  readonly sample: ClassicSample | null | undefined;
  readonly topAlarm: MimicNodeAlarmDto | null;
  /** The scene's hatch pattern, and a prefix that keeps clip ids unique on a page. */
  readonly hatchId: string;
  readonly uid: string;
};

/** The fluid's share of the height: the fixed `fill`, or the live level; `null` when unknown. */
function fluidShare(item: MimicClassicVessel, sample: ClassicSample | null | undefined): number | null {
  if (item.level === undefined) {
    return item.fill ?? 0;
  }
  if (sample == null || sample.stale || !Number.isFinite(sample.value)) {
    return null;
  }
  const { empty, full } = item.level;
  return Math.min(1, Math.max(0, (sample.value - empty) / (full - empty)));
}

/**
 * `F4.427` / ADR 0145 (proposed) — an open tank, a hopper-bottom thickener or a covered channel:
 * dark walls, a grey freeboard, and the fluid at its fixed or live level. An unknown live level
 * draws no fluid and says "?", so an empty tank and a silent transmitter never look alike.
 */
export function ClassicVessel({ item, sample, topAlarm, hatchId, uid }: ClassicVesselProps) {
  const { x, y, w, h } = item;
  const share = fluidShare(item, sample);
  const wall = Math.min(5, Math.max(2.5, Math.min(w, h) / 14));
  const top = y + h * (1 - (share ?? 0));
  const clip = `classic-vessel-${uid}-${item.key}`;
  const coneY = y + h * 0.5;
  const neck = Math.min(8, w / 8);
  const cx = x + w / 2;
  const outline =
    item.shape === "hopper"
      ? `M${x} ${y} V${coneY} L${cx - neck} ${y + h} H${cx + neck} L${x + w} ${coneY} V${y}`
      : `M${x} ${y} V${y + h} H${x + w} V${y}`;
  const name = item.label ?? item.key;
  const said = item.level === undefined ? "" : share === null ? (sample === undefined ? ": no level signal configured" : ": level unknown") : `: level ${Math.round(share * 100)} %`;
  const discs = item.diffusers === true ? Array.from({ length: Math.max(1, Math.floor((w - 40) / 22)) }, (_, i) => x + 30 + i * 22) : [];
  // One path for every disc, so a wide vessel stays one element.
  const discPath = discs.map((dx) => `M${dx - 5} ${y + h - 9} Q${dx} ${y + h - 16} ${dx + 5} ${y + h - 9} Z`).join(" ");

  return (
    <g data-testid="classic-vessel" data-item-key={item.key} data-level={share === null ? "unknown" : share.toFixed(2)}>
      <title>{`${name}${said}${topAlarm === null ? "" : `. ${topAlarm.label}: ${topAlarm.message}`}`}</title>
      {item.hatched === true ? (
        <path
          d={`M${x - 7} ${y} V${y + h + 7} H${x + w + 7} V${y} H${x + w} V${y + h} H${x} V${y} Z`}
          fill={`url(#${hatchId})`}
          strokeWidth={0.8}
          className="stroke-ink"
        />
      ) : null}
      <clipPath id={clip}>
        <path d={`${outline} Z`} />
      </clipPath>
      <path d={`${outline} Z`} className={share === null && sample !== undefined ? "fill-scada-unknown" : "fill-well-deep"} />
      {share !== null && share > 0 && item.fluid !== undefined ? (
        <g clipPath={`url(#${clip})`}>
          <rect data-testid="classic-fluid" x={x} y={top} width={w} height={y + h - top} className={CLASSIC_FLUID[item.fluid]} />
          <path d={`M${x} ${top} H${x + w}`} strokeWidth={1} className="stroke-ink" />
        </g>
      ) : null}
      {(item.dividers ?? []).map((f) => (
        <path key={`d${f}`} d={`M${x + w * f} ${y} V${y + h}`} strokeWidth={wall} className="stroke-ink" />
      ))}
      {(item.baffles ?? []).map((f, i) => (
        <path
          key={`b${f}`}
          d={i % 2 === 0 ? `M${x + w * f} ${y} V${y + h * 0.72}` : `M${x + w * f} ${y + h * 0.28} V${y + h}`}
          strokeWidth={2.5}
          className="stroke-ink"
        />
      ))}
      {discs.length === 0 ? null : (
        <g data-testid="classic-diffusers">
          <path d={`M${x + 22} ${y + h - 8} H${x + w - 12}`} strokeWidth={2} className="stroke-ink" />
          <path d={discPath} className="fill-surface stroke-ink" strokeWidth={0.8} />
        </g>
      )}
      <path d={outline} fill="none" strokeWidth={wall} strokeLinejoin="miter" className="stroke-ink" />
      {item.shape === "channel" ? (
        <>
          <rect x={x - 3} y={y - 5} width={w + 6} height={7} strokeWidth={0.8} className="fill-line-strong stroke-ink" />
          <path d={Array.from({ length: Math.floor(w / 12) }, (_, i) => `M${x + 8 + i * 12} ${y - 5} v7`).join(" ")} strokeWidth={0.8} className="stroke-ink" />
        </>
      ) : null}
      {topAlarm === null ? null : (
        <rect
          data-testid="classic-vessel-alarm"
          x={x - 5}
          y={y - 5}
          width={w + 10}
          height={h + 10}
          fill="none"
          strokeWidth={2.5}
          className={CLASSIC_ALARM[mimicAlarmTone(topAlarm.tone)].stroke}
        />
      )}
      {share === null ? (
        <text data-testid="classic-level-unknown" x={cx} y={y + h * 0.4} textAnchor="middle" fontSize={16} fontWeight={700} className="fill-scrim">
          {sample === undefined ? "\u2013" : "?"}
        </text>
      ) : null}
      {item.label === undefined ? null : (
        <text
          data-testid="classic-label"
          {...classicLabelPlace({ x, y, w, h: h + (item.hatched === true ? 8 : 2) }, item.labelAt ?? "below")}
          fontSize={CLASSIC_LABEL_SIZE}
          fontWeight={600}
          className="fill-ink"
        >
          {item.label}
        </text>
      )}
    </g>
  );
}
