import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z, type ZodError } from "zod";

import { deviceProfiles } from "@bms/db";
import type { BmsDb } from "@bms/db";
import {
  copyDeviceProfileBodySchema,
  createDeviceProfileBodySchema,
  deviceProfileCodeSchema,
  importStockDeviceProfileBodySchema,
  listDeviceProfilesQuerySchema,
  saveDeviceProfileVersionBodySchema,
} from "@bms/shared";
import type {
  BacnetDeviceProfile,
  BacnetDeviceProfileDto,
  BacnetPoint,
  DeviceProfile,
  DeviceProfileDto,
  DeviceProfileList,
  DeviceProfileProtocol,
  JwtPayload,
  ModbusDeviceProfileDto,
  ModbusRegister,
  StockDeviceProfileList,
} from "@bms/shared";

import { AccessControlService } from "../../auth/access-control.service";
import { FLEET_DRIZZLE, TENANT_DRIZZLE } from "../../database/database.tokens";
import { withTenant, type BmsTx } from "../../database/tenant-context";
import { constraintOf, translateConstraintErrors } from "../../database/translate-constraint-errors";
import { MasterDataAuditService } from "../master-data-audit.service";

/**
 * `F1.2` — the stock profiles, injected so a test can hand the service a list
 * the repository does not ship (the `asset-templates.tokens.ts` reason): the
 * peer-edit import property needs an entry. `admin.module.ts` provides
 * `tagStockProfiles(STOCK_MODBUS_PROFILES, STOCK_BACNET_PROFILES)` (`F1.3`
 * plan T7.2): both shipped lists, each entry tagged with its protocol.
 */
export const STOCK_DEVICE_PROFILES_TOKEN = Symbol("STOCK_DEVICE_PROFILES");

/**
 * One shipped stock profile and the protocol it describes (`F1.3`, ADR 0143
 * decision 14): a Modbus file of `device-profiles/modbus/` or a BACnet file of
 * `device-profiles/bacnet/`, each already parsed by its own schema.
 */
export type StockDeviceProfile =
  | ({ protocol: "modbus_tcp" } & DeviceProfile)
  | ({ protocol: "bacnet" } & BacnetDeviceProfile);

/**
 * Both shipped lists as the stock token holds them, each entry tagged. The
 * import route names a stock profile by code alone
 * (`POST /admin/device-profiles/stock/:code/import`), so a code shipped twice
 * (in one list, or under both protocols) is refused here, when the module is
 * built, rather than resolved to whichever entry comes first.
 */
export function tagStockProfiles(
  modbus: readonly DeviceProfile[],
  bacnet: readonly BacnetDeviceProfile[],
): readonly StockDeviceProfile[] {
  const tagged: StockDeviceProfile[] = [
    ...modbus.map((entry) => ({ protocol: "modbus_tcp" as const, ...entry })),
    ...bacnet.map((entry) => ({ protocol: "bacnet" as const, ...entry })),
  ];
  const codes = new Set<string>();
  for (const entry of tagged) {
    if (codes.has(entry.code)) {
      throw new Error(`F1.3: the stock device profile "${entry.code}" is shipped twice; a stock code names one profile`);
    }
    codes.add(entry.code);
  }
  return tagged;
}

export const WRITE_ROLE_MESSAGE =
  "Device profiles are written by the global admin or an organization admin of the profile's organization";
/** One 404 for a missing row and a row of an organization the caller may not reach: it names neither. */
export const PROFILE_NOT_FOUND_MESSAGE = "Device profile not found";
export const ORGANIZATION_NOT_FOUND_MESSAGE = "Organization not found";
export const STOCK_PROFILE_NOT_FOUND_MESSAGE = "Stock device profile not found";
/** The 409 for a code the organization already holds (create, copy). */
export function codeTakenMessage(code: string): string {
  return `A device profile with code "${code}" already exists`;
}
/** The 409 for an import that lost a race on the next version of its code. */
export function importRaceMessage(code: string): string {
  return `Another import or save of "${code}" landed first; reload and try again`;
}
export const STALE_BASE_MESSAGE =
  "This profile has a newer version than the one you edited; reload it and make your change again";
/** The 400 for a save naming another protocol than the row's: a profile never changes protocol (ADR 0143 decision 13). */
export const PROTOCOL_MISMATCH_MESSAGE = "A device profile keeps its protocol; a new version must name the same one";

const idSchema = z.string().uuid();

type ProfileRow = typeof deviceProfiles.$inferSelect;

/**
 * `F1.2` (ADR 0141 decisions 12–14, Amendment 2 (b); plan T5.2, C11) — an
 * organization's device profiles, `bms.device_profiles`.
 *
 * **Protocol (`F1.3`, ADR 0143 decisions 12–13, plan T7.2, C18).** A row is
 * Modbus TCP or BACnet. A create takes the body's protocol; a version, a copy
 * and the version count read the row's; an import takes the stock entry's.
 * The body's point list was parsed by that protocol's arm before any read. A
 * save naming another protocol than the row's is a 400 after the row is read
 * (and after the 404, so it says nothing of a row the caller may not reach).
 * The same code may exist under both protocols, each versioned on its own:
 * the unique key includes `protocol`, and so does every version lookup.
 *
 * **Append-only.** Every save is a new row at `max(version) + 1` and no row is
 * ever updated or deleted (P2): the table grants `bms_tenant` SELECT and
 * INSERT only (migration `0164`), so this service issues neither. A save
 * names the version it was edited from (`baseVersion`); a base that is not the
 * newest is a 409, and two saves racing from the same base are settled by the
 * unique key `(organization_id, protocol, code, version)` — the loser's
 * INSERT raises `23505`, answered 409. `baseVersion` must equal `:id`'s own
 * version, and that version must be the newest. Never `SELECT … FOR UPDATE`, which
 * needs UPDATE.
 *
 * **`verified` (P2).** A create, an edit and a copy write `false`; only an
 * import copies the stock file's value. `created_by` is the caller's
 * `bms.users` id, never a body field.
 *
 * **Pools.** Rows are read and written on the tenant pool inside
 * `withTenant(organizationId)`, so FORCE RLS bounds every statement. The one
 * fleet read is `organizationOf`, which maps a `:id` to its organization and
 * nothing else, so the gate can run before the tenant transaction opens.
 *
 * **Gates (403 → 400 → 404 → 409, §4.7).** The role gate runs before any body
 * is parsed. Reads are any master-data user's who may manage the organization
 * (`canManageOrganization`, the asset-template read rule), so a location admin
 * binding an RTU can read its organization's profiles. Writes are the global
 * `admin` and an `organization_admin` with a direct grant on the organization
 * (`isOrganizationLevelAdmin`, the gate ADR 0141 Amendment 1 (c) names for the
 * organization's poll interval): a role outside those two is 403 before the
 * body; an organization the caller may not reach is the same 404 as a missing
 * one.
 *
 * **Stock import** copies from the repository list, never from a peer
 * organization's row of the same code (`asset-templates-stock.service.ts`).
 *
 * **Audit (§9.6).** Every write audits on its own transaction with the
 * organization id, the protocol, the code, the version and the register
 * count — never the register list.
 */
@Injectable()
export class DeviceProfilesAdminService {
  constructor(
    @Inject(TENANT_DRIZZLE) private readonly tenantDb: BmsDb,
    @Inject(FLEET_DRIZZLE) private readonly fleetDb: BmsDb,
    private readonly accessControl: AccessControlService,
    private readonly audit: MasterDataAuditService,
    @Inject(STOCK_DEVICE_PROFILES_TOKEN) private readonly stock: readonly StockDeviceProfile[],
  ) {}

  /** Every version of every profile of one organization, by code, newest version first. */
  async list(jwt: JwtPayload, query: unknown): Promise<DeviceProfileList> {
    await this.accessControl.requireMasterDataUser(jwt);
    const { organizationId } = parseBody(listDeviceProfilesQuerySchema.safeParse(query));
    await this.assertReadable(jwt, organizationId, ORGANIZATION_NOT_FOUND_MESSAGE);
    const rows = await withTenant(this.tenantDb, organizationId, (tx) =>
      tx
        .select()
        .from(deviceProfiles)
        .where(eq(deviceProfiles.organizationId, organizationId))
        .orderBy(asc(deviceProfiles.code), desc(deviceProfiles.version)),
    );
    return rows.map(toDeviceProfileDto);
  }

  async getById(jwt: JwtPayload, id: string): Promise<DeviceProfileDto> {
    await this.accessControl.requireMasterDataUser(jwt);
    const profileId = parseId(id);
    const organizationId = await this.organizationOf(profileId);
    await this.assertReadable(jwt, organizationId, PROFILE_NOT_FOUND_MESSAGE);
    return toDeviceProfileDto(
      await withTenant(this.tenantDb, organizationId, (tx) => readRow(tx, profileId)),
    );
  }

  /** A new profile at version 1, `verified: false`. A code the organization holds is a 409. */
  async create(jwt: JwtPayload, input: unknown): Promise<DeviceProfileDto> {
    const userId = await this.requireWriter(jwt);
    const body = parseBody(createDeviceProfileBodySchema.safeParse(input));
    await this.assertWritable(jwt, body.organizationId, ORGANIZATION_NOT_FOUND_MESSAGE);
    return this.insert(jwt, body.organizationId, {
      action: "master.device_profile.create",
      values: {
        protocol: body.protocol,
        code: body.code,
        version: 1,
        vendor: body.vendor,
        model: body.model,
        source: body.source,
        verified: false,
        registers: body.registers,
        stockCode: null,
        stockVersion: null,
        createdBy: userId,
      },
      payload: {},
      onUnique: () => new ConflictException(codeTakenMessage(body.code)),
    });
  }

  /**
   * The next version of `:id`'s code, from the version the editor was opened
   * on. A stale base is a 409 before the INSERT; a race from the same base is
   * the unique key's 409.
   */
  async saveVersion(jwt: JwtPayload, id: string, input: unknown): Promise<DeviceProfileDto> {
    const userId = await this.requireWriter(jwt);
    const profileId = parseId(id);
    const body = parseBody(saveDeviceProfileVersionBodySchema.safeParse(input));
    const organizationId = await this.organizationOf(profileId);
    await this.assertWritable(jwt, organizationId, PROFILE_NOT_FOUND_MESSAGE);
    return this.insert(jwt, organizationId, {
      action: "master.device_profile.save_version",
      values: async (tx) => {
        const base = await readRow(tx, profileId);
        // A profile never changes protocol; the body's list was parsed by its own protocol's arm.
        if (body.protocol !== base.protocol) {
          throw new BadRequestException(PROTOCOL_MISMATCH_MESSAGE);
        }
        const newest = await newestVersion(tx, organizationId, body.protocol, base.code);
        // The editor's base is `:id`'s own version, and that version is still the newest. A
        // `baseVersion` naming a newer row than the one opened is a 409 too: the edit was made
        // on `:id`, not on what `baseVersion` names.
        if (body.baseVersion !== base.version || base.version !== newest) {
          throw new ConflictException(STALE_BASE_MESSAGE);
        }
        return {
          protocol: body.protocol,
          code: base.code,
          version: newest + 1,
          vendor: body.vendor,
          model: body.model,
          source: body.source,
          verified: false,
          registers: body.registers,
          stockCode: null,
          stockVersion: null,
          createdBy: userId,
        };
      },
      payload: { baseVersion: body.baseVersion },
      onUnique: () => new ConflictException(STALE_BASE_MESSAGE),
    });
  }

  /** `:id`'s row under a new code at version 1, in the same organization, `verified: false`. */
  async copy(jwt: JwtPayload, id: string, input: unknown): Promise<DeviceProfileDto> {
    const userId = await this.requireWriter(jwt);
    const profileId = parseId(id);
    const body = parseBody(copyDeviceProfileBodySchema.safeParse(input));
    const organizationId = await this.organizationOf(profileId);
    await this.assertWritable(jwt, organizationId, PROFILE_NOT_FOUND_MESSAGE);
    let copiedFrom: { code: string; version: number } | null = null;
    return this.insert(jwt, organizationId, {
      action: "master.device_profile.copy",
      values: async (tx) => {
        const from = await readRow(tx, profileId);
        copiedFrom = { code: from.code, version: from.version };
        return {
          // The copy is the row's protocol and list, as stored (the shared schemas parsed it on write).
          protocol: protocolOf(from),
          code: body.code,
          version: 1,
          vendor: from.vendor,
          model: from.model,
          source: from.source as DeviceProfile["source"],
          verified: false,
          registers: from.registers as ModbusRegister[] | BacnetPoint[],
          stockCode: null,
          stockVersion: null,
          createdBy: userId,
        };
      },
      payload: () => ({ copiedFrom }),
      onUnique: () => new ConflictException(codeTakenMessage(body.code)),
    });
  }

  /** What the repository ships. Reads no database. */
  async listStock(jwt: JwtPayload): Promise<StockDeviceProfileList> {
    await this.accessControl.requireMasterDataUser(jwt);
    return this.stock.map((entry) => ({ ...entry }));
  }

  /**
   * One stock profile into an organization, at `max(version) + 1` of its code
   * (1 for a code it does not hold), carrying the file's `verified` and
   * stamped with the file's code and version. The registers come from the
   * repository list, never from another organization's row.
   */
  async importStock(jwt: JwtPayload, code: string, input: unknown): Promise<DeviceProfileDto> {
    const userId = await this.requireWriter(jwt);
    const stockCode = parseStockCode(code);
    const body = parseBody(importStockDeviceProfileBodySchema.safeParse(input));
    // The organization before the code, so a caller outside it learns nothing of the list.
    await this.assertWritable(jwt, body.organizationId, ORGANIZATION_NOT_FOUND_MESSAGE);
    const entry = this.stock.find((candidate) => candidate.code === stockCode);
    if (!entry) {
      throw new NotFoundException(STOCK_PROFILE_NOT_FOUND_MESSAGE);
    }
    return this.insert(jwt, body.organizationId, {
      action: "master.device_profile.import",
      values: async (tx) => ({
        protocol: entry.protocol,
        code: entry.code,
        version: (await newestVersion(tx, body.organizationId, entry.protocol, entry.code)) + 1,
        vendor: entry.vendor,
        model: entry.model,
        source: entry.source,
        verified: entry.verified,
        registers: entry.registers,
        stockCode: entry.code,
        stockVersion: entry.version,
        createdBy: userId,
      }),
      payload: { stockCode: entry.code, stockVersion: entry.version },
      onUnique: () => new ConflictException(importRaceMessage(entry.code)),
    });
  }

  /**
   * The one INSERT every write goes through, on the tenant pool inside
   * `withTenant`, with its audit row on the same transaction. A row is never
   * updated (P2, migration `0164`'s REVOKE).
   */
  private async insert(
    jwt: JwtPayload,
    organizationId: string,
    write: {
      action: string;
      values: NewProfile | ((tx: BmsTx) => Promise<NewProfile>);
      payload: Record<string, unknown> | (() => Record<string, unknown>);
      onUnique: () => Error;
    },
  ): Promise<DeviceProfileDto> {
    const row = await translateConstraintErrors(
      () =>
        withTenant(this.tenantDb, organizationId, async (tx) => {
          const values = typeof write.values === "function" ? await write.values(tx) : write.values;
          const [inserted] = await tx
            .insert(deviceProfiles)
            .values({ ...values, organizationId })
            .returning();
          if (!inserted) {
            throw new Error("F1.2: the device profile insert returned no row");
          }
          const extra = typeof write.payload === "function" ? write.payload() : write.payload;
          await this.audit.write(
            {
              actor: jwt,
              action: write.action,
              entityType: "device_profile",
              entityId: inserted.id,
              organizationId,
              // The protocol, code, version and count — never the register list (§9.6).
              payload: {
                ...extra,
                protocol: inserted.protocol,
                code: inserted.code,
                version: inserted.version,
                verified: inserted.verified,
                registerCount: values.registers.length,
              },
            },
            tx,
          );
          return inserted;
        }),
      {
        onUnique: (err) =>
          constraintOf(err) === "device_profiles_org_protocol_code_version_key" ? write.onUnique() : (err as Error),
        onForeignKey: () => new NotFoundException(ORGANIZATION_NOT_FOUND_MESSAGE),
      },
    );
    return toDeviceProfileDto(row);
  }

  /** The global admin or an organization admin, by the `bms.users` role; returns the user id for `created_by`. */
  private async requireWriter(jwt: JwtPayload): Promise<string> {
    const user = await this.accessControl.requireMasterDataUser(jwt);
    if (user.role !== "admin" && user.role !== "organization_admin") {
      throw new ForbiddenException(WRITE_ROLE_MESSAGE);
    }
    return user.id;
  }

  private async assertWritable(jwt: JwtPayload, organizationId: string, message: string): Promise<void> {
    if (!(await this.accessControl.isOrganizationLevelAdmin(jwt, organizationId))) {
      throw new NotFoundException(message);
    }
  }

  private async assertReadable(jwt: JwtPayload, organizationId: string, message: string): Promise<void> {
    if (!(await this.accessControl.canManageOrganization(jwt, organizationId))) {
      throw new NotFoundException(message);
    }
  }

  /**
   * The organization of a profile row, read on the fleet pool because the
   * tenant transaction cannot open before it is known. Reads the one column;
   * the row itself is read again under `withTenant`.
   */
  private async organizationOf(id: string): Promise<string> {
    const [row] = await this.fleetDb
      .select({ organizationId: deviceProfiles.organizationId })
      .from(deviceProfiles)
      .where(eq(deviceProfiles.id, id))
      .limit(1);
    if (!row) {
      throw new NotFoundException(PROFILE_NOT_FOUND_MESSAGE);
    }
    return row.organizationId;
  }
}

/** What a write supplies; the organization is the service's. */
type NewProfile = {
  protocol: DeviceProfileProtocol;
  code: string;
  version: number;
  vendor: string;
  model: string;
  source: DeviceProfile["source"];
  verified: boolean;
  registers: ModbusRegister[] | BacnetPoint[];
  stockCode: string | null;
  stockVersion: number | null;
  createdBy: string;
};

async function readRow(tx: BmsTx, id: string): Promise<ProfileRow> {
  const [row] = await tx.select().from(deviceProfiles).where(eq(deviceProfiles.id, id)).limit(1);
  if (!row) {
    throw new NotFoundException(PROFILE_NOT_FOUND_MESSAGE);
  }
  return row;
}

/** The newest version of `code` under `protocol` in the organization, `0` when it holds none. */
async function newestVersion(
  tx: BmsTx,
  organizationId: string,
  protocol: DeviceProfileProtocol,
  code: string,
): Promise<number> {
  const [row] = await tx
    .select({ newest: sql<number | null>`max(${deviceProfiles.version})` })
    .from(deviceProfiles)
    .where(
      and(
        eq(deviceProfiles.organizationId, organizationId),
        eq(deviceProfiles.protocol, protocol),
        eq(deviceProfiles.code, code),
      ),
    );
  return Number(row?.newest ?? 0);
}

/**
 * A row's protocol, narrowed. `device_profiles_protocol_check` (migration
 * `0165`) admits exactly these two, so anything else is a schema the service
 * was not built for, and a 500 rather than a row read as the wrong protocol.
 */
function protocolOf(row: ProfileRow): DeviceProfileProtocol {
  if (row.protocol === "modbus_tcp" || row.protocol === "bacnet") {
    return row.protocol;
  }
  throw new Error("F1.3: a device profile row carries a protocol this service does not know");
}

/**
 * A row as the wire carries it, on its protocol's arm. `source` and
 * `registers` were parsed by the shared schemas of the row's protocol before
 * every write.
 */
export function toDeviceProfileDto(row: ProfileRow): DeviceProfileDto {
  const common = {
    id: row.id,
    organizationId: row.organizationId,
    code: row.code,
    version: row.version,
    vendor: row.vendor,
    model: row.model,
    source: row.source as DeviceProfileDto["source"],
    verified: row.verified,
    stockCode: row.stockCode,
    stockVersion: row.stockVersion,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
  };
  const protocol = protocolOf(row);
  switch (protocol) {
    case "modbus_tcp":
      return { protocol, ...common, registers: row.registers as ModbusDeviceProfileDto["registers"] };
    case "bacnet":
      return { protocol, ...common, registers: row.registers as BacnetDeviceProfileDto["registers"] };
  }
}

function parseId(id: string): string {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) {
    throw new BadRequestException("Not a device profile id");
  }
  return parsed.data;
}

function parseStockCode(code: string): string {
  const parsed = deviceProfileCodeSchema.safeParse(code);
  if (!parsed.success) {
    throw new BadRequestException("Not a device profile code");
  }
  return parsed.data;
}

/** A refused body or query is a 400 with the flattened issues (the payload-formats idiom). */
function parseBody<T>(result: { success: true; data: T } | { success: false; error: ZodError }): T {
  if (!result.success) {
    throw new BadRequestException(result.error.flatten());
  }
  return result.data;
}
