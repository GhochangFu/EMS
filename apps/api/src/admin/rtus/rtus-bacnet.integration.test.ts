import { randomUUID } from "node:crypto";

import type pg from "pg";
import { afterAll, beforeAll, describe, it } from "vitest";

import { createDb } from "@bms/db";

import { AccessControlService } from "../../auth/access-control.service";
import { openIntegrationPool, requireIntegrationDb } from "../../testing/integration-db-gate";
import { asRole } from "../../testing/role-urls";
import { jwtFor, primeSeededSubjects, rememberSubject } from "../../testing/seeded-subjects";
import { MasterDataAuditService } from "../master-data-audit.service";
import {
  assertABacnetBindCreatesTheRowAndCopiesThePoints,
  assertABacnetRebindRewritesTheConfig,
  assertABadBacnetBodyIs400,
  assertALiveMqttSourceIsRefusedABacnetBind,
  assertAModbusOrForeignProfileIs404,
  assertAnotherOrganizationsBacnetEndpointIs409,
  assertAnotherProtocolsRowIs409,
  assertBacnetReactivationKeepsOneOrganizationPerEndpoint,
  assertConcurrentBacnetBindsSerialise,
  assertTheBacnetAuditHoldsNoPointList,
  assertTheBacnetBindMovesTheAssets,
  assertTheBacnetGateIsTheLocations,
  type RtuBacnetFixtures,
} from "./rtus-bacnet.integration.spec";
import { RtusBacnetService } from "./rtus-bacnet.service";
import { RtusAdminService } from "./rtus.service";

/**
 * `F1.3` (plan T9.2, T9.3) — Vitest entry point. Assertions live in the sibling `.spec` (ADR 0014);
 * this file owns the database lifecycle, as `rtus-modbus.integration.test.ts` does: RTU and profile
 * reads on `bms_tenant` inside `withTenant`, the RTU lookup and the cross-organization endpoint
 * check on `bms_fleet`, access control on `bms_auth` + `bms_fleet`, audit on the tenant
 * transaction. Users, grants, profile rows and edge gateways need the superuser. Cleanup is by the
 * ids this run created.
 */
const because =
  "the stored connection row, the cross-organization endpoint refusal, the tenant policy that hides " +
  "another organization's profile, the asset hand-over and the audit row are all claims about rows " +
  "Postgres holds; a green run without a database asserts none of them.";
const connectionString = requireIntegrationDb({ item: "F1.3", label: "the RTU BACnet bind", because });
const superuserConnectionString = requireIntegrationDb({
  item: "F1.3",
  label: "the RTU BACnet bind's fixture users and profile rows",
  because:
    "the organization admins are bms.users rows with organization grants, and the profile rows are " +
    "append-only by privilege, so only the superuser may insert the one and delete the other.",
  connection: "superuser",
});

describe.skipIf(!connectionString || !superuserConnectionString)("F1.3 — the RTU BACnet bind", { timeout: 60_000 }, () => {
  let observer: pg.Pool;
  let authPool: pg.Pool;
  let tenantPool: pg.Pool;
  let superPool: pg.Pool;
  let ctx: RtuBacnetFixtures;
  const stamp = randomUUID().replace(/-/g, "").slice(0, 8);
  const organizationIds: string[] = [];
  const userIds: string[] = [];
  const locationIds: string[] = [];
  const createdRtuIds: string[] = [];

  beforeAll(async () => {
    const url = connectionString as string;
    observer = await openIntegrationPool(url, "F1.3");
    authPool = await openIntegrationPool(process.env.DATABASE_URL_AUTH ?? asRole(url, "bms_auth", "bms_auth_dev"), "F1.3");
    tenantPool = await openIntegrationPool(
      process.env.DATABASE_URL_TENANT ?? asRole(url, "bms_tenant", "bms_tenant_dev"),
      "F1.3",
    );
    superPool = await openIntegrationPool(superuserConnectionString as string, "F1.3");
    await primeSeededSubjects(observer);

    const side = async (suffix: "A" | "B"): Promise<{ organizationId: string; locationId: string; email: string }> => {
      const { rows: org } = await observer.query<{ id: string }>(
        "INSERT INTO bms.organizations (code, name, currency) VALUES ($1, $2, 'INR') RETURNING id",
        [`F13RB-${stamp.toUpperCase()}-${suffix}`, `F1.3 RTU BACnet ${suffix}`],
      );
      const organizationId = org[0]!.id;
      organizationIds.push(organizationId);
      const { rows: location } = await observer.query<{ id: string }>(
        `INSERT INTO bms.locations (organization_id, code, slug, name, type, latitude, longitude)
         VALUES ($1, $2, $3, 'F1.3 RTU BACnet site', (SELECT code FROM bms.location_types ORDER BY code LIMIT 1), 0, 0)
         RETURNING id`,
        [organizationId, `F13RB-${stamp.toUpperCase()}-${suffix}`, `f13rb-${stamp}-${suffix.toLowerCase()}`],
      );
      locationIds.push(location[0]!.id);
      const email = `f13rb-${stamp}-${suffix.toLowerCase()}@bms.local`;
      const { rows: user } = await superPool.query<{ id: string }>(
        `INSERT INTO bms.users (email, password_hash, display_name, role, organization_id)
           VALUES ($1, 'unused-not-a-login-test', $2, 'organization_admin', $3) RETURNING id`,
        [email, `F1.3 organization admin ${suffix}`, organizationId],
      );
      userIds.push(user[0]!.id);
      rememberSubject(email, user[0]!.id);
      await superPool.query("INSERT INTO bms.user_organization_access (user_id, organization_id) VALUES ($1, $2)", [
        user[0]!.id,
        organizationId,
      ]);
      return { organizationId, locationId: location[0]!.id, email };
    };
    const a = await side("A");
    const b = await side("B");

    const fleetDb = createDb(observer);
    const tenantDb = createDb(tenantPool);
    const accessControl = new AccessControlService(createDb(authPool), fleetDb);
    const audit = new MasterDataAuditService(tenantDb, fleetDb);
    const rtus = new RtusAdminService(fleetDb, tenantDb, accessControl, audit);
    ctx = {
      svc: new RtusBacnetService(fleetDb, tenantDb, accessControl, audit, rtus),
      rtus,
      observer,
      superPool,
      stamp,
      orgA: a.organizationId,
      orgB: b.organizationId,
      locationA: a.locationId,
      locationB: b.locationId,
      adminA: jwtFor(a.email, "organization_admin"),
      adminB: jwtFor(b.email, "organization_admin"),
      createdRtuIds,
    };
  }, 60_000);

  afterAll(async () => {
    if (superPool) {
      await superPool.query("DELETE FROM bms.audit_log WHERE organization_id = ANY($1::uuid[])", [organizationIds]);
      await superPool.query("DELETE FROM bms.assets WHERE organization_id = ANY($1::uuid[])", [organizationIds]);
      // `rtu_connection_configs` goes with its RTU (`ON DELETE CASCADE`).
      await superPool.query("DELETE FROM bms.rtus WHERE id = ANY($1::uuid[])", [createdRtuIds]);
      await superPool.query("DELETE FROM bms.edge_gateways WHERE organization_id = ANY($1::uuid[])", [organizationIds]);
      await superPool.query("DELETE FROM bms.device_profiles WHERE organization_id = ANY($1::uuid[])", [organizationIds]);
      await superPool.query("DELETE FROM bms.user_organization_access WHERE user_id = ANY($1::uuid[])", [userIds]);
      await superPool.query("DELETE FROM bms.users WHERE id = ANY($1::uuid[])", [userIds]);
      await superPool.query("DELETE FROM bms.locations WHERE id = ANY($1::uuid[])", [locationIds]);
      await superPool.query("DELETE FROM bms.organizations WHERE id = ANY($1::uuid[])", [organizationIds]);
    }
    await Promise.all([observer?.end(), authPool?.end(), tenantPool?.end(), superPool?.end()]);
  }, 60_000);

  it("BB1 creates a bacnet row whose points deep-equal the profile's, with { code, version }, passing the adapter's schemas", async () => {
    await assertABacnetBindCreatesTheRowAndCopiesThePoints(ctx);
  });

  it("BB2 answers 404 for a Modbus profile, another organization's and an unknown one", async () => {
    await assertAModbusOrForeignProfileIs404(ctx);
  });

  it("BB3 answers 409 for an RTU whose connection row is MQTT or Modbus", async () => {
    await assertAnotherProtocolsRowIs409(ctx);
  });

  it("BB3b answers 409 for a live MQTT RTU with no row; a simulator RTU binds", async () => {
    await assertALiveMqttSourceIsRefusedABacnetBind(ctx);
  });

  it("BB4 rewrites the config on a re-bind: null removes the interval, omitted settings go", async () => {
    await assertABacnetRebindRewritesTheConfig(ctx);
  });

  it("BB5 answers 400 for an IPv6 host, a point list, 999 ms, a Modbus field or no instance", async () => {
    await assertABadBacnetBodyIs400(ctx);
  });

  it("BB6 moves an ingest-enabled RTU's assets by the existing rule", async () => {
    await assertTheBacnetBindMovesTheAssets(ctx);
  });

  it("BB7 audits master.rtu.bacnet.update with the profile reference and count, never the points", async () => {
    await assertTheBacnetAuditHoldsNoPointList(ctx);
  });

  it("BB8 answers 409 for another organization's active cloud-served BACnet endpoint only", async () => {
    await assertAnotherOrganizationsBacnetEndpointIs409(ctx);
  });

  it("BB9 refuses to reactivate a BACnet RTU onto another organization's endpoint", async () => {
    await assertBacnetReactivationKeepsOneOrganizationPerEndpoint(ctx);
  });

  it("BB10 serialises two organizations' concurrent binds of one BACnet endpoint", async () => {
    await assertConcurrentBacnetBindsSerialise(ctx);
  });

  it("BB11 answers 403 to another organization's admin and 404 for an unknown RTU", async () => {
    await assertTheBacnetGateIsTheLocations(ctx);
  });
});
