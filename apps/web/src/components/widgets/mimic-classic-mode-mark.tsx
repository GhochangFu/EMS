/** `F4.427` / ADR 0145 (proposed) — the mode marker, 11 pixels square: a red crossed box is local, a hand is manual remote. */
export function ClassicModeMark({ mode }: { readonly mode: "local" | "manual" }) {
  return mode === "local" ? (
    <path d="M1 1 H10 V10 H1 Z M1 1 L10 10 M10 1 L1 10" strokeWidth={1.6} className="fill-surface stroke-critical" />
  ) : (
    <path
      d="M3 11 V8 L0.8 5.6 L1.8 4.6 L3.2 5.8 V1.6 H4.6 V0.6 H6 V1.2 H7.4 V2 H8.8 V8 L8 11 Z M4.6 1.6 V5.4 M6 1.2 V5.4 M7.4 2 V5.4"
      strokeWidth={0.9}
      className="fill-surface stroke-ink"
    />
  );
}
