import { BACNET_DEFAULT_PORT, bacnetConfigSchema, bacnetDeviceSchema, bacnetPointsSchema } from "@bms/shared";
import type { BacnetPoint } from "@bms/shared";

import { StoredProfileRegistersInvalidError } from "./rtu-modbus-config";

/** The connection half of a bind, already parsed by `setRtuBacnetBodySchema` (host canonical). */
export type BacnetBindConnection = {
  readonly host: string;
  readonly port?: number;
  readonly timeoutMs?: number;
  readonly retries?: number;
  readonly covLifetimeSeconds?: number;
  readonly covMaxSubscriptions?: number;
  readonly pollIntervalMs: number | null;
  readonly deviceInstance: number;
};

/** The profile row's fields a bind copies. `registers` is the stored JSONB (the column's name), unparsed. */
export type BacnetBindProfile = {
  readonly code: string;
  readonly version: number;
  readonly registers: unknown;
};

/**
 * `F1.3` (ADR 0143 decisions 5, 6, 12 and 15, plan T9.3, builder call C19) — the
 * `rtu_connection_configs.config` a BACnet bind stores: `{ host, port, timeoutMs?, retries?,
 * covLifetimeSeconds?, pollIntervalMs?, device: { deviceInstance, covMaxSubscriptions, profile:
 * { code, version }, points } }`. **The one point-copy path**: the RTUs page bind uses it, and plan
 * PR 11's onboarding commit must reuse it rather than write a second (decision 15).
 *
 * - **Built fresh**, never merged over the stored row: the adapter's `configSchema` and
 *   `deviceSchema` are `.strict()`, so a legacy key left in place would make the host skip the RTU.
 * - **The points are re-parsed** through `bacnetPointsSchema` and the result is stored under
 *   `points` (the profile row keeps them under `registers`, the column's name, decision 12), so
 *   every default is written out and a row that no longer parses is refused here, not at the host.
 * - `pollIntervalMs: null` writes no key: the endpoint then inherits the organization default
 *   (ADR 0141 decision 10). The host strips the key before the adapter's strict schema sees the rest.
 * - The result is checked against the adapter's own schemas before it is returned, so what the API
 *   stores is what the host accepts.
 */
export function buildBacnetConnectionConfig(
  connection: BacnetBindConnection,
  profile: BacnetBindProfile,
): Record<string, unknown> {
  // `safeParse`, never `parse`: a ZodError escaping here would reach the global filter as a 400
  // for the server's own stored row (`tests/f4.108-service-parses-are-guarded.test.ts`).
  const points = bacnetPointsSchema.safeParse(profile.registers);
  if (!points.success) {
    throw new StoredProfileRegistersInvalidError();
  }
  const device = bacnetDeviceSchema.safeParse({
    deviceInstance: connection.deviceInstance,
    ...(connection.covMaxSubscriptions === undefined ? {} : { covMaxSubscriptions: connection.covMaxSubscriptions }),
    profile: { code: profile.code, version: profile.version },
    points: points.data satisfies BacnetPoint[],
  });
  if (!device.success) {
    // The instance and the subscription cap were parsed by the body schema, so only the stored
    // profile can be at fault.
    throw new StoredProfileRegistersInvalidError();
  }
  const slice: Record<string, unknown> = {
    host: connection.host,
    port: connection.port ?? BACNET_DEFAULT_PORT,
  };
  if (connection.timeoutMs !== undefined) {
    slice.timeoutMs = connection.timeoutMs;
  }
  if (connection.retries !== undefined) {
    slice.retries = connection.retries;
  }
  if (connection.covLifetimeSeconds !== undefined) {
    slice.covLifetimeSeconds = connection.covLifetimeSeconds;
  }
  // The adapter's strict connection schema must accept everything but the host-owned interval. The
  // body schema embeds the same fields, so a refusal here is a defect (500), never a caller's 400.
  if (!bacnetConfigSchema.safeParse(slice).success) {
    throw new Error("the bind's connection slice does not pass bacnetConfigSchema");
  }
  return {
    ...slice,
    ...(connection.pollIntervalMs === null ? {} : { pollIntervalMs: connection.pollIntervalMs }),
    device: device.data,
  };
}
