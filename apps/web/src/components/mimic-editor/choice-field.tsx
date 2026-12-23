type ChoiceFieldProps = {
  label: string;
  value: string;
  options: readonly { readonly value: string; readonly text: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
};

/** `F4.427` — a labelled select. A value the options do not hold is listed as it is, never dropped. */
export function ChoiceField({ label, value, options, onChange, disabled = false }: ChoiceFieldProps) {
  return (
    <label className="block text-xs font-semibold text-ink-muted">
      {label}
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full surface-field px-2 py-1 text-xs font-normal"
      >
        {options.some((o) => o.value === value) ? null : <option value={value}>{value}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.text}
          </option>
        ))}
      </select>
    </label>
  );
}
