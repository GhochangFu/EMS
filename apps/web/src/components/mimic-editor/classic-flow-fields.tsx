import type { MimicClassicFlow, MimicClassicPipe } from "@bms/shared";

import { fanOutUnit, readRole, setPipeFlow, UNSET_POINT, type PipeFlowPlace } from "../../lib/mimic-classic-editor";
import type { EditorLayout } from "../../lib/mimic-editor";
import { ChoiceField } from "./choice-field";
import { ClassicSourceField } from "./classic-source-field";
import { PointSelect } from "./point-select";

type ClassicFlowFieldsProps = {
  layout: EditorLayout;
  pipe: MimicClassicPipe;
  place: PipeFlowPlace;
  roles: readonly { readonly code: string; readonly label: string }[];
  onEdit: (edit: (layout: EditorLayout) => EditorLayout) => void;
};

const TITLE: Readonly<Record<PipeFlowPlace["list"], string>> = { flow: "Flow comes from", flowAll: "It also needs", flowAny: "Can be fed by" };

/** `F4.427` / ADR 0145 — one flow source of a pipe: the asset it reads, and what "carries flow" means for it. */
export function ClassicFlowFields({ layout, pipe, place, roles, onEdit }: ClassicFlowFieldsProps) {
  const flow = place.list === "flow" ? pipe.flow : pipe[place.list]?.[place.at];
  const title = place.list === "flow" ? TITLE.flow : `${TITLE[place.list]} ${place.at + 1}`;
  const rules = layout.classic?.bindings ?? [];
  const how = flow === undefined ? "" : flow.breaker === true ? "breaker" : flow.signal !== undefined ? "signal" : (flow.state ?? "");
  const set = (next: MimicClassicFlow | undefined): void => onEdit((l) => setPipeFlow(l, pipe.key, place, next));
  function setRole(role: string | null): void {
    if (role === null) {
      set(undefined);
      return;
    }
    onEdit((l) => {
      const read = readRole(l, role);
      if (read.source === null) return l;
      const first = rules[0]?.name;
      const by = first === undefined ? { signal: { point: UNSET_POINT } } : { state: first };
      const next = setPipeFlow(read.layout, pipe.key, place, flow === undefined ? { source: read.source, ...by } : { ...flow, source: read.source });
      return next === read.layout ? l : next;
    });
  }
  return (
    <fieldset aria-label={title} className="space-y-2 rounded border border-line p-2">
      <legend className="text-3xs font-semibold uppercase text-ink-muted">{title}</legend>
      <ClassicSourceField
        layout={layout}
        source={flow?.source}
        roles={roles}
        onRole={setRole}
        onMember={(member) =>
          onEdit((l) => {
            if (flow === undefined) return l;
            const next = setPipeFlow(l, pipe.key, place, { ...flow, source: { unit: flow.source.unit, ...(member === 0 ? {} : { member }) } });
            return member === 0 || next === l ? next : fanOutUnit(next, flow.source.unit);
          })
        }
      />
      {flow !== undefined ? (
        <ChoiceField
          label="Flows while"
          value={how}
          onChange={(next) => {
            const { source } = flow;
            set(next === "breaker" ? { source, breaker: true } : next === "signal" ? { source, signal: { point: UNSET_POINT } } : { source, state: next });
          }}
          options={[
            ...rules.map((b) => ({ value: b.name, text: b.kind === "drive" ? `Running, by rule "${b.name}"` : `Open, by rule "${b.name}"` })),
            { value: "signal", text: "One point is on" },
            { value: "breaker", text: "Its breaker is closed" },
          ]}
        />
      ) : place.list === "flow" ? (
        <p className="text-3xs text-ink-muted">With no source at all the pipe keeps its colour and never moves.</p>
      ) : null}
      {flow?.signal === undefined ? null : (
        <>
          <PointSelect label="Flow point" value={flow.signal.point} onChange={(point) => point !== null && set({ source: flow.source, signal: { ...flow.signal, point } })} />
          <ChoiceField
            label="Flow is on at"
            value={String(flow.signal.on ?? 1)}
            onChange={(next) => set({ source: flow.source, signal: { point: flow.signal?.point ?? UNSET_POINT, on: next === "0" ? 0 : 1 } })}
            options={[
              { value: "1", text: "1" },
              { value: "0", text: "0" },
            ]}
          />
        </>
      )}
    </fieldset>
  );
}
