import type { BacnetPoint } from "@bms/shared/ingest";

/**
 * `F1.3` plan C8, C9, T6.1 / ADR 0143 decision 8, Amendment 1 (a) — which
 * points one poll reads for one device, how they are batched, and the
 * fallback ladder a refusal moves a device down. Pure: no I/O, no clock, no
 * library type.
 *
 * - **Read set.** The points whose `sourceKey` the binding maps; when the
 *   binding maps none (the edge), every point. The Modbus rule
 *   (`modbus-read-plan.ts`). Profile order is kept: the COV cap picks the first
 *   points of this list.
 * - **Chunks.** ReadPropertyMultiple of `present-value` and `status-flags`, at
 *   most 20 objects per request.
 * - **Ladder.** The library reports a Reject and an Abort as one error with a
 *   reason number (spike S3), so the rule is by number: reason 9 switches the
 *   device to one ReadProperty per property; reasons 4 and 11 halve its chunk
 *   (20, 10, 5, 2, 1) and, once it is 1, switch to ReadProperty. Per device,
 *   for the life of the adapter instance: only a restart resets it.
 */

/** At most this many objects in one ReadPropertyMultiple (decision 8). */
export const BACNET_RPM_MAX_OBJECTS = 20;

/** Reason 9: a Reject's unrecognized-service, an Abort's out-of-resources. Falls back at once. */
export const BACNET_REASON_FALL_BACK = 9;

/** Reasons 4 and 11: segmentation not supported, APDU too long. Halve the chunk first. */
export const BACNET_REASONS_HALVE: readonly number[] = [4, 11];

/** How one device is read: by ReadPropertyMultiple in chunks, or one ReadProperty at a time. */
export type BacnetReadMode =
  | { readonly kind: "multiple"; readonly chunkSize: number }
  | { readonly kind: "single" };

const START: BacnetReadMode = { kind: "multiple", chunkSize: BACNET_RPM_MAX_OBJECTS };

/** The points one binding reads: those it maps, or every point when it maps none. */
export function bacnetReadSet(points: readonly BacnetPoint[], sourceKeys: readonly string[]): BacnetPoint[] {
  if (sourceKeys.length === 0) {
    return [...points];
  }
  const wanted = new Set(sourceKeys);
  return points.filter((point) => wanted.has(point.sourceKey));
}

/** Splits `points` into consecutive chunks of at most `size`, in order. */
export function chunkBacnetPoints<T>(points: readonly T[], size: number): T[][] {
  const width = Math.max(1, Math.floor(size));
  const chunks: T[][] = [];
  for (let start = 0; start < points.length; start += width) {
    chunks.push(points.slice(start, start + width));
  }
  return chunks;
}

/** The mode after a refusal with `reason`; any other reason leaves the mode unchanged. */
export function nextBacnetReadMode(mode: BacnetReadMode, reason: number): BacnetReadMode {
  if (mode.kind === "single") {
    return mode;
  }
  if (reason === BACNET_REASON_FALL_BACK) {
    return { kind: "single" };
  }
  if (BACNET_REASONS_HALVE.includes(reason)) {
    return mode.chunkSize <= 1 ? { kind: "single" } : { kind: "multiple", chunkSize: Math.floor(mode.chunkSize / 2) };
  }
  return mode;
}

/**
 * Each device's read mode for the life of one adapter instance. Keyed by
 * `deviceKey`, so one device's fallback never changes another's chunk.
 */
export class BacnetReadLadder {
  private readonly modes = new Map<string, BacnetReadMode>();

  /** The mode `deviceKey` is read in now; a device never refused starts at chunks of 20. */
  modeOf(deviceKey: string): BacnetReadMode {
    return this.modes.get(deviceKey) ?? START;
  }

  /**
   * Records a Reject or Abort with `reason` from `deviceKey`. Returns whether
   * the mode changed, so the caller re-reads the refused points in the new
   * mode within the same poll.
   */
  refused(deviceKey: string, reason: number): boolean {
    const before = this.modeOf(deviceKey);
    const after = nextBacnetReadMode(before, reason);
    this.modes.set(deviceKey, after);
    return after !== before;
  }
}
