import { BACNET_DEFAULT_POLL_INTERVAL_MS, bacnetConfigSchema, bacnetDeviceSchema } from "@bms/shared";
import type { BacnetConfig, BacnetDevice, EdgeEndpointEntry } from "@bms/shared";

import { endpointInterval, resolvedInterval } from "./edge-config-export-interval";

/**
 * `F1.3` (ADR 0143 decisions 5, 6, 17, Amendments 1 (a) and 2 (b); plan T9.5, builder call C20) —
 * the BACnet half of the edge export. Pure; `edge-config-export.ts` dispatches each RTU on its
 * protocol and calls `planBacnetRtu` once the checks every protocol shares have passed.
 *
 * - **One endpoint per `host:port`** (decision 5), host canonical (`bacnetConfigSchema`). The first
 *   RTU's connection (by `code`) is the endpoint's; a later RTU whose `timeoutMs`, `retries` or
 *   `covLifetimeSeconds` differ is **left out by name** (Amendment 2 (b)), as the ingest host
 *   would skip it, rather than written onto the first RTU's settings. Defaults are compared
 *   written out, so an RTU that states 3000 ms agrees with one that omits it.
 * - **The resolved interval**, as for Modbus, with the BACnet adapter's own 60 s as the fallback.
 * - **Mapped points only** (Amendment 1 (a)): a device carries the points whose `sourceKey` an
 *   active measured point of the RTU maps; the rest are listed. **No `sourceKeys` key**.
 */

/**
 * The BACnet adapter's own default interval (ADR 0143 decision 5), needed when one RTU on an
 * endpoint falls through to it. The shared constant the adapter itself uses;
 * `tests/f1.3-edge-export-bacnet.test.ts` holds the two equal.
 */
export const EDGE_EXPORT_BACNET_DEFAULT_POLL_INTERVAL_MS = BACNET_DEFAULT_POLL_INTERVAL_MS;

/** One BACnet endpoint as the export builds it. */
export type BacnetPlanned = {
  readonly key: string;
  /** The RTU whose connection is the endpoint's (the first by `code`). */
  readonly firstCode: string;
  readonly connection: BacnetConfig;
  readonly devices: { deviceKey: string; device: BacnetDevice }[];
  readonly intervals: (number | null)[];
};

/** What one RTU needs to be planned; `edge-config-export.ts` has already checked the rest. */
export type BacnetExportRtu = {
  readonly code: string;
  readonly rtuCode: string;
  readonly config: Record<string, unknown>;
  readonly mappedSourceKeys: readonly string[];
};

/** The outcome for one RTU: a refusal reason, or the point keys left out of a planned device. */
export type BacnetPlanOutcome = { readonly reason: string } | { readonly omitted: readonly string[] };

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** Adds one BACnet RTU to `endpoints`, or says why it cannot be carried. */
export function planBacnetRtu(
  rtu: BacnetExportRtu,
  organizationDefaultPollIntervalMs: number | null,
  endpoints: Map<string, BacnetPlanned>,
): BacnetPlanOutcome {
  const { device: storedDevice, pollIntervalMs: storedInterval, ...storedConnection } = rtu.config;
  const connection = bacnetConfigSchema.safeParse(storedConnection);
  if (!connection.success) {
    return { reason: "the stored BACnet connection does not parse" };
  }
  if (recordOf(storedDevice)?.points === undefined) {
    return { reason: "not bound to a device profile (no points)" };
  }
  const device = bacnetDeviceSchema.safeParse(storedDevice);
  if (!device.success) {
    return { reason: "the stored BACnet device does not parse" };
  }
  const mapped = new Set(rtu.mappedSourceKeys);
  const kept = device.data.points.filter((point) => mapped.has(point.sourceKey));
  const omitted = device.data.points.filter((point) => !mapped.has(point.sourceKey)).map((point) => point.sourceKey);
  if (kept.length === 0) {
    return { reason: "no point is mapped to an active point" };
  }

  const key = `${connection.data.host}:${connection.data.port}`;
  const existing = endpoints.get(key);
  if (
    existing !== undefined &&
    (existing.connection.timeoutMs !== connection.data.timeoutMs ||
      existing.connection.retries !== connection.data.retries ||
      existing.connection.covLifetimeSeconds !== connection.data.covLifetimeSeconds)
  ) {
    return {
      reason: `its timeoutMs, retries or covLifetimeSeconds differ from ${existing.firstCode}'s on the same endpoint (RTUs on one BACnet endpoint share them)`,
    };
  }
  const planned = existing ?? { key, firstCode: rtu.code, connection: connection.data, devices: [], intervals: [] };
  planned.devices.push({ deviceKey: rtu.rtuCode, device: { ...device.data, points: kept } });
  planned.intervals.push(resolvedInterval(storedInterval, organizationDefaultPollIntervalMs));
  endpoints.set(key, planned);
  return { omitted };
}

/** The file entries of the planned BACnet endpoints, sorted by `host:port`, devices by key. */
export function bacnetEndpointEntries(endpoints: ReadonlyMap<string, BacnetPlanned>): EdgeEndpointEntry[] {
  return [...endpoints.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((planned) => {
      const interval = endpointInterval(planned.intervals, EDGE_EXPORT_BACNET_DEFAULT_POLL_INTERVAL_MS);
      const config: Record<string, unknown> = { ...planned.connection };
      return {
        protocol: "bacnet",
        config: interval === null ? config : { ...config, pollIntervalMs: interval },
        devices: planned.devices
          .sort((a, b) => a.deviceKey.localeCompare(b.deviceKey))
          .map(({ deviceKey, device }) => ({ deviceKey, device })),
      };
    });
}
