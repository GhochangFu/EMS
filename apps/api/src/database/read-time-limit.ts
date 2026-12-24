import { ServiceUnavailableException, type Logger } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { Pool, type PoolClient } from "pg";

import type { BmsTx } from "./tenant-context";

/**
 * `F4.426` — the most time ONE statement of a site-page read may take. A browser that leaves the
 * page aborts its request, but nothing cancels the statement in Postgres: copies ran for five to
 * six minutes and slowed every other read. A normal read on a busy host took up to about 15 s.
 *
 * It bounds a statement, not the request: a read of several slow statements can take longer.
 */
export const READ_STATEMENT_TIMEOUT_MS = 20_000;

/** Postgres `query_canceled`: the statement timeout, or an operator's `pg_cancel_backend`. */
const QUERY_CANCELED = "57014";

/** What a limited read queries through: the pool, or the one client holding its transaction. */
export type ReadDb = Pick<Pool, "query">;

/**
 * Limits the statements that follow in `tx`. Transaction-local (`set_config(..., true)`, as
 * `withTenant` sets its organization): the connection is pooled, so a session `SET` would reach
 * whatever request gets it next.
 */
export async function limitStatements(tx: BmsTx, timeoutMs: number = READ_STATEMENT_TIMEOUT_MS): Promise<void> {
  await tx.execute(sql`select set_config('statement_timeout', ${String(timeoutMs)}, true)`);
}

/**
 * Runs `read` on one connection of `pool`, in a read-only transaction whose statements are limited.
 * It gives no isolation: on `FLEET_POOL`, which bypasses row security, the read's own
 * `organization_id` predicates stay the tenant filter.
 *
 * A caller that holds a client rather than a pool is already inside its own transaction (the
 * rolled-back integration fixtures). The limit then joins that transaction, which is never
 * begun, committed or rolled back here.
 */
export async function withLimitedRead<T>(
  pool: Pool | PoolClient,
  read: (db: ReadDb) => Promise<T>,
  timeoutMs: number = READ_STATEMENT_TIMEOUT_MS,
): Promise<T> {
  const limit = (db: ReadDb) => db.query("SELECT set_config('statement_timeout', $1, true)", [String(timeoutMs)]);
  if (!(pool instanceof Pool)) {
    await limit(pool);
    return read(pool);
  }
  const client = await pool.connect();
  let broken: Error | undefined;
  try {
    await client.query("BEGIN READ ONLY");
    await limit(client);
    const answer = await read(client);
    await client.query("COMMIT");
    return answer;
  } catch (err) {
    // A connection that cannot roll back is dropped, never handed to the next request.
    await client.query("ROLLBACK").catch((rollbackError: Error) => {
      broken = rollbackError;
    });
    throw err;
  } finally {
    client.release(broken);
  }
}

/**
 * Answers a cancelled statement with a 503 and one warning, in place of an unexplained 500. `what`
 * names the read by ids only (§4.3 / §9.6); the SQL and its parameters are not logged. Any other
 * error is rethrown unchanged.
 */
export async function refuseWhenTimedOut<T>(logger: Logger, what: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    // A driver error, or one an ORM wrapped (`cause`).
    const failure = err as { code?: unknown; cause?: { code?: unknown } } | null;
    if (failure?.code !== QUERY_CANCELED && failure?.cause?.code !== QUERY_CANCELED) {
      throw err;
    }
    // ONE string: nestjs-pino reads a trailing string argument as the context.
    logger.warn(`read cancelled by the database (over the ${READ_STATEMENT_TIMEOUT_MS} ms limit, or by an operator): ${what}`);
    throw new ServiceUnavailableException("This read took too long and was stopped. Please try again shortly.");
  }
}
