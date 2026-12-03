import { BACNET_OBJECT_TYPES } from "@bms/shared";
import type { BacnetObjectType } from "@bms/shared";

import type { BacnetRowDraft } from "./device-profile-row-drafts";

type DeviceProfileBacnetRowsProps = {
  rows: readonly BacnetRowDraft[];
  /** The messages to show under each row, in order; the editor decides when a row's show. */
  messages: readonly (readonly string[])[];
  onChange: (key: number, patch: Partial<BacnetRowDraft>) => void;
  onRemove: (key: number) => void;
};

/**
 * `F1.3` (ADR 0143 decision 13, plan T8.1) — a BACnet profile's points as
 * table rows: source key, object type, instance, scale, offset and unit. The
 * read is always `present-value` (Q6), so a point names an object and nothing
 * else. The editor holds the rows and checks them with `bacnetPointSchema`
 * and `bacnetPointsSchema`; this component renders them and the messages it
 * is handed.
 */
export function DeviceProfileBacnetRows({
  rows,
  messages,
  onChange,
  onRemove,
}: DeviceProfileBacnetRowsProps) {
  const cell = "px-1 py-1";
  const input = "w-full surface-field px-2 py-1 text-xs";

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs uppercase text-ink-muted">
            <th className="px-1 py-2">#</th>
            <th className="px-1 py-2">Source key</th>
            <th className="px-1 py-2">Object type</th>
            <th className="px-1 py-2">Instance</th>
            <th className="px-1 py-2">Scale</th>
            <th className="px-1 py-2">Offset</th>
            <th className="px-1 py-2">Unit</th>
            <th className="px-1 py-2">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        {rows.map((row, index) => {
          const n = index + 1;
          const shown = messages[index] ?? [];
          const invalid = shown.length > 0;
          return (
            <tbody
              key={row.key}
              data-point-row={n}
              data-invalid={invalid ? "true" : undefined}
              className="border-b border-well-deep"
            >
              <tr>
                <td className={`${cell} font-mono text-xs text-ink-muted`}>
                  {n}
                </td>
                <td className={cell}>
                  <input
                    aria-label={`Source key, row ${n}`}
                    className={`${input} font-mono`}
                    value={row.sourceKey}
                    onChange={(event) =>
                      onChange(row.key, { sourceKey: event.target.value })
                    }
                  />
                </td>
                <td className={cell}>
                  <select
                    aria-label={`Object type, row ${n}`}
                    className={input}
                    value={row.objectType}
                    onChange={(event) =>
                      onChange(row.key, {
                        objectType: event.target.value as BacnetObjectType,
                      })
                    }
                  >
                    {BACNET_OBJECT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </td>
                <td className={cell}>
                  <input
                    type="number"
                    aria-label={`Instance, row ${n}`}
                    className={`${input} font-mono`}
                    value={row.objectInstance}
                    onChange={(event) =>
                      onChange(row.key, { objectInstance: event.target.value })
                    }
                  />
                </td>
                <td className={cell}>
                  <input
                    type="number"
                    step="any"
                    aria-label={`Scale, row ${n}`}
                    className={input}
                    value={row.scale}
                    onChange={(event) =>
                      onChange(row.key, { scale: event.target.value })
                    }
                  />
                </td>
                <td className={cell}>
                  <input
                    type="number"
                    step="any"
                    aria-label={`Offset, row ${n}`}
                    className={input}
                    value={row.offset}
                    onChange={(event) =>
                      onChange(row.key, { offset: event.target.value })
                    }
                  />
                </td>
                <td className={cell}>
                  <input
                    aria-label={`Unit, row ${n}`}
                    className={input}
                    value={row.unit}
                    onChange={(event) =>
                      onChange(row.key, { unit: event.target.value })
                    }
                  />
                </td>
                <td className={cell}>
                  <button
                    type="button"
                    aria-label={`Remove row ${n}`}
                    className="text-xs font-semibold text-ink-muted"
                    onClick={() => onRemove(row.key)}
                  >
                    Remove
                  </button>
                </td>
              </tr>
              {invalid ? (
                <tr>
                  <td />
                  <td
                    colSpan={7}
                    className="px-1 pb-2 text-xs text-critical-ink"
                  >
                    <ul>
                      {shown.map((message, at) => (
                        <li key={at}>{message}</li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ) : null}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
