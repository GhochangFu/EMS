import { describe, it } from "vitest";

import { runAdapterContractTests } from "../adapter/adapter-contract.spec.js";
import { lookupAdapter } from "../adapter/registry.js";
import { bacnetAdapterFactory } from "./bacnet.js";
import {
  assertADeviceInstanceMismatchMarksPointsBad,
  assertALostSocketOrFailedOpenIsReported,
  assertAllSilentRejectsEvenWithANotification,
  assertAnUnconfirmedIdentityMarksPointsBad,
  assertTheFirstTimeoutEndsTheDevicesPoll,
  assertAMultiStateValueIsAPositiveInteger,
  assertATimedOutChunkEndsTheDevicesPoll,
  assertAPropertyErrorOrATimeoutFailsOnlyItsPoint,
  assertARefusalChangesTheReadModeInThePoll,
  assertCovRefusalsAreJudgedByCode,
  assertDisconnectCancelsWithinTheBound,
  assertEveryPollReadsEveryPoint,
  assertNotificationsAreEmittedOnlyWhileSubscribed,
  assertOneSilentDeviceOfTwoIsDegraded,
  assertStatusFlagsDecideQuality,
  assertSubscriptionsFollowTheReads,
  assertTheFactoryShape,
  assertTheLifetimeFollowsTheMeasuredInterval,
  assertValuesAreScaledByTypeAndCarryNoTime,
  bacnetContractFixtures,
} from "./bacnet.spec.js";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("bacnet adapter (F1.3, plan T6.4)", () => {
  it("is the factory the registry serves for `bacnet` (plan T6.7)", () => {
    if (lookupAdapter("bacnet") !== bacnetAdapterFactory) {
      throw new Error("registry.bacnet does not resolve to bacnetAdapterFactory");
    }
  });
  it("satisfies the shared adapter contract, hybrid cases included", async () => {
    await runAdapterContractTests(bacnetAdapterFactory, bacnetContractFixtures());
  });
  it("B1 the factory shape", () => {
    assertTheFactoryShape();
  });
  it("B2 values are scaled by object type and carry no time", async () => {
    await assertValuesAreScaledByTypeAndCarryNoTime();
  });
  it("B3 fault and out-of-service are bad; in-alarm and overridden are not", async () => {
    await assertStatusFlagsDecideQuality();
  });
  it("B4 a property error fails only its point; a timeout ends the device's poll", async () => {
    await assertAPropertyErrorOrATimeoutFailsOnlyItsPoint();
  });
  it("B5 every device silent rejects, also with a notification in the poll", async () => {
    await assertAllSilentRejectsEvenWithANotification();
  });
  it("B6 one silent device of two is degraded", async () => {
    await assertOneSilentDeviceOfTwoIsDegraded();
  });
  it("B7 every poll reads every point (R1)", async () => {
    await assertEveryPollReadsEveryPoint();
  });
  it("B8 subscriptions follow the reads, and a silent device gets none", async () => {
    await assertSubscriptionsFollowTheReads();
  });
  it("B9 notifications are emitted only while subscribed", async () => {
    await assertNotificationsAreEmittedOnlyWhileSubscribed();
  });
  it("B10 disconnect cancels without the signal, within its bound", async () => {
    await assertDisconnectCancelsWithinTheBound();
  });
  it("B11 a refusal changes the read mode within the poll", async () => {
    await assertARefusalChangesTheReadModeInThePoll();
  });
  it("B12 a device instance mismatch marks the points bad", async () => {
    await assertADeviceInstanceMismatchMarksPointsBad();
  });
  it("B16 any identity answer but a match marks the points bad (owner ruling 2026-12-03)", async () => {
    await assertAnUnconfirmedIdentityMarksPointsBad();
  });
  it("B17 the first timeout ends the device's poll (review: poll time bound)", async () => {
    await assertTheFirstTimeoutEndsTheDevicesPoll();
  });
  it("B19 a timed-out ReadPropertyMultiple chunk ends the device's poll (security re-check)", async () => {
    await assertATimedOutChunkEndsTheDevicesPoll();
  });
  it("B18 a multi-state value is a positive integer (review)", () => {
    assertAMultiStateValueIsAPositiveInteger();
  });
  it("B13 the lifetime follows the measured interval", async () => {
    await assertTheLifetimeFollowsTheMeasuredInterval();
  });
  it("B14 COV refusals are judged by code", async () => {
    await assertCovRefusalsAreJudgedByCode();
  });
  it("B15 a lost socket or a failed open is reported", async () => {
    await assertALostSocketOrFailedOpenIsReported();
  });
});
