import type { MimicClassicPipe, MimicClassicVessel } from "@bms/shared";
import { mimicClassicFluidSchema } from "@bms/shared/contracts";

import { UNSET_POINT } from "../../lib/mimic-classic-editor";
import { CheckField } from "./check-field";
import { ChoiceField } from "./choice-field";
import { DraftField } from "./draft-field";
import { PointSelect } from "./point-select";

/** "0.2, 0.5" as fractions, or `null` for a list that is not one. */
function fractions(text: string): number[] | null {
  const parts = text.split(",").map((t) => t.trim()).filter((t) => t !== "").map(Number);
  return parts.every((n) => Number.isFinite(n) && n >= 0 && n <= 1) ? parts : null;
}

/** `F4.427` / ADR 0145 — a tank's shape, fluid, level and inner walls. */
export function ClassicVesselFields({ vessel, pipes, onChange }: { vessel: MimicClassicVessel; pipes: readonly MimicClassicPipe[]; onChange: (vessel: MimicClassicVessel) => void }) {
  const { level } = vessel;
  /** One end of the scale moved past the other takes it along, at the same span, so both fields show what is saved. */
  function setLevel(end: { readonly empty: number } | { readonly full: number }): void {
    if (level === undefined) return;
    const next = { ...level, ...end };
    const span = level.full - level.empty;
    if (next.full <= next.empty) Object.assign(next, "empty" in end ? { full: end.empty + span } : { empty: end.full - span });
    onChange({ ...vessel, level: next });
  }

  return (
    <div className="space-y-2">
      <ChoiceField
        label="Shape"
        value={vessel.shape}
        onChange={(next) => (next === "tank" || next === "hopper" || next === "channel") && onChange({ ...vessel, shape: next })}
        options={["tank", "hopper", "channel"].map((v) => ({ value: v, text: v.charAt(0).toUpperCase() + v.slice(1) }))}
      />
      <ChoiceField
        label="Fluid"
        value={vessel.fluid ?? ""}
        onChange={(next) => onChange({ ...vessel, fluid: mimicClassicFluidSchema.options.find((f) => f === next) })}
        options={[{ value: "", text: "None" }, ...mimicClassicFluidSchema.options.map((f) => ({ value: f, text: f.charAt(0).toUpperCase() + f.slice(1) }))]}
      />
      {vessel.source === undefined ? (
        <p className="text-3xs text-ink-muted">Choose the asset it reads to give it a live level.</p>
      ) : (
        <PointSelect
          label="Live level point"
          optional
          value={level === undefined ? null : level.point}
          onChange={(point) => onChange({ ...vessel, level: point === null ? undefined : { empty: 0, full: 5, ...level, point }, fluid: vessel.fluid ?? "water" })}
        />
      )}
      {level === undefined ? (
        <DraftField label="Fixed level (0 to 1)" type="number" value={String(vessel.fill ?? "")} onCommit={(text) => onChange({ ...vessel, fill: text.trim() === "" ? undefined : Number(text) })} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <DraftField label="Reading when empty" type="number" value={String(level.empty)} onCommit={(text) => setLevel({ empty: Number(text) })} />
          <DraftField label="Reading when full" type="number" value={String(level.full)} onCommit={(text) => setLevel({ full: Number(text) })} />
        </div>
      )}
      {level?.point === UNSET_POINT ? <p className="text-3xs text-warning-ink">Choose a level point.</p> : null}
      {(["baffles", "dividers"] as const).map((side) => (
        <DraftField
          key={side}
          label={`${side === "baffles" ? "Baffles" : "Dividers"} (0 to 1, with commas)`}
          value={(vessel[side] ?? []).join(", ")}
          onCommit={(text) => {
            const next = fractions(text);
            if (next !== null) onChange({ ...vessel, [side]: next.length === 0 ? undefined : next });
          }}
        />
      ))}
      <CheckField label="Hatched walls" checked={vessel.hatched === true} onChange={(on) => onChange({ ...vessel, hatched: on ? true : undefined })} />
      <CheckField label="Air diffusers on the floor" checked={vessel.diffusers === true} onChange={(on) => onChange({ ...vessel, diffusers: on ? true : undefined, airPipe: on ? vessel.airPipe : undefined })} />
      {vessel.diffusers !== true ? null : (
        <ChoiceField
          label="Bubbles while this pipe flows"
          value={vessel.airPipe ?? ""}
          onChange={(next) => onChange({ ...vessel, airPipe: next === "" ? undefined : next })}
          options={[{ value: "", text: "No bubbles" }, ...pipes.map((p) => ({ value: p.key, text: p.key }))]}
        />
      )}
    </div>
  );
}
