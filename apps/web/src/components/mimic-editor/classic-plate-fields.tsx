import type { MimicClassicPlate, MimicClassicPlateRow } from "@bms/shared";
import { MIMIC_CLASSIC_BOUNDS, mimicClassicLampSchema } from "@bms/shared/contracts";

import { UNSET_POINT } from "../../lib/mimic-classic-editor";
import { CheckField } from "./check-field";
import { ChoiceField } from "./choice-field";
import { DraftField } from "./draft-field";
import { PointSelect } from "./point-select";

const BUTTON = "surface-field px-1.5 py-0.5 text-3xs text-ink disabled:opacity-50";
const optional = (text: string): string | undefined => (text.trim() === "" ? undefined : text.trim());

/** How a row shows its point. */
const lookOf = (row: MimicClassicPlateRow): string => (row.lamp !== undefined ? row.lamp : row.words !== undefined ? "words" : "number");

function withLook(row: MimicClassicPlateRow, look: string): MimicClassicPlateRow {
  const plain = { ...row, lamp: undefined, words: undefined };
  if (look === "status" || look === "alarm") return { ...plain, lamp: look };
  return look === "words" ? { ...plain, words: { zero: "OFF", one: "ON" } } : plain;
}

/** `F4.427` / ADR 0145 (proposed) — a value plate's rows and limit lamps. */
export function ClassicPlateFields({ plate, onChange }: { plate: MimicClassicPlate; onChange: (plate: MimicClassicPlate) => void }) {
  const { rows } = plate;
  const setRow = (index: number, patch: Partial<MimicClassicPlateRow>): void =>
    onChange({ ...plate, rows: rows.map((r, i) => (i === index ? { ...r, ...patch } : r)) });
  const swap = (index: number): void => {
    const next = [...rows];
    const [a, b] = [next[index], next[index + 1]];
    if (a === undefined || b === undefined) return;
    next[index] = b;
    next[index + 1] = a;
    onChange({ ...plate, rows: next });
  };
  const lamps = plate.lamps ?? [];
  return (
    <div className="space-y-3">
      {rows.map((row, i) => {
        const n = i + 1;
        const look = lookOf(row);
        return (
          <fieldset key={i} aria-label={`Row ${n}`} className="space-y-1 rounded border border-line p-2">
            <legend className="text-3xs font-semibold uppercase text-ink-muted">Row {n}</legend>
            <PointSelect label={`Row ${n} point`} value={row.point} onChange={(point) => point !== null && setRow(i, { point })} />
            <div className="grid grid-cols-2 gap-2">
              <DraftField label={`Row ${n} label`} value={row.label ?? ""} onCommit={(text) => setRow(i, { label: optional(text) })} />
              <DraftField label={`Row ${n} unit`} value={row.unit ?? ""} onCommit={(text) => setRow(i, { unit: optional(text) })} />
              <DraftField
                label={`Row ${n} decimals`}
                type="number"
                value={row.decimals === undefined ? "" : String(row.decimals)}
                onCommit={(text) => setRow(i, { decimals: text.trim() === "" ? undefined : Number(text) })}
              />
              <ChoiceField
                label={`Row ${n} shows`}
                value={look}
                onChange={(next) => onChange({ ...plate, rows: rows.map((r, j) => (j === i ? withLook(r, next) : r)) })}
                options={[
                  { value: "number", text: "Number" },
                  { value: "words", text: "Words for 0 and 1" },
                  { value: "status", text: "Status lamp" },
                  { value: "alarm", text: "Alarm lamp" },
                ]}
              />
              {row.words === undefined ? null : (
                <>
                  <DraftField label={`Row ${n} word for 0`} value={row.words.zero} onCommit={(zero) => setRow(i, { words: { zero, one: row.words?.one ?? "ON" } })} />
                  <DraftField label={`Row ${n} word for 1`} value={row.words.one} onCommit={(one) => setRow(i, { words: { zero: row.words?.zero ?? "OFF", one } })} />
                </>
              )}
              <ChoiceField
                label={`Row ${n} phase colour`}
                value={row.phase ?? ""}
                onChange={(next) => setRow(i, { phase: next === "r" || next === "y" || next === "b" ? next : undefined })}
                options={[
                  { value: "", text: "None" },
                  { value: "r", text: "Red phase" },
                  { value: "y", text: "Yellow phase" },
                  { value: "b", text: "Blue phase" },
                ]}
              />
            </div>
            <div className="flex gap-1">
              <button type="button" aria-label={`Move row ${n} up`} disabled={i === 0} onClick={() => swap(i - 1)} className={BUTTON}>
                Up
              </button>
              <button type="button" aria-label={`Move row ${n} down`} disabled={i === rows.length - 1} onClick={() => swap(i)} className={BUTTON}>
                Down
              </button>
              <button type="button" aria-label={`Remove row ${n}`} disabled={rows.length === 1} onClick={() => onChange({ ...plate, rows: rows.filter((_, j) => j !== i) })} className={BUTTON}>
                Remove
              </button>
            </div>
          </fieldset>
        );
      })}
      <button
        type="button"
        disabled={rows.length >= MIMIC_CLASSIC_BOUNDS.maxPlateRows}
        onClick={() => onChange({ ...plate, rows: [...rows, { point: UNSET_POINT }] })}
        className={BUTTON}
      >
        Add row
      </button>
      <CheckField label="Rows side by side" checked={plate.across === true} onChange={(on) => onChange({ ...plate, across: on ? true : undefined })} />
      <fieldset className="space-y-1">
        <legend className="text-xs font-semibold text-ink-muted">Limit lamps</legend>
        <p className="text-3xs text-ink-muted">Lit by the open alarms on the first row&apos;s point. The alarm rules hold the limits.</p>
        <div className="flex gap-3">
          {mimicClassicLampSchema.options.map((code) => (
            <CheckField
              key={code}
              label={code}
              checked={lamps.includes(code)}
              onChange={(on) => {
                const next = mimicClassicLampSchema.options.filter((c) => (c === code ? on : lamps.includes(c)));
                onChange({ ...plate, lamps: next.length === 0 ? undefined : next });
              }}
            />
          ))}
        </div>
      </fieldset>
    </div>
  );
}
