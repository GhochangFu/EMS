import { z } from "zod";

import { CATALOG_CODE_PATTERN } from "./constants";

/**
 * The device profile parts every protocol shares (ADR 0143 decision 12,
 * `F1.3` plan C3): the protocol list, the code class, the `source` citation
 * and the `{ code, version }` reference a bound device carries. The point or
 * register schema stays per protocol (`ingest-modbus.ts`, `ingest-bacnet.ts`).
 *
 * `bms.device_profiles.protocol` is constrained to exactly
 * `DEVICE_PROFILE_PROTOCOLS` by `device_profiles_protocol_check` (migration
 * `0165`); `tests/f1.3-device-profiles-protocol.test.ts` pins the SQL list
 * equal to this one and imports this file by relative path.
 *
 * A leaf of this package: it imports only `zod` and `./constants` (itself
 * import-free), never `./ingest`, so both protocol modules can read it without
 * an import cycle. `ingest-modbus.ts` re-exports the code and reference
 * schemas it held before the move, by identity.
 */

/** The protocols a device profile can describe. */
export const DEVICE_PROFILE_PROTOCOLS = ["modbus_tcp", "bacnet"] as const;

export type DeviceProfileProtocol = (typeof DEVICE_PROFILE_PROTOCOLS)[number];

/** A profile code: the `bms.device_profiles.code` CHECK class, at most 64. The profiles API's bodies use it too. */
export const deviceProfileCodeSchema = z.string().min(1).max(64).regex(CATALOG_CODE_PATTERN);

/** Provenance only: the profile a device's register or point list was copied from (ADR 0141 decision 15). */
export const deviceProfileReferenceSchema = z
  .object({ code: deviceProfileCodeSchema, version: z.number().int().min(1) })
  .strict();

export type DeviceProfileReference = z.infer<typeof deviceProfileReferenceSchema>;

const sourceTextSchema = z.string().trim().min(1).max(256);

/**
 * Where a profile's list was read from. For a Modbus meter: the public manual,
 * its revision and the pages. For a site-programmed BACnet controller (ADR 0143
 * decision 12): the site's points list or the integrator's export, its date,
 * and the pages it covers.
 */
export const deviceProfileSourceSchema = z
  .object({ document: sourceTextSchema, revision: sourceTextSchema, pages: sourceTextSchema })
  .strict();

export type DeviceProfileSource = z.infer<typeof deviceProfileSourceSchema>;
