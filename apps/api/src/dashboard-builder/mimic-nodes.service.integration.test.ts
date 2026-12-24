import pg from "pg";
import { afterAll, beforeAll, describe, it } from "vitest";

import { inRolledBackTransaction } from "../dashboard/dashboard-freshness.integration.spec";
import { openIntegrationPool, requireIntegrationDb } from "../testing/integration-db-gate";
import {
  assertAllEightNodesInPresetOrder,
  assertAssetWindowsAreComputedOnce,
  assertForeignOrganizationAlarmIsNotCounted,
  assertForUserIsTimeLimited,
  assertMembersReadTelemetryOnce,
  assertMembersScanAlarmsOnce,
  assertOneReadCountsAllAndBreaksTiesById,
  assertSuppressedAlarmStillCounts,
  assertAssignedNodeWithoutAlarmHasNoTopAlarm,
  assertBadConfigWidgetIsSkipped,
  assertClearedAlarmIsNeverTop,
  assertEightDayOldSampleIsNull,
  assertForeignOrganizationAlarmIsNeverTop,
  assertForeignLayoutWidgetIsSkippedWithOneWarning,
  assertForeignOrganizationIsNotFound,
  assertForeignStampedTabResolvesAsNoGroup,
  assertEachTabMimicResolvesItsOwnGroup,
  assertOverviewTabMimicIsUnassignedForThatWidgetOnly,
  assertTwoTabGroupsAreThreeStatements,
  assertFullReadIsThreeStatements,
  assertGrouplessDashboardIsEightNullsInOneStatement,
  assertLayoutGeometryCarriesThePointListInOrder,
  assertLayoutReadIsFiveStatements,
  assertLayoutUnitsResolveLikePresetNodes,
  assertLayoutWidgetAnswersItsGeometry,
  assertMixedWidgetsKeepGridOrder,
  assertNoMimicIsEmptyInOneStatement,
  assertOwningOrganizationReads,
  assertPassiveUnitIsDrawnNotResolved,
  assertReadableRoIsStillShown,
  assertReadableSetNarrowsMemberCountToOne,
  assertRoCountsTwoMembers,
  assertRoShowsTheFirstCode,
  assertSixDayOldSampleIsPresent,
  assertSixUnassignedNodesAreNull,
  assertTopAlarmCarriesTheVocabularyToneAndLabel,
  assertTopAlarmIsTheMostSevere,
  assertNodeAssetCarriesRtuAndLocationNames,
  assertUnassignedNodesHaveNoTopAlarm,
  assertUnreadableWtpIsUnassigned,
  assertWtpAndRoBothShowExactlyThreePoints,
  assertWtpCountsOneOpenAlarm,
  assertWtpShowsTopThreeInRankOrder,
} from "./mimic-nodes.service.integration.spec";

/**
 * `F3.32` — Vitest entry point for `MimicNodesService` against a real database (plan U2).
 * Assertions live in the sibling `.spec` (ADR 0014); this file owns the pool. Every case runs
 * on the fleet pool (production's `FLEET_POOL`, ADR 0043) inside a transaction that is rolled
 * back, so nothing commits.
 */
const connectionString = requireIntegrationDb({
  item: "F3.32",
  label: "the mimic-nodes read",
  because:
    "the role resolution, the first-by-code pick, the readable-asset narrowing, the per-asset top-three " +
    "LIMIT, the 7-day-bounded latest-sample LATERAL and the open-alarm count are all SQL, so a green run " +
    "without a database asserts nothing about any of them.",
});

describe.skipIf(!connectionString)("F3.32 — MimicNodesService", () => {
  let fleetPool: pg.Pool;

  beforeAll(async () => {
    fleetPool = await openIntegrationPool(connectionString as string, "F3.32");
  }, 60_000);

  afterAll(async () => {
    await fleetPool?.end();
  }, 60_000);

  const rolledBack = (fn: (client: pg.PoolClient) => Promise<void>) => () => inRolledBackTransaction(fleetPool, fn);

  it("M1 the wtp node counts its one open alarm, not the cleared one", rolledBack(assertWtpCountsOneOpenAlarm), 60_000);
  it("F4.316 a node asset carries its RTU and location names", rolledBack(assertNodeAssetCarriesRtuAndLocationNames), 60_000);
  it(
    "M2 the wtp node shows three of four points, rank ASC NULLS LAST then key",
    rolledBack(assertWtpShowsTopThreeInRankOrder),
    60_000,
  );
  it("M3a a point sampled only 8 days ago answers latest: null", rolledBack(assertEightDayOldSampleIsNull), 60_000);
  it("M3b a point sampled 6 days ago answers its value", rolledBack(assertSixDayOldSampleIsPresent), 60_000);
  it("M4a two ro members answer memberCount 2", rolledBack(assertRoCountsTwoMembers), 60_000);
  it("M4b the ro node shows the member with the first code", rolledBack(assertRoShowsTheFirstCode), 60_000);
  it(
    "M4c the wtp node and the ro node both show exactly three points",
    rolledBack(assertWtpAndRoBothShowExactlyThreePoints),
    60_000,
  );
  it("M5a all eight nodes are answered in preset order", rolledBack(assertAllEightNodesInPresetOrder), 60_000);
  it("M5b the six roles no member carries answer null", rolledBack(assertSixUnassignedNodesAreNull), 60_000);
  it("M6a an unreadable wtp member reads Not assigned", rolledBack(assertUnreadableWtpIsUnassigned), 60_000);
  it("M6b the readable ro member is still shown", rolledBack(assertReadableRoIsStillShown), 60_000);
  it(
    "M6c a readable set holding only the earlier ro member narrows memberCount to 1",
    rolledBack(assertReadableSetNarrowsMemberCountToOne),
    60_000,
  );
  it("M7 the full read is three statements", rolledBack(assertFullReadIsThreeStatements), 60_000);
  it(
    "M8 a group-less dashboard answers eight null nodes in one statement",
    rolledBack(assertGrouplessDashboardIsEightNullsInOneStatement),
    60_000,
  );
  it("M9 no mimic widget answers widgets: [] in one statement", rolledBack(assertNoMimicIsEmptyInOneStatement), 60_000);
  it("M10 a widget whose stored config fails the schema is skipped", rolledBack(assertBadConfigWidgetIsSkipped), 60_000);
  it("A1 the top alarm is the most severe open one, then the newest", rolledBack(assertTopAlarmIsTheMostSevere), 60_000);
  it("A2 a cleared alarm is never the top alarm", rolledBack(assertClearedAlarmIsNeverTop), 60_000);
  it("A7 one read counts every open alarm and breaks a tie by id (F4.426)", rolledBack(assertOneReadCountsAllAndBreaksTiesById), 60_000);
  it("A8 another organization's alarm is not counted (F4.426)", rolledBack(assertForeignOrganizationAlarmIsNotCounted), 60_000);
  it("A9 a suppressed open alarm still counts here (F4.426)", rolledBack(assertSuppressedAlarmStillCounts), 60_000);
  it("P1 the member windows are computed once (F4.426)", rolledBack(assertAssetWindowsAreComputedOnce), 60_000);
  it("P2 the members statement scans the alarms once (F4.426)", rolledBack(assertMembersScanAlarmsOnce), 60_000);
  it("P3 the members statement reads telemetry once, with only nested loops left (F4.426)", rolledBack(assertMembersReadTelemetryOnce), 60_000);
  it("M12 forUser runs under the page-read time limit (F4.426)", rolledBack(assertForUserIsTimeLimited), 60_000);
  it("A3 the six unassigned nodes answer topAlarm: null", rolledBack(assertUnassignedNodesHaveNoTopAlarm), 60_000);
  it(
    "A4 an assigned node with no open alarm answers topAlarm: null",
    rolledBack(assertAssignedNodeWithoutAlarmHasNoTopAlarm),
    60_000,
  );
  it(
    "A5 another organization's alarm on the same asset id is never the top alarm",
    rolledBack(assertForeignOrganizationAlarmIsNeverTop),
    60_000,
  );
  it(
    "A6 a severity added by INSERT carries its vocabulary tone and label",
    rolledBack(assertTopAlarmCarriesTheVocabularyToneAndLabel),
    60_000,
  );
  it("M11a a foreign organization gets 404", rolledBack(assertForeignOrganizationIsNotFound), 60_000);
  it("M11b the owning organization reads the widget", rolledBack(assertOwningOrganizationReads), 60_000);
  it("L1a a layout widget answers its geometry in z, y, x order", rolledBack(assertLayoutWidgetAnswersItsGeometry), 60_000);
  it(
    "L1b a layout's roled units resolve exactly as preset nodes",
    rolledBack(assertLayoutUnitsResolveLikePresetNodes),
    60_000,
  );
  it("L2 a passive unit is drawn but not resolved", rolledBack(assertPassiveUnitIsDrawnNotResolved), 60_000);
  it("L3 a read with a layout widget is five statements", rolledBack(assertLayoutReadIsFiveStatements), 60_000);
  it(
    "G1 the layout geometry carries each unit's point list in order, still five statements (F4.307)",
    rolledBack(assertLayoutGeometryCarriesThePointListInOrder),
    60_000,
  );
  it("L4 mixed preset and layout widgets keep grid order", rolledBack(assertMixedWidgetsKeepGridOrder), 60_000);
  it(
    "L5 another organization's layout is skipped with one warning",
    rolledBack(assertForeignLayoutWidgetIsSkippedWithOneWarning),
    60_000,
  );
  it("T1 each tab's mimic resolves its own tab's group", rolledBack(assertEachTabMimicResolvesItsOwnGroup), 60_000);
  it("T1b two tab groups still cost three statements", rolledBack(assertTwoTabGroupsAreThreeStatements), 60_000);
  it(
    "T2 an Overview-tab mimic answers every node unassigned, for that widget only",
    rolledBack(assertOverviewTabMimicIsUnassignedForThatWidgetOnly),
    60_000,
  );
  it(
    "T3 a tab stamped with another organization resolves as no group",
    rolledBack(assertForeignStampedTabResolvesAsNoGroup),
    60_000,
  );
});
