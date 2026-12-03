import { describe, it } from "vitest";

import {
  assertADisconnectedHybridRestartsAndItsOldSinkIsRefused,
  assertAGoodPollResetsTheBackoff,
  assertConnectDoesNotResetTheBackoff,
  assertNoPushHealthWatchRuns,
  assertPollsArePacedByThePlanAndNeverOverlap,
  assertPushedAndPolledSamplesAreBothWritten,
  assertSubscribeRunsOnceBetweenConnectAndTheFirstPoll,
  assertTheConnectedLineCarriesTheInterval,
} from "./supervisor-hybrid.spec.js";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — the hybrid mode in the supervisor (ADR 0016 Amendment 11 (b))", () => {
  it("H1 subscribes once, after connect and before the first poll", async () => {
    await assertSubscribeRunsOnceBetweenConnectAndTheFirstPoll();
  });
  it("H2 sleeps the plan's interval between polls and never overlaps two", async () => {
    await assertPollsArePacedByThePlanAndNeverOverlap();
  });
  it("H3 writes a pushed sample and a polled sample", async () => {
    await assertPushedAndPolledSamplesAreBothWritten();
  });
  it("H4 restarts on a disconnected poll, re-subscribes, and refuses the old instance's emit", async () => {
    await assertADisconnectedHybridRestartsAndItsOldSinkIsRefused();
  });
  it("H5 does not reset the backoff on connect", async () => {
    await assertConnectDoesNotResetTheBackoff();
  });
  it("H6 resets the backoff on the first good poll", async () => {
    await assertAGoodPollResetsTheBackoff();
  });
  it("H7 runs no push health watch", async () => {
    await assertNoPushHealthWatchRuns();
  });
  it("H8 logs the resolved pollIntervalMs on the connected line", async () => {
    await assertTheConnectedLineCarriesTheInterval();
  });
});
