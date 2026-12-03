import { MODBUS_TABLES, MODBUS_VALUE_TYPES, MODBUS_WORD_ORDERS } from "@bms/shared";
import type { ModbusTable, ModbusValueType, ModbusWordOrder } from "@bms/shared";

import type { ModbusRowDraft } from "./device-profile-row-drafts";

type DeviceProfileModbusRowsProps = {
  rows: readonly ModbusRowDraft[];
  /** The messages to show under each row, in order; the editor decides when a row's show. */
  messages: readonly (readonly string[])[];
  onChange: (key: number, patch: Partial<ModbusRowDraft>) => void;
  onRemove: (key: number) => void;
};

/**
 * `F1.2` (ADR 0141 decision 13, plan T6.1, ruling P12b) — a Modbus profile's
 * registers as table rows: source key, table, address, type, word order, byte
 * swap, scale, offset and unit. Moved out of `device-profile-editor.tsx`
 * unchanged by `F1.3` (plan T8.1), which dispatches on the profile's protocol;
 * the editor holds the rows and their check.
 */
export function DeviceProfileModbusRows({ rows, messages, onChange, onRemove }: DeviceProfileModbusRowsProps) {
  const cell = "px-1 py-1";
  const input = "w-full surface-field px-2 py-1 text-xs";

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs uppercase text-ink-muted">
            <th className="px-1 py-2">#</th>
            <th className="px-1 py-2">Source key</th>
            <th className="px-1 py-2">Table</th>
            <th className="px-1 py-2">Address</th>
            <th className="px-1 py-2">Type</th>
            <th className="px-1 py-2">Word order</th>
            <th className="px-1 py-2">Byte swap</th>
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
            <tbody key={row.key} data-register-row={n} data-invalid={invalid ? "true" : undefined} className="border-b border-well-deep">
              <tr>
                <td className={`${cell} font-mono text-xs text-ink-muted`}>{n}</td>
                <td className={cell}>
                  <input aria-label={`Source key, row ${n}`} className={`${input} font-mono`} value={row.sourceKey} onChange={(event) => onChange(row.key, { sourceKey: event.target.value })} />
                </td>
                <td className={cell}>
                  <select aria-label={`Table, row ${n}`} className={input} value={row.table} onChange={(event) => onChange(row.key, { table: event.target.value as ModbusTable })}>
                    {MODBUS_TABLES.map((table) => (
                      <option key={table} value={table}>{table}</option>
                    ))}
                  </select>
                </td>
                <td className={cell}>
                  <input type="number" aria-label={`Address, row ${n}`} className={input} value={row.address} onChange={(event) => onChange(row.key, { address: event.target.value })} />
                </td>
                <td className={cell}>
                  <select aria-label={`Type, row ${n}`} className={input} value={row.type} onChange={(event) => onChange(row.key, { type: event.target.value as ModbusValueType })}>
                    {MODBUS_VALUE_TYPES.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </td>
                <td className={cell}>
                  <select aria-label={`Word order, row ${n}`} className={input} value={row.wordOrder} onChange={(event) => onChange(row.key, { wordOrder: event.target.value as ModbusWordOrder })}>
                    {MODBUS_WORD_ORDERS.map((order) => (
                      <option key={order} value={order}>{order}</option>
                    ))}
                  </select>
                </td>
                <td className={`${cell} text-center`}>
                  <input type="checkbox" aria-label={`Byte swap, row ${n}`} checked={row.byteSwap} onChange={(event) => onChange(row.key, { byteSwap: event.target.checked })} />
                </td>
                <td className={cell}>
                  <input type="number" step="any" aria-label={`Scale, row ${n}`} className={input} value={row.scale} onChange={(event) => onChange(row.key, { scale: event.target.value })} />
                </td>
                <td className={cell}>
                  <input type="number" step="any" aria-label={`Offset, row ${n}`} className={input} value={row.offset} onChange={(event) => onChange(row.key, { offset: event.target.value })} />
                </td>
                <td className={cell}>
                  <input aria-label={`Unit, row ${n}`} className={input} value={row.unit} onChange={(event) => onChange(row.key, { unit: event.target.value })} />
                </td>
                <td className={cell}>
                  <button type="button" aria-label={`Remove row ${n}`} className="text-xs font-semibold text-ink-muted" onClick={() => onRemove(row.key)}>
                    Remove
                  </button>
                </td>
              </tr>
              {invalid ? (
                <tr>
                  <td />
                  <td colSpan={10} className="px-1 pb-2 text-xs text-critical-ink">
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
