import { useState } from "react";

import type { MimicClassicPipe } from "@bms/shared";
import { MIMIC_CLASSIC_BOUNDS, mimicClassicMediumSchema } from "@bms/shared/contracts";

import { replaceClassicPipe, rerouteClassicPipe } from "../../lib/mimic-classic-editor";
import { movePoint, removePoint } from "../../lib/mimic-classic-route";
import type { EditorLayout } from "../../lib/mimic-editor";
import { CheckField } from "./check-field";
import { ChoiceField } from "./choice-field";
import { ClassicFlowFields } from "./classic-flow-fields";
import { DraftField } from "./draft-field";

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

/** `F4.427` / ADR 0145 — a pipe's colour, look, flow sources and corners. */
export function ClassicPipeFields({ layout, pipe, roles, onEdit }: ClassicPipeFieldsProps) {
  const set = (next: MimicClassicPipe): void => onEdit((l) => replaceClassicPipe(l, next));
  /** The place a source is being added at: its row shows until one is stored there, so a refused one stays open. */
  const [adding, setAdding] = useState<{ readonly list: "flowAll" | "flowAny"; readonly at: number } | null>(null);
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

      <ClassicFlowFields layout={layout} pipe={pipe} place={{ list: "flow" }} roles={roles} onEdit={onEdit} />
      {(["flowAll", "flowAny"] as const).map((list) => {
        const flows = pipe[list] ?? [];
        return (
          <div key={list} className="space-y-2">
            {flows.map((_, at) => (
              <ClassicFlowFields key={at} layout={layout} pipe={pipe} place={{ list, at }} roles={roles} onEdit={onEdit} />
            ))}
            {adding?.list === list && adding.at === flows.length ? (
              <ClassicFlowFields layout={layout} pipe={pipe} place={{ list, at: flows.length }} roles={roles} onEdit={onEdit} />
            ) : (
              <button type="button" disabled={flows.length >= MIMIC_CLASSIC_BOUNDS.maxFlowSources} onClick={() => setAdding({ list, at: flows.length })} className={BUTTON}>
                {list === "flowAll" ? "Add a source it also needs" : "Add a source that can feed it"}
              </button>
            )}
          </div>
        );
      })}
      <p className="text-3xs text-ink-muted">A line moves when its own source and each one it also needs carry flow, and at least one that can feed it does.</p>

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
