import { z } from "zod";

// Leaf modules, not `./ingest`: that module re-exports this one, and a runtime
// import back from it would make the schemas depend on entry order.
import { canonicalBacnetHost, isBacnetHost } from "./ingest-adapters/bacnet-hosts";
import { mqttPayloadReadingKeySchema } from "./ingest-adapters/mqtt-payload-keys";
import {
  deviceProfileCodeSchema,
  deviceProfileReferenceSchema,
  deviceProfileSourceSchema,
} from "./ingest-device-profile";
import { pollIntervalMsSchema } from "./ingest-poll-interval";

/**
 * The BACnet/IP schemas (ADR 0143 decisions 5, 6, 7, 12; Amendment 1 (b);
 * `F1.3` plan C1, C2).
 *
 * The adapter's connection slice (`bacnetConfigSchema`) and device slice
 * (`bacnetDeviceSchema`), the point entry both carry, the onboarding draft
 * schema, and a BACnet device profile. The ingest adapter, the API's bind and
 * profile routes, the onboarding validator and the stock-profile spec read
 * these, so none of them can disagree on what a point is.
 *
 * The read is always `present-value` (Q6), so a point names an object and
 * nothing else. The profile parts every protocol shares (code, source,
 * reference) come from `./ingest-device-profile`.
 *
 * Every issue message is fixed text: none echoes the offending value (§9.6),
 * because the onboarding validator forwards these messages. Reachable from
 * `./ingest`, so from the web bundle: zod only, nothing from Node.
 */

/** The object types a point may name (decision 7): the analog, binary and multi-state families. */
export const BACNET_OBJECT_TYPES = [
  "analog-input",
  "analog-output",
  "analog-value",
  "binary-input",
  "binary-output",
  "binary-value",
  "multi-state-input",
  "multi-state-output",
  "multi-state-value",
] as const;
export type BacnetObjectType = (typeof BACNET_OBJECT_TYPES)[number];

/**
 * The highest instance number a configured object or device may carry: a
 * 22-bit field, whose top value 4,194,303 is the wildcard (Amendment 1 (c)
 * reads the Device object with it), never a configured instance.
 */
export const BACNET_INSTANCE_MAX = 4_194_302;

/**
 * Points one device may list. Held equal to `MODBUS_REGISTERS_MAX`: both
 * protocols store their list in `bms.device_profiles.registers`, whose CHECK
 * bounds it to 1–256 (decision 12).
 */
export const BACNET_POINTS_MAX = 256;

/** The BACnet/IP UDP port (ANSI/ASHRAE 135 Annex J, `0xBAC0`). */
export const BACNET_DEFAULT_PORT = 47_808;

/** An object or device instance number, 0–4,194,302. */
const bacnetInstanceSchema = z.number().int().min(0).max(BACNET_INSTANCE_MAX);

/** A point entry (decision 7). `value = present-value × scale + offset`. */
export const bacnetPointSchema = z
  .object({
    /** The `bms.asset_points.source_data_key` this point feeds. */
    // `.describe()` after each refinement (ADR 0029 Amendment 1 fact F): the profiles API
    // registers bodies that carry this schema, and the document must say what it cannot check.
    sourceKey: mqttPayloadReadingKeySchema.describe(
      "1 to 128 characters; not a prototype property name (__proto__, constructor, prototype)",
    ),
    objectType: z.enum(BACNET_OBJECT_TYPES, {
      errorMap: () => ({
        message:
          "a BACnet object type is an analog, binary or multi-state input, output or value (e.g. analog-input)",
      }),
    }),
    objectInstance: bacnetInstanceSchema,
    scale: z.number().finite().default(1),
    offset: z.number().finite().default(0),
    /** Display hint for onboarding only. */
    unit: z.string().min(1).max(32).optional(),
  })
  .strict();

export type BacnetPoint = z.infer<typeof bacnetPointSchema>;

/** One device's points: 1 to 256, no `sourceKey` twice, no object twice. */
export const bacnetPointsSchema = z
  .array(bacnetPointSchema)
  .min(1)
  .max(BACNET_POINTS_MAX)
  .superRefine((entries, ctx) => {
    const keys = new Set<string>();
    const objects = new Set<string>();
    entries.forEach((entry, index) => {
      if (keys.has(entry.sourceKey)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [index, "sourceKey"],
          message: "two points of one device may not share a sourceKey",
        });
      }
      keys.add(entry.sourceKey);
      const object = `${entry.objectType}:${entry.objectInstance}`;
      if (objects.has(object)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [index, "objectInstance"],
          message: "two points of one device may not read the same object",
        });
      }
      objects.add(object);
    });
  })
  .describe("No two points of one device share a sourceKey, or an object type and instance");

/**
 * A BACnet host (plan C2, Amendment 1 (b)): an IPv4 literal or a host name,
 * stored lower-cased with no trailing dot. No port, no slash, no whitespace,
 * and no IPv6 literal: the library opens a `udp4` socket and splits an
 * address on `:` (plan M16).
 */
export const bacnetHostSchema = z
  .string()
  .min(1)
  .max(253)
  .refine((host) => isBacnetHost(host), {
    message: "a BACnet host is an IPv4 address or a host name, with no port, no slash and no whitespace",
  })
  // `.describe()` after the refinement (ADR 0029 Amendment 1 fact F): the BACnet bind body (plan
  // C19) registers this field, and the document must say what it cannot check.
  .describe(
    "An IPv4 address or a host name: no IPv6 literal, no port, no slash, no whitespace; stored lower-cased, a trailing dot dropped",
  )
  .transform((host) => canonicalBacnetHost(host));

/**
 * The connection slice (decision 5). Strict: the host removes `pollIntervalMs`
 * before this schema sees it, so an interval here is a host bug.
 */
export const bacnetConfigSchema = z
  .object({
    host: bacnetHostSchema,
    port: z.number().int().min(1).max(65_535).default(BACNET_DEFAULT_PORT),
    /** One confirmed request's deadline (the library's `apduTimeout`). */
    timeoutMs: z.number().int().min(100).max(30_000).default(3000),
    /** How many times a request that timed out is sent again; no other failure is retried. */
    retries: z.number().int().min(0).max(3).default(1),
    /** The floor of the lifetime a SubscribeCOV asks for (decision 4). */
    covLifetimeSeconds: z.number().int().min(60).max(3_600).default(300),
  })
  .strict();

export type BacnetConfig = z.infer<typeof bacnetConfigSchema>;

/** How many points of one device may hold a COV subscription; 0 is poll only. */
const covMaxSubscriptionsSchema = z.number().int().min(0).max(BACNET_POINTS_MAX);

/**
 * The device slice (decision 6). `points` is always the full, resolved list,
 * so the adapter never looks a profile up; the adapter reads the subset the
 * binding maps (Amendment 1 (a)).
 */
export const bacnetDeviceSchema = z
  .object({
    /** The Device object's instance; checked against the device (Amendment 1 (c)). */
    deviceInstance: bacnetInstanceSchema,
    covMaxSubscriptions: covMaxSubscriptionsSchema.default(32),
    profile: deviceProfileReferenceSchema.optional(),
    points: bacnetPointsSchema,
  })
  .strict();

export type BacnetDevice = z.infer<typeof bacnetDeviceSchema>;

/** A draft that names a profile carries neither points nor a provenance of its own. */
export const BACNET_DRAFT_PROFILE_EXCLUDES_POINTS_MESSAGE =
  "a BACnet draft names a device profile or lists its own points, not both";
/** The commit binds the profile to one device instance, so the draft must name it. */
export const BACNET_DRAFT_PROFILE_NEEDS_DEVICE_INSTANCE_MESSAGE =
  "a BACnet draft that names a device profile needs the device's instance number";

/**
 * What onboarding stores for a BACnet RTU before it is bound to a profile
 * (decision 15): the connection, an optional endpoint interval, and a device
 * whose `points` may still be absent. Every present field is checked with the
 * ingest schema's own field. `profileId` follows the Modbus draft's two rules
 * (ADR 0141 Amendment 1 (f)): it needs `device.deviceInstance`, and excludes
 * `device.points` and `device.profile`. Whether the id is the organization's is
 * the commit's check; this schema checks the shape.
 */
export const bacnetDraftConfigSchema = z
  .object({
    host: bacnetHostSchema,
    port: bacnetConfigSchema.shape.port.optional(),
    timeoutMs: bacnetConfigSchema.shape.timeoutMs.optional(),
    retries: bacnetConfigSchema.shape.retries.optional(),
    covLifetimeSeconds: bacnetConfigSchema.shape.covLifetimeSeconds.optional(),
    pollIntervalMs: pollIntervalMsSchema.optional(),
    profileId: z.string().uuid().optional(),
    device: z
      .object({
        deviceInstance: bacnetInstanceSchema,
        covMaxSubscriptions: covMaxSubscriptionsSchema.optional(),
        profile: deviceProfileReferenceSchema.optional(),
        points: bacnetPointsSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((draft, ctx) => {
    if (draft.profileId === undefined) {
      return;
    }
    if (draft.device === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["device", "deviceInstance"],
        message: BACNET_DRAFT_PROFILE_NEEDS_DEVICE_INSTANCE_MESSAGE,
      });
      return;
    }
    if (draft.device.points !== undefined || draft.device.profile !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["profileId"],
        message: BACNET_DRAFT_PROFILE_EXCLUDES_POINTS_MESSAGE,
      });
    }
  })
  .describe(
    "A draft that names a device profile (profileId) also names device.deviceInstance and lists no device.points or device.profile",
  );

export type BacnetDraftConfig = z.infer<typeof bacnetDraftConfigSchema>;

/**
 * A BACnet device profile (decisions 12, 14): what a stock JSON file holds and
 * what a `bms.device_profiles` row of protocol `bacnet` carries beside its
 * organization. The point list keeps the column's key, `registers`, as the
 * profiles API's wire does (plan C18); the device slice calls it `points`, and
 * the bind copies one into the other. `source` cites the site's points list or
 * the integrator's export.
 */
export const bacnetDeviceProfileSchema = z
  .object({
    code: deviceProfileCodeSchema,
    version: z.number().int().min(1),
    vendor: z.string().trim().min(1).max(128),
    model: z.string().trim().min(1).max(128),
    source: deviceProfileSourceSchema,
    verified: z.boolean(),
    registers: bacnetPointsSchema,
  })
  .strict();

export type BacnetDeviceProfile = z.infer<typeof bacnetDeviceProfileSchema>;
