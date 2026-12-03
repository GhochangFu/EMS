import { describe, it } from "vitest";

import {
  assertAForgedReplyDuringASilentPollIsNotAnAnswer,
  assertAStoppedDeviceIsReconnected,
  assertTheCloudWiringReadsAndSubscribesTheMappedPoints,
  assertTheEdgeWiringReadsEveryPoint,
} from "./bacnet-roundtrip.spec.js";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — the BACnet path end to end on a loopback socket (plan T6.5)", () => {
  it("N1 the cloud wiring reads and subscribes the mapped points; a notification lands before the next poll", async () => {
    await assertTheCloudWiringReadsAndSubscribesTheMappedPoints();
  }, 20_000);
  it("N2 the edge wiring reads every point", async () => {
    await assertTheEdgeWiringReadsEveryPoint();
  }, 20_000);
  it("N4 a forged reply during a silent poll is not an answer (security review B1)", async () => {
    await assertAForgedReplyDuringASilentPollIsNotAnAnswer();
  }, 20_000);
  it("N3 a stopped device is reconnected through the backoff", async () => {
    await assertAStoppedDeviceIsReconnected();
  }, 40_000);
});
