import pg from "pg";
import { afterAll, beforeAll, describe, it } from "vitest";

import { inRolledBackTransaction } from "../dashboard/dashboard-freshness.integration.spec";
import { openIntegrationPool, requireIntegrationDb } from "../testing/integration-db-gate";
import {
  assertABrokenDrawingFallsBackToCards,
  assertACardLayoutCostsNothingMore,
  assertEveryPointOfTheDrawingAnswers,
  assertOpenAlarmsCarryTheirRulesPoint,
} from "./mimic-nodes.classic.integration.spec";

/**
 * `F4.427` — Vitest entry point for a classic drawing's live read against a real database.
 * Assertions live in the sibling `.spec` (ADR 0014); this file owns the pool, and every case is
 * rolled back.
 */
const connectionString = requireIntegrationDb({
  item: "F4.427",
  label: "the mimic-nodes classic drawing read",
  because:
    "the drawing's listed points, the registered-point read and the open-alarm read with its rule join " +
    "are all SQL, so a green run without a database asserts nothing about any of them.",
});

describe.skipIf(!connectionString)("F4.427 — MimicNodesService with a classic drawing", () => {
  let fleetPool: pg.Pool;

  beforeAll(async () => {
    fleetPool = await openIntegrationPool(connectionString as string, "F4.427");
  }, 60_000);

  afterAll(async () => {
    await fleetPool?.end();
  }, 60_000);

  const rolledBack = (fn: (client: pg.PoolClient) => Promise<void>) => () => inRolledBackTransaction(fleetPool, fn);

  it("CL1 every point the drawing names answers, past the headline three", rolledBack(assertEveryPointOfTheDrawingAnswers), 60_000);
  it("CL2 the open alarms carry their rules' point and side", rolledBack(assertOpenAlarmsCarryTheirRulesPoint), 60_000);
  it("CL3 a card layout is still five statements and answers no new field", rolledBack(assertACardLayoutCostsNothingMore), 60_000);
  it("CL4 a stored document the contract refuses draws the cards", rolledBack(assertABrokenDrawingFallsBackToCards), 60_000);
});
