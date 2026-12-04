import { BadRequestException, ConflictException } from "@nestjs/common";
import { expect } from "vitest";

import { bacnetConfigSchema, bacnetDeviceSchema, type OnboardingDraft } from "@bms/shared";

import { RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE } from "../rtus/rtu-poll-endpoint";
import { RTU_BACNET_PROFILE_NOT_FOUND_MESSAGE } from "../rtus/rtus-bacnet.service";

import type { OnboardingModbusFixtures } from "./onboarding-commit.modbus-profile.integration.spec";
import { newestDeviceProfilesByCode } from "./onboarding-device-profiles";
import { POLL_RTU_CODE_REQUIRED_MESSAGE } from "./onboarding-validate.service";

/**
 * `F1.3` plan T11.2 (ADR 0143 decisions 11 and 15) — the onboarding commit binds a BACnet device
 * profile, against a real database: the stored row is the RTUs page bind's (points copied,
 * `profile: { code, version }`, the device instance, canonical host); ingest is kept only with a
 * profile; another organization's profile, or a Modbus one, is "not found"; an endpoint another
 * organization's cloud-served BACnet RTU uses is the bind's 409 — with or without a profile, which
 * closes the PR 9 security finding. The sibling `.test.ts` owns the lifecycle (the Modbus suite's
 * fixtures). **Each case is self-contained**: its own draft codes, endpoint host and profile.
 */

export type OnboardingBacnetFixtures = OnboardingModbusFixtures;

const SOURCE = { document: "F1.3 PR 11 fixture points list", revision: "R1", pages: "1" };

/** A stored BACnet profile row's points, every default written out (as a profile write stores them). */
function points(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    sourceKey: `temp_${i}`,
    objectType: "analog-input",
    objectInstance: i + 1,
    scale: 1,
    offset: 0,
  }));
}

async function profile(
  ctx: OnboardingBacnetFixtures,
  organizationId: string,
  name: string,
  options: { version?: number; protocol?: "bacnet" | "modbus_tcp" } = {},
): Promise<{ id: string; code: string; version: number; registers: unknown[] }> {
  const { version = 1, protocol = "bacnet" } = options;
  const code = `f13o-${ctx.stamp}-${name}`;
  const registers =
    protocol === "bacnet"
      ? points(3)
      : [{ sourceKey: "kw_0", table: "holding", address: 0, type: "float32", wordOrder: "big", byteSwap: false, scale: 1, offset: 0 }];
  const { rows } = await ctx.superPool.query<{ id: string }>(
    `INSERT INTO bms.device_profiles (organization_id, protocol, code, version, vendor, model, source, verified, registers)
     VALUES ($1, $2, $3, $4, 'Vendor', 'Model', $5::jsonb, false, $6::jsonb) RETURNING id`,
    [organizationId, protocol, code, version, JSON.stringify(SOURCE), JSON.stringify(registers)],
  );
  return { id: rows[0]!.id, code, version, registers };
}

function host(ctx: OnboardingBacnetFixtures, name: string): string {
  return `f13o-${ctx.stamp}-${name}.local`;
}

/** A commit-ready draft: one BACnet RTU with `config`, one asset mapped to `temp_0` on it. */
function draft(ctx: OnboardingBacnetFixtures, name: string, config: Record<string, unknown>, ingestEnabled?: boolean): OnboardingDraft {
  const code = `F13O-${ctx.stamp}-${name}`.toUpperCase();
  return {
    location: { code, slug: code.toLowerCase(), name: `F1.3 PR 11 ${name}`, type: "smoc_campus", latitude: 0, longitude: 0 },
    // An RTU with ingest on carries its device key (the validator refuses it without one).
    rtus: [
      {
        code: `${code}-RTU`,
        displayName: `${code} RTU`,
        protocol: "bacnet",
        config,
        ingestEnabled,
        ...(ingestEnabled ? { rtuCode: `${code}-RTU` } : {}),
      },
    ],
    // The seeded catalog holds `kw`; declared with no unit or domain, the commit reuses that row.
    pointKeys: [{ code: "kw", name: "Active Power" }],
    assets: [{ rtuIndex: 0, code: `${code}-AS`, name: `${code} asset`, siteName: "F1.3 site", domain: ctx.domain }],
    assetPoints: [{ assetIndex: 0, pointKey: "kw", sourceDataKey: "temp_0" }],
  } as OnboardingDraft;
}

async function seed(ctx: OnboardingBacnetFixtures, d: OnboardingDraft): Promise<string> {
  const { rows } = await ctx.observer.query<{ id: string }>(
    `INSERT INTO bms.onboarding_sessions (organization_id, status, current_phase, draft)
     VALUES ($1, 'draft', 'review', $2::jsonb) RETURNING id`,
    [ctx.orgA, JSON.stringify(d)],
  );
  ctx.sessionIds.push(rows[0]!.id);
  return rows[0]!.id;
}

async function commitDraft(ctx: OnboardingBacnetFixtures, d: OnboardingDraft) {
  const result = await ctx.commit.commit(ctx.admin, await seed(ctx, d));
  ctx.committedLocationIds.push(result.locationId);
  return result;
}

async function rejection(run: Promise<unknown>): Promise<unknown> {
  return run.then(
    () => new Error("expected a refusal, got a result"),
    (err: unknown) => err,
  );
}

async function storedRtu(ctx: OnboardingBacnetFixtures, rtuId: string) {
  const { rows } = await ctx.observer.query<{ ingest_enabled: boolean; rtu_code: string | null; protocol: string; config: Record<string, unknown> }>(
    `SELECT r.ingest_enabled, r.rtu_code, c.protocol, c.config
       FROM bms.rtus r JOIN bms.rtu_connection_configs c ON c.rtu_id = r.id WHERE r.id = $1`,
    [rtuId],
  );
  return rows[0];
}

async function locationCommitted(ctx: OnboardingBacnetFixtures, code: string): Promise<boolean> {
  const { rows } = await ctx.observer.query("SELECT 1 FROM bms.locations WHERE code = $1", [code]);
  return rows.length > 0;
}

/** Plants another organization's active cloud-served RTU whose `protocol` row names `config`. */
async function holder(ctx: OnboardingBacnetFixtures, name: string, protocol: "bacnet" | "modbus_tcp", config: Record<string, unknown>) {
  const { rows } = await ctx.superPool.query<{ id: string }>(
    `INSERT INTO bms.rtus (organization_id, location_id, code, display_name, source_type)
     VALUES ($1, $2, $3, 'F1.3 PR 11 holder', 'catalog') RETURNING id`,
    [ctx.orgB, ctx.locationB, `f13o-${ctx.stamp}-${name}-holder`],
  );
  await ctx.superPool.query(
    `INSERT INTO bms.rtu_connection_configs (organization_id, rtu_id, protocol, config) VALUES ($1, $2, $3, $4::jsonb)`,
    [ctx.orgB, rows[0]!.id, protocol, JSON.stringify(config)],
  );
}

/**
 * OB1 — a draft naming a BACnet profile commits the RTUs page bind's row: the profile's points
 * (deep equal), `profile: { code, version }`, the device instance, the canonical host, the port
 * 47808, no `profileId`; the row passes the adapter's own strict schemas.
 */
export async function assertABacnetProfileIsCopiedIntoTheDeviceSlice(ctx: OnboardingBacnetFixtures): Promise<void> {
  const p = await profile(ctx, ctx.orgA, "ob1");
  const result = await commitDraft(
    ctx,
    draft(ctx, "ob1", { host: host(ctx, "OB1").toUpperCase() + ".", pollIntervalMs: 15_000, profileId: p.id, device: { deviceInstance: 1234 } }),
  );
  const row = await storedRtu(ctx, result.rtuIds[0]);
  expect(row?.protocol).toBe("bacnet");
  const { device, pollIntervalMs, ...connection } = row!.config as { device: Record<string, unknown>; pollIntervalMs?: number } & Record<
    string,
    unknown
  >;
  expect(connection).toEqual({ host: host(ctx, "ob1"), port: 47808 });
  expect(pollIntervalMs).toBe(15_000);
  expect(device).toEqual({ deviceInstance: 1234, covMaxSubscriptions: 32, profile: { code: p.code, version: p.version }, points: p.registers });
  expect(bacnetConfigSchema.safeParse(connection).success).toBe(true);
  expect(bacnetDeviceSchema.safeParse(device).success).toBe(true);
}

/** OB2 — with a profile, the draft's ingest switch is kept, and the asset goes to the ingest host. */
export async function assertABoundBacnetRtuKeepsIngestOn(ctx: OnboardingBacnetFixtures): Promise<void> {
  const p = await profile(ctx, ctx.orgA, "ob2");
  const d = draft(ctx, "ob2", { host: host(ctx, "ob2"), profileId: p.id, device: { deviceInstance: 1 } }, true);
  const result = await commitDraft(ctx, d);
  const row = await storedRtu(ctx, result.rtuIds[0]);
  expect(row?.ingest_enabled).toBe(true);
  // 2026-12-04 stack defect: the device key ingest routes by is stored (ADR 0016 §3).
  expect(row?.rtu_code).toBe(d.rtus![0].rtuCode);
  const { rows } = await ctx.observer.query<{ meta: Record<string, unknown> }>("SELECT meta FROM bms.assets WHERE id = $1", [
    result.assetIds[0],
  ]);
  expect(rows[0]?.meta.telemetrySource).toBe("mqtt");
}

/**
 * OB3 — a BACnet draft listing its own points and no profile: committed with ingest off whatever
 * the draft asked, the config as the draft schema parsed it (canonical host, defaults written).
 */
export async function assertRawBacnetPointsAreCommittedWithIngestOff(ctx: OnboardingBacnetFixtures): Promise<void> {
  const raw = [{ sourceKey: "temp_0", objectType: "analog-value", objectInstance: 5 }];
  const result = await commitDraft(
    ctx,
    draft(ctx, "ob3", { host: host(ctx, "OB3").toUpperCase(), device: { deviceInstance: 2, points: raw } }, true),
  );
  const row = await storedRtu(ctx, result.rtuIds[0]);
  expect(row?.ingest_enabled).toBe(false);
  expect(row?.config).toEqual({ host: host(ctx, "ob3"), device: { deviceInstance: 2, points: [{ ...raw[0], scale: 1, offset: 0 }] } });
}

/**
 * OB4 — another organization's BACnet profile, and this organization's Modbus profile, are both
 * "not found" at `config.profileId` on a BACnet RTU, and nothing is written.
 */
export async function assertAForeignOrModbusProfileIsNotFound(ctx: OnboardingBacnetFixtures): Promise<void> {
  const foreign = await profile(ctx, ctx.orgB, "ob4");
  const modbus = await profile(ctx, ctx.orgA, "ob4m", { protocol: "modbus_tcp" });
  for (const [name, p] of [
    ["ob4a", foreign],
    ["ob4b", modbus],
  ] as const) {
    const d = draft(ctx, name, { host: host(ctx, name), profileId: p.id, device: { deviceInstance: 1 } }, true);
    const err = await rejection(ctx.commit.commit(ctx.admin, await seed(ctx, d)));
    expect(err, name).toBeInstanceOf(BadRequestException);
    const body = (err as BadRequestException).getResponse() as { errors: { path: string; message: string }[] };
    expect(body.errors).toEqual([{ path: "rtus.0.config.profileId", message: RTU_BACNET_PROFILE_NOT_FOUND_MESSAGE }]);
    expect(JSON.stringify(body)).not.toContain(p.code);
    expect(await locationCommitted(ctx, d.location!.code), name).toBe(false);
  }
}

/**
 * OB5 — decision 11 at commit (the PR 9 security finding): an endpoint another organization's
 * active cloud-served BACnet RTU uses is the bind's 409, naming neither organization, with a
 * profile, with raw points or with neither, and nothing is written. Another port is another
 * endpoint, and another organization's Modbus row on the same host and port is another protocol:
 * both commit.
 */
export async function assertAnotherOrganizationsBacnetEndpointIs409(ctx: OnboardingBacnetFixtures): Promise<void> {
  await holder(ctx, "ob5", "bacnet", { host: host(ctx, "ob5"), device: { deviceInstance: 9, points: points(1) } });
  const p = await profile(ctx, ctx.orgA, "ob5");
  for (const [name, config] of [
    ["ob5a", { host: host(ctx, "OB5"), profileId: p.id, device: { deviceInstance: 1 } }],
    ["ob5b", { host: host(ctx, "ob5"), port: 47808, device: { deviceInstance: 1, points: points(1) } }],
    ["ob5c", { host: host(ctx, "ob5") }],
  ] as const) {
    const d = draft(ctx, name, config);
    const err = await rejection(ctx.commit.commit(ctx.admin, await seed(ctx, d)));
    expect(err, name).toBeInstanceOf(ConflictException);
    expect((err as ConflictException).message).toBe(RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE);
    expect(await locationCommitted(ctx, d.location!.code), name).toBe(false);
  }
  const other = await commitDraft(ctx, draft(ctx, "ob5d", { host: host(ctx, "ob5"), port: 47809, profileId: p.id, device: { deviceInstance: 1 } }));
  expect((await storedRtu(ctx, other.rtuIds[0]))?.config).toMatchObject({ host: host(ctx, "ob5"), port: 47809 });

  await holder(ctx, "ob5m", "modbus_tcp", { host: host(ctx, "ob5m"), port: 47808 });
  const modbusHeld = await commitDraft(ctx, draft(ctx, "ob5e", { host: host(ctx, "ob5m"), profileId: p.id, device: { deviceInstance: 1 } }));
  expect(modbusHeld.rtuIds).toHaveLength(1);
}

/** OB6 — the commit's audit row names each bound BACnet profile by code and version, and holds no point. */
export async function assertTheAuditNamesTheBacnetProfileAndNoPoint(ctx: OnboardingBacnetFixtures): Promise<void> {
  const p = await profile(ctx, ctx.orgA, "ob6", { version: 2 });
  const result = await commitDraft(ctx, draft(ctx, "ob6", { host: host(ctx, "ob6"), profileId: p.id, device: { deviceInstance: 1 } }, true));
  const { rows } = await ctx.observer.query<{ payload: Record<string, unknown> }>(
    `SELECT payload FROM bms.audit_log WHERE action = 'master.onboarding.commit' AND entity_id = $1`,
    [result.sessionId],
  );
  expect(rows[0]?.payload.bacnetProfiles).toEqual([
    { rtuCode: `F13O-${ctx.stamp}-OB6-RTU`.toUpperCase(), profile: { code: p.code, version: 2 }, pointCount: 3, ingestEnabled: true },
  ]);
  expect(rows[0]?.payload.modbusProfiles).toBeUndefined();
  expect(JSON.stringify(rows[0]?.payload)).not.toContain("temp_1");
}

/**
 * OB7 — the chat's and the workbook's code lookup follows the protocol: one code held as a Modbus
 * and as a BACnet profile resolves to each row by its protocol; a code only another organization
 * holds resolves to nothing.
 */
export async function assertACodeResolvesForItsProtocol(ctx: OnboardingBacnetFixtures): Promise<void> {
  const bacnet = await profile(ctx, ctx.orgA, "ob8");
  const modbus = await profile(ctx, ctx.orgA, "ob7", { protocol: "modbus_tcp", version: 4 });
  const foreign = await profile(ctx, ctx.orgB, "ob7b");
  const forBacnet = await newestDeviceProfilesByCode(ctx.tenantDb, ctx.orgA, "bacnet", [bacnet.code, foreign.code]);
  expect([...forBacnet.entries()]).toEqual([[bacnet.code, { id: bacnet.id, code: bacnet.code, version: 1 }]]);
  const forModbus = await newestDeviceProfilesByCode(ctx.tenantDb, ctx.orgA, "modbus_tcp", [modbus.code]);
  expect([...forModbus.entries()]).toEqual([[modbus.code, { id: modbus.id, code: modbus.code, version: 4 }]]);
}

/**
 * OB8 — the 2026-12-04 Docker-stack defect (owner ruling: refuse): a BACnet RTU with a profile and
 * ingest on but no `rtuCode` committed with `rtu_code` NULL and was never read. The commit now
 * answers 400 with the field error at `rtus.0.rtuCode`, and writes nothing.
 */
export async function assertBacnetIngestOnWithoutAnRtuCodeIsRefused(ctx: OnboardingBacnetFixtures): Promise<void> {
  const p = await profile(ctx, ctx.orgA, "ob9");
  const d = draft(ctx, "ob8", { host: host(ctx, "ob8"), profileId: p.id, device: { deviceInstance: 1 } }, true);
  delete d.rtus![0].rtuCode;
  const err = await rejection(ctx.commit.commit(ctx.admin, await seed(ctx, d)));
  expect(err).toBeInstanceOf(BadRequestException);
  const body = (err as BadRequestException).getResponse() as { errors: { path: string; message: string }[] };
  expect(body.errors).toContainEqual({ path: "rtus.0.rtuCode", message: POLL_RTU_CODE_REQUIRED_MESSAGE });
  expect(await locationCommitted(ctx, d.location!.code)).toBe(false);
}
