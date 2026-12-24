import type { MimicClassicArt, MimicClassicItem } from "@bms/shared";
import { mimicClassicArtSchema } from "@bms/shared/contracts";

import { artLabel, canRead, fanOutUnit, replaceClassicItem, setItemRole } from "../../lib/mimic-classic-editor";
import { resizable } from "../../lib/mimic-classic-editor-geometry";
import type { EditorLayout } from "../../lib/mimic-editor";
import { CheckField } from "./check-field";
import { ChoiceField } from "./choice-field";
import { ClassicPlateFields } from "./classic-plate-fields";
import { ClassicSourceField } from "./classic-source-field";
import { ClassicVesselFields } from "./classic-vessel-fields";
import { DraftField } from "./draft-field";

export type ClassicItemFieldsProps = {
  layout: EditorLayout;
  item: MimicClassicItem;
  roles: readonly { readonly code: string; readonly label: string }[];
  onEdit: (edit: (layout: EditorLayout) => EditorLayout) => void;
};

const KIND: Readonly<Record<MimicClassicItem["type"], string>> = {
  equipment: "Equipment",
  vessel: "Tank",
  plate: "Value plate",
  breaker: "Breaker",
  arrow: "Direction arrow",
  text: "Text",
  box: "Frame",
};

/** The item with its words changed: a plate's tag, an arrow's or a text's text, or a label. */
function named(item: MimicClassicItem, text: string): MimicClassicItem {
  const said = text.trim() === "" ? undefined : text.trim();
  if (item.type === "plate") return { ...item, tag: said };
  if (item.type === "arrow" || item.type === "text") return { ...item, text: said ?? "" };
  return { ...item, label: said };
}
const wordsOf = (item: MimicClassicItem): string =>
  (item.type === "plate" ? item.tag : item.type === "arrow" || item.type === "text" ? item.text : item.label) ?? "";

/** `F4.427` / ADR 0145 — everything an author can set on one item of a classic drawing. */
export function ClassicItemFields({ layout, item, roles, onEdit }: ClassicItemFieldsProps) {
  const set = (next: MimicClassicItem): void => onEdit((l) => replaceClassicItem(l, next));
  // The contract says which rules an artwork can show; asking it keeps one copy of that table.
  const rules = item.type !== "equipment" ? [] : (layout.classic?.bindings ?? []).filter((b) => item.state === b.name || replaceClassicItem(layout, { ...item, state: b.name }) !== layout);
  const number = (axis: "x" | "y" | "w" | "h", label: string, value: number) => (
    <DraftField
      key={axis}
      label={label}
      type="number"
      value={String(value)}
      onCommit={(text) => /^-?\d+$/.test(text.trim()) && set({ ...item, [axis]: Number(text) } as MimicClassicItem)}
    />
  );
  const sized = resizable(item);
  return (
    <fieldset className="space-y-2" data-testid="classic-item-fields">
      <legend className="text-xs font-semibold uppercase text-ink-muted">
        {KIND[item.type]} · {item.key}
      </legend>
      <DraftField label={item.type === "plate" ? "Tag" : item.type === "arrow" || item.type === "text" ? "Text" : "Label"} value={wordsOf(item)} onCommit={(text) => set(named(item, text))} />
      {item.type === "equipment" ? (
        <ChoiceField
          label="Artwork"
          value={item.art}
          options={mimicClassicArtSchema.options.map((art) => ({ value: art, text: artLabel(art) }))}
          // An artwork that cannot show the item's rule drops the rule: the change must not be refused in silence.
          onChange={(next) =>
            onEdit((l) => {
              const art = next as MimicClassicArt;
              const kept = replaceClassicItem(l, { ...item, art });
              return kept !== l ? kept : replaceClassicItem(l, { ...item, art, state: undefined });
            })
          }
        />
      ) : null}
      {canRead(item) ? (
        <ClassicSourceField
          layout={layout}
          source={item.source}
          roles={roles}
          onRole={(role) => onEdit((l) => setItemRole(l, item.key, role))}
          onMember={(member) =>
            onEdit((l) => {
              if (item.source === undefined) return l;
              const next = replaceClassicItem(l, { ...item, source: { unit: item.source.unit, ...(member === 0 ? {} : { member }) } });
              return member === 0 || next === l ? next : fanOutUnit(next, item.source.unit);
            })
          }
        />
      ) : null}
      {item.type === "equipment" ? (
        <ChoiceField
          label="State rule"
          value={item.state ?? ""}
          onChange={(name) => set({ ...item, state: name === "" ? undefined : name })}
          options={[{ value: "", text: "None (plain artwork)" }, ...rules.map((b) => ({ value: b.name, text: b.name }))]}
        />
      ) : null}
      {item.type === "vessel" ? <ClassicVesselFields vessel={item} pipes={layout.classic?.pipes ?? []} onChange={set} /> : null}
      {item.type === "plate" ? <ClassicPlateFields plate={item} onChange={set} /> : null}
      {item.type === "breaker" ? <CheckField label="ON / OFF / TRIP lamps" checked={item.lamps === true} onChange={(on) => set({ ...item, lamps: on ? true : undefined })} /> : null}
      {item.type === "box" ? <CheckField label="Solid title bar" checked={item.solid === true} onChange={(on) => set({ ...item, solid: on ? true : undefined })} /> : null}
      {item.type === "arrow" ? (
        <ChoiceField
          label="Direction"
          value={item.direction}
          onChange={(next) => (next === "left" || next === "right" || next === "up" || next === "down") && set({ ...item, direction: next })}
          options={["left", "right", "up", "down"].map((v) => ({ value: v, text: v.charAt(0).toUpperCase() + v.slice(1) }))}
        />
      ) : null}
      {item.type === "text" ? (
        <ChoiceField
          label="Text stands"
          value={item.anchor ?? "start"}
          onChange={(next) => (next === "start" || next === "middle" || next === "end") && set({ ...item, anchor: next })}
          options={[
            { value: "start", text: "From its point" },
            { value: "middle", text: "Centred on its point" },
            { value: "end", text: "Up to its point" },
          ]}
        />
      ) : null}
      {item.type === "equipment" || item.type === "vessel" || item.type === "breaker" ? (
        <ChoiceField
          label="Label stands"
          value={item.labelAt ?? ""}
          onChange={(next) => set({ ...item, labelAt: next === "above" || next === "below" || next === "left" || next === "right" ? next : undefined })}
          options={[{ value: "", text: "Default" }, ...["above", "below", "left", "right"].map((v) => ({ value: v, text: v.charAt(0).toUpperCase() + v.slice(1) }))]}
        />
      ) : null}
      {item.type === "equipment" ? (
        <>
          <CheckField label="Mirrored" checked={item.flip === true} onChange={(on) => set({ ...item, flip: on ? true : undefined })} />
          <ChoiceField
            label="Turned"
            value={String(item.turn ?? 0)}
            onChange={(next) => set({ ...item, turn: next === "90" ? 90 : next === "180" ? 180 : next === "270" ? 270 : undefined })}
            options={["0", "90", "180", "270"].map((v) => ({ value: v, text: `${v}°` }))}
          />
        </>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        {number("x", "Left", item.x)}
        {number("y", "Top", item.y)}
        {"w" in item && sized !== "none" ? number("w", "Width", item.w) : null}
        {"h" in item && sized === "both" ? number("h", "Height", item.h) : null}
      </div>
    </fieldset>
  );
}
