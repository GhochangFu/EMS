import { expect } from "vitest";

import {
  BACNET_DEFAULT_POLL_INTERVAL_MS,
  MODBUS_DEFAULT_POLL_INTERVAL_MS,
  POLL_INTERVAL_MAX_MS,
  POLL_INTERVAL_MIN_MS,
  pollIntervalMsSchema,
} from "./ingest-poll-interval";

/**
 * `F1.2` / ADR 0141 decision 10 — the one poll interval bound.
 *
 * Assertions live here; `ingest-poll-interval.test.ts` is the vitest entry
 * point (ADR 0014). The host, both API bodies, the migration's static test and
 * the web forms read this schema, so its bounds are pinned as numbers.
 */

export function assertTheBoundsAreOneSecondAndOneHour(): void {
  expect(POLL_INTERVAL_MIN_MS).toBe(1_000);
  expect(POLL_INTERVAL_MAX_MS).toBe(3_600_000);
}

export function assertBothBoundsAreAccepted(): void {
  expect(pollIntervalMsSchema.safeParse(1_000).success).toBe(true);
  expect(pollIntervalMsSchema.safeParse(3_600_000).success).toBe(true);
  expect(pollIntervalMsSchema.parse(60_000)).toBe(60_000);
}

export function assertOneBelowTheFloorIsRefused(): void {
  expect(pollIntervalMsSchema.safeParse(999).success).toBe(false);
}

export function assertOneAboveTheCeilingIsRefused(): void {
  expect(pollIntervalMsSchema.safeParse(3_600_001).success).toBe(false);
}

export function assertANonIntegerAStringAndNullAreRefused(): void {
  for (const value of [1.5, 1_000.5, "10000", null, undefined, Number.NaN]) {
    expect(pollIntervalMsSchema.safeParse(value).success, `${String(value)} should be refused`).toBe(false);
  }
}

/**
 * `F1.3` plan C20 / ADR 0143 decision 5: the BACnet adapter's own interval is 60 s, one constant
 * for the adapter, the edge export and the bind dialog. It sits inside the bound, like Modbus's.
 */
export function assertTheBacnetDefaultIsSixtySecondsInsideTheBound(): void {
  expect(BACNET_DEFAULT_POLL_INTERVAL_MS).toBe(60_000);
  expect(pollIntervalMsSchema.safeParse(BACNET_DEFAULT_POLL_INTERVAL_MS).success).toBe(true);
  expect(MODBUS_DEFAULT_POLL_INTERVAL_MS).toBe(10_000);
}
