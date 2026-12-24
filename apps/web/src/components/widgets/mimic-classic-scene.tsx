import { useId } from "react";

import type { MimicClassicDrawing, MimicClassicFlow, MimicClassicItem, MimicClassicPipe, MimicClassicPlate, MimicNodeDto, PointKeyStateMapDto } from "@bms/shared";

import { mimicClassicPipeFlows } from "@bms/shared/contracts";

import type { SiteLiveReadings } from "../../hooks/use-site-live-readings";
import {
  CLASSIC_LABEL_SIZE,
  CLASSIC_MEDIUM,
  CLASSIC_PIPE_W,
  classicPipePath,
  classicPlateAlarms,
  classicReader,
  NO_CLASSIC_READER,
  type ClassicReader,
} from "../../lib/mimic-classic";
import {
  CLASSIC_FLOW_TEXT,
  classicAcknowledged,
  classicAcknowledgedText,
  classicBreakerMain,
  classicStateText,
  combineClassicFlow,
  deriveClassicFlow,
  deriveClassicState,
  type ClassicFlowState,
  type ClassicState,
} from "../../lib/mimic-classic-state";
import { CLASSIC_BREAKER_TEXT, ClassicBreaker } from "./mimic-classic-breaker";
import { ClassicEquipment } from "./mimic-classic-equipment";
import { ClassicPlate } from "./mimic-classic-plate";
import { ClassicVessel } from "./mimic-classic-vessel";
import { FlowDash } from "./mimic-flow-dash";

type MimicClassicSceneProps = {
  /** The widget's title — the first part of the drawing's accessible name. */
  readonly title: string;
  readonly drawing: MimicClassicDrawing;
  readonly nodes: readonly MimicNodeDto[];
  readonly readings: SiteLiveReadings;
  /** The widget's motion setting: flowing pipes, running drives, bubbles and blinks. The words do not depend on it. */
  readonly motion?: boolean;
  /** Which value of a breaker's point means which state (ADR 0088). */
  readonly stateMaps?: readonly PointKeyStateMapDto[];
};

type Read<T extends MimicClassicItem["type"]> = {
  readonly item: Extract<MimicClassicItem, { type: T }>;
  readonly reader: ClassicReader;
};

/**
 * A bound pipe's line: coloured while it flows, pale and still while it does not, grey dashes when
 * nobody knows. An unbound pipe (`null`) keeps its medium's fixed colour.
 */
function pipeLook(pipe: MimicClassicPipe, flow: ClassicFlowState | null): { readonly line: string; readonly head: string; readonly dash?: string } {
  const { stroke, fill } = CLASSIC_MEDIUM[pipe.medium];
  if (flow === "unknown") {
    return { line: "stroke-scada-unknown", head: "fill-scada-unknown", dash: "3 4" };
  }
  const dash = pipe.dashed === true ? "7 4" : undefined;
  return flow === "still" ? { line: `${stroke} opacity-40`, head: `${fill} opacity-40`, dash } : { line: stroke, head: fill, dash };
}

/**
 * `F4.427` / ADR 0145 — the classic-SCADA scene.
 *
 * Back to front: boxes, vessels, pipes, equipment, arrows and text, plates. Every pipe's dark edge is
 * drawn before any pipe's colour, so a tee joins without a line across it. The state of an item
 * comes from its `bindings` entry over the live readings (`deriveClassicState`), and so does a bound
 * pipe's flow; no point key or asset name is known here.
 *
 * The SVG is one `role="img"`; its name says every state, flow and open alarm, since a screen
 * reader hears neither the colours nor the letters.
 */
export function MimicClassicScene({ title, drawing, nodes, readings, motion = true, stateMaps }: MimicClassicSceneProps) {
  const uid = useId().replace(/:/g, "");
  const hatchId = `classic-hatch-${uid}`;
  const byKey = new Map(nodes.map((n) => [n.key, n]));
  const bindings = new Map(drawing.bindings.map((b) => [b.name, b]));

  const pick = <T extends MimicClassicItem["type"]>(type: T): readonly Read<T>[] =>
    drawing.items.flatMap((item) =>
      item.type === type
        ? [
            {
              item: item as Extract<MimicClassicItem, { type: T }>,
              reader: "source" in item ? classicReader(item.source, byKey, readings, stateMaps) : NO_CLASSIC_READER,
            },
          ]
        : [],
    );

  const plates = pick("plate");
  // The points the plates of one asset show between them, so each marks only its own alarms.
  const assetOf = ({ source }: MimicClassicPlate): string => `${source?.unit ?? ""} ${source?.member ?? 0}`;
  const platedPoints = new Map<string, Set<string>>();
  for (const { item } of plates) {
    const points = platedPoints.get(assetOf(item)) ?? new Set<string>();
    item.rows.forEach((row) => points.add(row.point));
    platedPoints.set(assetOf(item), points);
  }
  const vessels = pick("vessel");
  const equipment = pick("equipment").map(({ item, reader }) => {
    const binding = item.state === undefined ? undefined : bindings.get(item.state);
    const state: ClassicState | null = binding === undefined ? null : deriveClassicState(binding, reader.sample);
    return { item, state, topAlarm: reader.topAlarm, assetCode: reader.assetCode, acknowledged: classicAcknowledged(reader.openAlarms, reader.hiddenAlarms) };
  });
  const breakers = pick("breaker");
  const states = [
    ...equipment.flatMap(({ item, state }) => (state === null ? [] : [`${item.label ?? item.key} ${classicStateText(state)}`])),
    ...breakers.map(({ item, reader }) => `${item.label ?? item.key} ${CLASSIC_BREAKER_TEXT[classicBreakerMain(reader.breaker)]}`),
  ];
  const alarms = new Set(
    [
      ...equipment.map(({ item, topAlarm, acknowledged }) => ({ name: item.label ?? item.key, topAlarm, acknowledged })),
      ...[...breakers, ...vessels].map(({ item, reader }) => ({ name: item.label ?? item.key, topAlarm: reader.topAlarm, acknowledged: classicAcknowledged(reader.openAlarms, reader.hiddenAlarms) })),
      ...plates.map(({ item, reader }) => {
        const own = classicPlateAlarms(reader, new Set(item.rows.map((r) => r.point)), platedPoints.get(assetOf(item)) ?? new Set());
        const topAlarm = own[0] ?? (reader.openAlarms.length === 0 ? reader.topAlarm : null);
        return { name: item.tag ?? item.key, topAlarm, acknowledged: classicAcknowledged(own, reader.hiddenAlarms) };
      }),
    ].flatMap(({ name, topAlarm, acknowledged }) =>
      topAlarm === null ? [] : [`${name}: ${topAlarm.label}, ${topAlarm.message}${classicAcknowledgedText(acknowledged)}`],
    ),
  );
  const { canvas } = drawing;
  const flowOf = (flow: MimicClassicFlow): ClassicFlowState => {
    const read = classicReader(flow.source, byKey, readings, stateMaps);
    return deriveClassicFlow(flow, flow.state === undefined ? undefined : bindings.get(flow.state), read.sample, read.breaker);
  };
  const pipes = drawing.pipes.map((pipe) => {
    const state = combineClassicFlow(mimicClassicPipeFlows({ ...pipe, flowAny: undefined }).map(flowOf), (pipe.flowAny ?? []).map(flowOf));
    return { pipe, state, look: pipeLook(pipe, state), ...classicPipePath(pipe), width: pipe.width ?? CLASSIC_PIPE_W };
  });
  const airOf = new Map(pipes.map(({ pipe, state }) => [pipe.key, state]));
  const flows = pipes.flatMap(({ pipe, state }) => (state === null ? [] : [`${pipe.key.replace(/_/g, " ")} ${CLASSIC_FLOW_TEXT[state]}`]));
  const ariaLabel = [
    title,
    ...(alarms.size === 0 ? [] : [`Alarms: ${[...alarms].join("; ")}`]),
    ...(states.length === 0 ? [] : [`States: ${states.join("; ")}`]),
    ...(flows.length === 0 ? [] : [`Pipes: ${flows.join("; ")}`]),
  ].join(". ");

  return (
    <svg
      data-testid="mimic-classic"
      data-palette={drawing.palette}
      viewBox={`${canvas.x} ${canvas.y} ${canvas.w} ${canvas.h}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={ariaLabel}
      className="h-full w-full"
    >
      <defs>
        <pattern id={hatchId} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0 V5" strokeWidth={2} className="stroke-ink" />
        </pattern>
      </defs>
      <rect x={canvas.x} y={canvas.y} width={canvas.w} height={canvas.h} className="fill-surface" />

      {pick("box").map(({ item }) => (
        <g key={item.key} data-testid="classic-box">
          <rect x={item.x} y={item.y} width={item.w} height={item.h} strokeWidth={1.5} className={item.solid === true ? "fill-ink stroke-ink" : "fill-none stroke-ink"} />
          {item.label === undefined ? null : (
            <text
              x={item.solid === true ? item.x + item.w / 2 : item.x + 6}
              y={item.solid === true ? item.y + item.h / 2 + 3.8 : item.y + 13}
              textAnchor={item.solid === true ? "middle" : "start"}
              fontSize={item.solid === true ? 11 : 10}
              fontWeight={700}
              className={item.solid === true ? "fill-surface" : "fill-ink"}
            >
              {item.label}
            </text>
          )}
        </g>
      ))}

      {vessels.map(({ item, reader }) => (
        <ClassicVessel
          key={item.key}
          item={item}
          sample={item.level === undefined ? null : reader.sample(item.level.point)}
          topAlarm={reader.topAlarm}
          hatchId={hatchId}
          uid={uid}
          air={item.airPipe === undefined ? null : (airOf.get(item.airPipe) ?? null)}
          acknowledged={classicAcknowledged(reader.openAlarms, reader.hiddenAlarms)}
          motion={motion}
        />
      ))}

      {pipes.map(({ pipe, d, width, look }) => (
        <path
          key={pipe.key}
          d={d}
          fill="none"
          strokeWidth={width + 1.8}
          strokeDasharray={look.dash}
          strokeLinejoin="miter"
          className="stroke-ink"
        />
      ))}
      {pipes.map(({ pipe, d, head, width, state, look }) => (
        <g key={pipe.key} data-testid="classic-pipe" data-pipe-key={pipe.key} data-medium={pipe.medium} data-flow={state ?? undefined}>
          {state === null ? null : <title>{`${pipe.key.replace(/_/g, " ")}: ${CLASSIC_FLOW_TEXT[state]}`}</title>}
          {/* The pale colour of a still pipe stands on the surface, not on the dark edge under it. */}
          {state === "still" ? <path d={d} fill="none" strokeWidth={width} strokeDasharray={look.dash} className="stroke-surface" /> : null}
          <path
            d={d}
            fill="none"
            strokeWidth={width}
            strokeLinejoin="miter"
            strokeDasharray={look.dash}
            className={look.line}
          />
          {state === "flowing" && motion ? <FlowDash d={d} from={pipe.key} className="stroke-surface" /> : null}
          {head === null ? null : (
            <path data-testid="classic-arrowhead" d={head} strokeWidth={0.8} className={`${look.head} stroke-ink`} />
          )}
        </g>
      ))}

      {equipment.map(({ item, state, topAlarm, assetCode, acknowledged }) => (
        <ClassicEquipment
          key={item.key}
          item={item}
          state={state}
          topAlarm={topAlarm}
          palette={drawing.palette}
          assetCode={assetCode}
          acknowledged={acknowledged}
          motion={motion}
        />
      ))}

      {breakers.map(({ item, reader }) => (
        <ClassicBreaker key={item.key} item={item} reader={reader} palette={drawing.palette} motion={motion} />
      ))}

      {pick("arrow").map(({ item }) => {
        const { x, y, w, h } = item;
        if (item.direction === "up" || item.direction === "down") {
          const [flat, point] = item.direction === "down" ? [y, y + h] : [y + h, y];
          return (
            <g key={item.key} data-testid="classic-arrow" data-direction={item.direction}>
              <path d={`M${x} ${flat} H${x + w} L${x + w / 2} ${point} Z`} strokeWidth={1.4} className="fill-ink stroke-ink" />
              <text x={x + w + 5} y={y + h / 2 + 3} fontSize={CLASSIC_LABEL_SIZE} fontWeight={700} className="fill-ink">
                {item.text}
              </text>
            </g>
          );
        }
        const tip = h / 2;
        const right = item.direction === "right";
        const d = right
          ? `M${x} ${y} H${x + w - tip} L${x + w} ${y + h / 2} L${x + w - tip} ${y + h} H${x} Z`
          : `M${x + w} ${y} H${x + tip} L${x} ${y + h / 2} L${x + tip} ${y + h} H${x + w} Z`;
        return (
          <g key={item.key} data-testid="classic-arrow" data-direction={item.direction}>
            <path d={d} strokeWidth={1.4} className="fill-well-deep stroke-ink" />
            <text
              x={x + w / 2 + (right ? -tip / 3 : tip / 3)}
              y={y + h / 2 + 3.4}
              textAnchor="middle"
              fontSize={CLASSIC_LABEL_SIZE}
              fontWeight={700}
              className="fill-ink"
            >
              {item.text}
            </text>
          </g>
        );
      })}

      {pick("text").map(({ item }) => (
        <text
          key={item.key}
          data-testid="classic-text"
          x={item.x}
          y={item.y}
          textAnchor={item.anchor ?? "start"}
          fontSize={10}
          fontWeight={700}
          className="fill-ink"
        >
          {item.text}
        </text>
      ))}

      {plates.map(({ item, reader }) => (
        <ClassicPlate key={item.key} item={item} reader={reader} platedPoints={platedPoints.get(assetOf(item))} motion={motion} />
      ))}
    </svg>
  );
}
