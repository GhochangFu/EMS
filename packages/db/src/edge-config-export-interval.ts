import { pollIntervalMsSchema } from "@bms/shared";

/**
 * `F1.2` (ADR 0141 decision 10, ruling P9, Amendment 2 (c)) — the interval rules of the edge export,
 * shared by its Modbus and (`F1.3`, plan C20) BACnet endpoints. A leaf: `edge-config-export.ts` and
 * `edge-config-export-bacnet.ts` both import it, and neither imports the other's planner back.
 */

/** The decision-10 value for one RTU: its own if in bounds, else the organization's, else `null`. */
export function resolvedInterval(stored: unknown, organizationDefault: number | null): number | null {
  const own = pollIntervalMsSchema.safeParse(stored);
  if (own.success) {
    return own.data;
  }
  const org = pollIntervalMsSchema.safeParse(organizationDefault);
  return org.success ? org.data : null;
}

/**
 * P9 and Amendment 2 (c): the shortest set value, no longer than the adapter's own default when an
 * RTU on the endpoint falls through to it (an edge file that sets `pollIntervalMs` disables that
 * default); `null` when every RTU does, so no key is written.
 */
export function endpointInterval(intervals: readonly (number | null)[], adapterDefaultMs: number): number | null {
  const set = intervals.filter((value): value is number => value !== null);
  if (set.length === 0) {
    return null;
  }
  const shortest = Math.min(...set);
  return set.length < intervals.length ? Math.min(shortest, adapterDefaultMs) : shortest;
}
