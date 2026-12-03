import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  openIntegrationPool,
  requireIntegrationDb,
  resolveIntegrationRoleUrl,
} from "../apps/api/src/testing/integration-db-gate.js";

/**
 * `F1.3` / ADR 0143 decision 12 (plan T4.1) — what migration `0165` guarantees
 * against a real database: `device_profiles_protocol_check` admits `bacnet`
 * beside `modbus_tcp` and nothing else, and the tenancy and the append-only
 * grants of `0164` are untouched.
 * `tests/f1.3-device-profiles-protocol.test.ts` asserts the text.
 *
 * The `tests/f1.2-device-profiles-schema.integration.test.ts` lifecycle: one
 * held client on the superuser pool, every case inside `BEGIN … ROLLBACK`, a
 * role reached by `SET LOCAL ROLE` plus the tenant setting, and a
 * `SAVEPOINT`-protected probe per refusal. Nothing commits.
 */
const connectionString = process.env.DATABASE_URL;

requireIntegrationDb({
  item: "F1.3",
  label: "device profiles protocol tests",
  because:
    "the CHECK, row security and the tenant grants are things Postgres enforces, so a green run " +
    "without a database asserts nothing about any of them.",
});

const has = connectionString !== undefined && connectionString !== "";

type Rows = { rows: Array<Record<string, unknown>>; rowCount?: number | null };
type Run = (sql: string, params?: unknown[]) => Promise<Rows>;
type IntegrationPool = Awaited<ReturnType<typeof openIntegrationPool>>;
type IntegrationClient = {
  query: (sql: string, params?: unknown[]) => Promise<Rows>;
  release: () => void;
};

const POINTS = JSON.stringify([{ sourceKey: "temp", objectType: "analogInput", instance: 1 }]);
const SOURCE = JSON.stringify({ document: "PICS", revision: "Rev 1", pages: "3" });

const INSERT_PLAIN = `INSERT INTO bms.device_profiles
  (organization_id, protocol, code, version, vendor, model, source, registers)
  VALUES ($1, $2, $3, 1, 'Vendor', 'Model', $4::jsonb, $5::jsonb)`;
/** `RETURNING` applies the SELECT policy's USING to the new row; a cross-organization probe uses `INSERT_PLAIN`. */
const INSERT = `${INSERT_PLAIN} RETURNING id`;

const row = (org: string, protocol: string | null, code: string): unknown[] => [org, protocol, code, SOURCE, POINTS];

describe.skipIf(!has)("F1.3 — device_profiles_protocol_check against a live database", () => {
  let pool: IntegrationPool;
  let client: IntegrationClient;
  let orgA = "";
  let orgB = "";

  const first = async (sql: string, params: unknown[], what: string): Promise<string> => {
    const r = await client.query(sql, params);
    const id = r.rows[0]?.id as string | undefined;
    if (!id) throw new Error(`F1.3: needs a seeded ${what} — run pnpm db:seed.`);
    return id;
  };

  beforeAll(async () => {
    pool = await openIntegrationPool(
      resolveIntegrationRoleUrl(connectionString as string, "superuser", process.env),
      "F1.3",
    );
    client = (await pool.connect()) as unknown as IntegrationClient;
    orgA = await first(`SELECT id FROM bms.organizations WHERE code = $1`, ["ESKOM"], "ESKOM organization");
    orgB = await first(`SELECT id FROM bms.organizations WHERE code = $1`, ["PHEWB"], "PHEWB organization");
  });

  afterAll(async () => {
    client?.release();
    await pool?.end();
  });

  const inTx = async (role: string | null, org: string | null, body: (run: Run) => Promise<void>): Promise<void> => {
    await client.query("BEGIN");
    try {
      if (role !== null) await client.query(`SET LOCAL ROLE ${role}`);
      if (org !== null) await client.query(`SET LOCAL app.current_organization = '${org}'`);
      await body((sql, params) => client.query(sql, params));
    } finally {
      await client.query("ROLLBACK");
    }
  };

  const probe = async (
    run: Run,
    sql: string,
    params: unknown[] = [],
  ): Promise<{ code: string | undefined; message: string; rows: number }> => {
    await run("SAVEPOINT probe");
    let code: string | undefined;
    let message = "";
    let rows = 0;
    try {
      rows = (await run(sql, params)).rows.length;
    } catch (err) {
      code = (err as NodeJS.ErrnoException | undefined)?.code;
      message = err instanceof Error ? err.message : String(err);
    }
    await run("ROLLBACK TO SAVEPOINT probe");
    return { code, message, rows };
  };

  const asRole = async (run: Run, role: string, org: string | null): Promise<void> => {
    await run(`SET LOCAL ROLE ${role}`);
    if (org !== null) await run(`SET LOCAL app.current_organization = '${org}'`);
  };

  it("(1) a bacnet row inserts as bms_tenant under its own organization, and a modbus_tcp row still does", async () => {
    await inTx("bms_tenant", orgA, async (run) => {
      expect((await run(INSERT, row(orgA, "bacnet", "f13-bacnet"))).rows).toHaveLength(1);
      expect((await run(INSERT, row(orgA, "modbus_tcp", "f13-modbus"))).rows).toHaveLength(1);
    });
  });

  it("(2) mqtt, opc_ua and the empty string are refused with 23514 naming the constraint", async () => {
    await inTx("bms_tenant", orgA, async (run) => {
      for (const protocol of ["mqtt", "opc_ua", ""]) {
        const r = await probe(run, INSERT, row(orgA, protocol, "f13-bad"));
        expect(r.code, `'${protocol}': ${r.message}`).toBe("23514");
        expect(r.message, protocol).toContain("device_profiles_protocol_check");
      }
      // NULL is held by NOT NULL, not by the CHECK.
      const nul = await probe(run, INSERT, row(orgA, null, "f13-null"));
      expect(nul.code, nul.message).toBe("23502");
    });
  });

  it("(3) the stored definition names exactly modbus_tcp and bacnet", async () => {
    await inTx(null, null, async (run) => {
      const def = (
        await run(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'device_profiles_protocol_check' AND conrelid = 'bms.device_profiles'::regclass`)
      ).rows[0]?.def as string;
      expect([...def.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()).toEqual(["bacnet", "modbus_tcp"]);
    });
  });

  it("(4) organization B neither reads nor writes A's bacnet row; A reads its own", async () => {
    await inTx(null, null, async (run) => {
      await run(INSERT, row(orgA, "bacnet", "f13-tenant-a"));
      await asRole(run, "bms_tenant", orgB);
      expect((await run(`SELECT 1 FROM bms.device_profiles WHERE code = 'f13-tenant-a'`)).rows).toHaveLength(0);
      // No RETURNING: WITH CHECK alone refuses B's row for A.
      const insert = await probe(run, INSERT_PLAIN, row(orgA, "bacnet", "f13-from-b"));
      expect(insert.code, insert.message).toBe("42501");
      expect(insert.message).toContain("row-level security");
    });
    await inTx(null, null, async (run) => {
      await run(INSERT, row(orgA, "bacnet", "f13-tenant-a"));
      await asRole(run, "bms_tenant", orgA);
      const seen = (await run(`SELECT organization_id FROM bms.device_profiles WHERE code = 'f13-tenant-a'`)).rows;
      expect(seen.map((r) => r.organization_id)).toEqual([orgA]);
    });
  });

  it("(5) bms_tenant still cannot update or delete a bacnet row of its own organization (append-only)", async () => {
    await inTx("bms_tenant", orgA, async (run) => {
      await run(INSERT, row(orgA, "bacnet", "f13-own"));
      for (const sql of [
        `UPDATE bms.device_profiles SET verified = true WHERE code = 'f13-own'`,
        `DELETE FROM bms.device_profiles WHERE code = 'f13-own'`,
      ]) {
        const r = await probe(run, sql);
        expect(r.code, `${sql}: ${r.message}`).toBe("42501");
        expect(r.message).toContain("permission denied");
      }
    });
  });
});
