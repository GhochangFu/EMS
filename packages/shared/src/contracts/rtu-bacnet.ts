import { z } from "zod";

import { bacnetConfigSchema, bacnetDeviceSchema } from "../ingest-bacnet";
import { pollIntervalMsSchema } from "../ingest-poll-interval";

/** `F1.3` (ADR 0143 decision 5): the BACnet adapter's own interval, re-exported for the web's bind dialog. */
export { BACNET_DEFAULT_POLL_INTERVAL_MS } from "../ingest-poll-interval";

/**
 * `F1.3` (ADR 0143 decisions 5, 6 and 15, Amendment 1 (b); plan T9.1, builder call C19) — `PUT
 * /admin/rtus/:id/bacnet`, the route that binds an RTU to a BACnet device profile and sets its
 * BACnet/IP connection. Plain `z.object`, `.strict()`, no `.merge()`, no `z.intersection`, no
 * `.readonly()`, as `setRtuModbusBodySchema`.
 *
 * The body names the profile by id and **never carries points**: the server copies them from the
 * profile row into `config.device.points`, so `.strict()` makes a `points`, `registers` or
 * `device` key a 400 rather than a list quietly dropped. Each field is the ingest schema's own
 * field (`bacnetConfigSchema`, `bacnetDeviceSchema`), so what the API accepts is what the adapter
 * accepts: the host is an IPv4 literal or a host name, never an IPv6 literal (Amendment 1 (b)).
 * `pollIntervalMs` is required: `null` removes the endpoint's own value, which then inherits the
 * organization default (ADR 0141 decision 10).
 *
 * `timeoutMs`, `retries` and `covLifetimeSeconds` are the endpoint's: RTUs on one `host:port`
 * must agree on them, or the ingest host skips the later one by name (Amendment 2 (b)).
 */
export const setRtuBacnetBodySchema = z
  .object({
    // The host's refinement is described where it is defined (`ingest-bacnet.ts`).
    host: bacnetConfigSchema.shape.host,
    port: bacnetConfigSchema.shape.port.optional(),
    timeoutMs: bacnetConfigSchema.shape.timeoutMs.optional(),
    retries: bacnetConfigSchema.shape.retries.optional(),
    covLifetimeSeconds: bacnetConfigSchema.shape.covLifetimeSeconds.optional(),
    covMaxSubscriptions: bacnetDeviceSchema.shape.covMaxSubscriptions.optional(),
    pollIntervalMs: pollIntervalMsSchema.nullable(),
    deviceInstance: bacnetDeviceSchema.shape.deviceInstance.describe(
      "The Device object's instance, 0 to 4194302; checked against the device before it is read",
    ),
    profileId: z.string().uuid(),
  })
  .strict();

/** `F1.3` — the bind body. Exported from here: `src/index.ts` sits at the 1000-line cap. */
export type SetRtuBacnetBody = z.infer<typeof setRtuBacnetBodySchema>;

/**
 * `F1.3` (plan T9.1) — the `bacnet` field of the admin RTU row: what the RTU's `bacnet` connection
 * row holds, read leniently (a row onboarding stored before a bind has no device, no profile and
 * no points). Never the point list, only its length. Response side, so **not strict** (AGENTS.md
 * §4.8). A `null` setting is the adapter default, so the bind dialog can send back what is stored.
 */
export const rtuBacnetDtoSchema = z.object({
  host: z.string(),
  port: z.number().int(),
  deviceInstance: z.number().int().nullable(),
  timeoutMs: z.number().int().nullable(),
  retries: z.number().int().nullable(),
  covLifetimeSeconds: z.number().int().nullable(),
  covMaxSubscriptions: z.number().int().nullable(),
  /** The endpoint's own interval; `null` inherits the organization default, then the adapter's. */
  pollIntervalMs: z.number().int().nullable(),
  /** Provenance only (decision 6): the profile version the points were copied from. */
  profile: z.object({ code: z.string(), version: z.number().int() }).nullable(),
  pointCount: z.number().int().min(0),
});

/** `F1.3` — the RTU row's BACnet summary. Exported from here: `src/index.ts` sits at the 1000-line cap. */
export type RtuBacnetDto = z.infer<typeof rtuBacnetDtoSchema>;
