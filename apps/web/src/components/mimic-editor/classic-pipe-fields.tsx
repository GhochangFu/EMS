import type { MimicClassicPipe } from "@bms/shared";
import { MIMIC_CLASSIC_BOUNDS, mimicClassicMediumSchema } from "@bms/shared/contracts";

import { fanOutUnit, readRole, replaceClassicPipe, rerouteClassicPipe, UNSET_POINT } from "../../lib/mimic-classic-editor";
import { movePoint, removePoint } from "../../lib/mimic-classic-route";
import type { EditorLayout } from "../../lib/mimic-editor";
import { CheckField } from "./check-field";
import { ChoiceField } from "./choice-field";
import { ClassicSourceField } from "./classic-source-field";
import { DraftField } from "./draft-field";
import { PointSelect } from "./point-select";

export type ClassicPipeFieldsProps = {
  layout: EditorLayout;
  pipe: MimicClassicPipe;
  roles: readonly { readonly code: string; readonly label: string }[];
  onEdit: (edit: (layout: EditorLayout) => EditorLayout) => void;
};

const MEDIUM: Readonly<Record<MimicClassicPipe["medium"], string>> = {
  process: "Process (green)",
  process_dark: "Pumped process (dark green)",
  chlorine: "Chlorine (yellow)",
  sludge: "Sludge (red)",
  decant: "Decant (light blue)",
  black: "Air or other (black)",
};
const BUTTON = "surface-field px-1.5 py-0.5 text-3xs text-ink disabled:opacity-50";

/** `F4.427` / ADR 0145 (proposed) — a pipe's colour, look, flow source and corners. */
export function ClassicPipeFields({ layout, pipe, roles, onEdit }: ClassicPipeFieldsProps) {
  const set = (next: MimicClassicPipe): void => onEdit((l) => replaceClassicPipe(l, next));
  const { flow } = pipe;
  const rules = layout.classic?.bindings ?? [];
  const how = flow === undefined ? "" : flow.breaker === true ? "breaker" : flow.signal !== undefined ? "signal" : (flow.state ?? "");
  const setRole = (role: string | null): void =>
    onEdit((l) => {
      if (role === null) return replaceClassicPipe(l, { ...pipe, flow: undefined });
      const read = readRole(l, role);
      if (read.source === null) return l;
      const first = rules[0]?.name;
      const by = first === undefined ? { signal: { point: UNSET_POINT } } : { state: first };
      const next = replaceClassicPipe(read.layout, { ...pipe, flow: flow === undefined ? { source: read.source, ...by } : { ...flow, source: read.source } });
      return next === read.layout ? l : next;
    });
  return (
    <fieldset className="space-y-2" data-testid="classic-pipe-fields">
      <legend className="text-xs font-semibold uppercase text-ink-muted">Pipe · {pipe.key}</legend>
      <ChoiceField
        label="Pipe colour"
        value={pipe.medium}
        onChange={(next) => {
          const medium = mimicClassicMediumSchema.options.find((m) => m === next);
          if (medium !== undefined) set({ ...pipe, medium });
        }}
        options={mimicClassicMediumSchema.options.map((m) => ({ value: m, text: MEDIUM[m] }))}
      />
      <DraftField label="Pipe width" type="number" value={String(pipe.width ?? 5)} onCommit={(text) => set({ ...pipe, width: Number(text) })} />
      <CheckField label="Dashed" checked={pipe.dashed === true} onChange={(on) => set({ ...pipe, dashed: on ? true : undefined })} />
      <CheckField label="Arrowhead at the end" checked={pipe.arrow === true} onChange={(on) => set({ ...pipe, arrow: on ? true : undefined })} />

      <fieldset className="space-y-2 rounded border border-line p-2">
        <legend className="text-3xs font-semibold uppercase text-ink-muted">Flow comes from</legend>
        <ClassicSourceField
          layout={layout}
          source={flow?.source}
          roles={roles}
          onRole={setRole}
          onMember={(member) =>
            onEdit((l) => {
              if (flow === undefined) return l;
              const next = replaceClassicPipe(l, { ...pipe, flow: { ...flow, source: { unit: flow.source.unit, ...(member === 0 ? {} : { member }) } } });
              return member === 0 || next === l ? next : fanOutUnit(next, flow.source.unit);
            })
          }
        />
        {flow === undefined ? (
          <p className="text-3xs text-ink-muted">With no source the pipe keeps its colour and never moves.</p>
        ) : (
          <ChoiceField
            label="Flows while"
            value={how}
            onChange={(next) => {
              const { source } = flow;
              set({ ...pipe, flow: next === "breaker" ? { source, breaker: true } : next === "signal" ? { source, signal: { point: UNSET_POINT } } : { source, state: next } });
            }}
            options={[
              ...rules.map((b) => ({ value: b.name, text: b.kind === "drive" ? `Running, by rule "${b.name}"` : `Open, by rule "${b.name}"` })),
              { value: "signal", text: "One point is on" },
              { value: "breaker", text: "Its breaker is closed" },
            ]}
          />
        )}
        {flow?.signal === undefined ? null : (
          <>
            <PointSelect label="Flow point" value={flow.signal.point} onChange={(point) => point !== null && set({ ...pipe, flow: { source: flow.source, signal: { ...flow.signal, point } } })} />
            <ChoiceField
              label="Flow is on at"
              value={String(flow.signal.on ?? 1)}
              onChange={(next) => set({ ...pipe, flow: { source: flow.source, signal: { point: flow.signal?.point ?? UNSET_POINT, on: next === "0" ? 0 : 1 } } })}
              options={[
                { value: "1", text: "1" },
                { value: "0", text: "0" },
              ]}
            />
          </>
        )}
      </fieldset>

      <fieldset className="space-y-1">
        <legend className="text-xs font-semibold text-ink-muted">Corners</legend>
        {pipe.points.map((p, i) => (
          <div key={i} className="flex items-end gap-1">
            {(["x", "y"] as const).map((axis) => (
              <DraftField
                key={axis}
                label={`${i + 1} ${axis}`}
                type="number"
                value={String(p[axis])}
                onCommit={(text) =>
                  /^-?\d+$/.test(text.trim()) && onEdit((l) => rerouteClassicPipe(l, pipe.key, (points) => movePoint(points, i, { ...p, [axis]: Number(text) })))
                }
              />
            ))}
            <button type="button" aria-label={`Remove corner ${i + 1}`} disabled={pipe.points.length <= 2} onClick={() => onEdit((l) => rerouteClassicPipe(l, pipe.key, (points) => removePoint(points, i)))} className={BUTTON}>
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          disabled={pipe.points.length >= MIMIC_CLASSIC_BOUNDS.maxPipePoints - 1}
          onClick={() =>
            onEdit((l) =>
              rerouteClassicPipe(l, pipe.key, (points) => {
                const last = points.at(-1);
                const before = points.at(-2);
                if (last === undefined || before === undefined) return points;
                // On from the end, at a right angle, so the new corner is one of its own.
                return [...points, before.y === last.y ? { x: last.x, y: last.y + 30 } : { x: last.x + 30, y: last.y }];
              }),
            )
          }
          className={BUTTON}
        >
          Extend pipe
        </button>
      </fieldset>
    </fieldset>
  );
}
