import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const read = (rel: string): string => readFileSync(join(repoRoot, rel), "utf8");
const TAG = "0166_mimic_layout_classic";

/** The SQL without its comment lines, so a comment cannot satisfy a scan. */
const migration = read(`packages/db/drizzle/${TAG}.sql`)
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n");

/**
 * `F4.427` / ADR 0145 (proposed) — the static half of migration `0166`. The live half is
 * `tests/f4.427-mimic-layout-classic-schema.integration.test.ts`. Assertions inline (§4.6, `tests/`).
 */
describe("F4.427 — bms.mimic_layouts.classic (migration 0166)", () => {
  it("is in the journal once, after every other migration", () => {
    const { entries } = JSON.parse(read("packages/db/drizzle/meta/_journal.json")) as { entries: { idx: number; when: number; tag: string }[] };
    const at = entries.findIndex((e) => e.tag === TAG);
    expect(at).toBeGreaterThan(0);
    expect(entries.filter((e) => e.tag === TAG)).toHaveLength(1);
    expect(entries[at]?.when).toBeGreaterThan(entries[at - 1]?.when ?? Infinity);
  });

  it("adds one nullable column with no default, so every stored layout stays as it is", () => {
    expect(migration).toContain("ALTER TABLE bms.mimic_layouts ADD COLUMN IF NOT EXISTS classic jsonb;");
    expect(migration.match(/ADD COLUMN/g)).toHaveLength(1);
    expect(migration).not.toMatch(/\bDEFAULT\b|\bUPDATE\b|\bDROP\b|\bDELETE\b/);
  });

  it("changes no policy and grants nothing", () => {
    expect(migration).not.toMatch(/\bPOLICY\b|ROW LEVEL SECURITY|\bGRANT\b/);
  });

  it("is the column the Drizzle schema names", () => {
    expect(read("packages/db/src/schema/mimic-layouts-schema.ts")).toMatch(/classic: jsonb\("classic"\)/);
  });
});
