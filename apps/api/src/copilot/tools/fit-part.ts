import { scrubToolResult } from "../copilot-secret-scrub";
import { COPILOT_TOOL_RESULT_BUDGET_CHARS } from "./copilot-read-tool";

/** True when the result, after the scrub every tool result goes through, is within the budget. */
export function fitsToolResultBudget(result: Record<string, unknown>): boolean {
  return JSON.stringify(scrubToolResult(result)).length <= COPILOT_TOOL_RESULT_BUDGET_CHARS;
}

/**
 * `F4.425` — how many of an item's own rows fit the tool-result budget. The list helpers drop a
 * whole item that is too long; for a single item with up to 1,024 rows (a `frames` payload format,
 * or its decoded record) that leaves nothing, and an empty answer reads as "there is none".
 *
 * `build(count)` is the result with its first `count` rows. A longer part is never shorter, so the
 * largest that fits is found by halving. `0` when not even one row fits.
 */
export function largestPartThatFits(total: number, build: (count: number) => Record<string, unknown>): number {
  let fits = 0;
  let over = total + 1;
  while (over - fits > 1) {
    const middle = Math.floor((fits + over) / 2);
    if (fitsToolResultBudget(build(middle))) {
      fits = middle;
    } else {
      over = middle;
    }
  }
  return fits;
}
