import { randomUUID } from "node:crypto";

import pg from "pg";
import { afterAll, beforeAll, describe, it } from "vitest";

import { createDb } from "@bms/db";

import { MasterDataAuditService } from "../admin/master-data-audit.service";
import { jwtFor, SEEDED } from "../auth/access-control.integration.spec";
import { AccessControlService } from "../auth/access-control.service";
import {
  openIntegrationPool,
  requireIntegrationDb,
  resolveIntegrationRoleUrl,
} from "../testing/integration-db-gate";
import { asRole } from "../testing/role-urls";
import * as spec from "./mimic-layouts.service.classic.integration.spec";
import type { ClassicCtx } from "./mimic-layouts.service.classic.integration.spec";
import { MimicLayoutsService } from "./mimic-layouts.service";
import { primeSeededSubjects } from "../testing/seeded-subjects";

/**
 * `F4.427` — Vitest entry point for a classic drawing on `MimicLayoutsService` against a real database
 * (ADR 0145, proposed). Assertions live in the sibling `.spec` (ADR 0014); this file owns the pools
 * and the cleanup, which deletes only the layouts this run created, by id or by this run's prefix.
 */
const connectionString = requireIntegrationDb({
  item: "F4.427",
  label: "MimicLayoutsService classic drawings",
  because:
    "the jsonb round trip, the keep and clear rules, the version check and the organization scope " +
    "are facts about a real connection and real row security.",
});

const RUN = randomUUID().replace(/-/g, "").slice(0, 8);

describe.skipIf(!connectionString)("F4.427 — MimicLayoutsService classic drawings against a live database", () => {
  let ownerPool: pg.Pool;
  let tenantPool: pg.Pool;
  let authPool: pg.Pool;
  let fleetPool: pg.Pool;
  const layoutIds = new Set<string>();
  let ctx: ClassicCtx;

  beforeAll(async () => {
    const url = connectionString as string;
    ownerPool = await openIntegrationPool(resolveIntegrationRoleUrl(url, "superuser", process.env), "F4.427");
    tenantPool = await openIntegrationPool(
      process.env.DATABASE_URL_TENANT ?? asRole(url, "bms_tenant", "bms_tenant_dev"),
      "F4.427",
    );
    authPool = await openIntegrationPool(
      process.env.DATABASE_URL_AUTH ?? asRole(url, "bms_auth", "bms_auth_dev"),
      "F4.427",
    );
    fleetPool = await openIntegrationPool(url, "F4.427");
    // F3.78: jwtFor carries the real bms.users.id as sub (ADR 0089 decision 4).
    await primeSeededSubjects(fleetPool);
    const fleetDb = createDb(fleetPool);

    const row = await ownerPool.query<{ id: string }>(`SELECT id FROM bms.organizations WHERE code = 'ESKOM' LIMIT 1`);
    const eskomOrgId = row.rows[0]?.id;
    if (!eskomOrgId) throw new Error("F4.427: organization ESKOM not found — run pnpm db:seed");

    const tenantDb = createDb(tenantPool);
    const accessControl = new AccessControlService(createDb(authPool), fleetDb);
    const audit = new MasterDataAuditService(tenantDb, fleetDb);
    ctx = {
      service: new MimicLayoutsService(fleetDb, tenantDb, accessControl, audit),
      ownerPool,
      orgId: eskomOrgId,
      globalAdmin: jwtFor(SEEDED.globalAdmin, "admin"),
      otherOrgAdmin: jwtFor(SEEDED.organizationAdmin, "organization_admin"),
      slug: (suffix) => `f4427-${RUN}-${suffix}`,
      track: (id) => {
        layoutIds.add(id);
      },
    };
  }, 60_000);

  afterAll(async () => {
    if (ownerPool) {
      // Also every layout carrying this run's slug prefix: a refusal case whose guard is broken
      // creates a row it never got the id of.
      const byRun = await ownerPool.query<{ id: string }>(`SELECT id FROM bms.mimic_layouts WHERE slug LIKE $1`, [
        `f4427-${RUN}-%`,
      ]);
      const ids = [...new Set([...layoutIds, ...byRun.rows.map((r) => r.id)])];
      if (ids.length > 0) {
        await ownerPool.query(`DELETE FROM bms.audit_log WHERE entity_id = ANY($1::uuid[])`, [ids]);
        await ownerPool.query(`DELETE FROM bms.mimic_layouts WHERE id = ANY($1::uuid[])`, [ids]);
      }
    }
    await Promise.all([ownerPool, tenantPool, authPool, fleetPool].filter(Boolean).map((p) => p.end()));
  }, 60_000);

  it("CD1 a create and a PUT round-trip the drawing", async () => {
    await spec.assertADrawingRoundTrips(ctx);
  }, 60_000);

  it("CD2 an absent drawing is kept and null clears it", async () => {
    await spec.assertAbsentKeepsAndNullClears(ctx);
  }, 60_000);

  it("CD3 a kept drawing keeps the units it reads", async () => {
    await spec.assertAKeptDrawingKeepsItsUnits(ctx);
  }, 60_000);

  it("CD4 a stale version is a 409", async () => {
    await spec.assertAStaleVersionIsAConflict(ctx);
  }, 60_000);

  it("CD5 another organization's admin is refused", async () => {
    await spec.assertAnotherOrganizationIsRefused(ctx);
  }, 60_000);

  it("CD6 the audit counts the drawing's items", async () => {
    await spec.assertTheAuditCountsTheItems(ctx);
  }, 60_000);

  it("CD7 an unreadable drawing is not kept unseen", async () => {
    await spec.assertAnUnreadableDrawingIsNotKeptUnseen(ctx);
  }, 60_000);

  it("CD8 the list carries no drawing", async () => {
    await spec.assertTheListCarriesNoDrawing(ctx);
  }, 60_000);
});
