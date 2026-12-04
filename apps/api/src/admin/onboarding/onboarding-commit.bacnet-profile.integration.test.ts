import { randomUUID } from "node:crypto";

import type pg from "pg";
import { afterAll, beforeAll, describe, it } from "vitest";

import { createDb } from "@bms/db";

import { AccessControlService } from "../../auth/access-control.service";
import { openIntegrationPool, requireIntegrationDb } from "../../testing/integration-db-gate";
import { asRole } from "../../testing/role-urls";
import { jwtFor, primeSeededSubjects } from "../../testing/seeded-subjects";
import { VocabulariesService } from "../../vocabularies/vocabularies.service";
import { MasterDataAuditService } from "../master-data-audit.service";
import {
  assertABacnetProfileIsCopiedIntoTheDeviceSlice,
  assertABoundBacnetRtuKeepsIngestOn,
  assertBacnetIngestOnWithoutAnRtuCodeIsRefused,
  assertACodeResolvesForItsProtocol,
  assertAForeignOrModbusProfileIsNotFound,
  assertAnotherOrganizationsBacnetEndpointIs409,
  assertRawBacnetPointsAreCommittedWithIngestOff,
  assertTheAuditNamesTheBacnetProfileAndNoPoint,
  type OnboardingBacnetFixtures,
} from "./onboarding-commit.bacnet-profile.integration.spec";
import { OnboardingCommitService } from "./onboarding-commit.service";
import { EMPTY_TEMPLATE_CONTEXT } from "./onboarding-template-refs";
import { OnboardingValidateService } from "./onboarding-validate.service";

/**
 * `F1.3` plan PR 11 (T11.2) — Vitest entry point. Assertions live in the sibling `.spec` (ADR 0014); this
 * file owns the database lifecycle. The commit runs as the API does: the session read and the
 * cross-organization endpoint check on `bms_fleet`, the write on `bms_tenant` inside `withTenant`,
 * access control on `bms_auth` + `bms_fleet`. The actor is the seeded global `admin`.
 *
 * Fixtures: two fresh organizations (inserted on `bms_fleet`) and a location in B; profile rows
 * and B's endpoint holder need the superuser (`bms.device_profiles` is append-only by privilege,
 * migration `0164`). Cleanup is by the organizations this run created.
 */
const because =
  "the stored connection row, the tenant predicate that hides another organization's profile, the " +
  "cross-organization endpoint refusal and the audit row are claims about rows Postgres holds.";
const connectionString = requireIntegrationDb({ item: "F1.3", label: "the onboarding commit binds a BACnet profile", because });
const superuserConnectionString = requireIntegrationDb({
  item: "F1.3",
  label: "the onboarding commit's fixture profile rows",
  because: "profile rows are append-only by privilege, so only the superuser may insert and delete them.",
  connection: "superuser",
});

describe.skipIf(!connectionString || !superuserConnectionString)(
  "F1.3 PR 11 — the onboarding commit binds a BACnet device profile (ADR 0143 decisions 11, 15)",
  { timeout: 60_000 },
  () => {
    let observer: pg.Pool;
    let authPool: pg.Pool;
    let tenantPool: pg.Pool;
    let superPool: pg.Pool;
    let ctx: OnboardingBacnetFixtures;
    const stamp = randomUUID().replace(/-/g, "").slice(0, 8);
    const organizationIds: string[] = [];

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

      const organization = async (suffix: string): Promise<string> => {
        const { rows } = await observer.query<{ id: string }>(
          "INSERT INTO bms.organizations (code, name, currency) VALUES ($1, $2, 'INR') RETURNING id",
          [`F13O-${stamp.toUpperCase()}-${suffix}`, `F1.3 onboarding BACnet ${suffix}`],
        );
        organizationIds.push(rows[0]!.id);
        return rows[0]!.id;
      };
      const orgA = await organization("A");
      const orgB = await organization("B");
      const { rows: location } = await observer.query<{ id: string }>(
        `INSERT INTO bms.locations (organization_id, code, slug, name, type, latitude, longitude)
         VALUES ($1, $2, $3, 'F1.3 PR 11 site B', 'smoc_campus', 0, 0) RETURNING id`,
        [orgB, `F13O-${stamp.toUpperCase()}-B`, `f13o-${stamp}-b`],
      );
      const { rows: domain } = await observer.query<{ code: string }>(
        "SELECT code FROM bms.asset_domains WHERE active = true ORDER BY code LIMIT 1",
      );

      const fleetDb = createDb(observer);
      const tenantDb = createDb(tenantPool);
      ctx = {
        commit: new OnboardingCommitService(
          fleetDb,
          tenantDb,
          new AccessControlService(createDb(authPool), fleetDb),
          new MasterDataAuditService(tenantDb, fleetDb),
          new OnboardingValidateService(),
          new VocabulariesService(fleetDb),
          { context: async () => EMPTY_TEMPLATE_CONTEXT, pointKeyQuota: async () => "exempt" } as never,
          // F3.22: the three template services; no draft here holds a template.
          {} as never,
          {} as never,
          {} as never,
          { listParentCandidates: async () => [] } as never,
        ),
        tenantDb,
        fleetDb,
        observer,
        superPool,
        admin: jwtFor("admin@bms.local", "admin"),
        stamp,
        orgA,
        orgB,
        locationB: location[0]!.id,
        domain: domain[0]!.code,
        sessionIds: [],
        committedLocationIds: [],
      };
    }, 60_000);

    afterAll(async () => {
      if (superPool) {
        await superPool.query("DELETE FROM bms.audit_log WHERE organization_id = ANY($1::uuid[])", [organizationIds]);
        await superPool.query("DELETE FROM bms.asset_points WHERE organization_id = ANY($1::uuid[])", [organizationIds]);
        await superPool.query("DELETE FROM bms.assets WHERE organization_id = ANY($1::uuid[])", [organizationIds]);
        // `rtu_connection_configs` goes with its RTU (`ON DELETE CASCADE`).
        await superPool.query("DELETE FROM bms.rtus WHERE organization_id = ANY($1::uuid[])", [organizationIds]);
        await superPool.query("DELETE FROM bms.onboarding_sessions WHERE organization_id = ANY($1::uuid[])", [organizationIds]);
        await superPool.query("DELETE FROM bms.device_profiles WHERE organization_id = ANY($1::uuid[])", [organizationIds]);
        await superPool.query("DELETE FROM bms.locations WHERE organization_id = ANY($1::uuid[])", [organizationIds]);
        await superPool.query("DELETE FROM bms.organizations WHERE id = ANY($1::uuid[])", [organizationIds]);
      }
      await Promise.all([observer?.end(), authPool?.end(), tenantPool?.end(), superPool?.end()]);
    }, 60_000);

    it("OB1 copies the profile's points and { code, version } into the device slice", async () => {
      await assertABacnetProfileIsCopiedIntoTheDeviceSlice(ctx);
    });
    it("OB2 keeps ingest on for a BACnet RTU committed with a profile", async () => {
      await assertABoundBacnetRtuKeepsIngestOn(ctx);
    });
    it("OB3 commits raw BACnet points without a profile with ingest off", async () => {
      await assertRawBacnetPointsAreCommittedWithIngestOff(ctx);
    });
    it("OB4 refuses another organization's or a Modbus profile as not found", async () => {
      await assertAForeignOrModbusProfileIsNotFound(ctx);
    });
    it("OB5 answers 409 for a BACnet endpoint another organization's RTU uses (decision 11)", async () => {
      await assertAnotherOrganizationsBacnetEndpointIs409(ctx);
    });
    it("OB6 audits the BACnet profile by code and version, never a point", async () => {
      await assertTheAuditNamesTheBacnetProfileAndNoPoint(ctx);
    });
    it("OB7 resolves a code for its protocol", async () => {
      await assertACodeResolvesForItsProtocol(ctx);
    });
    it("OB8 refuses ingest on without an rtuCode, writing nothing (2026-12-04 stack defect)", async () => {
      await assertBacnetIngestOnWithoutAnRtuCodeIsRefused(ctx);
    });
  },
);
