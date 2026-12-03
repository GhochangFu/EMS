import type { BacnetPoint } from "@bms/shared/ingest";
import { expect } from "vitest";

import {
  BACNET_RPM_MAX_OBJECTS,
  BacnetReadLadder,
  bacnetReadSet,
  chunkBacnetPoints,
  nextBacnetReadMode,
} from "./bacnet-read-plan.js";

/**
 * `F1.3` plan T6.1 / ADR 0143 decision 8, Amendment 1 (a) — the BACnet read
 * plan: the read set, the chunks of 20, and the fallback ladder.
 *
 * Assertions live here; `bacnet-read-plan.test.ts` is the vitest entry point.
 */

const point = (sourceKey: string, objectInstance: number): BacnetPoint => ({
  sourceKey,
  objectType: "analog-input",
  objectInstance,
  scale: 1,
  offset: 0,
});

const points = (count: number): BacnetPoint[] =>
  Array.from({ length: count }, (_, i) => point(`p${i}`, i));

/** P1 — 21 objects are read as 20 and 1, in profile order. */
export function assertTwentyOneObjectsSplitTwentyAndOne(): void {
  expect(BACNET_RPM_MAX_OBJECTS).toBe(20);
  const chunks = chunkBacnetPoints(points(21), BACNET_RPM_MAX_OBJECTS);
  expect(chunks.map((c) => c.length)).toEqual([20, 1]);
  expect(chunks[1]?.[0]?.sourceKey).toBe("p20");
  expect(chunkBacnetPoints(points(40), 20).map((c) => c.length)).toEqual([20, 20]);
  expect(chunkBacnetPoints([], 20)).toEqual([]);
}

/** P2 — only mapped keys are planned, in profile order; an empty list plans every point. */
export function assertOnlyMappedKeysArePlanned(): void {
  const all = [point("flow", 1), point("press", 2), point("temp", 3)];
  expect(bacnetReadSet(all, ["temp", "flow"]).map((p) => p.sourceKey)).toEqual(["flow", "temp"]);
  expect(bacnetReadSet(all, []).map((p) => p.sourceKey)).toEqual(["flow", "press", "temp"]);
  expect(bacnetReadSet(all, ["absent"])).toEqual([]);
}

/** P3 — reasons 4 and 11 halve the chunk down to 1, and then fall back to ReadProperty. */
export function assertReasonsFourAndElevenHalveThenFallBack(): void {
  for (const reason of [4, 11]) {
    const ladder = new BacnetReadLadder();
    const seen: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      const mode = ladder.modeOf("DEV");
      seen.push(mode.kind === "single" ? "single" : String(mode.chunkSize));
      ladder.refused("DEV", reason);
    }
    expect(seen, `reason ${reason}`).toEqual(["20", "10", "5", "2", "1", "single"]);
  }
}

/** P4 — reason 9 falls back at once; any other reason changes nothing. */
export function assertReasonNineFallsBackAtOnce(): void {
  const ladder = new BacnetReadLadder();
  expect(ladder.refused("DEV", 9)).toBe(true);
  expect(ladder.modeOf("DEV")).toEqual({ kind: "single" });
  // Single is the floor: nothing moves it back.
  expect(ladder.refused("DEV", 4)).toBe(false);
  expect(ladder.modeOf("DEV")).toEqual({ kind: "single" });

  const other = new BacnetReadLadder();
  expect(other.refused("DEV", 5)).toBe(false);
  expect(other.modeOf("DEV")).toEqual({ kind: "multiple", chunkSize: 20 });
  expect(nextBacnetReadMode({ kind: "multiple", chunkSize: 10 }, 0)).toEqual({ kind: "multiple", chunkSize: 10 });
}

/** P5 — one device's fallback leaves another device's chunk at 20, and the state survives polls. */
export function assertTheLadderIsPerDeviceAndSurvivesPolls(): void {
  const ladder = new BacnetReadLadder();
  ladder.refused("A", 4);
  ladder.refused("A", 4);
  expect(ladder.modeOf("A")).toEqual({ kind: "multiple", chunkSize: 5 });
  expect(ladder.modeOf("B")).toEqual({ kind: "multiple", chunkSize: 20 });
  // A later poll reads the ladder again: nothing resets it but a new instance.
  expect(ladder.modeOf("A")).toEqual({ kind: "multiple", chunkSize: 5 });
  expect(new BacnetReadLadder().modeOf("A")).toEqual({ kind: "multiple", chunkSize: 20 });
}
