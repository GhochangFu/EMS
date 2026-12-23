import { useQuery } from "@tanstack/react-query";

import { fetchVocabularies, vocabulariesQueryKey } from "../../api/vocabularies";
import { patchClassic, removeUnreadUnits, unreadUnits, type ClassicSelection } from "../../lib/mimic-classic-editor";
import type { EditorLayout, EditorLayoutPatch } from "../../lib/mimic-editor";
import { ChoiceField } from "./choice-field";
import { ClassicItemFields } from "./classic-item-fields";
import { ClassicPipeFields } from "./classic-pipe-fields";
import { ClassicRules } from "./classic-rules";
import { DraftField } from "./draft-field";
import type { InspectorOrganization } from "./inspector";

export type ClassicInspectorProps = {
  layout: EditorLayout;
  selected: ClassicSelection | null;
  onEdit: (edit: (layout: EditorLayout) => EditorLayout) => void;
  onLayoutChange: (patch: EditorLayoutPatch) => void;
  /** Present on a new layout only, as on the card inspector. */
  organization?: InspectorOrganization;
};

/** `F4.427` / ADR 0145 (proposed) — the classic drawing's inspector: the selection first, then the drawing and its rules. */
export function ClassicInspector({ layout, selected, onEdit, onLayoutChange, organization }: ClassicInspectorProps) {
  const vocabQ = useQuery({ queryKey: vocabulariesQueryKey, queryFn: fetchVocabularies });
  const roles = vocabQ.data?.assetRoles ?? [];
  const drawing = layout.classic;
  if (drawing === undefined) return null;
  const item = selected?.kind === "item" ? drawing.items.find((i) => i.key === selected.key) : undefined;
  const pipe = selected?.kind === "pipe" ? drawing.pipes.find((p) => p.key === selected.key) : undefined;
  const unread = unreadUnits(layout).length;
  const size = (side: "w" | "h", label: string) => (
    <DraftField
      label={label}
      type="number"
      value={String(drawing.canvas[side])}
      onCommit={(text) => /^\d+$/.test(text.trim()) && onEdit((l) => patchClassic(l, { canvas: { ...drawing.canvas, [side]: Number(text) } }))}
    />
  );
  return (
    <div className="space-y-4" data-testid="classic-inspector">
      {item !== undefined ? (
        <ClassicItemFields key={item.key} layout={layout} item={item} roles={roles} onEdit={onEdit} />
      ) : pipe !== undefined ? (
        <ClassicPipeFields key={pipe.key} layout={layout} pipe={pipe} roles={roles} onEdit={onEdit} />
      ) : (
        <p className="text-xs text-ink-muted">Select an item or a pipe to edit it.</p>
      )}
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase text-ink-muted">Drawing</legend>
        {organization === undefined ? null : (
          <ChoiceField
            label="Organization"
            value={organization.value}
            onChange={organization.onChange}
            options={[{ value: "", text: "Select an organization…" }, ...organization.options.map((o) => ({ value: o.id, text: o.label }))]}
          />
        )}
        <DraftField label="Name" value={layout.name} onCommit={(name) => onLayoutChange({ name })} />
        <DraftField label="Slug" value={layout.slug} onCommit={(slug) => onLayoutChange({ slug })} />
        <ChoiceField
          label="State colours"
          value={drawing.palette}
          onChange={(next) => (next === "customer" || next === "product") && onEdit((l) => patchClassic(l, { palette: next }))}
          options={[
            { value: "customer", text: "Old SCADA: running red, stopped green" },
            { value: "product", text: "Product: running green" },
          ]}
        />
        <div className="grid grid-cols-2 gap-2">
          {size("w", "Drawing width")}
          {size("h", "Drawing height")}
        </div>
        {unread === 0 ? null : (
          <button type="button" onClick={() => onEdit(removeUnreadUnits)} className="surface-field px-1.5 py-0.5 text-3xs text-ink">
            {`Remove ${unread} unused unit(s)`}
          </button>
        )}
      </fieldset>
      <ClassicRules layout={layout} onEdit={onEdit} />
    </div>
  );
}
