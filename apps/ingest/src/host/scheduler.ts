/**
 * The host's clock and its one timeout helper, moved out of `supervisor.ts`
 * unchanged (F1.3 plan T3.1) so the supervisor stays under the 1,000-line cap
 * once it gains the hybrid mode (ADR 0016 Amendment 11). `supervisor.ts`
 * re-exports `Scheduler` and `realScheduler`, so no importer changed.
 */

/** Injected so backoff, poll cadence and timeouts are testable without real time. */
export type Scheduler = {
  now(): Date;
  /** Resolves after `ms`, or **early and without rejecting** when `signal` aborts. */
  sleep(ms: number, signal: AbortSignal): Promise<void>;
};

export const realScheduler: Scheduler = {
  now: () => new Date(),
  sleep: (ms, signal) =>
    new Promise<void>((resolve) => {
      if (signal.aborted) {
        resolve();
        return;
      }
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
      function onAbort(): void {
        clearTimeout(timer);
        resolve();
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }),
};

/** Races `work` against a timeout without leaving an unhandled rejection behind. */
export function withTimeout<T>(
  work: Promise<T>,
  ms: number,
  scheduler: Scheduler,
  label: string,
): Promise<T> {
  const timer = new AbortController();
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    void work.then(
      (value) => {
        if (settled) return;
        settled = true;
        timer.abort();
        resolve(value);
      },
      (error: unknown) => {
        if (settled) return;
        settled = true;
        timer.abort();
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
    void scheduler.sleep(ms, timer.signal).then(() => {
      if (settled || timer.signal.aborted) return;
      settled = true;
      reject(new Error(`${label} exceeded ${ms} ms`));
    });
  });
}
