import { z } from "zod";

import { BACNET_OBJECT_TYPES, bacnetPointsSchema } from "../ingest-bacnet";
import type { DeviceProfileProtocol } from "../ingest-device-profile";
import {
  deviceProfileCodeSchema,
  deviceProfileSchema,
  MODBUS_TABLES,
  MODBUS_VALUE_TYPES,
  MODBUS_WORD_ORDERS,
  modbusRegistersSchema,
} from "../ingest-modbus";

/**
 * `F1.2` (ADR 0141 decisions 12–14, plan T5.1, builder call C12) — the device
 * profiles API: `/admin/device-profiles`.
 *
 * Plain `z.object` throughout: bodies `.strict()`, responses not strict, no
 * `.merge()`, no `z.intersection`, no `.readonly()`. The register list is
 * `modbusRegistersSchema` **by reference** in every body (1 to 256 entries,
 * unique `sourceKey`), so a body and a stock file are checked by one schema
 * and a later change to the register shape reaches both. Responses carry a
 * non-strict register of the same fields (below).
 *
 * A body never carries `version`, `verified`, `createdBy` or `stockCode`: the
 * server sets them (plan P2 — every save is a new row at `max(version) + 1`,
 * an edit or a copy is `verified: false`, only an import copies a stock
 * file's `verified`). `.strict()` makes any of them a 400 rather than a key
 * dropped and answered 201.
 *
 * **`F1.3` (ADR 0143 decision 12, plan C18) — one arm per protocol.** The row,
 * the stock entry and the two bodies are each
 * `z.discriminatedUnion("protocol", [modbus, bacnet])` of plain `z.object`
 * arms (bodies `.strict()` per arm), and `protocol` is required on both
 * bodies. Both arms keep the column's key, `registers`, for their point list
 * (decision 12); the BACnet arm's list is `bacnetPointsSchema` by reference.
 * **Never flatten this into one object whose `registers` is a union of the two
 * lists:** it still typechecks and would accept a Modbus list on a BACnet
 * profile (`device-profiles.spec.ts` B7 fails on that shape). The fields both
 * arms share are spread from one plain object, which is neither `.merge()`
 * nor `.extend()`.
 */

/**
 * A register as a response carries it: `modbusRegisterSchema`'s fields, **not
 * strict** (AGENTS.md §4.8: a later register field must not break an older
 * client), every default already filled by the write that stored it. Bodies
 * keep the strict `modbusRegistersSchema`.
 */
const deviceProfileRegisterDtoSchema = z.object({
  sourceKey: z.string(),
  table: z.enum(MODBUS_TABLES),
  address: z.number().int(),
  type: z.enum(MODBUS_VALUE_TYPES),
  wordOrder: z.enum(MODBUS_WORD_ORDERS),
  byteSwap: z.boolean(),
  scale: z.number(),
  offset: z.number(),
  unit: z.string().optional(),
});

/** A BACnet point as a response carries it: `bacnetPointSchema`'s fields, not strict, defaults filled. */
const deviceProfilePointDtoSchema = z.object({
  sourceKey: z.string(),
  objectType: z.enum(BACNET_OBJECT_TYPES),
  objectInstance: z.number().int(),
  scale: z.number(),
  offset: z.number(),
  unit: z.string().optional(),
});

/** The manual a profile's registers were read from, as stored (response side, not strict). */
const deviceProfileSourceDtoSchema = z.object({
  document: z.string(),
  revision: z.string(),
  pages: z.string(),
});

/** Each arm's discriminator; `satisfies` keeps it inside `DEVICE_PROFILE_PROTOCOLS`. */
const MODBUS = "modbus_tcp" satisfies DeviceProfileProtocol;
const BACNET = "bacnet" satisfies DeviceProfileProtocol;

/** The descriptive fields a stock entry and a row both carry, whatever the protocol. */
const profileFields = {
  code: z.string(),
  version: z.number().int().min(1),
  vendor: z.string(),
  model: z.string(),
  source: deviceProfileSourceDtoSchema,
  verified: z.boolean(),
};

/** The fields a row adds to a stock entry's. */
const rowFields = {
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  ...profileFields,
  /** The stock file this row was imported from; both or neither. */
  stockCode: z.string().nullable(),
  stockVersion: z.number().int().min(1).nullable(),
  createdBy: z.string().uuid().nullable(),
  createdAt: z.string(),
};

/** A Modbus TCP `bms.device_profiles` row. */
export const modbusDeviceProfileDtoSchema = z.object({
  protocol: z.literal(MODBUS),
  ...rowFields,
  registers: z.array(deviceProfileRegisterDtoSchema),
});

/** A BACnet `bms.device_profiles` row; its point list keeps the column's key, `registers`. */
export const bacnetDeviceProfileDtoSchema = z.object({
  protocol: z.literal(BACNET),
  ...rowFields,
  registers: z.array(deviceProfilePointDtoSchema),
});

/** One `bms.device_profiles` row, of either protocol. */
export const deviceProfileDtoSchema = z.discriminatedUnion("protocol", [
  modbusDeviceProfileDtoSchema,
  bacnetDeviceProfileDtoSchema,
]);

/** Every version of every profile of one organization, by code then version (newest first). */
export const deviceProfileListSchema = z.array(deviceProfileDtoSchema);

/** One stock profile as the repository ships it (decision 14), tagged with its protocol. */
export const stockDeviceProfileDtoSchema = z.discriminatedUnion("protocol", [
  z.object({ protocol: z.literal(MODBUS), ...profileFields, registers: z.array(deviceProfileRegisterDtoSchema) }),
  z.object({ protocol: z.literal(BACNET), ...profileFields, registers: z.array(deviceProfilePointDtoSchema) }),
]);

/** The stock list. */
export const stockDeviceProfileListSchema = z.array(stockDeviceProfileDtoSchema);

/** The descriptive fields both bodies send, checked by the shared profile schema's own fields. */
const bodyFields = {
  vendor: deviceProfileSchema.shape.vendor,
  model: deviceProfileSchema.shape.model,
  source: deviceProfileSchema.shape.source,
};

/** `POST /admin/device-profiles` — a new profile at version 1, `verified: false`. */
export const createDeviceProfileBodySchema = z.discriminatedUnion("protocol", [
  z
    .object({
      protocol: z.literal(MODBUS),
      organizationId: z.string().uuid(),
      code: deviceProfileCodeSchema,
      ...bodyFields,
      registers: modbusRegistersSchema,
    })
    .strict(),
  z
    .object({
      protocol: z.literal(BACNET),
      organizationId: z.string().uuid(),
      code: deviceProfileCodeSchema,
      ...bodyFields,
      registers: bacnetPointsSchema,
    })
    .strict(),
]);

/**
 * `POST /admin/device-profiles/:id/versions` — the next version of `:id`'s
 * code. `baseVersion` is the version the editor was opened on: a save whose
 * base is not the newest version is a 409, so a second save from the same
 * base never lands silently on top of the first. `protocol` must be `:id`'s
 * own (a profile never changes protocol, ADR 0143 decision 13): a mismatch is
 * a 400 from the service, which alone can read the row.
 */
export const saveDeviceProfileVersionBodySchema = z.discriminatedUnion("protocol", [
  z
    .object({
      protocol: z.literal(MODBUS),
      baseVersion: z.number().int().min(1),
      ...bodyFields,
      registers: modbusRegistersSchema,
    })
    .strict(),
  z
    .object({
      protocol: z.literal(BACNET),
      baseVersion: z.number().int().min(1),
      ...bodyFields,
      registers: bacnetPointsSchema,
    })
    .strict(),
]);

/** `POST /admin/device-profiles/:id/copy` — `:id`'s row under a new code, version 1, in the same organization. */
export const copyDeviceProfileBodySchema = z.object({ code: deviceProfileCodeSchema }).strict();

/** `POST /admin/device-profiles/stock/:code/import` — the organization the copy lands in. */
export const importStockDeviceProfileBodySchema = z.object({ organizationId: z.string().uuid() }).strict();

/** `GET /admin/device-profiles?organizationId=` — the organization listed. */
export const listDeviceProfilesQuerySchema = z.object({ organizationId: z.string().uuid() }).strict();

// Exported from here, not `src/index.ts`, which sits at the 1000-line cap (C12).
export type DeviceProfileDto = z.infer<typeof deviceProfileDtoSchema>;
export type ModbusDeviceProfileDto = z.infer<typeof modbusDeviceProfileDtoSchema>;
export type BacnetDeviceProfileDto = z.infer<typeof bacnetDeviceProfileDtoSchema>;
export type DeviceProfileList = z.infer<typeof deviceProfileListSchema>;
export type StockDeviceProfileDto = z.infer<typeof stockDeviceProfileDtoSchema>;
export type StockDeviceProfileList = z.infer<typeof stockDeviceProfileListSchema>;
export type CreateDeviceProfileBody = z.infer<typeof createDeviceProfileBodySchema>;
export type SaveDeviceProfileVersionBody = z.infer<typeof saveDeviceProfileVersionBodySchema>;
export type CopyDeviceProfileBody = z.infer<typeof copyDeviceProfileBodySchema>;
export type ImportStockDeviceProfileBody = z.infer<typeof importStockDeviceProfileBodySchema>;
export type ListDeviceProfilesQuery = z.infer<typeof listDeviceProfilesQuerySchema>;
