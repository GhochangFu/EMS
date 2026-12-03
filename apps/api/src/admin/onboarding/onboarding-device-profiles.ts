import { BadRequestException } from "@nestjs/common";
import { and, desc, eq, inArray } from "drizzle-orm";

import { deviceProfiles } from "@bms/db";
import type { BmsDb } from "@bms/db";
import { DEVICE_PROFILE_PROTOCOLS, deviceProfileCodeSchema, type DeviceProfileProtocol } from "@bms/shared";

import { withTenant } from "../../database/tenant-context";
import type { ParsedExcel } from "./onboarding-excel.service";

/** A device profile as the onboarding draft names it: the newest version of one code. */
export type OnboardingProfileRef = { readonly id: string; readonly code: string; readonly version: number };

/** Resolves one profile code of the turn's organization, for one RTU's protocol; `null` when it holds none. */
export type DeviceProfileLookup = (code: string, protocol: DeviceProfileProtocol) => Promise<OnboardingProfileRef | null>;

/** `F1.3` plan T11.2: whether an RTU's protocol is one a device profile is written for (Modbus TCP, BACnet/IP). */
export function isDeviceProfileProtocol(protocol: string): protocol is DeviceProfileProtocol {
  return (DEVICE_PROFILE_PROTOCOLS as readonly string[]).includes(protocol);
}

/**
 * `F1.2` plan PR 11 (ADR 0141 decision 23), keyed by protocol since `F1.3` plan T11.2 (ADR 0143
 * decision 15) — the newest version of each code the organization holds **for `protocol`**,
 * among `codes`. One code may be held as a Modbus and as a BACnet profile (the unique key names
 * the protocol), so an RTU only ever resolves a profile of its own protocol. The guided chat
 * (`profile: <code>`) and the workbook's `profile_code` column name a profile by code, which an
 * operator can read off the Device profiles page; the draft stores the resolved row's id, which
 * the commit binds. Read under `withTenant` with the organization in the predicate, so a code
 * another organization holds is simply absent. A code outside the profile code class names no
 * row and is not sent.
 */
export async function newestDeviceProfilesByCode(
  tenantDb: BmsDb,
  organizationId: string,
  protocol: DeviceProfileProtocol,
  codes: readonly string[],
): Promise<Map<string, OnboardingProfileRef>> {
  const wanted = [...new Set(codes)].filter((code) => deviceProfileCodeSchema.safeParse(code).success);
  const found = new Map<string, OnboardingProfileRef>();
  if (wanted.length === 0) {
    return found;
  }
  const rows = await withTenant(tenantDb, organizationId, (tx) =>
    tx
      .select({ id: deviceProfiles.id, code: deviceProfiles.code, version: deviceProfiles.version })
      .from(deviceProfiles)
      .where(
        and(
          eq(deviceProfiles.organizationId, organizationId),
          eq(deviceProfiles.protocol, protocol),
          inArray(deviceProfiles.code, wanted),
        ),
      )
      .orderBy(deviceProfiles.code, desc(deviceProfiles.version)),
  );
  for (const row of rows) {
    if (!found.has(row.code)) {
      found.set(row.code, row);
    }
  }
  return found;
}

/**
 * The upload's one call (PR 11 review item 2): the workbook's profile codes resolved for the
 * session's organization and written on their rows.
 */
export function resolveWorkbookProfiles(
  tenantDb: BmsDb,
  organizationId: string,
  parsed: Parameters<typeof applyWorkbookProfiles>[0],
): Promise<void> {
  return applyWorkbookProfiles(parsed, (protocol, codes) => newestDeviceProfilesByCode(tenantDb, organizationId, protocol, codes));
}

/** The one-code lookup the guided chat is handed for its organization. */
export function deviceProfileLookup(tenantDb: BmsDb, organizationId: string): DeviceProfileLookup {
  return async (code, protocol) => (await newestDeviceProfilesByCode(tenantDb, organizationId, protocol, [code])).get(code) ?? null;
}

/**
 * `F1.2` plan PR 11 — the workbook's `profile_code` cells, resolved for the session's organization
 * (`resolve` is `newestDeviceProfilesByCode` bound to it) and written on each row as
 * `config.profileId`, before the draft patch is built. Since `F1.3` T11.2 each row's code is
 * resolved for that row's protocol (one read per protocol named). A code the organization does
 * not hold for that protocol is a 400 naming the row, never the cell (§4.3, §9.6); a sheet naming
 * no profile reads nothing.
 */
export async function applyWorkbookProfiles(
  parsed: { readonly rtus: ParsedExcel["rtus"]; readonly rtuProfileCodes?: ParsedExcel["rtuProfileCodes"] },
  resolve: (protocol: DeviceProfileProtocol, codes: readonly string[]) => Promise<ReadonlyMap<string, OnboardingProfileRef>>,
): Promise<void> {
  // Optional here only: `parseUpload` always sets it; a spec's stand-in parser may not.
  const named = parsed.rtuProfileCodes ?? [];
  if (named.length === 0) {
    return;
  }
  const byProtocol = new Map<DeviceProfileProtocol, { rtuIndex: number; code: string }[]>();
  for (const entry of named) {
    const protocol = parsed.rtus[entry.rtuIndex].protocol;
    // The parser refuses a profile code on any other protocol's row; this keeps the type honest.
    if (!isDeviceProfileProtocol(protocol)) {
      throw new BadRequestException(
        `RTU row ${entry.rtuIndex + 1} names a profile_code, which applies to a Modbus TCP or BACnet/IP RTU only`,
      );
    }
    byProtocol.set(protocol, [...(byProtocol.get(protocol) ?? []), entry]);
  }
  for (const [protocol, entries] of byProtocol) {
    const found = await resolve(protocol, entries.map((entry) => entry.code));
    for (const { rtuIndex, code } of entries) {
      const profile = found.get(code);
      if (!profile) {
        throw new BadRequestException(
          `RTU row ${rtuIndex + 1} names a profile_code this organization does not hold for its protocol; copy it from the Device profiles page and upload the workbook again`,
        );
      }
      const rtu = parsed.rtus[rtuIndex];
      rtu.config = { ...rtu.config, profileId: profile.id };
    }
  }
}
