import type { AdapterMode } from "@bms/shared/ingest";

/**
 * The one exhaustiveness guard for `mode` branches (ADR 0016 Amendment 11
 * (b)). A `switch` that ends in `default: return assertNever(mode)` stops
 * compiling when a fourth mode is added, so the mode cannot fall silently
 * into a push or poll branch. At run time it throws, naming the value.
 */
export function assertNever(value: never): never {
  throw new Error(`unhandled adapter mode: ${String(value)}`);
}

/**
 * Whether the host's poll timer paces this mode (ADR 0016 Amendment 11 (b),
 * `F1.3` plan T3.3).
 *
 * True for `poll` and `hybrid`: both read on the host's interval, so both
 * resolve it (Amendment 10 (a)), lose `pollIntervalMs` from the connection
 * slice before the adapter's schema sees it, and are held to one organization
 * per endpoint (ADR 0141 Amendment 2 (a)). False for `push`, which the
 * adapter's own transport paces.
 */
export function isHostPaced(mode: AdapterMode): boolean {
  switch (mode) {
    case "push":
      return false;
    case "poll":
    case "hybrid":
      return true;
    default:
      return assertNever(mode);
  }
}
