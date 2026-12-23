import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { openIntegrationPool, requireIntegrationDb, resolveIntegrationRoleUrl } from "../apps/api/src/testing/integration-db-gate.js";

/**
 * `F4.427` / ADR 0145 (proposed) — what migration `0166` guarantees against a real database: the
 * CHECK, and that the table's existing row security covers the new column. Every case runs in a
 * transaction that is rolled back.
 */
const connectionString = requireIntegrationDb({
  item: "F4.427",
  label: "mimic layout classic drawing schema tests",
  because: "the CHECK and the tenant policy over the new column are enforced by Postgres, so a green run without a database asserts nothing.",
});

type Client = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>; release: () => void };

describe.skipIf(!connectionString)("F4.427 — bms.mimic_layouts.classic against a live database", () => {
  let pool: Awaited<ReturnType<typeof openIntegrationPool>>;
  let client: Client;
  let orgs: string[] = [];

  beforeAll(async () => {
    pool = await openIntegrationPool(resolveIntegrationRoleUrl(connectionString as string, "superuser", process.env), "F4.427");
    client = (await pool.connect()) as unknown as Client;
    orgs = (await client.query("SELECT id FROM bms.organizations ORDER BY created_at, code LIMIT 2")).rows.map((r) => String(r.id));
  }, 60_000);

  afterAll(async () => {
    client?.release();
    await pool?.end();
  });

  const insert = async (classic: string | null): Promise<string> => {
    const slug = `f4427-${randomUUID().slice(0, 8)}`;
    const { rows } = await client.query(
      "INSERT INTO bms.mimic_layouts (organization_id, name, slug, canvas_w, canvas_h, classic) VALUES ($1, 'F4.427', $2, 60, 40, $3::jsonb) RETURNING id",
      [orgs[0], slug, classic],
    );
    return String(rows[0]?.id);
  };
  const rolledBack = async (fn: () => Promise<void>): Promise<void> => {
    await client.query("BEGIN");
    try {
      await fn();
    } finally {
      await client.query("ROLLBACK");
    }
  };

  it("takes an object and SQL NULL", () =>
    rolledBack(async () => {
      await insert('{"palette":"customer"}');
      await insert(null);
    }));

  for (const refused of ["null", "[]", '"text"', "1"]) {
    it(`refuses the JSON value ${refused}`, () =>
      rolledBack(async () => {
        await expect(insert(refused)).rejects.toThrow(/mimic_layouts_classic_check/);
      }));
  }

  it("is hidden from, and not writable by, another organization", () =>
    rolledBack(async () => {
      const id = await insert('{"palette":"customer"}');
      await client.query("SET LOCAL ROLE bms_tenant");
      const as = (org: string | undefined) => client.query("SELECT set_config('app.current_organization', $1, true)", [org]);
      await as(orgs[1]);
      expect((await client.query("SELECT classic FROM bms.mimic_layouts WHERE id = $1", [id])).rows).toEqual([]);
      expect((await client.query("UPDATE bms.mimic_layouts SET classic = NULL WHERE id = $1", [id])).rowCount).toBe(0);
      await as(orgs[0]);
      expect((await client.query("SELECT classic FROM bms.mimic_layouts WHERE id = $1", [id])).rows).toEqual([{ classic: { palette: "customer" } }]);
    }));
});
