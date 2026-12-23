import { useEffect, useRef, useState, type KeyboardEvent } from "react";

const FIELD = "mt-1 w-full surface-field px-2 py-1 text-xs font-normal";
const LABEL = "block text-xs font-semibold text-ink-muted";

type DraftFieldProps = {
  label: string;
  value: string;
  type?: "text" | "number";
  onCommit: (value: string) => void;
};

/**
 * A text or number field holding a local draft until blur or Enter, then committing once: one edit
 * is one Undo step. Out of `inspector.tsx` since `F4.427`, which uses it for the classic drawing too.
 */
export function DraftField({ label, value, type = "text", onCommit }: DraftFieldProps) {
  const [draft, setDraft] = useState(value);
  const [refused, setRefused] = useState(false);
  const [sent, setSent] = useState(0);
  const attempt = useRef<{ readonly draft: string; readonly from: string } | null>(null);

  // Runs after the commit's own render: a field always shows the stored value, so a draft the
  // editor would not take is put back and named, never left standing as if it were saved.
  useEffect(() => {
    const tried = attempt.current;
    attempt.current = null;
    const same = tried !== null && (type === "number" && tried.draft.trim() !== "" ? Number(tried.draft) === Number(value) : tried.draft.trim() === value.trim());
    setRefused(tried !== null && tried.from === value && !same);
    setDraft(value);
  }, [value, sent, type]);

  function commit(): void {
    if (draft !== value) {
      attempt.current = { draft, from: value };
      onCommit(draft);
      setSent((n) => n + 1);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "Enter") {
      commit();
    } else if (event.key === "Escape") {
      setDraft(value);
    }
  }

  return (
    <label className={LABEL}>
      {label}
      <input
        type={type}
        aria-label={label}
        value={draft}
        onChange={(event) => {
          setRefused(false);
          setDraft(event.target.value);
        }}
        onBlur={commit}
        onKeyDown={onKeyDown}
        className={FIELD}
      />
      {refused ? (
        <span role="status" className="block text-3xs font-normal text-warning-ink">
          That value was not taken, so the last one stays.
        </span>
      ) : null}
    </label>
  );
}
