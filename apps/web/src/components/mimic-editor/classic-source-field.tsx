import type { MimicClassicSource } from "@bms/shared";

import type { EditorLayout } from "../../lib/mimic-editor";
import { ChoiceField } from "./choice-field";
import { DraftField } from "./draft-field";

type ClassicSourceFieldProps = {
  layout: EditorLayout;
  source: MimicClassicSource | undefined;
  /** `GET /api/v1/vocabularies`' asset roles, never a hand-kept list. */
  roles: readonly { readonly code: string; readonly label: string }[];
  /** `null`: the item reads nothing and says "no signal configured". */
  onRole: (roleCode: string | null) => void;
  /** Which asset of the role, 0 first. */
  onMember: (member: number) => void;
};

/**
 * `F4.427` / ADR 0145 (proposed) — which asset an item or a pipe's flow reads: a role of the
 * dashboard's asset group, and which one when the group holds several. Items may share a role.
 */
export function ClassicSourceField({ layout, source, roles, onRole, onMember }: ClassicSourceFieldProps) {
  const unit = source === undefined ? undefined : layout.nodes.find((n) => n.key === source.unit);
  const role = unit?.roleCode ?? "";
  return (
    <div className="space-y-2">
      <ChoiceField
        label="Reads asset role"
        value={role}
        onChange={(code) => onRole(code === "" ? null : code)}
        options={[{ value: "", text: "None" }, ...roles.map((r) => ({ value: r.code, text: `${r.label} · ${r.code}` }))]}
      />
      {source !== undefined && role === "" ? (
        <p role="status" className="text-3xs text-warning-ink">
          {`"${unit?.label ?? source.unit}" has no role yet, so this shows no signal.`}
        </p>
      ) : null}
      {source === undefined ? null : (
        <DraftField
          label="Which asset of the role (1 first)"
          type="number"
          value={String((source.member ?? 0) + 1)}
          onCommit={(text) => {
            const place = Number(text);
            if (Number.isInteger(place) && place >= 1 && place <= 16) onMember(place - 1);
          }}
        />
      )}
    </div>
  );
}
