import { useQuery } from "@tanstack/react-query";

import { fetchAdminPointKeys } from "../../api/admin/point-keys";
import { UNSET_POINT } from "../../lib/mimic-classic-editor";
import { ChoiceField } from "./choice-field";

type PointSelectProps = {
  label: string;
  /** `null` offers "None" first, for a signal the rule may leave out. */
  value: string | null;
  onChange: (point: string | null) => void;
  optional?: boolean;
};

/**
 * `F4.427` — one point key out of the active catalog (the read `point-list-field.tsx` makes, under
 * the same query key). A key the catalog does not hold keeps its row and says so.
 */
export function PointSelect({ label, value, onChange, optional = false }: PointSelectProps) {
  const catalogQ = useQuery({ queryKey: ["admin", "point-keys", "true"], queryFn: () => fetchAdminPointKeys("true") });
  const items = catalogQ.data?.items ?? [];
  const strange = value !== null && value !== UNSET_POINT && !items.some((item) => item.code === value);
  return (
    <ChoiceField
      label={label}
      value={value === UNSET_POINT ? "" : (value ?? "")}
      onChange={(next) => {
        if (next !== "" || optional) onChange(next === "" ? null : next);
      }}
      options={[
        { value: "", text: optional ? "None" : "Choose a point…" },
        ...(strange ? [{ value, text: catalogQ.data === undefined ? value : `${value} (not in the catalog)` }] : []),
        ...items.map((item) => ({ value: item.code, text: `${item.name} · ${item.code}` })),
      ]}
    />
  );
}
