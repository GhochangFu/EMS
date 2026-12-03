import { BACNET_DEFAULT_PORT } from "@bms/shared";
import type { RtuBacnetDto } from "@bms/shared";

function recordOf(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function intOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

/**
 * `F1.3` (ADR 0143 decisions 5, 6 and 15, plan T9.1) — the admin RTU row's `bacnet` field: what a
 * `bacnet` connection row holds, summarised. `null` for no row and for any other protocol.
 *
 * Read **leniently**, as `connectionModbusOf`: the list must never 500 on one stored row, and a row
 * onboarding wrote before a bind has no profile and no points yet. A field of the wrong type reads
 * as absent. The point list never leaves the server here, only its length.
 */
export function connectionBacnetOf(protocol: string | null, config: unknown): RtuBacnetDto | null {
  if (protocol !== "bacnet") {
    return null;
  }
  const stored = recordOf(config);
  const device = recordOf(stored.device);
  const profile = recordOf(device.profile);
  return {
    host: typeof stored.host === "string" ? stored.host : "",
    port: intOrNull(stored.port) ?? BACNET_DEFAULT_PORT,
    deviceInstance: intOrNull(device.deviceInstance),
    timeoutMs: intOrNull(stored.timeoutMs),
    retries: intOrNull(stored.retries),
    covLifetimeSeconds: intOrNull(stored.covLifetimeSeconds),
    covMaxSubscriptions: intOrNull(device.covMaxSubscriptions),
    pollIntervalMs: intOrNull(stored.pollIntervalMs),
    profile:
      typeof profile.code === "string" && intOrNull(profile.version) !== null
        ? { code: profile.code, version: profile.version as number }
        : null,
    pointCount: Array.isArray(device.points) ? device.points.length : 0,
  };
}
