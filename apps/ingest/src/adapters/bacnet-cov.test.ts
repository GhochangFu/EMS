import { describe, it } from "vitest";

import {
  assertANotificationIsMatchedOnEveryField,
  assertARefusalIsFinalAndATimeoutIsNot,
  assertAnExpiredSubscriptionIsNotLive,
  assertNoSpaceIsRetriedAfterOneLifetime,
  assertProcessIdsAreUniqueAcrossDevices,
  assertRenewalIsExactlyInsideTwoIntervals,
  assertTheCapHoldsInProfileOrder,
  assertTheLifetimeFollowsTheInterval,
} from "./bacnet-cov.spec.js";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — the BACnet COV table (plan T6.2, ADR 0143 decision 4)", () => {
  it("V1 asks a lifetime that follows the interval, and none above 1,200 s", () => {
    assertTheLifetimeFollowsTheInterval();
  });
  it("V2 renews exactly when the end is inside two intervals", () => {
    assertRenewalIsExactlyInsideTwoIntervals();
  });
  it("V3 holds the cap in profile order; 0 subscribes nothing", () => {
    assertTheCapHoldsInProfileOrder();
  });
  it("V4 retries no space after one lifetime and not before", () => {
    assertNoSpaceIsRetriedAfterOneLifetime();
  });
  it("V5 never retries a refusal, and retries a timeout at the next poll", () => {
    assertARefusalIsFinalAndATimeoutIsNot();
  });
  it("V6 keeps process ids unique across devices", () => {
    assertProcessIdsAreUniqueAcrossDevices();
  });
  it("V7 accepts a notification only on sender, live id, object and device instance", () => {
    assertANotificationIsMatchedOnEveryField();
  });
  it("V8 an expired subscription matches nothing and is not cancelled (review)", () => {
    assertAnExpiredSubscriptionIsNotLive();
  });
});
