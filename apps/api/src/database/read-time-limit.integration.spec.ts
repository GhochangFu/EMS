import { ServiceUnavailableException, type Logger } from "@nestjs/common";
import type pg from "pg";
import { expect, vi } from "vitest";

import { createDb, type BmsDb } from "@bms/db";

import { limitStatements, READ_STATEMENT_TIMEOUT_MS, refuseWhenTimedOut, withLimitedRead } from "./read-time-limit";
import { withTenant } from "./tenant-context";

/**
 * `F4.426` — the page-read time limit against a real pool. Every pool here has ONE connection, so
 * "a later statement on the same pooled connection" is the next statement on the pool.
 */

const timeoutOf = async (db: Pick<pg.Pool, "query">): Promise<string | undefined> =>
  (await db.query<{ statement_timeout: string }>("SHOW statement_timeout")).rows[0]?.statement_timeout;

/** L1 — the statements inside carry the limit, and the next one on that connection has none. */
export async function assertTheLimitEndsWithTheRead(pool: pg.Pool): Promise<void> {
  const before = await timeoutOf(pool);
  expect(before).toBe("0");
  expect(await withLimitedRead(pool, (db) => timeoutOf(db))).toBe(`${READ_STATEMENT_TIMEOUT_MS / 1000}s`);
  expect(await timeoutOf(pool)).toBe(before);
}

/** L2 — a statement over the limit is cancelled by the database, long before it would finish. */
export async function assertAnOverrunIsCancelledInTheDatabase(pool: pg.Pool): Promise<void> {
  const started = Date.now();
  await expect(withLimitedRead(pool, (db) => db.query("SELECT pg_sleep(30)"), 100)).rejects.toMatchObject({ code: "57014" });
  expect(Date.now() - started).toBeLessThan(10_000);
  // The connection is back in the pool, out of the failed transaction, with no limit.
  expect(await timeoutOf(pool)).toBe("0");
}

/** L3 — a limited read cannot write. */
export async function assertALimitedReadCannotWrite(pool: pg.Pool): Promise<void> {
  await expect(withLimitedRead(pool, (db) => db.query("CREATE TABLE bms.f4426_never (id int)"))).rejects.toMatchObject({
    code: "25006",
  });
}

/** L4 — inside `withTenant` the limit is the transaction's own too, and ends with it. */
export async function assertTheTenantLimitEndsWithTheTransaction(pool: pg.Pool, organizationId: string): Promise<void> {
  const db: BmsDb = createDb(pool);
  const inside = await withTenant(db, organizationId, async (tx) => {
    await limitStatements(tx);
    return (await tx.execute<{ statement_timeout: string }>("SHOW statement_timeout")).rows[0]?.statement_timeout;
  });
  expect(inside).toBe(`${READ_STATEMENT_TIMEOUT_MS / 1000}s`);
  expect(await timeoutOf(pool)).toBe("0");
}

/** L5 — a cancelled statement becomes one logged 503 that names the read and no SQL. */
export async function assertATimeoutIsALogged503(pool: pg.Pool): Promise<void> {
  const warn = vi.fn();
  const failure = await refuseWhenTimedOut({ warn } as unknown as Logger, "site-widgets, dashboard d1", () =>
    withLimitedRead(pool, (db) => db.query("SELECT pg_sleep(30)"), 100),
  ).catch((err: unknown) => err);
  expect(failure).toBeInstanceOf(ServiceUnavailableException);
  expect((failure as ServiceUnavailableException).getStatus()).toBe(503);
  expect((failure as Error).message).not.toMatch(/pg_sleep|statement/i);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]).toEqual([expect.stringMatching(/site-widgets, dashboard d1/)]);
}

/** L6 — any other database error passes through untouched and is not logged as a timeout. */
export async function assertOtherErrorsPassThrough(pool: pg.Pool): Promise<void> {
  const warn = vi.fn();
  await expect(
    refuseWhenTimedOut({ warn } as unknown as Logger, "mimic-nodes, dashboard d1", () => pool.query("SELECT 1/0")),
  ).rejects.toMatchObject({ code: "22012" });
  expect(warn).not.toHaveBeenCalled();
}
