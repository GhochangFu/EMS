import type { ReactNode } from "react";

import type { MimicClassicArt, MimicClassicEquipment, MimicClassicPalette, MimicNodeAlarmDto } from "@bms/shared";

import { mimicAlarmTone } from "../../lib/mimic";
import {
  CLASSIC_ALARM,
  CLASSIC_LABEL_SIZE,
  CLASSIC_MOTOR_PAINT,
  classicLabelPlace,
  classicMainPaint,
} from "../../lib/mimic-classic";
import { CLASSIC_MOTOR_LETTER, CLASSIC_STATE_LETTER, classicAcknowledgedText, classicAlarmBlinks, classicStateText, isClassicTripped, type ClassicAcknowledgement, type ClassicState } from "../../lib/mimic-classic-state";
import { ClassicModeMark } from "./mimic-classic-mode-mark";
import { ClassicRotor } from "./mimic-classic-rotor";

/** What an artwork paints with: `body` carries the main state, `motor` the motor circle; `run` moves its parts. */
type ArtPaint = { readonly body: string; readonly motor: string; readonly run: boolean };
type Spot = { readonly x: number; readonly y: number; readonly size: number };
type Art = {
  readonly w: number;
  readonly h: number;
  /** Where the main state's letter stands, and the motor circle's. */
  readonly letter?: Spot;
  readonly motorLetter?: Spot;
  readonly draw: (paint: ArtPaint) => ReactNode;
};

/** Both blades as one shape, so they turn about the shaft between them. */
const AGITATOR_BLADES = "M0 57 a8 3 0 1 0 16 0 a8 3 0 1 0 -16 0 Z M16 57 a8 3 0 1 0 16 0 a8 3 0 1 0 -16 0 Z";
const PLAIN = "fill-well-deep";
const METAL = "fill-line-strong";
const INK = "fill-ink";

const bowtie = (cy: number, cls: string): ReactNode => (
  <path d={`M4 ${cy - 8} L20 ${cy} L36 ${cy - 8} V${cy + 8} L20 ${cy} L4 ${cy + 8} Z`} className={cls} />
);

/** Four blade tips inside a round housing, clear of the letter in its middle. */
const blades = (run: boolean, cx: number, cy: number, inner: number, outer: number): ReactNode =>
  run ? (
    <ClassicRotor by="spin">
      <path d={`M${cx - outer} ${cy} H${cx - inner} M${cx + inner} ${cy} H${cx + outer} M${cx} ${cy - outer} V${cy - inner} M${cx} ${cy + inner} V${cy + outer}`} strokeWidth={2.2} />
    </ClassicRotor>
  ) : null;

/** Lines that run down a drum or a shaft end seen from its side, as it turns. */
const drum = (run: boolean, [x, y, w, h]: readonly [number, number, number, number], gap: number): ReactNode =>
  run ? (
    <ClassicRotor by="slide" dy={gap} window={[x, y, w, h]}>
      <path d={Array.from({ length: Math.ceil(h / gap) + 1 }, (_, i) => `M${x} ${y + (i - 0.5) * gap} h${w}`).join(" ")} strokeWidth={1.4} />
    </ClassicRotor>
  ) : null;

/** Guide posts and the plate of a sluice gate; the plate carries the position. */
const gate = (cls: string): ReactNode => (
  <>
    <rect x={2} y={24} width={3} height={32} className={INK} />
    <rect x={19} y={24} width={3} height={32} className={INK} />
    <rect x={5} y={29} width={14} height={20} className={cls} />
  </>
);

/**
 * The equipment artwork, drawn new for this product from plain shapes. Each sits in its own box
 * and is scaled uniformly; edges take the wrapping group's stroke.
 */
const ART: Readonly<Record<MimicClassicArt, Art>> = {
  centrifugal_pump: {
    w: 48,
    h: 40,
    letter: { x: 18, y: 21, size: 13 },
    draw: ({ body, run }) => (
      <>
        <path d="M8 38 L12 30 H24 L28 38 Z" className={METAL} />
        <rect x={30} y={15} width={16} height={12} rx={2} className={body} />
        <path d="M35 15 V27 M39 15 V27 M43 15 V27" />
        <path d="M18 7 H36 V13 H18 Z" className={body} />
        <circle cx={18} cy={21} r={14} className={body} />
        {blades(run, 18, 21, 9, 13.5)}
      </>
    ),
  },
  submersible_pump: {
    w: 24,
    h: 48,
    letter: { x: 12, y: 21, size: 11 },
    draw: ({ body, run }) => (
      <>
        <rect x={9} y={0} width={6} height={9} className={METAL} />
        <rect x={4} y={8} width={16} height={25} rx={3} className={body} />
        <path d="M4 33 H20 L23 42 H1 Z" className={body} />
        <path d="M4 42 V48 M20 42 V48 M12 42 V48" />
        {run ? (
          <ClassicRotor by="turn">
            <path d="M4 38 H20 M6 35.5 V40.5 M18 35.5 V40.5" strokeWidth={2} />
          </ClassicRotor>
        ) : null}
      </>
    ),
  },
  screw_pump: {
    w: 72,
    h: 34,
    letter: { x: 60, y: 19, size: 11 },
    draw: ({ body, run }) => (
      <>
        <path d="M4 4 H20 L16 13 H8 Z" className={METAL} />
        <rect x={2} y={13} width={44} height={12} className={body} />
        {run ? (
          <ClassicRotor by="slide" dx={8} window={[2, 13, 44, 12]}>
            <path d="M-3 25 L5 13 M5 25 L13 13 M13 25 L21 13 M21 25 L29 13 M29 25 L37 13 M37 25 L45 13" />
          </ClassicRotor>
        ) : (
          <path d="M5 25 L13 13 M13 25 L21 13 M21 25 L29 13 M29 25 L37 13 M37 25 L45 13" />
        )}
        <circle cx={60} cy={19} r={11} className={body} />
        {blades(run, 60, 19, 7.5, 10.5)}
        <path d="M46 19 H49 M6 25 V32 M42 25 V32 M54 29 V32 H66 V29 M2 32 H70" />
      </>
    ),
  },
  centrifuge: {
    w: 92,
    h: 46,
    letter: { x: 34, y: 21, size: 14 },
    draw: ({ body, run }) => (
      <>
        <path d="M4 14 L18 7 H52 V35 H18 L4 28 Z" className={body} />
        <path d="M18 7 V35 M44 7 V35" />
        {drum(run, [18, 7, 6, 28], 7)}
        {drum(run, [44, 7, 8, 28], 7)}
        <rect x={52} y={17} width={8} height={8} className={METAL} />
        <rect x={60} y={11} width={28} height={20} rx={3} className={body} />
        <path d="M66 11 V31 M72 11 V31 M78 11 V31" />
        <path d="M2 40 H90 V45 H2 Z M12 32 V40 M46 35 V40 M66 31 V40 M82 31 V40" className={METAL} />
      </>
    ),
  },
  agitator: {
    w: 32,
    h: 64,
    letter: { x: 16, y: 10, size: 12 },
    draw: ({ body, run }) => (
      <>
        <rect x={11} y={18} width={10} height={6} className={METAL} />
        <path d="M16 24 V56" strokeWidth={2.4} />
        {run ? (
          <ClassicRotor by="turn">
            <path d={AGITATOR_BLADES} className={body} />
          </ClassicRotor>
        ) : (
          <path d={AGITATOR_BLADES} className={body} />
        )}
        <circle cx={16} cy={10} r={9.5} className={body} />
      </>
    ),
  },
  motor: {
    w: 48,
    h: 28,
    letter: { x: 25, y: 13, size: 12 },
    draw: ({ body, run }) => (
      <>
        <path d="M0 13 H8" strokeWidth={3} />
        <rect x={8} y={3} width={34} height={20} rx={3} className={body} />
        <rect x={42} y={6} width={5} height={14} className={METAL} />
        {drum(run, [42, 6, 5, 14], 4)}
        <path d="M12 6 H38 M12 20 H38 M12 23 V27 H18 V23 M32 23 V27 H38 V23" />
      </>
    ),
  },
  blower: {
    w: 56,
    h: 44,
    letter: { x: 20, y: 22, size: 13 },
    draw: ({ body, run }) => (
      <>
        <path d="M10 42 L14 32 H46 L50 42 Z" className={METAL} />
        <rect x={0} y={17} width={10} height={10} className={body} />
        <circle cx={20} cy={22} r={15} className={body} />
        {blades(run, 20, 22, 9.5, 14.5)}
        <path d="M34 22 H37" strokeWidth={3} />
        <circle cx={46} cy={22} r={9.5} className={body} />
        <path d="M41 17 H51 M39 22 H53 M41 27 H51" />
      </>
    ),
  },
  motor_gate: {
    w: 24,
    h: 56,
    letter: { x: 12, y: 39, size: 12 },
    motorLetter: { x: 12, y: 9.5, size: 11 },
    draw: ({ body, motor }) => (
      <>
        <path d="M12 18 V30" strokeWidth={2.4} />
        {gate(body)}
        <circle cx={12} cy={9.5} r={8.5} className={motor} />
      </>
    ),
  },
  manual_gate: {
    w: 24,
    h: 56,
    letter: { x: 12, y: 39, size: 12 },
    draw: ({ body }) => (
      <>
        <path d="M12 12 V30" strokeWidth={2.4} />
        {gate(body)}
        <rect x={3} y={9} width={18} height={4} rx={2} className={INK} />
      </>
    ),
  },
  motor_valve: {
    w: 40,
    h: 44,
    letter: { x: 31, y: 34, size: 9 },
    motorLetter: { x: 20, y: 10, size: 11 },
    draw: ({ body, motor }) => (
      <>
        <path d="M20 18 V34" strokeWidth={2.4} />
        {bowtie(34, body)}
        <circle cx={20} cy={10} r={8.5} className={motor} />
      </>
    ),
  },
  solenoid_valve: {
    w: 40,
    h: 44,
    letter: { x: 31, y: 34, size: 9 },
    motorLetter: { x: 20, y: 10, size: 11 },
    draw: ({ body, motor }) => (
      <>
        <path d="M20 18 V34" strokeWidth={2.4} />
        {bowtie(34, body)}
        <rect x={11} y={2} width={18} height={16} className={motor} />
        <path d="M11 18 L29 2" />
      </>
    ),
  },
  manual_valve: {
    w: 40,
    h: 44,
    letter: { x: 31, y: 34, size: 9 },
    draw: ({ body }) => (
      <>
        <path d="M20 20 V34 M12 19 H28" strokeWidth={2.4} />
        {bowtie(34, body)}
      </>
    ),
  },
  check_valve: {
    w: 40,
    h: 20,
    draw: () => (
      <>
        <rect x={4} y={2} width={32} height={16} className={PLAIN} />
        <path d="M10 5 L26 10 L10 15 Z" className={INK} />
        <path d="M28 4 V16" strokeWidth={2.4} />
      </>
    ),
  },
  conveyor: {
    w: 120,
    h: 28,
    letter: { x: 60, y: 9.5, size: 12 },
    draw: ({ body, run }) => (
      <>
        <path d="M22 18 L16 28 M22 18 L28 28 M98 18 L92 28 M98 18 L104 28" />
        <rect x={1} y={1} width={118} height={17} rx={8.5} className={body} />
        {run ? (
          <ClassicRotor by="belt">
            <rect x={1} y={1} width={118} height={17} rx={8.5} strokeWidth={3.4} strokeDasharray="4 8" />
          </ClassicRotor>
        ) : null}
        <circle cx={9.5} cy={9.5} r={5} className={METAL} />
        <circle cx={110.5} cy={9.5} r={5} className={METAL} />
      </>
    ),
  },
  inclined_screen: {
    w: 48,
    h: 84,
    letter: { x: 34, y: 11, size: 12 },
    draw: ({ body, run }) => (
      <>
        <path d="M6 82 L24 18 L34 21 L16 84 Z" className={METAL} />
        {run ? (
          <ClassicRotor by="slide" dx={3} dy={-10}>
            <path d="M9 72 L19 75 M12 62 L22 65 M15 52 L25 55 M18 42 L28 45" />
          </ClassicRotor>
        ) : (
          <path d="M9 72 L19 75 M12 62 L22 65 M15 52 L25 55 M18 42 L28 45 M20 33 L30 36" />
        )}
        <circle cx={34} cy={11} r={10} className={body} />
        {blades(run, 34, 11, 7, 9.5)}
      </>
    ),
  },
  classifier: {
    w: 76,
    h: 42,
    letter: { x: 64, y: 12, size: 12 },
    draw: ({ body, run }) => (
      <>
        <path d="M2 20 H26 L20 34 H8 Z" className={METAL} />
        <path d="M10 34 L56 8 L61 17 L16 41 Z" className={body} />
        {run ? (
          <ClassicRotor by="slide" dx={10} dy={-6}>
            <path d="M21 28 L24 37 M31 22 L34 31 M41 16 L44 25" />
          </ClassicRotor>
        ) : (
          <path d="M21 28 L24 37 M31 22 L34 31 M41 16 L44 26 M50 11 L54 20" />
        )}
        <circle cx={64} cy={12} r={10.5} className={body} />
        {blades(run, 64, 12, 7.5, 10)}
      </>
    ),
  },
  decanter: {
    w: 64,
    h: 56,
    letter: { x: 52, y: 11, size: 12 },
    draw: ({ body, run }) => (
      <>
        <path d="M50 20 L20 40" strokeWidth={3} />
        <path d="M2 36 H30 V48 H2 Z" className={body} />
        <path d="M2 40 H30 M8 36 V48 M16 36 V48 M24 36 V48" />
        <rect x={48} y={20} width={8} height={36} className={METAL} />
        <circle cx={52} cy={11} r={10} className={body} />
        {blades(run, 52, 11, 7, 9.5)}
      </>
    ),
  },
  trolley: {
    w: 56,
    h: 36,
    draw: () => (
      <>
        <path d="M4 4 H46 L40 26 H10 Z" className="fill-scada-motor" />
        <path d="M46 6 L55 2 M4 9 H45" />
        <circle cx={15} cy={30} r={5} className={INK} />
        <circle cx={35} cy={30} r={5} className={INK} />
      </>
    ),
  },
  chlorine_tonner: {
    w: 100,
    h: 46,
    draw: () => (
      <>
        <path d="M14 46 L18 36 H28 L32 46 Z M68 46 L72 36 H82 L86 46 Z" className={METAL} />
        <rect x={2} y={3} width={92} height={36} rx={15} className="fill-scada-chlorine" />
        <path d="M22 3 V39 M74 3 V39" />
        <rect x={93} y={14} width={6} height={5} className={INK} />
        <rect x={93} y={24} width={6} height={5} className={INK} />
      </>
    ),
  },
  caustic_tank: {
    w: 50,
    h: 70,
    draw: () => (
      <>
        <path d="M4 14 Q25 -4 46 14 V66 H4 Z" className={PLAIN} />
        <rect x={4} y={30} width={42} height={36} className="fill-scada-decant" />
        <path d="M4 14 H46 M0 68 H50" strokeWidth={2.4} />
      </>
    ),
  },
  silencer: {
    w: 36,
    h: 20,
    draw: () => (
      <>
        <rect x={2} y={2} width={32} height={16} rx={6} className={METAL} />
        <path d="M10 2 V18 M18 2 V18 M26 2 V18" />
      </>
    ),
  },
  air_filter: {
    w: 24,
    h: 28,
    draw: () => (
      <>
        <rect x={2} y={2} width={20} height={24} className={PLAIN} />
        <path d="M6 5 V23 M10 5 V23 M14 5 V23 M18 5 V23" />
      </>
    ),
  },
  gauge: {
    w: 20,
    h: 20,
    draw: () => (
      <>
        <circle cx={10} cy={10} r={8.5} className="fill-surface" />
        <path d="M10 10 L14 5" strokeWidth={2.4} />
        <circle cx={10} cy={10} r={1.6} className={INK} />
      </>
    ),
  },
};

/** The marker's side, in drawing pixels. */
const MARK = 11;

type ClassicEquipmentProps = {
  readonly item: MimicClassicEquipment;
  readonly state: ClassicState | null;
  readonly topAlarm: MimicNodeAlarmDto | null;
  readonly palette: MimicClassicPalette;
  /** The code of the asset the item reads, said in its title so a wrong mapping can be seen. */
  readonly assetCode?: string | null;
  /** How far the asset's open alarms are acknowledged; `null` when that is not known. */
  readonly acknowledged?: ClassicAcknowledgement | null;
  /** The widget's motion setting; reduced motion still wins (`index.css`). */
  readonly motion?: boolean;
};

/**
 * `F4.427` / ADR 0145 — one frameless equipment item: its artwork, its state letter,
 * its label and its markers (red crossed box: local; hand: manual remote; "?": the trip signal is
 * unknown; "!": an open alarm).
 *
 * The letters are drawn outside the turned and mirrored group, so they always read upright. A
 * `no-data` item is grey with a dashed edge and a "?".
 *
 * Amendment 1: with `motion` a running drive's parts move, a tripped unit's artwork blinks, and so does
 * the alarm mark until its alarms are acknowledged. The letters and the title never depend on it.
 */
export function ClassicEquipment({ item, state, topAlarm, palette, assetCode = null, acknowledged = null, motion = false }: ClassicEquipmentProps) {
  const art = ART[item.art];
  const s = Math.min(item.w / art.w, item.h / art.h);
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  const turn = item.turn ?? 0;
  const flip = item.flip === true ? -1 : 1;
  const upright = turn === 0 || turn === 180;
  const vw = (upright ? art.w : art.h) * s;
  const vh = (upright ? art.h : art.w) * s;
  const seen = { x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh };
  const body = classicMainPaint(state, palette);
  // A valve nobody configured has a hollow motor too: "?" is for a signal that was lost.
  const bare = state?.main === "not-configured";
  const motor = bare ? classicMainPaint(state, palette) : CLASSIC_MOTOR_PAINT[palette][state?.motor ?? "idle"];
  const alarmTone = topAlarm === null ? null : mimicAlarmTone(topAlarm.tone);
  const name = item.label ?? item.key;
  const words = [
    ...(assetCode === null ? [] : [`asset ${assetCode}`]),
    ...(state === null ? [] : [classicStateText(state)]),
    ...(topAlarm === null ? [] : [`${topAlarm.label}: ${topAlarm.message}${classicAcknowledgedText(acknowledged)}`]),
  ];

  /** An artwork point on the drawing, through the same mirror, scale and turn as the artwork. */
  const place = (spot: Spot): { x: number; y: number } => {
    const dx = (spot.x - art.w / 2) * s * flip;
    const dy = (spot.y - art.h / 2) * s;
    const a = (turn * Math.PI) / 180;
    return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) };
  };
  const letter = (spot: Spot | undefined, text: string, ink: string, id: string): ReactNode => {
    if (spot === undefined) {
      return null;
    }
    const p = place(spot);
    const size = spot.size * s;
    return (
      <text
        data-testid={id}
        x={p.x}
        y={p.y + size * 0.36}
        textAnchor="middle"
        fontSize={size}
        fontWeight={700}
        className={ink}
      >
        {text}
      </text>
    );
  };

  const markers: ReactNode[] = [];
  const markAt = (): string => `translate(${seen.x + seen.w - 2 + markers.length * (MARK + 1)} ${seen.y - 3})`;
  if (state?.local === true) {
    markers.push(
      <g key="local" data-testid="classic-local" transform={markAt()}>
        <ClassicModeMark mode="local" />
      </g>,
    );
  }
  if (state?.manual === true) {
    markers.push(
      <g key="manual" data-testid="classic-manual" transform={markAt()}>
        <ClassicModeMark mode="manual" />
      </g>,
    );
  }
  if (state?.tripUnknown === true && state.motor === null && state.main !== "no-data") {
    markers.push(
      <g key="trip-unknown" data-testid="classic-trip-unknown" transform={markAt()}>
        <circle cx={5.5} cy={5.5} r={5} strokeWidth={0.9} className="fill-scada-unknown stroke-ink" />
        <text x={5.5} y={8.6} textAnchor="middle" fontSize={8.5} fontWeight={700} className="fill-scrim">
          ?
        </text>
      </g>,
    );
  }
  if (alarmTone !== null) {
    markers.push(
      <g key="alarm" data-testid="classic-alarm" transform={markAt()} className={motion && classicAlarmBlinks(acknowledged) ? "classic-blink" : undefined}>
        <path d="M5.5 0 L11 11 H0 Z" className={CLASSIC_ALARM[alarmTone].paint.fill} />
        <text x={5.5} y={9.8} textAnchor="middle" fontSize={8.5} fontWeight={700} className={CLASSIC_ALARM[alarmTone].paint.ink}>
          !
        </text>
      </g>,
    );
  }

  return (
    <g data-testid="classic-equipment" data-item-key={item.key} data-state={state?.main} data-motor={state?.motor ?? undefined}>
      <title>{words.length === 0 ? name : `${name}: ${words.join(". ")}`}</title>
      <g
        data-testid="classic-art"
        transform={`translate(${cx} ${cy}) rotate(${turn}) scale(${s * flip} ${s}) translate(${-art.w / 2} ${-art.h / 2})`}
        fill="none"
        strokeWidth={1.1 / s}
        strokeLinejoin="round"
        strokeDasharray={state?.main === "no-data" || state?.main === "not-configured" ? `${3 / s} ${2 / s}` : undefined}
        className={motion && isClassicTripped(state) ? "stroke-ink classic-blink" : "stroke-ink"}
      >
        {art.draw({ body: body.fill, motor: motor.fill, run: motion && state?.main === "running" })}
      </g>
      {state === null ? null : letter(art.letter, CLASSIC_STATE_LETTER[state.main], body.ink, "classic-letter")}
      {state === null || state.motor === null
        ? null
        : letter(art.motorLetter, bare ? CLASSIC_STATE_LETTER["not-configured"] : CLASSIC_MOTOR_LETTER[state.motor], motor.ink, "classic-motor-letter")}
      {markers}
      {item.label === undefined ? null : (
        <text
          data-testid="classic-label"
          {...classicLabelPlace(seen, item.labelAt ?? "above")}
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
