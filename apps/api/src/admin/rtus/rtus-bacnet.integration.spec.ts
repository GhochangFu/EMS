import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type pg from "pg";
import { expect } from "vitest";

import { bacnetConfigSchema, bacnetDeviceSchema } from "@bms/shared";
import type { JwtPayload } from "@bms/shared";

import type { RtusBacnetService } from "./rtus-bacnet.service";
import type { RtusAdminService } from "./rtus.service";
import {
  RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE,
  RTU_BACNET_INGEST_SOURCE_MESSAGE,
  RTU_BACNET_OTHER_PROTOCOL_MESSAGE,
  RTU_BACNET_PROFILE_NOT_FOUND_MESSAGE,
} from "./rtus-bacnet.service";

/**
 * `F1.3` (ADR 0143 decisions 5, 6, 11 and 15; plan T9.2, T9.3, builder call C19) —
 * `PUT /admin/rtus/:id/bacnet` against a real database: what the connection row holds after a
 * bind, the refusals, one organization per BACnet endpoint, reactivation, the asset hand-over and
 * the audit row. The sibling `.test.ts` owns the lifecycle (two fresh organizations, an
 * organization admin and a location on each, profile rows inserted by the superuser: the table is
 * append-only by privilege, migration `0164`, widened to `bacnet` by `0165`).
 *
 * **Every case is self-contained**: it creates its own RTUs on its own endpoint host, so any one
 * case runs alone or in any order.
 */

export type RtuBacnetFixtures = {
  svc: RtusBacnetService;
  rtus: RtusAdminService;
  /** `bms_fleet`: reads across organizations for the assertions and plants fixture rows. */
  observer: pg.Pool;
  /** The superuser: inserts profile rows (append-only by privilege) and edge gateways. */
  superPool: pg.Pool;
  stamp: string;
  orgA: string;
  orgB: string;
  locationA: string;
  locationB: string;
  adminA: JwtPayload;
  adminB: JwtPayload;
  createdRtuIds: string[];
};

const SOURCE = { document: "F1.3 fixture points list", revision: "2026-12-03", pages: "1" };

/** A stored BACnet profile row's points, every default written out (as a profile write stores them). */
function points(prefix: string, count: number) {
  return Array.from({ length: count }, (_, i) => ({
    sourceKey: `${prefix}_${i}`,
    objectType: "analog-input",
    objectInstance: i + 1,
    scale: 1,
    offset: 0,
  }));
}

/** Inserts one profile row for `organizationId`; returns its id and point list. */
async function profile(
  ctx: RtuBacnetFixtures,
  organizationId: string,
  name: string,
  options: { version?: number; prefix?: string; count?: number; protocol?: "bacnet" | "modbus_tcp" } = {},
): Promise<{ id: string; code: string; version: number; registers: unknown[] }> {
  const { version = 1, prefix = "temp", count = 3, protocol = "bacnet" } = options;
  const code = `f13-${ctx.stamp}-${name}`;
  const registers =
    protocol === "bacnet"
      ? points(prefix, count)
      : [{ sourceKey: `${prefix}_0`, table: "holding", address: 0, type: "float32", wordOrder: "big", byteSwap: false, scale: 1, offset: 0 }];
  const { rows } = await ctx.superPool.query<{ id: string }>(
    `INSERT INTO bms.device_profiles (organization_id, protocol, code, version, vendor, model, source, verified, registers)
     VALUES ($1, $2, $3, $4, 'Vendor', 'Model', $5::jsonb, false, $6::jsonb) RETURNING id`,
    [organizationId, protocol, code, version, JSON.stringify(SOURCE), JSON.stringify(registers)],
  );
  return { id: rows[0]!.id, code, version, registers };
}

async function rtu(
  ctx: RtuBacnetFixtures,
  side: "A" | "B",
  name: string,
  ingestEnabled = false,
  sourceType: "catalog" | "mqtt" | "simulator" = "catalog",
): Promise<string> {
  const created = await ctx.rtus.create(side === "A" ? ctx.adminA : ctx.adminB, {
    locationId: side === "A" ? ctx.locationA : ctx.locationB,
    code: `f13b-${ctx.stamp}-${name}`,
    displayName: `F1.3 BACnet ${name}`,
    sourceType,
    rtuCode: `F13B-${ctx.stamp}-${name}`.slice(0, 64),
    ingestEnabled,
  });
  ctx.createdRtuIds.push(created.id);
  return created.id;
}

async function storedRow(ctx: RtuBacnetFixtures, rtuId: string): Promise<{ protocol: string; config: Record<string, unknown> } | undefined> {
  const { rows } = await ctx.observer.query<{ protocol: string; config: Record<string, unknown> }>(
    "SELECT protocol, config FROM bms.rtu_connection_configs WHERE rtu_id = $1",
    [rtuId],
  );
  return rows[0];
}

async function plant(ctx: RtuBacnetFixtures, organizationId: string, rtuId: string, protocol: string, config: unknown): Promise<void> {
  await ctx.observer.query(
    "INSERT INTO bms.rtu_connection_configs (organization_id, rtu_id, protocol, config) VALUES ($1, $2, $3, $4::jsonb)",
    [organizationId, rtuId, protocol, JSON.stringify(config)],
  );
}

async function rejection(run: Promise<unknown>): Promise<unknown> {
  return run.then(
    () => new Error("expected a refusal, got a result"),
    (err: unknown) => err,
  );
}

function host(ctx: RtuBacnetFixtures, name: string): string {
  return `f13-${ctx.stamp}-${name}.local`;
}

function bind(ctx: RtuBacnetFixtures, endpoint: string, profileId: string, deviceInstance = 1, extra: Record<string, unknown> = {}) {
  return { host: host(ctx, endpoint), pollIntervalMs: null, deviceInstance, profileId, ...extra };
}

/**
 * BB1 — an RTU with no connection row gets one with `protocol = 'bacnet'`; the stored
 * `config.device.points` deep-equal the profile row's list; `profile` is `{ code, version }`; the
 * config passes the adapter's own strict schemas; the answer carries the summary.
 */
export async function assertABacnetBindCreatesTheRowAndCopiesThePoints(ctx: RtuBacnetFixtures): Promise<void> {
  const p = await profile(ctx, ctx.orgA, "bb1");
  const id = await rtu(ctx, "A", "bb1");
  expect(await storedRow(ctx, id)).toBeUndefined();

  const dto = await ctx.svc.bind(ctx.adminA, id, {
    host: host(ctx, "BB1").toUpperCase(),
    port: 47809,
    pollIntervalMs: 30_000,
    deviceInstance: 1234,
    profileId: p.id,
  });
  const row = await storedRow(ctx, id);
  expect(row?.protocol).toBe("bacnet");
  const { device, pollIntervalMs, ...connection } = row!.config;
  expect(device).toEqual({ deviceInstance: 1234, covMaxSubscriptions: 32, profile: { code: p.code, version: 1 }, points: p.registers });
  expect((device as { points: unknown }).points).toEqual(p.registers);
  expect(pollIntervalMs).toBe(30_000);
  expect(connection).toEqual({ host: host(ctx, "bb1"), port: 47809 });
  expect(bacnetConfigSchema.safeParse(connection).success).toBe(true);
  expect(bacnetDeviceSchema.safeParse(device).success).toBe(true);
  expect(dto.modbus).toBeNull();
  expect(dto.bacnet).toEqual({
    host: host(ctx, "bb1"),
    port: 47809,
    deviceInstance: 1234,
    timeoutMs: null,
    retries: null,
    covLifetimeSeconds: null,
    covMaxSubscriptions: 32,
    pollIntervalMs: 30_000,
    profile: { code: p.code, version: 1 },
    pointCount: 3,
  });
}

/** BB2 — a Modbus profile id, another organization's BACnet profile and an unknown id are one 404; nothing is written. */
export async function assertAModbusOrForeignProfileIs404(ctx: RtuBacnetFixtures): Promise<void> {
  const modbus = await profile(ctx, ctx.orgA, "bb2-modbus", { protocol: "modbus_tcp" });
  const foreign = await profile(ctx, ctx.orgB, "bb2-foreign");
  const id = await rtu(ctx, "A", "bb2");
  for (const profileId of [modbus.id, foreign.id, "00000000-0000-4000-8000-000000000000"]) {
    const err = await rejection(ctx.svc.bind(ctx.adminA, id, bind(ctx, "bb2", profileId)));
    expect(err).toBeInstanceOf(NotFoundException);
    expect((err as NotFoundException).message).toBe(RTU_BACNET_PROFILE_NOT_FOUND_MESSAGE);
  }
  expect(await storedRow(ctx, id)).toBeUndefined();
}

/** BB3 — an RTU whose connection row is MQTT or Modbus is 409, and its row is left as it was. */
export async function assertAnotherProtocolsRowIs409(ctx: RtuBacnetFixtures): Promise<void> {
  const p = await profile(ctx, ctx.orgA, "bb3");
  for (const [name, protocol, config] of [
    ["bb3-mqtt", "mqtt", { host: "broker.local", port: 8883 }],
    ["bb3-modbus", "modbus_tcp", { host: "meter.local", port: 502 }],
  ] as const) {
    const id = await rtu(ctx, "A", name);
    await plant(ctx, ctx.orgA, id, protocol, config);
    const err = await rejection(ctx.svc.bind(ctx.adminA, id, bind(ctx, name, p.id)));
    expect(err).toBeInstanceOf(ConflictException);
    expect((err as ConflictException).message).toBe(RTU_BACNET_OTHER_PROTOCOL_MESSAGE);
    expect(await storedRow(ctx, id)).toEqual({ protocol, config });
  }
}

/** BB3b — a live MQTT RTU (source type `mqtt`, no connection row) is 409; a `simulator` RTU binds. */
export async function assertALiveMqttSourceIsRefusedABacnetBind(ctx: RtuBacnetFixtures): Promise<void> {
  const p = await profile(ctx, ctx.orgA, "bb3b");
  const id = await rtu(ctx, "A", "bb3b", true, "mqtt");
  const err = await rejection(ctx.svc.bind(ctx.adminA, id, bind(ctx, "bb3b", p.id)));
  expect(err).toBeInstanceOf(ConflictException);
  expect((err as ConflictException).message).toBe(RTU_BACNET_INGEST_SOURCE_MESSAGE);
  expect(await storedRow(ctx, id)).toBeUndefined();
  const sim = await rtu(ctx, "A", "bb3b-sim", false, "simulator");
  await ctx.svc.bind(ctx.adminA, sim, bind(ctx, "bb3b", p.id, 2));
  expect((await storedRow(ctx, sim))?.protocol).toBe("bacnet");
}

/**
 * BB4 — a re-bind replaces the config: `pollIntervalMs: null` removes the key, an omitted setting
 * removes it, a later profile version is copied only when saved again, and the row is updated, not
 * duplicated.
 */
export async function assertABacnetRebindRewritesTheConfig(ctx: RtuBacnetFixtures): Promise<void> {
  const p1 = await profile(ctx, ctx.orgA, "bb4");
  const id = await rtu(ctx, "A", "bb4");
  const first = await ctx.svc.bind(ctx.adminA, id, bind(ctx, "bb4", p1.id, 7, { timeoutMs: 5000, retries: 2, pollIntervalMs: 20_000 }));
  expect(first.bacnet).toMatchObject({ timeoutMs: 5000, retries: 2, pollIntervalMs: 20_000, deviceInstance: 7 });
  const p2 = await profile(ctx, ctx.orgA, "bb4", { version: 2, prefix: "edited", count: 5 });
  // A later version never reaches the bound RTU by itself (decision 15).
  expect(JSON.stringify((await storedRow(ctx, id))!.config)).not.toContain("edited_");

  const second = await ctx.svc.bind(ctx.adminA, id, bind(ctx, "bb4", p2.id, 8));
  const rebound = (await storedRow(ctx, id))!.config;
  expect(rebound).not.toHaveProperty("pollIntervalMs");
  expect(rebound).not.toHaveProperty("timeoutMs");
  expect(rebound).not.toHaveProperty("retries");
  expect(rebound.device).toMatchObject({ deviceInstance: 8, profile: { code: p2.code, version: 2 }, points: p2.registers });
  expect(second.bacnet).toMatchObject({ pollIntervalMs: null, timeoutMs: null, retries: null, pointCount: 5 });
  const { rows } = await ctx.observer.query("SELECT 1 FROM bms.rtu_connection_configs WHERE rtu_id = $1", [id]);
  expect(rows).toHaveLength(1);
}

/** BB5 — a body the contract refuses is a 400 before any read: an IPv6 host, a point list, 999 ms, no instance. */
export async function assertABadBacnetBodyIs400(ctx: RtuBacnetFixtures): Promise<void> {
  const p = await profile(ctx, ctx.orgA, "bb5");
  const id = await rtu(ctx, "A", "bb5");
  const ok = bind(ctx, "bb5", p.id);
  const { deviceInstance: _instance, ...withoutInstance } = ok;
  for (const body of [
    { ...ok, host: "fd00::5" },
    { ...ok, points: p.registers },
    { ...ok, pollIntervalMs: 999 },
    { ...ok, unitId: 1 },
    withoutInstance,
  ]) {
    expect(await rejection(ctx.svc.bind(ctx.adminA, id, body))).toBeInstanceOf(BadRequestException);
  }
  expect(await storedRow(ctx, id)).toBeUndefined();
}

/** BB6 — an ingest-enabled RTU's assets go to the ingest host once bound (the `F4.59` rule); ingest off stays `catalog`. */
export async function assertTheBacnetBindMovesTheAssets(ctx: RtuBacnetFixtures): Promise<void> {
  const p = await profile(ctx, ctx.orgA, "bb6");
  const asset = async (rtuId: string, name: string): Promise<string> => {
    const { rows } = await ctx.observer.query<{ id: string }>(
      `INSERT INTO bms.assets (organization_id, code, name, site_name, location_id, rtu_id, domain, meta)
       VALUES ($1, $2, $3, 'F1.3 site', $4, $5, 'electrical', '{"telemetrySource":"catalog","telemetryEnabled":true}'::jsonb)
       RETURNING id`,
      [ctx.orgA, `f13b-${ctx.stamp}-${name}`, `F1.3 asset ${name}`, ctx.locationA, rtuId],
    );
    return rows[0]!.id;
  };
  const meta = async (assetId: string) =>
    (await ctx.observer.query<{ meta: Record<string, unknown> }>("SELECT meta FROM bms.assets WHERE id = $1", [assetId])).rows[0]!
      .meta;
  const on = await rtu(ctx, "A", "bb6-on", true);
  const off = await rtu(ctx, "A", "bb6-off", false);
  const onAsset = await asset(on, "bb6-on-asset");
  const offAsset = await asset(off, "bb6-off-asset");
  await ctx.svc.bind(ctx.adminA, on, bind(ctx, "bb6", p.id, 1));
  await ctx.svc.bind(ctx.adminA, off, bind(ctx, "bb6", p.id, 2));
  expect(await meta(onAsset)).toEqual({ telemetrySource: "mqtt", telemetryEnabled: true });
  expect(await meta(offAsset)).toEqual({ telemetrySource: "catalog", telemetryEnabled: true });
}

/** BB7 — one audit row in the RTU's organization with the profile reference and the count, never the list. */
export async function assertTheBacnetAuditHoldsNoPointList(ctx: RtuBacnetFixtures): Promise<void> {
  const p = await profile(ctx, ctx.orgA, "bb7", { prefix: "secretkey", count: 4 });
  const id = await rtu(ctx, "A", "bb7");
  await ctx.svc.bind(ctx.adminA, id, bind(ctx, "bb7", p.id, 99, { pollIntervalMs: 60_000 }));
  const { rows } = await ctx.observer.query<{ action: string; organization_id: string; payload: Record<string, unknown> }>(
    "SELECT action, organization_id, payload FROM bms.audit_log WHERE entity_id = $1 AND action LIKE 'master.rtu.bacnet%'",
    [id],
  );
  expect(rows).toHaveLength(1);
  expect(rows[0]!.action).toBe("master.rtu.bacnet.update");
  expect(rows[0]!.organization_id).toBe(ctx.orgA);
  expect(rows[0]!.payload).toMatchObject({
    created: true,
    fromProfile: null,
    profile: { code: p.code, version: 1 },
    pointCount: 4,
    host: host(ctx, "bb7"),
    port: 47808,
    deviceInstance: 99,
    pollIntervalMs: 60_000,
  });
  const text = JSON.stringify(rows[0]!.payload);
  expect(text).not.toContain("secretkey_");
  expect(text).not.toContain("points");
  expect(text).not.toContain("registers");
}

/** Puts `rtuId` on a fresh edge gateway of its organization (superuser: the composite FK). */
async function edgeServe(ctx: RtuBacnetFixtures, side: "A" | "B", rtuId: string, name: string): Promise<void> {
  const { rows } = await ctx.superPool.query<{ id: string }>(
    "INSERT INTO bms.edge_gateways (organization_id, location_id, code, name) VALUES ($1, $2, $3, $3) RETURNING id",
    [side === "A" ? ctx.orgA : ctx.orgB, side === "A" ? ctx.locationA : ctx.locationB, `F13B-${ctx.stamp}-${name}`],
  );
  await ctx.superPool.query("UPDATE bms.rtus SET edge_gateway_id = $1 WHERE id = $2", [rows[0]!.id, rtuId]);
}

/**
 * BB8 — T9.2, decision 11: a BACnet endpoint of another organization's active cloud-served RTU is a
 * 409 naming neither organization (case-insensitive host, a stored row with no port is 47808); an
 * edge-served or inactive one is not; a second RTU of the same organization binds; a Modbus row on
 * the same `host:port` is another protocol's endpoint and does not block.
 */
export async function assertAnotherOrganizationsBacnetEndpointIs409(ctx: RtuBacnetFixtures): Promise<void> {
  const pA = await profile(ctx, ctx.orgA, "bb8a");
  const pB = await profile(ctx, ctx.orgB, "bb8b");
  const a1 = await rtu(ctx, "A", "bb8-a1");
  await ctx.svc.bind(ctx.adminA, a1, bind(ctx, "bb8", pA.id, 1));
  const a2 = await rtu(ctx, "A", "bb8-a2");
  await ctx.svc.bind(ctx.adminA, a2, bind(ctx, "bb8", pA.id, 2, { port: 47808 }));

  const b1 = await rtu(ctx, "B", "bb8-b1");
  const err = await rejection(ctx.svc.bind(ctx.adminB, b1, { ...bind(ctx, "bb8", pB.id, 3), host: host(ctx, "BB8").toUpperCase() }));
  expect(err).toBeInstanceOf(ConflictException);
  expect((err as ConflictException).message).toBe(RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE);
  expect((err as ConflictException).message).not.toContain(ctx.orgA);
  expect(await storedRow(ctx, b1)).toBeUndefined();

  // A legacy row with no port holds 47808.
  await plant(ctx, ctx.orgA, await rtu(ctx, "A", "bb8-a3"), "bacnet", { host: host(ctx, "bb8-legacy") });
  expect(await rejection(ctx.svc.bind(ctx.adminB, b1, bind(ctx, "bb8-legacy", pB.id, 3)))).toBeInstanceOf(ConflictException);

  // Another port is another endpoint.
  expect((await ctx.svc.bind(ctx.adminB, b1, bind(ctx, "bb8", pB.id, 3, { port: 47809 }))).bacnet).toMatchObject({ port: 47809 });

  // An edge-served or inactive RTU of A does not hold its endpoint against B.
  const edgeA = await rtu(ctx, "A", "bb8-edge");
  await ctx.svc.bind(ctx.adminA, edgeA, bind(ctx, "bb8-edge", pA.id, 1));
  await edgeServe(ctx, "A", edgeA, "bb8-gw-a");
  await ctx.svc.bind(ctx.adminB, await rtu(ctx, "B", "bb8-b2"), bind(ctx, "bb8-edge", pB.id, 2));
  const offA = await rtu(ctx, "A", "bb8-off");
  await ctx.svc.bind(ctx.adminA, offA, bind(ctx, "bb8-off", pA.id, 1));
  await ctx.observer.query("UPDATE bms.rtus SET active = false WHERE id = $1", [offA]);
  await ctx.svc.bind(ctx.adminB, await rtu(ctx, "B", "bb8-b3"), bind(ctx, "bb8-off", pB.id, 2));

  // A Modbus row of A on the same host and port is not a BACnet endpoint.
  await plant(ctx, ctx.orgA, await rtu(ctx, "A", "bb8-modbus"), "modbus_tcp", { host: host(ctx, "bb8-mixed"), port: 47808 });
  await ctx.svc.bind(ctx.adminB, await rtu(ctx, "B", "bb8-b4"), bind(ctx, "bb8-mixed", pB.id, 4));
}

/** BB9 — reactivating a cloud-served BACnet RTU onto an endpoint another organization now holds is the 409; it stays inactive. */
export async function assertBacnetReactivationKeepsOneOrganizationPerEndpoint(ctx: RtuBacnetFixtures): Promise<void> {
  const pA = await profile(ctx, ctx.orgA, "bb9a");
  const pB = await profile(ctx, ctx.orgB, "bb9b");
  const a = await rtu(ctx, "A", "bb9-a");
  await ctx.svc.bind(ctx.adminA, a, bind(ctx, "bb9", pA.id, 1));
  await ctx.rtus.deactivate(ctx.adminA, a);
  const b = await rtu(ctx, "B", "bb9-b");
  await ctx.svc.bind(ctx.adminB, b, bind(ctx, "bb9", pB.id, 2));

  const err = await rejection(ctx.rtus.reactivate(ctx.adminA, a));
  expect(err).toBeInstanceOf(ConflictException);
  expect((err as ConflictException).message).toBe(RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE);
  const { rows } = await ctx.observer.query<{ active: boolean }>("SELECT active FROM bms.rtus WHERE id = $1", [a]);
  expect(rows[0]?.active).toBe(false);

  await ctx.rtus.deactivate(ctx.adminB, b);
  expect((await ctx.rtus.reactivate(ctx.adminA, a)).active).toBe(true);
}

/** BB10 — two organizations binding one BACnet endpoint at the same moment serialise: one wins, the other is the 409. */
export async function assertConcurrentBacnetBindsSerialise(ctx: RtuBacnetFixtures): Promise<void> {
  const pA = await profile(ctx, ctx.orgA, "bb10a");
  const pB = await profile(ctx, ctx.orgB, "bb10b");
  for (let round = 0; round < 3; round += 1) {
    const a = await rtu(ctx, "A", `bb10-a${round}`);
    const b = await rtu(ctx, "B", `bb10-b${round}`);
    const results = await Promise.allSettled([
      ctx.svc.bind(ctx.adminA, a, bind(ctx, `bb10-${round}`, pA.id, 1)),
      ctx.svc.bind(ctx.adminB, b, bind(ctx, `bb10-${round}`, pB.id, 1)),
    ]);
    expect(results.filter((r) => r.status === "fulfilled"), `round ${round}`).toHaveLength(1);
    expect((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException);
  }
}

/** BB11 — another organization's admin is 403 on the RTU, and an unknown RTU is 404. */
export async function assertTheBacnetGateIsTheLocations(ctx: RtuBacnetFixtures): Promise<void> {
  const p = await profile(ctx, ctx.orgA, "bb11");
  const id = await rtu(ctx, "A", "bb11");
  const body = bind(ctx, "bb11", p.id);
  expect(await rejection(ctx.svc.bind(ctx.adminB, id, body))).toBeInstanceOf(ForbiddenException);
  expect(await rejection(ctx.svc.bind(ctx.adminA, "00000000-0000-4000-8000-000000000001", body))).toBeInstanceOf(NotFoundException);
  expect(await storedRow(ctx, id)).toBeUndefined();
}
