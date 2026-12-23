import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { fetchVocabularies, vocabulariesQueryKey } from "../../api/vocabularies";
import { removeClassic, startBlankClassic, startFromTemplate } from "../../lib/mimic-classic-editor";
import { CLASSIC_TEMPLATE } from "../../lib/mimic-classic-template";
import type { EditorLayout } from "../../lib/mimic-editor";

type ClassicStartProps = { layout: EditorLayout; onEdit: (edit: (layout: EditorLayout) => EditorLayout) => void };

const BUTTON = "surface-button px-2 py-1 text-xs disabled:opacity-50";

/**
 * `F4.427` / ADR 0145 (proposed) — the drawing-style switch over the canvas: unit cards, a blank
 * classic drawing, or one of the sample views. Every choice is one edit, so Undo takes it back.
 */
export function ClassicStart({ layout, onEdit }: ClassicStartProps) {
  const vocabQ = useQuery({ queryKey: vocabulariesQueryKey, queryFn: fetchVocabularies });
  const roles = vocabQ.data?.assetRoles;
  const [slug, setSlug] = useState(CLASSIC_TEMPLATE[0]?.slug ?? "");
  const view = CLASSIC_TEMPLATE.find((v) => v.slug === slug);
  const classic = layout.classic !== undefined;
  return (
    <div role="group" aria-label="Drawing style" className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
      <span className="font-semibold">{classic ? "Classic SCADA drawing" : "Unit cards"}</span>
      {classic ? (
        <button type="button" onClick={() => onEdit(removeClassic)} className={BUTTON}>
          Back to unit cards
        </button>
      ) : (
        <button type="button" onClick={() => onEdit(startBlankClassic)} className={BUTTON}>
          Blank classic drawing
        </button>
      )}
      <select aria-label="Sample view" value={slug} onChange={(event) => setSlug(event.target.value)} className="surface-field px-2 py-1 text-xs">
        {CLASSIC_TEMPLATE.map((v) => (
          <option key={v.slug} value={v.slug}>
            {v.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        // Without the role list every unit would start with no role.
        disabled={view === undefined || roles === undefined}
        onClick={() => {
          if (view !== undefined && roles !== undefined) onEdit((l) => startFromTemplate(l, view, new Set(roles.map((r) => r.code))));
        }}
        className={BUTTON}
      >
        {classic ? "Replace with sample view" : "Start from sample view"}
      </button>
    </div>
  );
}
