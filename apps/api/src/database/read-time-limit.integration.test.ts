import pg from "pg";
import { afterAll, beforeAll, describe, it } from "vitest";

import { openIntegrationPool, requireIntegrationDb } from "../testing/integration-db-gate";
import {
  assertALimitedReadCannotWrite,
  assertAnOverrunIsCancelledInTheDatabase,
  assertATimeoutIsALogged503,
  assertOtherErrorsPassThrough,
  assertTheLimitEndsWithTheRead,
  assertTheTenantLimitEndsWithTheTransaction,
} from "./read-time-limit.integration.spec";

const connectionString = requireIntegrationDb({
  item: "F4.426",
  label: "page-read time limit tests",
  because: "only a real pooled connection shows that the limit ends with its transaction and that the server cancels.",
});

describe.skipIf(!connectionString)("F4.426 — the page-read time limit", () => {
  let gate: pg.Pool;
  let pool: pg.Pool;
  let organizationId: string;

  beforeAll(async () => {
    gate = await openIntegrationPool(connectionString as string, "F4.426");
    pool = new pg.Pool({ connectionString, max: 1 });
    organizationId = (await gate.query<{ id: string }>("SELECT id FROM bms.organizations ORDER BY created_at, code LIMIT 1")).rows[0]!.id;
  });
  afterAll(async () => {
    await pool?.end();
    await gate?.end();
  });

  it("L1: ends with the read; the next statement on the connection has none", () => assertTheLimitEndsWithTheRead(pool));
  it("L2: the database cancels a statement over the limit", () => assertAnOverrunIsCancelledInTheDatabase(pool));
  it("L3: a limited read cannot write", () => assertALimitedReadCannotWrite(pool));
  it("L4: ends with the tenant transaction", () => assertTheTenantLimitEndsWithTheTransaction(pool, organizationId));
  it("L5: a timeout is one logged 503", () => assertATimeoutIsALogged503(pool));
  it("L6: any other error passes through", () => assertOtherErrorsPassThrough(pool));
});
