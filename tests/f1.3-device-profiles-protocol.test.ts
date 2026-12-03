import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { DEVICE_PROFILE_PROTOCOLS } from "../packages/shared/src/ingest-device-profile";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const read = (rel: string): string => readFileSync(join(repoRoot, rel), "utf8");

const DRIZZLE_DIR = "packages/db/drizzle";
const MIRROR_REL = "packages/db/src/schema/device-profiles-schema.ts";
const CONSTRAINT = "device_profiles_protocol_check";

/** Strip `--` comment lines before a scan (the f3.67 lesson). */
const sqlOnly = (source: string): string =>
  source
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");

const flat = (s: string): string => s.replace(/\s+/g, " ");

/** The one migration file the glob names; throws on zero or two. */
const migrationFile = (): string => {
  const files = readdirSync(join(repoRoot, DRIZZLE_DIR)).filter((f) =>
    /^\d{4}_device_profiles_bacnet_protocol\.sql$/.test(f),
  );
  if (files.length !== 1) throw new Error(`expected one *_device_profiles_bacnet_protocol.sql, found ${files.length}`);
  return files[0] as string;
};

const migration = (): string => sqlOnly(read(`${DRIZZLE_DIR}/${migrationFile()}`));

/** Everything before the closing proof, so the proof's own text never satisfies a statement check. */
const statements = (): string => {
  const sql = migration();
  const proof = sql.indexOf("DO $$");
  return proof < 0 ? sql : sql.slice(0, proof);
};

const proofBlock = (): string => {
  const sql = migration();
  return sql.slice(sql.indexOf("DO $$"));
};

const ownerBracket = (sql: string): string => {
  const start = sql.indexOf("SET ROLE bms_owner;");
  const end = sql.indexOf("RESET ROLE;", start);
  if (start < 0 || end < 0) throw new Error("no SET ROLE bms_owner / RESET ROLE bracket");
  return sql.slice(start, end);
};

/** The quoted names of an `IN ( ... )` list. */
const inList = (text: string): string[] => [...text.matchAll(/'([^']+)'/g)].map((m) => m[1] as string);

/**
 * `F1.3` / ADR 0143 decision 12 (plan T4.1) — the static half of migration
 * `0165`, which widens `device_profiles_protocol_check` to
 * `protocol IN ('modbus_tcp', 'bacnet')`. The integration twin
 * (`tests/f1.3-device-profiles-protocol.integration.test.ts`) asserts what
 * Postgres enforces. Assertions inline (§4.6, top-level `tests/`).
 */
describe("F1.3 — device_profiles_protocol_check widened to bacnet (static)", () => {
  it("the helpers see what they are meant to (positive controls)", () => {
    expect(inList("IN ('modbus_tcp', 'bacnet')")).toEqual(["modbus_tcp", "bacnet"]);
    expect(sqlOnly("-- GRANT UPDATE\nSELECT 1;")).toBe("SELECT 1;");
  });

  it("DEVICE_PROFILE_PROTOCOLS is exactly modbus_tcp then bacnet", () => {
    expect([...DEVICE_PROFILE_PROTOCOLS]).toEqual(["modbus_tcp", "bacnet"]);
  });

  it("is one file, found by its glob, not empty, and number 0165", () => {
    expect(migrationFile()).toBe("0165_device_profiles_bacnet_protocol.sql");
    expect(migration().length).toBeGreaterThan(1000);
  });

  it("follows 0164 in the journal, one above it, after its when and not ahead of now", () => {
    const journal = JSON.parse(read(`${DRIZZLE_DIR}/meta/_journal.json`)) as {
      entries: Array<Record<string, unknown>>;
    };
    const tag = migrationFile().replace(/\.sql$/, "");
    const index = journal.entries.findIndex((e) => e.tag === tag);
    expect(index, `${tag} must have a journal entry, or drizzle never runs it`).toBeGreaterThan(0);
    const entry = journal.entries[index] as Record<string, unknown>;
    const previous = journal.entries[index - 1] as Record<string, unknown>;
    expect(entry.version).toBe("7");
    expect(entry.breakpoints).toBe(true);
    expect(entry.idx).toBe((previous.idx as number) + 1);
    expect(entry.when as number).toBeGreaterThan(previous.when as number);
    expect(entry.when as number).toBeLessThanOrEqual(Date.now());
    expect(Number(tag.slice(0, 4))).toBe(Number(String(previous.tag).slice(0, 4)) + 1);
    expect(previous.tag).toBe("0164_device_profiles_and_poll_interval");
  });

  it("runs one SET ROLE bms_owner / RESET ROLE bracket, after lock_timeout, with no breakpoint markers", () => {
    const sql = statements();
    expect(sql.match(/SET ROLE bms_owner;/g) ?? []).toHaveLength(1);
    expect(sql.match(/RESET ROLE;/g) ?? []).toHaveLength(1);
    const lock = sql.indexOf("SET LOCAL lock_timeout = '5s';");
    expect(lock).toBeGreaterThanOrEqual(0);
    expect(lock).toBeLessThan(sql.indexOf("SET ROLE bms_owner;"));
    expect(sql.indexOf("RESET lock_timeout;")).toBeGreaterThan(sql.indexOf("RESET ROLE;"));
    expect(migration()).not.toMatch(/statement-breakpoint/);
  });

  it("writes no GRANT, REVOKE, CREATE TABLE, ADD COLUMN or policy statement", () => {
    const sql = flat(statements());
    expect(sql).not.toMatch(/\bGRANT\b/);
    expect(sql).not.toMatch(/\bREVOKE\b/);
    expect(sql).not.toMatch(/\bCREATE TABLE\b/i);
    expect(sql).not.toMatch(/\bADD COLUMN\b/i);
    expect(sql).not.toMatch(/\b(CREATE|ALTER|DROP) POLICY\b/i);
    expect(sql).not.toMatch(/\b(ENABLE|DISABLE|FORCE|NO FORCE) ROW LEVEL SECURITY\b/i);
  });

  it("drops then adds device_profiles_protocol_check exactly once each, inside the bracket", () => {
    const sql = flat(statements());
    const drops = sql.match(/ALTER TABLE bms\.device_profiles DROP CONSTRAINT [^;]*;/g) ?? [];
    expect(drops).toEqual([`ALTER TABLE bms.device_profiles DROP CONSTRAINT IF EXISTS ${CONSTRAINT};`]);
    const adds = sql.match(/ALTER TABLE bms\.device_profiles ADD CONSTRAINT [^;]*;/g) ?? [];
    expect(adds).toHaveLength(1);
    expect(adds[0]).toMatch(
      new RegExp(`^ALTER TABLE bms\\.device_profiles ADD CONSTRAINT ${CONSTRAINT} CHECK \\(protocol IN \\(.*\\)\\);$`),
    );
    expect(sql.indexOf("DROP CONSTRAINT")).toBeLessThan(sql.indexOf("ADD CONSTRAINT"));
    const bracket = flat(ownerBracket(statements()));
    expect(bracket).toContain("DROP CONSTRAINT IF EXISTS");
    expect(bracket).toContain("ADD CONSTRAINT");
    // No other statement touches the table's constraints.
    expect(sql.match(/\bCONSTRAINT\b/g) ?? []).toHaveLength(2);
  });

  it("the IN list of the ADD equals DEVICE_PROFILE_PROTOCOLS, in order, with no third protocol", () => {
    const sql = flat(statements());
    const add = sql.match(/ADD CONSTRAINT device_profiles_protocol_check CHECK \(protocol IN \(([^)]*)\)\);/);
    expect(add, "the ADD is missing or reshaped").not.toBeNull();
    expect(inList(add?.[1] ?? "")).toEqual([...DEVICE_PROFILE_PROTOCOLS]);
  });

  it("closes with a proof of the definition, row security, bms_tenant's and bms_fleet's grants", () => {
    const proof = proofBlock();
    expect(proof.length).toBeGreaterThan(1000);
    for (const needle of [
      "conname = 'device_profiles_protocol_check'",
      "pg_get_constraintdef",
      "'modbus_tcp'",
      "'bacnet'",
      "c.relrowsecurity AND c.relforcerowsecurity",
      "ARRAY['SELECT', 'INSERT']",
      "has_table_privilege('bms_tenant', 'bms.device_profiles', verb)",
      "ARRAY['UPDATE', 'DELETE']",
      "has_table_privilege('bms_fleet', 'bms.device_profiles', 'SELECT')",
      "ARRAY['INSERT', 'UPDATE', 'DELETE']",
      "has_table_privilege('bms_fleet', 'bms.device_profiles', verb)",
    ]) {
      expect(proof, needle).toContain(needle);
    }
  });

  it("runs no DDL and no dynamic SQL inside the proof", () => {
    const proof = proofBlock();
    expect(proof).not.toMatch(/\bEXECUTE\b/);
    expect(proof.replace(/'[^']*'/g, "''")).not.toMatch(/\b(GRANT|REVOKE|CREATE|ALTER|DROP)\b/);
  });

  it("the header states the unchanged name, bound, host and tenancy facts", () => {
    const header = read(`${DRIZZLE_DIR}/${migrationFile()}`)
      .split("\n")
      .filter((l) => l.startsWith("--"))
      .join(" ");
    for (const needle of ["registers", "1 to 256", "never reads this table", "ADR 0043", "ADR 0045"]) {
      expect(header, needle).toContain(needle);
    }
  });

  it("the Drizzle docblock names the widened check, not the old one", () => {
    const mirror = read(MIRROR_REL);
    expect(mirror).toContain("protocol IN ('modbus_tcp', 'bacnet')");
    expect(mirror).not.toContain("protocol = 'modbus_tcp'");
  });
});
