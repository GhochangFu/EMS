import type { MimicClassicBinding, MimicClassicSignal } from "@bms/shared";
import { MIMIC_CLASSIC_BOUNDS } from "@bms/shared/contracts";
import { useState } from "react";

import { addBinding, removeBinding, replaceBinding, UNSET_POINT } from "../../lib/mimic-classic-editor";
import type { EditorLayout } from "../../lib/mimic-editor";
import { ChoiceField } from "./choice-field";
import { DraftField } from "./draft-field";
import { PointSelect } from "./point-select";

type SignalName = "run" | "reverse" | "open" | "closed" | "trip" | "opening" | "closing" | "local" | "manual";
type SignalRow = { readonly name: SignalName; readonly text: string; readonly needed?: boolean };

const MODES: readonly SignalRow[] = [
  { name: "local", text: "Local mode" },
  { name: "manual", text: "Manual remote mode" },
];
const SIGNALS: Readonly<Record<MimicClassicBinding["kind"], readonly SignalRow[]>> = {
  drive: [{ name: "run", text: "Running", needed: true }, { name: "reverse", text: "Running the other way" }, { name: "trip", text: "Tripped" }, ...MODES],
  valve: [
    { name: "open", text: "Open limit", needed: true },
    { name: "closed", text: "Closed limit", needed: true },
    { name: "trip", text: "Motor tripped" },
    { name: "opening", text: "Opening" },
    { name: "closing", text: "Closing" },
    ...MODES,
  ],
};
const BUTTON = "surface-field px-1.5 py-0.5 text-3xs text-ink disabled:opacity-50";

export type ClassicRulesProps = { layout: EditorLayout; onEdit: (edit: (layout: EditorLayout) => EditorLayout) => void };

/**
 * `F4.427` / ADR 0145 (proposed) — the drawing's state rules: which point says running, tripped, open
 * or closed, and at which value. An item names a rule, so a plant's own point names and 0/1 meanings
 * are set once here and never written in code.
 */
export function ClassicRules({ layout, onEdit }: ClassicRulesProps) {
  const bindings = layout.classic?.bindings ?? [];
  const [picked, setPicked] = useState("");
  const rule = bindings.find((b) => b.name === picked) ?? bindings[0];
  const full = bindings.length >= MIMIC_CLASSIC_BOUNDS.maxBindings;

  /** Makes an edit that adds or renames a rule, and stays on that rule; a refused name keeps the old one. */
  function editRule(next: EditorLayout, name: string | undefined): void {
    if (next === layout || name === undefined) return;
    onEdit(() => next);
    setPicked(name);
  }

  function add(kind: MimicClassicBinding["kind"]): void {
    const next = addBinding(layout, kind);
    editRule(next, next.classic?.bindings.at(-1)?.name);
  }

  function setSignal(row: SignalRow, signal: MimicClassicSignal | undefined): void {
    if (rule === undefined || (signal === undefined && row.needed === true)) return;
    onEdit((l) => replaceBinding(l, rule.name, { ...rule, [row.name]: signal } as MimicClassicBinding));
  }

  return (
    <fieldset className="space-y-2" data-testid="classic-rules">
      <legend className="text-xs font-semibold uppercase text-ink-muted">State rules</legend>
      <div className="flex flex-wrap gap-1">
        <button type="button" disabled={full} onClick={() => add("drive")} className={BUTTON}>
          Add drive rule
        </button>
        <button type="button" disabled={full} onClick={() => add("valve")} className={BUTTON}>
          Add valve rule
        </button>
      </div>
      {rule === undefined ? (
        <p className="text-3xs text-ink-muted">No rule yet. A rule says which points give a pump or a valve its state.</p>
      ) : (
        <>
          <ChoiceField label="Edit rule" value={rule.name} onChange={setPicked} options={bindings.map((b) => ({ value: b.name, text: `${b.name} (${b.kind})` }))} />
          <DraftField
            label="Rule name"
            value={rule.name}
            onCommit={(name) => editRule(replaceBinding(layout, rule.name, { ...rule, name: name.trim() }), name.trim())}
          />
          <p className="text-3xs text-ink-muted">Small letters, digits and _ only, starting with a letter.</p>
          {SIGNALS[rule.kind].map((row) => {
            const signal = (rule as Partial<Record<SignalName, MimicClassicSignal>>)[row.name];
            return (
              <div key={row.name} className="grid grid-cols-[1fr_4rem] gap-2">
                <PointSelect
                  label={`${row.text} point`}
                  optional={row.needed !== true}
                  value={signal?.point ?? null}
                  onChange={(point) => setSignal(row, point === null ? undefined : { ...signal, point })}
                />
                {signal === undefined ? null : (
                  <ChoiceField
                    label={`${row.text} at`}
                    value={String(signal.on ?? 1)}
                    onChange={(next) => setSignal(row, { point: signal.point, ...(next === "0" ? { on: 0 as const } : {}) })}
                    options={[
                      { value: "1", text: "1" },
                      { value: "0", text: "0" },
                    ]}
                  />
                )}
              </div>
            );
          })}
          {rule.kind === "drive" ? (
            <ChoiceField
              label="Stopped is drawn"
              value={rule.idleLook ?? "state"}
              onChange={(next) => onEdit((l) => replaceBinding(l, rule.name, { ...rule, idleLook: next === "blue" ? "blue" : undefined }))}
              options={[
                { value: "state", text: "In the stopped colour" },
                { value: "blue", text: "In blue" },
              ]}
            />
          ) : null}
          <button type="button" onClick={() => onEdit((l) => removeBinding(l, rule.name))} className={BUTTON}>
            Remove rule
          </button>
        </>
      )}
      {bindings.some((b) => JSON.stringify(b).includes(UNSET_POINT)) ? <p className="text-3xs text-warning-ink">A rule still needs a point.</p> : null}
    </fieldset>
  );
}
