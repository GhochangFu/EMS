import { expect } from "vitest";

import {
  MQTT_DISCOVERY_MAX_KEYS_PER_DEVICE,
  MQTT_DISCOVERY_MAX_TOTAL_KEYS,
  MQTT_DISCOVERY_RTU_CODE_MAX,
  MQTT_DISCOVERY_SOURCE_KEY_MAX,
  MQTT_DISCOVERY_TOPIC_MAX,
  discoveryDtoOf,
  discoveryEmptySentence,
  discoveryIsActive,
  onboardingDiscoveryDeviceSchema,
  onboardingDiscoveryResultDtoSchema,
  onboardingDiscoveryStoredSchema,
  startOnboardingDiscoveryBodySchema,
} from "./onboarding-discovery";
import { MQTT_PAYLOAD_FORMAT_FRAMES_READINGS_CAP } from "../ingest-adapters/mqtt-payload-format";
import {
  MAX_RTU_TOPIC_CHARS,
  ONBOARDING_DRAFT_STRING_MAX,
  onboardingDraftAssetPointSchema,
  onboardingSessionDtoSchema,
} from "./onboarding";

/**
 * `F3.24b` / ADR 0103 — the discovery contracts. Vitest entry point: the
 * sibling `.test.ts` (ADR 0014).
 */

const BODY = {
  rtuCode: "R1",
  topicPrefix: "Airsprint-1051/Data",
  expected: { host: "broker.example.com", port: 8883 },
};

const DEVICE = {
  topic: "Airsprint-1051/Data/1051",
  devId: "1051",
  messageCount: 3,
  keys: [{ sourceKey: "flow", sampleValue: 12.5 }],
};

const DTO = {
  discoveryId: "11111111-1111-4111-8111-111111111111",
  rtuCode: "R1",
  topicFilter: "Airsprint-1051/Data/#",
  windowSeconds: 60,
  status: "done",
  startedAt: "2026-10-18T00:00:00.000Z",
  finishedAt: "2026-10-18T00:01:00.000Z",
  truncated: false,
  devices: [DEVICE],
  messages: 3,
  skipped: 0,
};

const STORED = { ...DTO, queuedAt: "2026-10-18T00:00:00.000Z" };

const SESSION = {
  id: "s",
  organizationId: "o",
  organizationCode: "ORG",
  organizationName: "Org",
  status: "draft",
  currentPhase: "rtu",
  draft: {},
  messages: [],
  createdAt: "x",
  updatedAt: "x",
  committedAt: null,
  result: null,
  checkpoints: [],
  draftHash: null,
  discovery: null,
  lock: null,
};

export function theBodyAcceptsAPrefixAndNoWindow(): void {
  expect(startOnboardingDiscoveryBodySchema.safeParse(BODY).success).toBe(true);
}
export function theBodyRefusesAPlusWildcard(): void {
  expect(startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, topicPrefix: "a/+/b" }).success).toBe(false);
}
export function theBodyRefusesAHashWildcard(): void {
  expect(startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, topicPrefix: "a/#" }).success).toBe(false);
}
export function theBodyRefusesASysPrefix(): void {
  expect(startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, topicPrefix: "$SYS/broker" }).success).toBe(false);
}
export function theBodyRefusesAnEmptyPrefix(): void {
  expect(startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, topicPrefix: "" }).success).toBe(false);
}
export function theBodyRefusesA256CharPrefix(): void {
  expect(startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, topicPrefix: "a".repeat(256) }).success).toBe(false);
}
export function theBodyRefusesWindow4(): void {
  expect(startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, windowSeconds: 4 }).success).toBe(false);
}
/** F4.339 (ADR 0117 decision 5): the maximum is 300 s. */
export function theBodyRefusesWindow301(): void {
  expect(startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, windowSeconds: 301 }).success).toBe(false);
}
export function theBodyAcceptsWindow300(): void {
  expect(startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, windowSeconds: 300 }).success).toBe(true);
}
export function theBodyRefusesAnUnknownKey(): void {
  expect(startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, host: "x" }).success).toBe(false);
}
/** Security review H3: the card and the button bind the connection target they showed. */
export function theBodyRequiresTheExpectedTarget(): void {
  const { expected: _omitted, ...without } = BODY;
  expect(startOnboardingDiscoveryBodySchema.safeParse(without).success).toBe(false);
}
export function theBodyRefusesAnExpectedPortOutOfRange(): void {
  expect(startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, expected: { host: "h", port: 70_000 } }).success).toBe(false);
}
export function theBodyRefusesAnUnknownExpectedKey(): void {
  expect(
    startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, expected: { ...BODY.expected, user: "u" } }).success,
  ).toBe(false);
}
/** `F4.326` / ADR 0114 R6: `expected.tls` is an optional boolean inside the hashed body. */
export function theBodyCarriesAnOptionalExpectedTls(): void {
  for (const tls of [true, false]) {
    const r = startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, expected: { ...BODY.expected, tls } });
    expect(r.success && r.data.expected.tls, String(tls)).toBe(tls);
  }
  expect(startOnboardingDiscoveryBodySchema.safeParse(BODY).success).toBe(true);
  expect(
    startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, expected: { ...BODY.expected, tls: "false" } }).success,
  ).toBe(false);
}
/** `F4.326` / ADR 0114 decision 4: the refusal class a stored discovery carries. */
export function theResultAcceptsPlaintextNotAllowed(): void {
  expect(
    onboardingDiscoveryResultDtoSchema.safeParse({ ...DTO, status: "failed", error: "plaintext not allowed" }).success,
  ).toBe(true);
}
export function theBodyIssueNeverEchoesTheValue(): void {
  const r = startOnboardingDiscoveryBodySchema.safeParse({ ...BODY, topicPrefix: "secret/+" });
  expect(r.success).toBe(false);
  expect(JSON.stringify(r.success ? "" : r.error.issues)).not.toContain("secret");
}

export function theSessionDtoRefusesAMissingDiscovery(): void {
  const { discovery: _omitted, ...without } = SESSION;
  expect(onboardingSessionDtoSchema.safeParse(without).success).toBe(false);
}
export function theSessionDtoAcceptsANullDiscovery(): void {
  expect(onboardingSessionDtoSchema.safeParse(SESSION).success).toBe(true);
}
export function theSessionDtoAcceptsADiscoveryResult(): void {
  expect(onboardingSessionDtoSchema.safeParse({ ...SESSION, discovery: DTO }).success).toBe(true);
}

export function theResultRefusesA65CharSample(): void {
  const device = { ...DEVICE, keys: [{ sourceKey: "k", sampleValue: "x".repeat(65) }] };
  expect(onboardingDiscoveryResultDtoSchema.safeParse({ ...DTO, devices: [device] }).success).toBe(false);
}
export function theResultRefusesASixthErrorClass(): void {
  expect(onboardingDiscoveryResultDtoSchema.safeParse({ ...DTO, status: "failed", error: "weird" }).success).toBe(false);
}
export function theResultAcceptsAKnownErrorClass(): void {
  expect(
    onboardingDiscoveryResultDtoSchema.safeParse({ ...DTO, status: "failed", error: "blocked host" }).success,
  ).toBe(true);
}
export function theDeviceRefusesA256CharTopic(): void {
  expect(onboardingDiscoveryDeviceSchema.safeParse({ ...DEVICE, topic: "t".repeat(256) }).success).toBe(false);
}
export function theDeviceRefusesA129CharDevId(): void {
  expect(onboardingDiscoveryDeviceSchema.safeParse({ ...DEVICE, devId: "d".repeat(129) }).success).toBe(false);
}
export function theDeviceAccepts255And128(): void {
  const r = onboardingDiscoveryDeviceSchema.safeParse({ ...DEVICE, topic: "t".repeat(255), devId: "d".repeat(128) });
  expect(r.success).toBe(true);
}
/** `F4.425`: one device holds every reading of a `frames` format, and no more. */
export function aDeviceHolds1024Keys(): void {
  const withKeys = (count: number) => ({
    ...DEVICE,
    keys: Array.from({ length: count }, (_, i) => ({ sourceKey: `k${i}`, sampleValue: i })),
  });
  expect(onboardingDiscoveryDeviceSchema.safeParse(withKeys(1_024)).success).toBe(true);
  expect(onboardingDiscoveryDeviceSchema.safeParse(withKeys(1_025)).success).toBe(false);
  expect(MQTT_DISCOVERY_MAX_KEYS_PER_DEVICE).toBe(MQTT_PAYLOAD_FORMAT_FRAMES_READINGS_CAP);
}
export function theTotalKeysCapIs5000(): void {
  expect(MQTT_DISCOVERY_MAX_TOTAL_KEYS).toBe(5_000);
}

export function theStoredSchemaParsesQueuedAtAndCounters(): void {
  expect(onboardingDiscoveryStoredSchema.safeParse(STORED).success).toBe(true);
}
export function theStoredSchemaRequiresQueuedAt(): void {
  const { queuedAt: _q, ...without } = STORED;
  expect(onboardingDiscoveryStoredSchema.safeParse(without).success).toBe(false);
}
export function theDtoRefusesTheStoredOnlyKeys(): void {
  expect(onboardingDiscoveryResultDtoSchema.safeParse(STORED).success).toBe(false);
}
export function theMapperDropsTheStoredOnlyKeys(): void {
  const stored = onboardingDiscoveryStoredSchema.parse(STORED);
  expect(onboardingDiscoveryResultDtoSchema.safeParse(discoveryDtoOf(stored)).success).toBe(true);
  expect(Object.keys(discoveryDtoOf(stored))).not.toContain("queuedAt");
  // F4.335: the counters reach the client.
  expect(discoveryDtoOf(stored)).toMatchObject({ messages: 3, skipped: 0 });
}

/**
 * `F4.334` (plan R11) — a result stored before ADR 0116 (no device
 * `payloadFormat`, no `skippedReasons`) still parses: the shape the BCPL
 * LALMATI draft holds today.
 */
export function aResultStoredBeforeAdr0116StillParses(): void {
  const before = {
    discoveryId: "22222222-2222-4222-8222-222222222222",
    rtuCode: "12310",
    topicFilter: "BCPL_LAK_PLANT_03_LAKWA/#",
    windowSeconds: 60,
    status: "done",
    startedAt: "2026-11-08T05:00:00.000Z",
    finishedAt: "2026-11-08T05:01:00.000Z",
    truncated: false,
    devices: [],
    queuedAt: "2026-11-08T05:00:00.000Z",
    messages: 0,
    skipped: 6,
  };
  expect(onboardingDiscoveryStoredSchema.safeParse(before).success).toBe(true);
  const withFormat = {
    ...before,
    devices: [{ ...DEVICE, payloadFormat: "thinkiot-register-array" }],
    skippedReasons: { "no-format": 2 },
  };
  expect(onboardingDiscoveryStoredSchema.safeParse(withFormat).success).toBe(true);
  expect(onboardingDiscoveryStoredSchema.safeParse({ ...before, skippedReasons: { "made-up": 1 } }).success).toBe(false);
}

/** `F4.335` (plan R11) — the three sentences a discovery with no device says. */
export function theEmptySentenceSaysWhatArrived(): void {
  // F4.339 (ADR 0117 decision 6): nothing arrived → the sentence names the chosen filter and window.
  const W = { topicFilter: "BCPL/LAL/#", windowSeconds: 120 };
  expect(discoveryEmptySentence({ ...W, messages: 0, skipped: 0 })).toBe(
    "No message arrived on topic 'BCPL/LAL/#' in 120 s — check the topic name and the window.",
  );
  // Decoded messages but no device (cannot happen today) keep the old sentence.
  expect(discoveryEmptySentence({ ...W, messages: 3, skipped: 0 })).toBe("No device published in the window.");
  expect(discoveryEmptySentence({ ...W, messages: 0, skipped: 6, skippedReasons: { "no-format": 6 } })).toBe(
    "6 messages arrived but none matched a known payload format.",
  );
  expect(discoveryEmptySentence({ ...W, messages: 0, skipped: 6, skippedReasons: { "no-format": 4, oversize: 2 } })).toBe(
    "6 messages arrived and were not decoded.",
  );
  // A result stored before ADR 0116 has no reasons: the general sentence.
  expect(discoveryEmptySentence({ ...W, messages: 0, skipped: 6 })).toBe("6 messages arrived and were not decoded.");
  expect(discoveryEmptySentence({ ...W, messages: 0, skipped: 1, skippedReasons: { "no-format": 1 } })).toBe(
    "1 message arrived but none matched a known payload format.",
  );
}

export function anAssetPointAcceptsSourceDiscovery(): void {
  const row = { assetIndex: 0, pointKey: "p", sourceDataKey: "k" };
  expect(onboardingDraftAssetPointSchema.safeParse({ ...row, source: "discovery" }).success).toBe(true);
}
export function anAssetPointRefusesSourceManual(): void {
  const row = { assetIndex: 0, pointKey: "p", sourceDataKey: "k" };
  expect(onboardingDraftAssetPointSchema.safeParse({ ...row, source: "manual" }).success).toBe(false);
}

// --- discoveryIsActive: the busy rule the route and the web share (F3.24b review) ---

const ACTIVE_NOW = Date.parse("2026-10-18T12:00:00.000Z");
const ACTIVE_BASE = { windowSeconds: 60, startedAt: null } as const;

export function aRecentQueuedDiscoveryIsActive(): void {
  expect(discoveryIsActive({ ...ACTIVE_BASE, status: "queued", queuedAt: "2026-10-18T11:45:00.000Z" }, ACTIVE_NOW)).toBe(true);
}
export function aQueuedDiscoveryPast30MinutesIsNotActive(): void {
  expect(discoveryIsActive({ ...ACTIVE_BASE, status: "queued", queuedAt: "2026-10-18T11:29:59.000Z" }, ACTIVE_NOW)).toBe(false);
}
export function aQueuedDiscoveryWithNoQueuedAtIsActive(): void {
  expect(discoveryIsActive({ ...ACTIVE_BASE, status: "queued" }, ACTIVE_NOW)).toBe(true);
}
export function aQueuedDiscoveryWithAnUnparsableQueuedAtIsActive(): void {
  expect(discoveryIsActive({ ...ACTIVE_BASE, status: "queued", queuedAt: "not a date" }, ACTIVE_NOW)).toBe(true);
}
export function aRunningDiscoveryInsideWindowPlusGraceIsActive(): void {
  // 60 s window + 60 s grace: started 119 s ago.
  expect(discoveryIsActive({ status: "running", windowSeconds: 60, startedAt: "2026-10-18T11:58:01.000Z" }, ACTIVE_NOW)).toBe(true);
}
export function aRunningDiscoveryPastWindowPlusGraceIsNotActive(): void {
  expect(discoveryIsActive({ status: "running", windowSeconds: 60, startedAt: "2026-10-18T11:57:59.000Z" }, ACTIVE_NOW)).toBe(false);
}
/** F4.339 (plan R5): a 300 s discovery is active at started + 359 s and not at + 361 s. */
export function aRunning300sDiscoveryStaysActivePastItsDeadline(): void {
  const started = "2026-10-18T11:54:01.000Z"; // ACTIVE_NOW − 359 s
  expect(discoveryIsActive({ status: "running", windowSeconds: 300, startedAt: started }, ACTIVE_NOW)).toBe(true);
  expect(discoveryIsActive({ status: "running", windowSeconds: 300, startedAt: "2026-10-18T11:53:59.000Z" }, ACTIVE_NOW)).toBe(false);
}
export function aRunningDiscoveryWithNoStartIsActive(): void {
  expect(discoveryIsActive({ status: "running", windowSeconds: 60, startedAt: null }, ACTIVE_NOW)).toBe(true);
}
export function aDoneDiscoveryIsNotActive(): void {
  expect(discoveryIsActive({ ...ACTIVE_BASE, status: "done" }, ACTIVE_NOW)).toBe(false);
}
export function aFailedDiscoveryIsNotActive(): void {
  expect(discoveryIsActive({ ...ACTIVE_BASE, status: "failed" }, ACTIVE_NOW)).toBe(false);
}
export function noDiscoveryIsNotActive(): void {
  expect(discoveryIsActive(null, ACTIVE_NOW)).toBe(false);
}

/** The three bounds restated here (to avoid an import cycle) equal the onboarding constants. */
export function theMirroredBoundsEqualTheOnboardingConstants(): void {
  expect(MQTT_DISCOVERY_TOPIC_MAX).toBe(MAX_RTU_TOPIC_CHARS);
  expect(MQTT_DISCOVERY_SOURCE_KEY_MAX).toBe(ONBOARDING_DRAFT_STRING_MAX["assetPoints.sourceDataKey"]);
  expect(MQTT_DISCOVERY_RTU_CODE_MAX).toBe(ONBOARDING_DRAFT_STRING_MAX["rtus.code"]);
}
