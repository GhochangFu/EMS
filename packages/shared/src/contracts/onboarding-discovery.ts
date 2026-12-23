/**
 * `F3.24b` / ADR 0103 — live MQTT discovery for the onboarding agent: the
 * route body, the result the session DTO carries, and the shape the worker
 * stores in `draft._discovery`.
 *
 * **Flat `z.object(...).strict()` throughout** — no `z.intersection`, no
 * `.readonly()`, as `copilot.ts` does. `.strict()` is what keeps a stray key
 * (a credential, a stored-only counter) out of the DTO at the client edge.
 *
 * **No import from `./onboarding`.** `onboarding.ts` imports this file for
 * `onboardingSessionDtoSchema.discovery`, so importing back would be a cycle
 * that reads a constant before it exists. The three bounds below are therefore
 * restated, and `onboarding-discovery.spec.ts` asserts each equals the
 * `onboarding.ts` constant it mirrors.
 *
 * **Two shapes, one mapping (accuracy review #4).** The worker stores
 * `onboardingDiscoveryStoredSchema` (the DTO plus `queuedAt` and the collector's
 * counters). `discoveryDtoOf` maps it to the DTO. A strict DTO that was also the
 * stored shape would fail `safeParse` on `queuedAt` and every stored discovery
 * would read as `null`.
 */
import { z } from "zod";

import { mqttTopicHasWildcard } from "../mqtt-topic";

export const MQTT_DISCOVERY_DEFAULT_WINDOW_SECONDS = 60;
/**
 * `F4.339` (ADR 0117 decision 5, plan R5): 300, from 120 — BCPL meters publish
 * about every 160 s, so a 120 s window could miss every device. No other
 * constant moves: the job's hard deadline is 10 + 300 + 5 = 315 s, the running
 * grace stays window + 60 s, and BullMQ renews the job lock (no `lockDuration`
 * set). The 30 min queued bound now covers about six 300 s jobs ahead in the
 * one-worker queue; a job read as stale past it is superseded, not lost.
 */
export const MQTT_DISCOVERY_MAX_WINDOW_SECONDS = 300;
export const MQTT_DISCOVERY_MIN_WINDOW_SECONDS = 5;
export const MQTT_DISCOVERY_MAX_MESSAGES = 5_000;
export const MQTT_DISCOVERY_MAX_PAYLOAD_BYTES = 256 * 1024;
export const MQTT_DISCOVERY_MAX_DEVICES = 200;
/** The readings one `frames` payload format may hold: a whole plant on one topic (ADR 0116 Amendment 1). */
export const MQTT_DISCOVERY_MAX_KEYS_PER_DEVICE = 1_024;
/** Decisions Q2: a total-keys cap per job, so the stored result stays well under 1 MB. */
export const MQTT_DISCOVERY_MAX_TOTAL_KEYS = 5_000;
export const MQTT_DISCOVERY_SAMPLE_STRING_MAX = 64;
/** The width of `bms.rtus.mqtt_topic` — mirrors `MAX_RTU_TOPIC_CHARS`. */
export const MQTT_DISCOVERY_TOPIC_MAX = 255;
/** A device id is bounded on the wire (security review H2). */
export const MQTT_DISCOVERY_DEV_ID_MAX = 128;
/** Mirrors `ONBOARDING_DRAFT_STRING_MAX["assetPoints.sourceDataKey"]`. */
export const MQTT_DISCOVERY_SOURCE_KEY_MAX = 128;
/** Mirrors `ONBOARDING_DRAFT_STRING_MAX["rtus.code"]`. */
export const MQTT_DISCOVERY_RTU_CODE_MAX = 64;
/** A DNS name is at most 253 characters; an `expected.host` past 255 cannot match a draft host. */
export const MQTT_DISCOVERY_HOST_MAX = 255;

/** The one sentence the card and the Discover button both show (drafter choice 6). */
export const MQTT_DISCOVERY_SHARED_USER_WARNING =
  "If this broker allows one connection per user, use a separate username for discovery.";

/**
 * `F4.326` / ADR 0114 decision 6 — the disclosure a plain-MQTT RTU's discovery
 * card and commit wizard show instead of "TLS: on.".
 */
export const MQTT_PLAIN_TLS_OFF_SENTENCE = "TLS: off — credentials and data cross the network unencrypted.";

/** Fixed messages: a refused prefix is never echoed back (AGENTS.md §9.6). */
export const startOnboardingDiscoveryBodySchema = z
  .object({
    rtuCode: z.string().trim().min(2).max(MQTT_DISCOVERY_RTU_CODE_MAX),
    topicPrefix: z
      .string()
      .min(1)
      .max(MQTT_DISCOVERY_TOPIC_MAX)
      .refine((p) => !mqttTopicHasWildcard(p), { message: "topicPrefix must not hold a wildcard" })
      .refine((p) => !p.startsWith("$"), { message: "topicPrefix must not start with $" }),
    windowSeconds: z
      .number()
      .int()
      .min(MQTT_DISCOVERY_MIN_WINDOW_SECONDS)
      .max(MQTT_DISCOVERY_MAX_WINDOW_SECONDS)
      .optional(),
    /**
     * Security review H3 (ADR 0103 Amendment 1): the broker the card or the
     * Discover button showed. Inside the hashed body, so a draft whose RTU
     * host or port changed after the card was made answers 409 rather than
     * sending the stored credentials to a target the user never approved.
     */
    expected: z
      .object({
        host: z.string().min(1).max(MQTT_DISCOVERY_HOST_MAX),
        port: z.number().int().min(1).max(65_535),
        /**
         * `F4.326` / ADR 0114 R6: whether the card showed TLS on. Absent reads
         * as `true`; the route answers 409 when it differs from the draft RTU's
         * (`tls !== false`), so a plain connection needs an explicit
         * `tls: false` in the hashed body the user confirmed.
         */
        tls: z.boolean().optional(),
      })
      .strict(),
  })
  .strict();

export const onboardingDiscoveryStatusSchema = z.enum(["queued", "running", "done", "failed"]);

export const onboardingDiscoveryErrorClassSchema = z.enum([
  "auth refused",
  "host unreachable",
  "TLS failed",
  "timeout",
  "blocked host",
  /** `F4.326` / ADR 0114 decision 4: `tls: false` on a host not on `MQTT_PLAINTEXT_HOSTS`. */
  "plaintext not allowed",
]);

export const onboardingDiscoveryKeySchema = z
  .object({
    sourceKey: z.string().max(MQTT_DISCOVERY_SOURCE_KEY_MAX),
    sampleValue: z.union([
      z.number(),
      z.boolean(),
      z.string().max(MQTT_DISCOVERY_SAMPLE_STRING_MAX),
    ]),
  })
  .strict();

export const onboardingDiscoveryDeviceSchema = z
  .object({
    topic: z.string().max(MQTT_DISCOVERY_TOPIC_MAX),
    devId: z.string().max(MQTT_DISCOVERY_DEV_ID_MAX),
    messageCount: z.number().int(),
    keys: z.array(onboardingDiscoveryKeySchema).max(MQTT_DISCOVERY_MAX_KEYS_PER_DEVICE),
    /**
     * `F4.334` / ADR 0116 decision 8: the catalog code of the payload format that
     * first decoded this device. Optional, so a result stored before ADR 0116
     * still parses (a new required field would blank every stored result).
     */
    payloadFormat: z.string().max(64).optional(),
  })
  .strict();

/**
 * `F4.334` / ADR 0116 decision 8 (plan R11): why the collector dropped a
 * message. `no-format` — no catalog format decoded it.
 */
export const onboardingDiscoverySkipReasonSchema = z.enum([
  "oversize",
  "unusable-topic",
  "no-format",
  "unusable-device-key",
]);

/** Per-reason skip counts; a reason with no skip is absent. */
export const onboardingDiscoverySkippedReasonsSchema = z.record(
  onboardingDiscoverySkipReasonSchema,
  z.number().int().nonnegative(),
);

export const onboardingDiscoveryResultDtoSchema = z
  .object({
    discoveryId: z.string().uuid(),
    rtuCode: z.string().max(MQTT_DISCOVERY_RTU_CODE_MAX),
    // `<prefix>/#`: the prefix bound plus the two-character suffix.
    topicFilter: z.string().max(MQTT_DISCOVERY_TOPIC_MAX + 2),
    windowSeconds: z.number().int(),
    status: onboardingDiscoveryStatusSchema,
    startedAt: z.string().nullable(),
    finishedAt: z.string().nullable(),
    truncated: z.boolean(),
    error: onboardingDiscoveryErrorClassSchema.optional(),
    devices: z.array(onboardingDiscoveryDeviceSchema).max(MQTT_DISCOVERY_MAX_DEVICES),
    /** `F4.335` (plan R11): messages decoded and grouped. */
    messages: z.number().int(),
    /** `F4.335`: messages that arrived and were dropped, and why. */
    skipped: z.number().int(),
    skippedReasons: onboardingDiscoverySkippedReasonsSchema.optional(),
  })
  .strict();

/**
 * What the worker and the route write into `draft._discovery`: the DTO plus
 * `queuedAt` (the busy check's clock) and the collector's counters.
 */
export const onboardingDiscoveryStoredSchema = z
  .object({
    discoveryId: z.string().uuid(),
    rtuCode: z.string().max(MQTT_DISCOVERY_RTU_CODE_MAX),
    topicFilter: z.string().max(MQTT_DISCOVERY_TOPIC_MAX + 2),
    windowSeconds: z.number().int(),
    status: onboardingDiscoveryStatusSchema,
    startedAt: z.string().nullable(),
    finishedAt: z.string().nullable(),
    truncated: z.boolean(),
    error: onboardingDiscoveryErrorClassSchema.optional(),
    devices: z.array(onboardingDiscoveryDeviceSchema).max(MQTT_DISCOVERY_MAX_DEVICES),
    queuedAt: z.string(),
    /** Messages the collector accepted and parsed. */
    messages: z.number().int(),
    /** Messages it counted and dropped (oversize, bad JSON, no devId, over a cap). */
    skipped: z.number().int(),
    /** `F4.334`: `skipped` per reason. Optional: results stored before ADR 0116 have none. */
    skippedReasons: onboardingDiscoverySkippedReasonsSchema.optional(),
  })
  .strict();

export const startOnboardingDiscoveryResponseDtoSchema = z
  .object({ discoveryId: z.string().uuid() })
  .strict();

/**
 * How long a `running` discovery stays active past its window. The job's own
 * hard deadline (connect timeout + window + a few seconds) and the second
 * transaction fit well inside it. A worker that died mid-window, or a final
 * write that failed, must not hold the session for ever (decisions #7).
 *
 * `F4.339` (plan R5): at the 300 s maximum a running discovery stays active
 * until `startedAt + 360 s` — past the job's own 315 s hard deadline
 * (`DISCOVERY_DEADLINE_MARGIN_MS`), so a live job is never read as stale.
 */
export const MQTT_DISCOVERY_RUNNING_GRACE_MS = 60_000;

/**
 * How long a `queued` discovery stays active (`F3.24b` review). The worker
 * runs one job at a time across every tenant and each job ends within about
 * `windowSeconds + 25 s`, so a real queue drains far sooner. A job lost before
 * it wrote `running` (a phase-A COMMIT that failed, a job evicted from Redis)
 * would otherwise hold the organization's one discovery for ever. A late job
 * that still runs after a newer discovery replaced it is superseded and skips.
 */
export const MQTT_DISCOVERY_QUEUED_STALE_MS = 30 * 60_000;

/** The fields {@link discoveryIsActive} reads; the DTO (no `queuedAt`) and the stored shape both fit. */
export type DiscoveryActivityFields = {
  readonly status: z.infer<typeof onboardingDiscoveryStatusSchema>;
  readonly startedAt: string | null;
  readonly windowSeconds: number;
  readonly queuedAt?: string;
};

/**
 * Whether a discovery still holds its session: the one rule the route's
 * `busy` check and the web's Discover button and poll share.
 *
 * - `queued` is active until `queuedAt + 30 min`; with no `queuedAt` (the
 *   client DTO) or one that does not parse, it stays active.
 * - `running` is active until `startedAt + windowSeconds + 60 s`; with no
 *   `startedAt`, or one that does not parse, it stays active (fails closed).
 * - `done` and `failed` are not active.
 */
export function discoveryIsActive(d: DiscoveryActivityFields | null | undefined, nowMs: number): boolean {
  if (d === null || d === undefined) {
    return false;
  }
  if (d.status === "queued") {
    const queued = d.queuedAt === undefined ? Number.NaN : Date.parse(d.queuedAt);
    return !Number.isFinite(queued) || nowMs <= queued + MQTT_DISCOVERY_QUEUED_STALE_MS;
  }
  if (d.status !== "running") {
    return false;
  }
  const started = d.startedAt === null ? Number.NaN : Date.parse(d.startedAt);
  if (!Number.isFinite(started)) {
    return true;
  }
  return nowMs <= started + d.windowSeconds * 1000 + MQTT_DISCOVERY_RUNNING_GRACE_MS;
}

/**
 * The stored `_discovery` as the DTO the client sees: `queuedAt` stays
 * server-side. Since `F4.335` the counters reach the client, so the drawer can
 * say that messages arrived and were not decoded.
 */
export function discoveryDtoOf(
  stored: z.infer<typeof onboardingDiscoveryStoredSchema>,
): z.infer<typeof onboardingDiscoveryResultDtoSchema> {
  const { queuedAt: _queuedAt, ...dto } = stored;
  return dto;
}

/** The fields {@link discoveryEmptySentence} reads. */
export type DiscoveryEmptyFields = {
  /** `F4.339`: the filter the user chose, `<prefix>/#` — the operator's own input, not wire data. */
  readonly topicFilter: string;
  readonly windowSeconds: number;
  readonly messages: number;
  readonly skipped: number;
  readonly skippedReasons?: Partial<Record<z.infer<typeof onboardingDiscoverySkipReasonSchema>, number>>;
};

/**
 * `F4.335` / ADR 0116 decision 8 (plan R11) — what a discovery with no device
 * says, for the drawer and the copilot alike. Fixed text: it echoes no
 * payload, device topic or key, only counts.
 *
 * `F4.339` (ADR 0117 decision 6): when **no message** arrived (none decoded,
 * none skipped), the sentence
 * names the filter and the window the user chose — both their own input — so
 * a wrong topic or a too-short window is visible (BCPL meters publish about
 * every 160 s). The two F4.335 sentences stay for messages that arrived.
 */
export function discoveryEmptySentence(result: DiscoveryEmptyFields): string {
  // `messages` counts decoded messages and `skipped` the dropped ones, so both 0 is "nothing arrived".
  if (result.messages === 0 && result.skipped <= 0) {
    return `No message arrived on topic '${result.topicFilter}' in ${result.windowSeconds} s — check the topic name and the window.`;
  }
  if (result.skipped <= 0) {
    return "No device published in the window.";
  }
  const reasons = result.skippedReasons ?? {};
  const noFormat = reasons["no-format"] ?? 0;
  const noun = result.skipped === 1 ? "message" : "messages";
  return noFormat === result.skipped
    ? `${result.skipped} ${noun} arrived but none matched a known payload format.`
    : `${result.skipped} ${noun} arrived and were not decoded.`;
}
