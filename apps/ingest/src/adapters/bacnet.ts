import {
  BACNET_DEFAULT_POLL_INTERVAL_MS,
  bacnetConfigSchema,
  bacnetDeviceSchema,
  type AdapterHealth,
  type BacnetConfig,
  type BacnetDevice,
  type BacnetPoint,
  type SourceSample,
} from "@bms/shared/ingest";

import type { AdapterContext, HybridIngestAdapter, IngestAdapterFactory } from "../adapter/types.js";
import { BacnetCovTable, bacnetCovLifetimeSeconds, type BacnetCovOutcome } from "./bacnet-cov.js";
import { BacnetReadLadder, bacnetReadSet } from "./bacnet-read-plan.js";
import {
  BACNET_WILDCARD_INSTANCE,
  realBacnetTransport,
  type BacnetAckResult,
  type BacnetDatum,
  type BacnetFailure,
  type BacnetLink,
  type BacnetNotification,
  type BacnetObjectRef,
  type BacnetReadMultipleResult,
  type BacnetReadResult,
  type BacnetTransport,
} from "./bacnet-transport.js";

/**
 * The read-only BACnet/IP hybrid adapter (ADR 0143; ADR 0016 Amendment 11;
 * `F1.3` plan C7–C16, T6.4).
 *
 * One instance per endpoint (`bacnet://host:port`, decision 5), one binding
 * per device (decision 6). The host paces it: everything periodic runs inside
 * `poll()`, and the adapter owns no timer but the one-shot cancellation
 * deadline in `disconnect()` (ADR 0016 §5 rule 4).
 *
 * - **Every poll reads every point of the read set** (R1, Amendment 1 (a)):
 *   ReadPropertyMultiple of `present-value` and `status-flags`, chunks of 20,
 *   down the per-device fallback ladder (decision 8, `bacnet-read-plan.ts`).
 * - **Identity** (Amendment 1 (c)): until a device's wildcard Device read
 *   answers the binding's `deviceInstance`, it is read again first on each
 *   poll; a mismatch marks that binding's points bad and is logged once. A
 *   device with nothing to read is asked the same each poll, so every poll
 *   sends it a request.
 * - **COV** (decision 4): `subscribe(emit)` stores the sink and sends
 *   nothing. Each poll, after a device's reads, and only if it answered, sends
 *   the SubscribeCOVs the table says are due (`bacnet-cov.ts`), one at a
 *   time. A notification the table accepts is emitted at once.
 * - **Quality** (decision 9): `{ value: 0, good: false }` for `fault` or
 *   `out-of-service`, a property error, a failed request or a value that is
 *   not a finite number; `in-alarm` and `overridden` do not mark it bad.
 * - **Disconnected** (decision 9): when no device answered a whole poll (a
 *   notification is not an answer), or the local socket failed, `poll()`
 *   rejects and `health()` reads `disconnected`; some silent devices read
 *   `degraded`.
 *
 * No sample carries `at`; no credential is read (BACnet/IP has none here).
 */

export { BACNET_DEFAULT_POLL_INTERVAL_MS };

/** `disconnect()` waits at most `min(timeoutMs, this)` for the cancellations (decision 4). */
export const BACNET_CANCEL_BOUND_MS = 4_000;

/** "No space" (RESOURCES / NO_SPACE_TO_ADD_LIST_ELEMENT), as bacserv answers it (spike S4). */
const NO_SPACE = { errorClass: 3, errorCode: 19 } as const;

/** Every device of the endpoint was silent for a whole poll. Fixed text. */
export class BacnetNoAnswerError extends Error {
  constructor() {
    super("no BACnet device answered");
    this.name = "BacnetNoAnswerError";
  }
}

/** The local socket is gone. Fixed text. */
export class BacnetLinkLostError extends Error {
  constructor() {
    super("BACnet local socket lost");
    this.name = "BacnetLinkLostError";
  }
}

type DeviceState = {
  readonly deviceKey: string;
  readonly deviceInstance: number;
  /** The read set, in profile order. */
  readonly points: readonly BacnetPoint[];
  /** Only `matched` reads (owner ruling 2026-12-03, ADR 0143 Amendment 2 to come). */
  identity: "unchecked" | "matched" | "unconfirmed";
  /** Whether "identity not confirmed" was logged since the last match: once per device. */
  identityWarned: boolean;
  /** The reason the last failed read was logged under, so a failure and a recovery each log once. */
  failing: string | null;
};

type DeviceOutcome = { readonly samples: SourceSample[]; readonly answered: boolean } | "closed";

const refOf = (point: BacnetPoint): BacnetObjectRef => ({ objectType: point.objectType, objectInstance: point.objectInstance });

const bad = (deviceKey: string, points: readonly BacnetPoint[]): SourceSample[] =>
  points.map((point) => ({ deviceKey, sourceKey: point.sourceKey, value: 0, good: false }));

/** Whether a request's result came from the device: any reply at all, an error or a refusal included. */
function answered(result: BacnetReadMultipleResult | BacnetReadResult | BacnetAckResult): boolean {
  switch (result.kind) {
    case "values":
    case "value":
    case "ack":
    case "error":
    case "reject-or-abort":
      return true;
    case "timeout":
    case "failed":
    case "closed":
      return false;
    default:
      return unreachable(result);
  }
}

/** The `never` arm of an exhaustive switch: a new result kind fails the typecheck here. */
function unreachable(value: never): never {
  throw new Error(`unhandled BACnet result ${JSON.stringify(value)}`);
}

/**
 * Whether a result is silence: no reply in time, or a request that never left.
 * The first one ends the device's poll (review SHOULD-FIX 1): every request
 * after it would wait out its own timeout, one per point, inside one poll.
 */
function silence(result: { readonly kind: string } | undefined): boolean {
  return result?.kind === "timeout" || result?.kind === "failed";
}

/** Fixed words for a failed request: never a value, a host or a byte. */
function reasonOf(failure: BacnetFailure): string {
  switch (failure.kind) {
    case "error":
      return `error-${failure.errorClass}-${failure.errorCode}`;
    case "reject-or-abort":
      return `reject-or-abort-${failure.reason}`;
    default:
      return failure.kind;
  }
}

function covOutcomeOf(result: BacnetAckResult): BacnetCovOutcome {
  switch (result.kind) {
    case "ack":
      return "ok";
    case "error":
      return result.errorClass === NO_SPACE.errorClass && result.errorCode === NO_SPACE.errorCode ? "no-space" : "refused";
    case "reject-or-abort":
      return "refused";
    case "timeout":
    case "failed":
    case "closed":
      // Not an answer: tried again at the next poll.
      return "timeout";
    default:
      return unreachable(result);
  }
}

/**
 * One point's sample from its two properties (decisions 7, 9; plan C10, C11):
 * analog `× scale + offset`, binary 0 or 1, multi-state the state number.
 */
export function bacnetSampleOf(
  deviceKey: string,
  point: BacnetPoint,
  presentValue: BacnetDatum | undefined,
  statusFlags: BacnetDatum | undefined,
): SourceSample {
  const notGood: SourceSample = { deviceKey, sourceKey: point.sourceKey, value: 0, good: false };
  if (presentValue?.kind !== "number" || statusFlags?.kind !== "flags") {
    return notGood;
  }
  if (statusFlags.fault || statusFlags.outOfService) {
    return notGood;
  }
  const raw = presentValue.value;
  let value: number;
  if (point.objectType.startsWith("analog")) {
    value = raw * point.scale + point.offset;
  } else if (point.objectType.startsWith("binary")) {
    if (raw !== 0 && raw !== 1) return notGood;
    value = raw;
  } else {
    // A multi-state present value is a state number, 1 or more (review SHOULD-FIX 7).
    if (!Number.isInteger(raw) || raw < 1) return notGood;
    value = raw;
  }
  return Number.isFinite(value) ? { deviceKey, sourceKey: point.sourceKey, value, good: true } : notGood;
}

export function createBacnetAdapter(
  transport: BacnetTransport = realBacnetTransport,
  now: () => number = Date.now,
): HybridIngestAdapter<BacnetConfig, BacnetDevice> {
  let context: AdapterContext<BacnetConfig, BacnetDevice> | undefined;
  let link: BacnetLink | undefined;
  let devices: DeviceState[] = [];
  let cov: BacnetCovTable | undefined;
  let sink: ((samples: readonly SourceSample[]) => void) | undefined;
  let health: AdapterHealth = { state: "disconnected" };
  let socketFailed = false;
  let lastPollStart: number | undefined;
  const ladder = new BacnetReadLadder();
  /** Dropped notifications by reason: the first of each is logged, the totals at `disconnect()`. */
  const dropped = new Map<string, number>();
  /** COV refusals logged once each: `deviceKey + sourceKey` for "unsupported", `deviceKey` for "no space". */
  const covLogged = new Set<string>();

  const lost = (): never => {
    health = { state: "disconnected", detail: "local socket lost" };
    throw new BacnetLinkLostError();
  };

  const logFailure = (device: DeviceState, reason: string): void => {
    if (device.failing !== reason) {
      device.failing = reason;
      context?.logger.warn("bacnet read failed", { deviceKey: device.deviceKey, reason });
    }
  };

  const logRecovery = (device: DeviceState): void => {
    if (device.failing !== null) {
      device.failing = null;
      context?.logger.info("bacnet read recovered", { deviceKey: device.deviceKey });
    }
  };

  /**
   * Identity (Amendment 1 (c); owner ruling 2026-12-03, ADR 0143 Amendment 2 to
   * come): only an answer naming the Device object with the binding's instance
   * lets the device read. Any other outcome (a mismatch, an Error PDU, a Reject
   * or Abort, a property error, any other value, a timeout) marks its points
   * bad, is logged once per device, and is asked again on the next poll.
   * Returns whether the device answered and whether to read it.
   */
  async function checkIdentity(l: BacnetLink, device: DeviceState): Promise<{ answered: boolean; read: boolean } | "closed"> {
    const result = await l.readProperty({ objectType: "device", objectInstance: BACNET_WILDCARD_INSTANCE }, "object-identifier");
    if (result.kind === "closed") return "closed";
    let why: Record<string, unknown>;
    if (result.kind !== "value") {
      why = { reason: reasonOf(result) };
    } else if (result.datum.kind === "object" && result.datum.objectType === "device") {
      if (result.datum.objectInstance === device.deviceInstance) {
        if (device.identityWarned) {
          device.identityWarned = false;
          context?.logger.info("bacnet device identity confirmed", { deviceKey: device.deviceKey });
        }
        device.identity = "matched";
        return { answered: true, read: true };
      }
      why = { reason: "mismatch", expected: device.deviceInstance, found: result.datum.objectInstance };
    } else {
      why = { reason: result.datum.kind === "property-error" ? "property-error" : "other" };
    }
    device.identity = "unconfirmed";
    if (!device.identityWarned) {
      device.identityWarned = true;
      context?.logger.warn("bacnet device identity not confirmed", { deviceKey: device.deviceKey, ...why });
    }
    return { answered: answered(result), read: false };
  }

  /** One point by two ReadProperty requests: the fallback of decision 8. */
  async function readSingle(l: BacnetLink, device: DeviceState, point: BacnetPoint): Promise<{ sample: SourceSample; answered: boolean; failure?: BacnetFailure } | "closed"> {
    const presentValue = await l.readProperty(refOf(point), "present-value");
    if (presentValue.kind === "closed") return "closed";
    if (presentValue.kind !== "value") {
      return { sample: bad(device.deviceKey, [point])[0] as SourceSample, answered: answered(presentValue), failure: presentValue };
    }
    const statusFlags = await l.readProperty(refOf(point), "status-flags");
    if (statusFlags.kind === "closed") return "closed";
    return {
      sample: bacnetSampleOf(device.deviceKey, point, presentValue.datum, statusFlags.kind === "value" ? statusFlags.datum : undefined),
      answered: true,
      ...(statusFlags.kind === "value" ? {} : { failure: statusFlags }),
    };
  }

  /** Reads one device's read set, then sends its due subscriptions. */
  async function pollDevice(l: BacnetLink, device: DeviceState, intervalMs: number, config: BacnetConfig): Promise<DeviceOutcome> {
    const samples: SourceSample[] = [];
    /** Any reply of any kind to any request of this poll: decision 9's test. */
    let heard = false;
    /** A reply to a read: what SubscribeCOV waits for (decision 4). */
    let readsAnswered = false;
    /** A request of this poll timed out or failed: the device's poll ends there (review SHOULD-FIX 1). */
    let silent = false;

    if (device.identity !== "matched" || device.points.length === 0) {
      const identity = await checkIdentity(l, device);
      if (identity === "closed") return "closed";
      heard = identity.answered;
      if (!identity.read) {
        return { samples: bad(device.deviceKey, device.points), answered: heard };
      }
    }

    let pending = device.points;
    let failure: BacnetFailure | undefined;
    while (pending.length > 0) {
      const mode = ladder.modeOf(device.deviceKey);
      if (mode.kind === "single") {
        const [point, ...rest] = pending;
        pending = rest;
        const single = await readSingle(l, device, point as BacnetPoint);
        if (single === "closed") return "closed";
        samples.push(single.sample);
        readsAnswered ||= single.answered;
        heard ||= single.answered;
        failure = single.failure ?? failure;
        if (silence(single.failure)) {
          // Silent: the rest would time out too. Bad for this poll, asked again next poll.
          silent = true;
          samples.push(...bad(device.deviceKey, pending));
          pending = [];
        }
        continue;
      }
      const chunk = pending.slice(0, mode.chunkSize);
      const result = await l.readPropertyMultiple(chunk.map(refOf));
      if (result.kind === "closed") return "closed";
      readsAnswered ||= answered(result);
      heard ||= answered(result);
      if (result.kind === "reject-or-abort" && ladder.refused(device.deviceKey, result.reason)) {
        // Read the same points again in the new mode, in this poll (decision 8).
        context?.logger.info("bacnet read mode changed", { deviceKey: device.deviceKey, reason: result.reason });
        continue;
      }
      pending = pending.slice(chunk.length);
      if (result.kind === "values") {
        for (const point of chunk) {
          const values = result.objects.find(
            (o) => o.object.objectType === point.objectType && o.object.objectInstance === point.objectInstance,
          );
          samples.push(bacnetSampleOf(device.deviceKey, point, values?.presentValue, values?.statusFlags));
        }
        continue;
      }
      failure = result;
      samples.push(...bad(device.deviceKey, chunk));
      if (silence(result)) {
        silent = true;
        samples.push(...bad(device.deviceKey, pending));
        pending = [];
      }
    }

    if (failure === undefined) {
      logRecovery(device);
    } else {
      logFailure(device, reasonOf(failure));
    }

    // Subscriptions: after the reads, and only for a device that answered them (decision 4)
    // without falling silent. The first silent SubscribeCOV ends them: the rest stay due.
    const lifetime = bacnetCovLifetimeSeconds(intervalMs, config.covLifetimeSeconds);
    if (readsAnswered && !silent && lifetime !== null && cov !== undefined) {
      for (const entry of cov.due(device.deviceKey, intervalMs)) {
        const sentAt = now();
        const result = await l.subscribeCov(refOf(entry.point), entry.processId, lifetime);
        if (result.kind === "closed") return "closed";
        const outcome = covOutcomeOf(result);
        cov.record(entry.processId, outcome, sentAt, lifetime, config.covLifetimeSeconds);
        const key = outcome === "no-space" ? device.deviceKey : `${device.deviceKey}\u0000${entry.point.sourceKey}`;
        if ((outcome === "no-space" || outcome === "refused") && !covLogged.has(key)) {
          covLogged.add(key);
          context?.logger.warn("bacnet cov refused", {
            deviceKey: device.deviceKey,
            sourceKey: entry.point.sourceKey,
            reason: outcome === "no-space" ? "no-space" : reasonOf(result as BacnetFailure),
          });
        }
        if (silence(result)) break;
      }
    }
    return { samples, answered: heard };
  }

  function onNotification(notification: BacnetNotification): void {
    // Nothing before `subscribe()` or after `disconnect()` (§5 rule 8).
    if (sink === undefined || cov === undefined || link === undefined) return;
    const match = cov.match(notification);
    if (match.kind === "refused") {
      const count = (dropped.get(match.reason) ?? 0) + 1;
      dropped.set(match.reason, count);
      if (count === 1) {
        context?.logger.warn("bacnet notification dropped", { reason: match.reason });
      }
      return;
    }
    const { deviceKey, point } = match.entry;
    sink([bacnetSampleOf(deviceKey, point, notification.presentValue, notification.statusFlags)]);
  }

  return {
    mode: "hybrid",
    defaultPollIntervalMs: BACNET_DEFAULT_POLL_INTERVAL_MS,

    async connect(ctx) {
      context = ctx;
      health = { state: "disconnected" };
      socketFailed = false;
      lastPollStart = undefined;
      devices = ctx.bindings.map((binding) => ({
        deviceKey: binding.deviceKey,
        deviceInstance: binding.device.deviceInstance,
        points: bacnetReadSet(binding.device.points, binding.sourceKeys),
        identity: "unchecked",
        identityWarned: false,
        failing: null,
      }));
      const opened = await transport.open({
        host: ctx.config.host,
        port: ctx.config.port,
        timeoutMs: ctx.config.timeoutMs,
        retries: ctx.config.retries,
      });
      if (ctx.signal.aborted) {
        opened.close();
        throw new BacnetLinkLostError();
      }
      cov = new BacnetCovTable(
        ctx.bindings.map((binding, i) => ({
          deviceKey: binding.deviceKey,
          deviceInstance: binding.device.deviceInstance,
          covMaxSubscriptions: binding.device.covMaxSubscriptions,
          points: devices[i]?.points ?? [],
        })),
        opened.address,
        now,
      );
      opened.onSocketError(() => {
        socketFailed = true;
        health = { state: "disconnected", detail: "local socket lost" };
      });
      opened.onCovNotification(onNotification);
      link = opened;
      health = { state: "connected" };
    },

    async subscribe(emit) {
      sink = emit;
    },

    async poll() {
      // Read once: `disconnect()` during an await clears the field.
      const l = link;
      const config = context?.config;
      if (l === undefined || config === undefined || socketFailed) {
        return lost();
      }
      const started = now();
      const intervalMs = lastPollStart === undefined ? BACNET_DEFAULT_POLL_INTERVAL_MS : Math.max(1, started - lastPollStart);
      lastPollStart = started;

      const samples: SourceSample[] = [];
      let answering = 0;
      for (const device of devices) {
        const outcome = await pollDevice(l, device, intervalMs, config);
        if (outcome === "closed" || socketFailed) {
          return lost();
        }
        samples.push(...outcome.samples);
        if (outcome.answered) answering += 1;
      }
      if (answering === 0) {
        health = { state: "disconnected", detail: "no BACnet device answered" };
        throw new BacnetNoAnswerError();
      }
      health =
        answering === devices.length
          ? { state: "connected" }
          : { state: "degraded", detail: `${devices.length - answering} of ${devices.length} BACnet devices did not answer` };
      return samples;
    },

    async disconnect() {
      const l = link;
      const config = context?.config;
      sink = undefined;
      link = undefined;
      health = { state: "disconnected" };
      if (l === undefined) return;
      try {
        const live = cov?.live() ?? [];
        if (live.length > 0) {
          // Best effort, in parallel, without the context signal (the host aborts it before
          // calling here), bounded inside the host's 5,000 ms disconnect bound (decision 4).
          const bound = Math.min(config?.timeoutMs ?? BACNET_CANCEL_BOUND_MS, BACNET_CANCEL_BOUND_MS);
          let deadline: ReturnType<typeof setTimeout> | undefined;
          await Promise.race([
            Promise.allSettled(live.map((entry) => l.cancelCov(refOf(entry.point), entry.processId))),
            // The one timer this adapter owns: one-shot, cleared below.
            new Promise<void>((resolve) => {
              deadline = setTimeout(resolve, bound);
            }),
          ]);
          clearTimeout(deadline);
        }
        if (dropped.size > 0) {
          context?.logger.info("bacnet notifications dropped", Object.fromEntries(dropped));
        }
      } finally {
        l.close();
      }
    },

    health: () => health,
  };
}

/** `bacnet://host:port`. The host is canonical (`bacnetHostSchema`), so one controller is one key. */
export function bacnetEndpointKey(config: BacnetConfig): string {
  return `bacnet://${config.host}:${config.port}`;
}

export const bacnetAdapterFactory: IngestAdapterFactory<BacnetConfig, BacnetDevice> = {
  protocol: "bacnet",
  mode: "hybrid",
  configSchema: bacnetConfigSchema,
  deviceSchema: bacnetDeviceSchema,
  endpointKey: (config) => bacnetEndpointKey(config),
  supportsDiscovery: false,
  create: () => createBacnetAdapter(),
};

export default bacnetAdapterFactory;
