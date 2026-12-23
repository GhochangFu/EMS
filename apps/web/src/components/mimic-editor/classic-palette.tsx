import { mimicClassicArtSchema } from "@bms/shared/contracts";

import { artLabel, type ClassicNewItem } from "../../lib/mimic-classic-editor";
import { ClassicEquipment } from "../widgets/mimic-classic-equipment";

export type ClassicPaletteProps = {
  onAdd: (item: ClassicNewItem) => void;
  drawing: boolean;
  onToggleDrawing: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  canDelete: boolean;
  onDelete: () => void;
  canDuplicate: boolean;
  onDuplicate: () => void;
};

const BUTTON = "surface-button px-2 py-1 text-xs disabled:opacity-50";
const HEADING = "text-xs font-semibold uppercase text-ink-muted";

const PARTS: readonly { readonly text: string; readonly item: ClassicNewItem }[] = [
  { text: "Tank", item: { type: "vessel", shape: "tank" } },
  { text: "Hopper tank", item: { type: "vessel", shape: "hopper" } },
  { text: "Covered channel", item: { type: "vessel", shape: "channel" } },
  { text: "Value plate", item: { type: "plate" } },
  { text: "Breaker", item: { type: "breaker" } },
  { text: "Direction arrow", item: { type: "arrow" } },
  { text: "Text", item: { type: "text" } },
  { text: "Frame", item: { type: "box" } },
];

/** `F4.427` / ADR 0145 (proposed) — the classic drawing's palette: every artwork as it is drawn, the other parts, and the edit buttons. */
export function ClassicPalette(props: ClassicPaletteProps) {
  const { onAdd, drawing, onToggleDrawing, canUndo, canRedo, onUndo, onRedo, canDelete, onDelete, canDuplicate, onDuplicate } = props;
  return (
    <div className="space-y-3" data-testid="classic-palette">
      <div className="flex flex-wrap gap-1">
        <button type="button" aria-pressed={drawing} onClick={onToggleDrawing} className={`${BUTTON} ${drawing ? "bg-accent text-on-accent" : ""}`}>
          Draw pipe
        </button>
        <button type="button" disabled={!canUndo} onClick={onUndo} className={BUTTON}>
          Undo
        </button>
        <button type="button" disabled={!canRedo} onClick={onRedo} className={BUTTON}>
          Redo
        </button>
        <button type="button" disabled={!canDuplicate} onClick={onDuplicate} className={BUTTON}>
          Duplicate
        </button>
        <button type="button" disabled={!canDelete} onClick={onDelete} className={BUTTON}>
          Delete
        </button>
      </div>
      {drawing ? (
        <p role="status" className="text-xs text-ink-muted">
          Click each corner of the pipe, in flow direction. Double-click or press Enter to finish; Escape drops it.
        </p>
      ) : null}
      <section aria-label="Parts" className="space-y-1">
        <h3 className={HEADING}>Parts</h3>
        <div className="flex flex-wrap gap-1">
          {PARTS.map(({ text, item }) => (
            <button key={text} type="button" onClick={() => onAdd(item)} className={BUTTON}>
              {text}
            </button>
          ))}
        </div>
      </section>
      <section aria-label="Equipment" className="space-y-1">
        <h3 className={HEADING}>Equipment</h3>
        <div className="grid grid-cols-2 gap-1">
          {mimicClassicArtSchema.options.map((art) => (
            <button key={art} type="button" onClick={() => onAdd({ type: "equipment", art })} className={`${BUTTON} flex flex-col items-center gap-1`}>
              <svg viewBox="0 0 56 48" aria-hidden="true" className="h-9 w-full">
                <ClassicEquipment item={{ type: "equipment", key: art, art, x: 4, y: 4, w: 48, h: 40 }} state={null} topAlarm={null} palette="customer" />
              </svg>
              <span>{artLabel(art)}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
