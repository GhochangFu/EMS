import type { BacnetPoint } from "@bms/shared/ingest";
import { expect } from "vitest";

import { BacnetCovTable, bacnetCovLifetimeSeconds, type BacnetCovDevice, type BacnetCovNotice } from "./bacnet-cov.js";

/**
 * `F1.3` plan T6.2 / ADR 0143 decision 4, Amendment 1 (c) — the COV
 * subscription table, on an injected clock.
 *
 * Assertions live here; `bacnet-cov.test.ts` is the vitest entry point.
 */

const SENDER = "192.0.2.10";

const point = (sourceKey: string, objectInstance: number): BacnetPoint => ({
  sourceKey,
  objectType: "analog-value",
  objectInstance,
  scale: 1,
  offset: 0,
});

const device = (deviceKey: string, count: number, cap = 32, deviceInstance = 1234): BacnetCovDevice => ({
  deviceKey,
  deviceInstance,
  covMaxSubscriptions: cap,
  points: Array.from({ length: count }, (_, i) => point(`${deviceKey}-p${i}`, i + 1)),
});

function clock(start = 1_000_000) {
  const c = { at: start, now: () => c.at };
  return c;
}

/** V1 — the lifetime for 10 s, 60 s, 200 s and 1,300 s intervals is 300, 300, 600 and none. */
export function assertTheLifetimeFollowsTheInterval(): void {
  expect(bacnetCovLifetimeSeconds(10_000, 300)).toBe(300);
  expect(bacnetCovLifetimeSeconds(60_000, 300)).toBe(300);
  expect(bacnetCovLifetimeSeconds(200_000, 300)).toBe(600);
  expect(bacnetCovLifetimeSeconds(1_300_000, 300)).toBeNull();
  // The edges: 1,200 s still subscribes, at the 3,600 s cap; a long floor is kept.
  expect(bacnetCovLifetimeSeconds(1_200_000, 300)).toBe(3_600);
  expect(bacnetCovLifetimeSeconds(1_200_001, 300)).toBeNull();
  expect(bacnetCovLifetimeSeconds(10_000, 900)).toBe(900);
  // A table at a poll-only interval sends nothing.
  expect(new BacnetCovTable([device("A", 2)], SENDER, () => 0).due("A", 1_300_000)).toEqual([]);
}

/** V2 — a live subscription is renewed exactly when its end falls inside two intervals. */
export function assertRenewalIsExactlyInsideTwoIntervals(): void {
  const c = clock();
  const table = new BacnetCovTable([device("A", 1)], SENDER, c.now);
  const [first] = table.due("A", 60_000);
  if (first === undefined) throw new Error("nothing due on a fresh table");
  table.record(first.processId, "ok", c.at, 300, 300);
  const endsAt = c.at + 300_000;
  // The end is exactly two intervals away: not yet.
  c.at = endsAt - 120_000;
  expect(table.due("A", 60_000)).toEqual([]);
  // One millisecond later it is inside: renew.
  c.at += 1;
  expect(table.due("A", 60_000).map((e) => e.processId)).toEqual([first.processId]);
  // Renewal counts from the send, not the acknowledgement.
  table.record(first.processId, "ok", c.at - 5_000, 300, 300);
  c.at = c.at - 5_000 + 300_000 - 120_000;
  expect(table.due("A", 60_000)).toEqual([]);
}

/** V3 — the cap holds per device, picks the first points in profile order, and 0 subscribes nothing. */
export function assertTheCapHoldsInProfileOrder(): void {
  const table = new BacnetCovTable([device("A", 40), device("B", 3, 0)], SENDER, () => 0);
  const due = table.due("A", 60_000);
  expect(due).toHaveLength(32);
  expect(due.map((e) => e.point.sourceKey)).toEqual(Array.from({ length: 32 }, (_, i) => `A-p${i}`));
  expect(table.due("B", 60_000)).toEqual([]);
  const small = new BacnetCovTable([device("C", 5, 2)], SENDER, () => 0);
  expect(small.due("C", 60_000).map((e) => e.point.sourceKey)).toEqual(["C-p0", "C-p1"]);
}

/** V4 — "no space" is retried after one covLifetimeSeconds and not before. */
export function assertNoSpaceIsRetriedAfterOneLifetime(): void {
  const c = clock();
  const table = new BacnetCovTable([device("A", 1)], SENDER, c.now);
  const [entry] = table.due("A", 60_000);
  if (entry === undefined) throw new Error("nothing due");
  table.record(entry.processId, "no-space", c.at, 300, 300);
  c.at += 299_999;
  expect(table.due("A", 60_000)).toEqual([]);
  c.at += 1;
  expect(table.due("A", 60_000).map((e) => e.processId)).toEqual([entry.processId]);
}

/** V5 — any other refusal is never retried; a timeout is retried at the next poll. */
export function assertARefusalIsFinalAndATimeoutIsNot(): void {
  const c = clock();
  const table = new BacnetCovTable([device("A", 2)], SENDER, c.now);
  const [refused, timedOut] = table.due("A", 60_000);
  if (refused === undefined || timedOut === undefined) throw new Error("two due expected");
  table.record(refused.processId, "refused", c.at, 300, 300);
  table.record(timedOut.processId, "timeout", c.at, 300, 300);
  c.at += 60_000;
  expect(table.due("A", 60_000).map((e) => e.processId)).toEqual([timedOut.processId]);
  c.at += 10 * 3_600_000;
  expect(table.due("A", 60_000).map((e) => e.processId)).toEqual([timedOut.processId]);
  expect(table.live()).toEqual([]);
}

/** V6 — process ids are unique across the devices of one instance. */
export function assertProcessIdsAreUniqueAcrossDevices(): void {
  const table = new BacnetCovTable([device("A", 3), device("B", 3)], SENDER, () => 0);
  const ids = [...table.due("A", 60_000), ...table.due("B", 60_000)].map((e) => e.processId);
  expect(ids).toHaveLength(6);
  expect(new Set(ids).size).toBe(6);
}

/**
 * V8 — review SHOULD-FIX 6: a subscription is live only until its end. Once
 * `endsAt` is not after now it matches no notification and gets no
 * cancellation, and it is still due for renewal.
 */
export function assertAnExpiredSubscriptionIsNotLive(): void {
  const c = clock(0);
  const table = new BacnetCovTable([device("A", 1)], SENDER, c.now);
  const [a0] = table.due("A", 60_000);
  if (a0 === undefined) throw new Error("due expected");
  table.record(a0.processId, "ok", 0, 300, 300);
  const notice: BacnetCovNotice = { sender: SENDER, processId: a0.processId, objectType: "analog-value", objectInstance: 1, initiatingDeviceInstance: 1234 };
  c.at = 299_999;
  expect(table.match(notice).kind).toBe("accepted");
  expect(table.live().map((e) => e.processId)).toEqual([a0.processId]);
  c.at = 300_000;
  expect(table.match(notice)).toEqual({ kind: "refused", reason: "unknown-process-id" });
  expect(table.live()).toEqual([]);
  expect(table.due("A", 60_000).map((e) => e.processId)).toEqual([a0.processId]);
}

/** V7 — a notification is accepted only from the sender, for a live id, its object and its device. */
export function assertANotificationIsMatchedOnEveryField(): void {
  const table = new BacnetCovTable([device("A", 2), device("B", 1, 32, 77)], SENDER, () => 0);
  const [a0, a1] = table.due("A", 60_000);
  const [b0] = table.due("B", 60_000);
  if (a0 === undefined || a1 === undefined || b0 === undefined) throw new Error("due expected");
  // a1 is never acknowledged: not live.
  table.record(a0.processId, "ok", 0, 300, 300);
  table.record(b0.processId, "ok", 0, 300, 300);
  const good: BacnetCovNotice = {
    sender: SENDER,
    processId: a0.processId,
    objectType: "analog-value",
    objectInstance: 1,
    initiatingDeviceInstance: 1234,
  };
  const accepted = table.match(good);
  expect(accepted.kind === "accepted" ? accepted.entry.point.sourceKey : accepted.reason).toBe("A-p0");
  expect(table.match({ ...good, sender: "192.0.2.11" })).toEqual({ kind: "refused", reason: "wrong-sender" });
  expect(table.match({ ...good, sender: `${SENDER}:47809` })).toEqual({ kind: "refused", reason: "wrong-sender" });
  expect(table.match({ ...good, processId: a1.processId })).toEqual({ kind: "refused", reason: "unknown-process-id" });
  expect(table.match({ ...good, processId: 999 })).toEqual({ kind: "refused", reason: "unknown-process-id" });
  expect(table.match({ ...good, objectInstance: 2 })).toEqual({ kind: "refused", reason: "wrong-object" });
  expect(table.match({ ...good, objectType: "analog-input" })).toEqual({ kind: "refused", reason: "wrong-object" });
  expect(table.match({ ...good, initiatingDeviceInstance: 77 })).toEqual({ kind: "refused", reason: "wrong-device-instance" });
  expect(table.match({ ...good, initiatingDeviceInstance: null })).toEqual({ kind: "refused", reason: "wrong-device-instance" });
  // Each device is judged by its own instance.
  const forB = table.match({ ...good, processId: b0.processId, objectInstance: 1, initiatingDeviceInstance: 77 });
  expect(forB.kind).toBe("accepted");
  expect(table.live().map((e) => e.processId).sort()).toEqual([a0.processId, b0.processId].sort());
}
