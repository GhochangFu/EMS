import type { AdapterMode } from "@bms/shared/ingest";

import { assertNever, isHostPaced } from "./mode.js";

/**
 * `F1.3` plan T3.3 / ADR 0016 Amendment 11 (b): "every poll-only branch takes
 * `hybrid` too". One predicate answers it, so the interval resolution, the
 * removal of `pollIntervalMs` from the connection slice and the one-organization
 * guard cannot disagree about which modes the host paces.
 */

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

/** Every mode, listed by hand: a fourth mode must be added here on purpose. */
const EXPECTED: Readonly<Record<AdapterMode, boolean>> = {
  push: false,
  poll: true,
  hybrid: true,
};

/** `poll` and `hybrid` are paced by the host's timer; `push` is not. */
export function assertPollAndHybridAreHostPaced(): void {
  for (const [mode, paced] of Object.entries(EXPECTED) as [AdapterMode, boolean][]) {
    assert(isHostPaced(mode) === paced, `isHostPaced("${mode}") must be ${String(paced)}`);
  }
}

/** `assertNever` throws, naming the value it was handed. */
export function assertAssertNeverThrowsOnAnUnknownMode(): void {
  let message = "";
  try {
    assertNever("quantum" as never);
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  assert(message.includes("quantum"), `assertNever must throw naming the value, got "${message}"`);
}

/** A mode the predicate does not know throws rather than reading as either answer. */
export function assertAnUnknownModeIsNotSilentlyPaced(): void {
  let threw = false;
  try {
    isHostPaced("quantum" as AdapterMode);
  } catch {
    threw = true;
  }
  assert(threw, "isHostPaced must throw on a mode it does not know, never fall into a branch");
}
