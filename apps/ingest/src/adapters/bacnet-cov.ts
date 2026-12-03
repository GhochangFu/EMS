import type { BacnetPoint } from "@bms/shared/ingest";

/**
 * `F1.3` plan C13–C15, T6.2 / ADR 0143 decisions 2 and 4, Amendment 1 (a) and
 * (c) — the COV subscription table of one adapter instance. Pure: no I/O, no
 * library type, and the clock is injected; the adapter sends what this table
 * says is due, from inside `poll()`, and records each outcome.
 *
 * - **Lifetime.** `min(3600, max(covLifetimeSeconds, ceil(3 × interval)))`
 *   seconds; above a 1,200 s interval nothing is subscribed (poll only).
 * - **Renewal.** A live subscription is due again once its end is earlier
 *   than `now + 2 × interval`; its end counts from when the request was sent.
 * - **Cap.** At most `covMaxSubscriptions` points per device, the first ones
 *   of the read set in profile order; `0` subscribes nothing.
 * - **Outcomes.** "No space" is retried no sooner than one
 *   `covLifetimeSeconds` later; any other refusal marks the point unsupported
 *   until restart; a timeout changes nothing, so the next poll tries again.
 * - **Notifications.** Accepted only from the endpoint's resolved address, for
 *   a process id that names a live subscription, about that subscription's
 *   object, and initiated by the binding's `deviceInstance`.
 *
 * Process ids are unique within the instance, across its devices.
 */

/** Above this interval the endpoint is poll only (decision 4). */
export const BACNET_COV_MAX_INTERVAL_MS = 1_200_000;

/** The longest lifetime a SubscribeCOV asks for, in seconds (decision 4). */
export const BACNET_COV_LIFETIME_MAX_SECONDS = 3_600;

/** The lifetime to ask for at `intervalMs`, or `null` when the endpoint is poll only. */
export function bacnetCovLifetimeSeconds(intervalMs: number, covLifetimeSeconds: number): number | null {
  if (intervalMs > BACNET_COV_MAX_INTERVAL_MS) {
    return null;
  }
  return Math.min(BACNET_COV_LIFETIME_MAX_SECONDS, Math.max(covLifetimeSeconds, Math.ceil((3 * intervalMs) / 1000)));
}

/** One device's part of the table: its read set in profile order and its cap. */
export type BacnetCovDevice = {
  readonly deviceKey: string;
  readonly deviceInstance: number;
  readonly covMaxSubscriptions: number;
  readonly points: readonly BacnetPoint[];
};

/** How one SubscribeCOV ended, in the table's terms. */
export type BacnetCovOutcome = "ok" | "no-space" | "refused" | "timeout";

/** A subscription the adapter holds or may send. */
export type BacnetCovEntry = {
  readonly deviceKey: string;
  readonly point: BacnetPoint;
  readonly processId: number;
};

/** A notification, reduced to what the table judges. `null` where the payload did not carry it. */
export type BacnetCovNotice = {
  readonly sender: string;
  readonly processId: number;
  readonly objectType: string | null;
  readonly objectInstance: number;
  readonly initiatingDeviceInstance: number | null;
};

/** Why a notification was dropped. Fixed words: they are logged. */
export type BacnetCovRefusal = "wrong-sender" | "unknown-process-id" | "wrong-object" | "wrong-device-instance";

export type BacnetCovMatch =
  | { readonly kind: "accepted"; readonly entry: BacnetCovEntry }
  | { readonly kind: "refused"; readonly reason: BacnetCovRefusal };

type State =
  | { readonly kind: "none" }
  | { readonly kind: "live"; readonly endsAt: number }
  | { readonly kind: "no-space"; readonly retryAt: number }
  | { readonly kind: "unsupported" };

type Slot = BacnetCovEntry & { readonly deviceInstance: number; state: State };

export class BacnetCovTable {
  private readonly byDevice = new Map<string, Slot[]>();
  private readonly byProcessId = new Map<number, Slot>();

  /**
   * @param sender the endpoint's resolved address, as the transport reports a
   *   notification's sender.
   */
  constructor(
    devices: readonly BacnetCovDevice[],
    private readonly sender: string,
    private readonly now: () => number,
  ) {
    let next = 1;
    for (const device of devices) {
      const capped = device.points.slice(0, Math.max(0, device.covMaxSubscriptions));
      const slots = capped.map((point): Slot => ({
        deviceKey: device.deviceKey,
        deviceInstance: device.deviceInstance,
        point,
        processId: next++,
        state: { kind: "none" },
      }));
      this.byDevice.set(device.deviceKey, slots);
      for (const slot of slots) {
        this.byProcessId.set(slot.processId, slot);
      }
    }
  }

  /** The subscriptions `deviceKey` should send now, in profile order, at `intervalMs`. */
  due(deviceKey: string, intervalMs: number): BacnetCovEntry[] {
    if (bacnetCovLifetimeSeconds(intervalMs, 0) === null) {
      return [];
    }
    const at = this.now();
    return (this.byDevice.get(deviceKey) ?? [])
      .filter((slot) => {
        switch (slot.state.kind) {
          case "none":
            return true;
          case "live":
            return slot.state.endsAt < at + 2 * intervalMs;
          case "no-space":
            return slot.state.retryAt <= at;
          case "unsupported":
            return false;
        }
      })
      .map(({ deviceKey: key, point, processId }) => ({ deviceKey: key, point, processId }));
  }

  /**
   * Records how the SubscribeCOV for `processId`, sent at `sentAt` asking for
   * `lifetimeSeconds`, ended. `covLifetimeSeconds` is the no-space back-off.
   */
  record(processId: number, outcome: BacnetCovOutcome, sentAt: number, lifetimeSeconds: number, covLifetimeSeconds: number): void {
    const slot = this.byProcessId.get(processId);
    if (slot === undefined) {
      return;
    }
    switch (outcome) {
      case "ok":
        slot.state = { kind: "live", endsAt: sentAt + lifetimeSeconds * 1000 };
        return;
      case "no-space":
        slot.state = { kind: "no-space", retryAt: this.now() + covLifetimeSeconds * 1000 };
        return;
      case "refused":
        slot.state = { kind: "unsupported" };
        return;
      case "timeout":
        return;
    }
  }

  /**
   * Whether `slot` holds a subscription the device still keeps: acknowledged
   * and not yet at its end (review SHOULD-FIX 6). An expired one is gone at the
   * device, so it neither matches a notification nor is cancelled.
   */
  private isLive(slot: Slot): boolean {
    return slot.state.kind === "live" && slot.state.endsAt > this.now();
  }

  /** Every subscription the device has acknowledged and not yet lost or outlived: what `disconnect()` cancels. */
  live(): BacnetCovEntry[] {
    return [...this.byProcessId.values()]
      .filter((slot) => this.isLive(slot))
      .map(({ deviceKey, point, processId }) => ({ deviceKey, point, processId }));
  }

  /** Whether a notification is one this instance asked for (decision 4, Amendment 1 (c)). */
  match(notice: BacnetCovNotice): BacnetCovMatch {
    if (notice.sender !== this.sender) {
      return { kind: "refused", reason: "wrong-sender" };
    }
    const slot = this.byProcessId.get(notice.processId);
    if (slot === undefined || !this.isLive(slot)) {
      return { kind: "refused", reason: "unknown-process-id" };
    }
    if (notice.objectType !== slot.point.objectType || notice.objectInstance !== slot.point.objectInstance) {
      return { kind: "refused", reason: "wrong-object" };
    }
    if (notice.initiatingDeviceInstance !== slot.deviceInstance) {
      return { kind: "refused", reason: "wrong-device-instance" };
    }
    return { kind: "accepted", entry: { deviceKey: slot.deviceKey, point: slot.point, processId: slot.processId } };
  }
}
