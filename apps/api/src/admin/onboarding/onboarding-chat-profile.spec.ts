import type { OnboardingDraft, OnboardingPhase } from "@bms/shared";

import {
  INGEST_ON_NEEDS_PROFILE,
  INGEST_ON_TARGET_AMBIGUOUS,
  PROFILE_TARGET_AMBIGUOUS,
  TARGET_RTU_NOT_FOUND,
  PROFILE_NEEDS_POLL_RTU,
  PROFILE_NOT_FOUND,
  PROFILES_UNAVAILABLE,
} from "./onboarding-chat-profile";
import type { ChatTurnResult } from "./onboarding-chat-rule-based";
import { ruleBasedChatService } from "./onboarding-chat.service.spec";
import type { DeviceProfileLookup } from "./onboarding-device-profiles";

/**
 * `F1.2` plan PR 11 (ADR 0141 Amendment 1 (f), decision 23) — the guided chat names a device
 * profile (`profile: <code>`) on the draft's last Modbus TCP RTU and may switch ingest on at
 * commit for it (`ingest on`). Driven through the real `handleTurn` in its rule-based branch.
 */

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

const PROFILE_ID = "6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b";
const PLACE = { name: "Berhampur", slug: "berhampur", code: "BERHAMPUR", type: "smoc_campus", latitude: 22.3, longitude: 87.3 };
const MODBUS = {
  code: "RTU-1",
  displayName: "RTU-1",
  protocol: "modbus_tcp" as const,
  config: { host: "192.168.1.20", port: 502, pollIntervalMs: 10000, device: { unitId: 1 } },
  credentialsSet: false,
  ingestEnabled: false,
};
const MQTT = {
  code: "RTU-2",
  displayName: "RTU-2",
  protocol: "mqtt" as const,
  config: { host: "broker", port: 8883, tls: true, topic: "a/b" },
  credentialsSet: false,
  ingestEnabled: true,
  rtuCode: "RTU-2",
};

const BACNET_PROFILE_ID = "0b9c8d7e-6f50-4a1b-8c2d-3e4f5a6b7c8d";
const BACNET = {
  code: "AHU-1",
  displayName: "AHU-1",
  protocol: "bacnet" as const,
  config: { host: "192.168.1.30", port: 47808, pollIntervalMs: 60000, device: { deviceInstance: 1234 } },
  credentialsSet: false,
  ingestEnabled: false,
};

/**
 * Holds two profiles — Modbus `pm5110` version 3 and BACnet `ahu-demo` version 1 — each found only
 * for its own protocol, and records each code it was asked for (and, in `protocols`, for which protocol).
 */
function lookup(asked: string[] = [], protocols: string[] = []): DeviceProfileLookup {
  return async (code, protocol) => {
    asked.push(code);
    protocols.push(protocol);
    if (protocol === "modbus_tcp" && code === "pm5110") {
      return { id: PROFILE_ID, code: "pm5110", version: 3 };
    }
    return protocol === "bacnet" && code === "ahu-demo" ? { id: BACNET_PROFILE_ID, code: "ahu-demo", version: 1 } : null;
  };
}

async function turn(
  message: string,
  draft: OnboardingDraft,
  deviceProfiles: DeviceProfileLookup | null = lookup(),
  phase: OnboardingPhase = "point_keys",
): Promise<ChatTurnResult> {
  const saved = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    return await ruleBasedChatService().handleTurn(message, draft, phase, "Ion Exchange", "org-1", {
      sessionId: "s-1",
      history: [],
      pointKeyQuota: { createdByOrganization: 0 },
      deviceProfiles: deviceProfiles ?? undefined,
    });
  } finally {
    if (saved !== undefined) {
      process.env.OPENAI_API_KEY = saved;
    }
  }
}

const config = (result: ChatTurnResult, index: number) =>
  (result.draftPatch.rtus?.[index]?.config ?? {}) as Record<string, unknown>;

/** CP1 — `profile: <code>` writes the newest version's id on the last Modbus RTU and offers `ingest on`. */
export async function assertAProfileTurnNamesTheProfileOnTheModbusRtu(): Promise<void> {
  const asked: string[] = [];
  const result = await turn("profile: pm5110", { location: PLACE, rtus: [MODBUS, MQTT] }, lookup(asked));
  assert(asked.length === 1 && asked[0] === "pm5110", `the typed code was looked up, got ${JSON.stringify(asked)}`);
  assert(config(result, 0).profileId === PROFILE_ID, `profileId on RTU 0, got ${JSON.stringify(result.draftPatch)}`);
  assert(config(result, 0).host === "192.168.1.20", "the rest of the config is kept");
  assert(config(result, 1).profileId === undefined, "the MQTT RTU is untouched");
  assert(
    result.assistantMessage.startsWith(
      "Device profile **pm5110** set on **'RTU-1'** as version 3; a newer version saved later is not picked up. Its registers are copied at commit. Say **ingest on** to start reading it when the draft is committed.",
    ),
    `got ${result.assistantMessage}`,
  );
  assert(result.suggestedReplies?.[0] === "ingest on", `ingest on is offered, got ${JSON.stringify(result.suggestedReplies)}`);
  assert(result.actionLines.length === 1, `one action line, got ${JSON.stringify(result.actionLines)}`);
}

/** CP2 — an unknown code (or another organization's) changes nothing and repeats no value. */
export async function assertAnUnknownCodeIsRefusedWithoutEcho(): Promise<void> {
  const result = await turn("profile: s3ntinel-code", { location: PLACE, rtus: [MODBUS] });
  assert(result.assistantMessage.startsWith(`I did not change the draft. ${PROFILE_NOT_FOUND}`), `got ${result.assistantMessage}`);
  assert(!result.assistantMessage.includes("s3ntinel"), "the typed code is not repeated");
  assert(result.draftPatch.rtus === undefined, `nothing written, got ${JSON.stringify(result.draftPatch)}`);
}

/** CP3 — with no Modbus RTU, or no lookup, the turn refuses; it never reads the code as a location or a protocol. */
export async function assertAProfileTurnNeedsAModbusRtuAndALookup(): Promise<void> {
  const asked: string[] = [];
  const none = await turn("profile: pm5110", { location: PLACE, rtus: [MQTT] }, lookup(asked));
  assert(none.assistantMessage.startsWith(`I did not change the draft. ${PROFILE_NEEDS_POLL_RTU}`), `got ${none.assistantMessage}`);
  assert(asked.length === 0, "nothing is looked up without a Modbus RTU");
  const early = await turn("profile: modbus-meter", {}, lookup(), "location");
  assert(early.draftPatch.location === undefined, `not read as a location name, got ${JSON.stringify(early.draftPatch)}`);
  const blind = await turn("profile: pm5110", { location: PLACE, rtus: [MODBUS] }, null);
  assert(blind.assistantMessage.startsWith(`I did not change the draft. ${PROFILES_UNAVAILABLE}`), `got ${blind.assistantMessage}`);
}

/** CP4 — `ingest on` switches ingest on for the Modbus RTU naming a profile, and refuses without one. */
export async function assertIngestOnNeedsAProfile(): Promise<void> {
  const refused = await turn("ingest on", { location: PLACE, rtus: [MODBUS] });
  assert(refused.assistantMessage.startsWith(`I did not change the draft. ${INGEST_ON_NEEDS_PROFILE}`), `got ${refused.assistantMessage}`);
  assert(refused.draftPatch.rtus === undefined, "nothing written without a profile");
  const bound = { ...MODBUS, config: { ...MODBUS.config, profileId: PROFILE_ID } };
  const result = await turn("Ingest on.", { location: PLACE, rtus: [bound, MQTT] });
  assert(result.draftPatch.rtus?.[0]?.ingestEnabled === true, `ingest on for RTU 0, got ${JSON.stringify(result.draftPatch)}`);
  assert(
    result.assistantMessage.startsWith("Ingest is on for **'RTU-1'**: it is read from the moment the draft is committed."),
    `got ${result.assistantMessage}`,
  );
}

/** CP5 — a profile beside the RTU's own registers is the draft schema's refusal, and nothing is written. */
export async function assertAProfileBesideRegistersIsRefusedBySchema(): Promise<void> {
  const listed = {
    ...MODBUS,
    config: { ...MODBUS.config, device: { unitId: 1, registers: [{ sourceKey: "kw", table: "holding", address: 0, type: "uint16" }] } },
  };
  const result = await turn("profile: pm5110", { location: PLACE, rtus: [listed] });
  assert(result.assistantMessage.startsWith("I did not change the draft. "), `got ${result.assistantMessage}`);
  assert(result.draftPatch.rtus === undefined, `nothing written, got ${JSON.stringify(result.draftPatch)}`);
}

const MODBUS_2 = { ...MODBUS, code: "RTU-3", displayName: "RTU-3", config: { ...MODBUS.config, device: { unitId: 2 } } };

/**
 * CP6 — PR 11 review L1: with two Modbus RTUs, `profile: <code>` refuses (fixed text) rather than
 * guess; `profile: <code> for <RTU code>` picks one (case-insensitive); an unknown RTU code refuses
 * without repeating it.
 */
export async function assertAProfileTurnNeedsOneTarget(): Promise<void> {
  const draft = { location: PLACE, rtus: [MODBUS, MQTT, MODBUS_2] } as OnboardingDraft;
  const ambiguous = await turn("profile: pm5110", draft);
  assert(ambiguous.assistantMessage.startsWith(`I did not change the draft. ${PROFILE_TARGET_AMBIGUOUS}`), `got ${ambiguous.assistantMessage}`);
  assert(ambiguous.draftPatch.rtus === undefined, "nothing written");
  const picked = await turn("profile: pm5110 for rtu-1", draft);
  assert(config(picked, 0).profileId === PROFILE_ID, `RTU-1 named, got ${JSON.stringify(picked.draftPatch)}`);
  assert(config(picked, 2).profileId === undefined, "RTU-3 untouched");
  const other = await turn("profile: pm5110 for RTU-3", draft);
  assert(config(other, 2).profileId === PROFILE_ID && config(other, 0).profileId === undefined, "RTU-3 named");
  const unknown = await turn("profile: pm5110 for s3ntinel-rtu", draft);
  assert(unknown.assistantMessage.startsWith(`I did not change the draft. ${TARGET_RTU_NOT_FOUND}`), `got ${unknown.assistantMessage}`);
  assert(!unknown.assistantMessage.includes("s3ntinel"), "the typed RTU code is not repeated");
  const mqtt = await turn("profile: pm5110 for RTU-2", draft);
  assert(mqtt.assistantMessage.startsWith(`I did not change the draft. ${TARGET_RTU_NOT_FOUND}`), "an MQTT RTU is never a target");
}

/** CP7 — PR 11 review L2: `ingest on` with two Modbus RTUs naming a profile refuses; `ingest on for <RTU>` picks one. */
export async function assertIngestOnNeedsOneTarget(): Promise<void> {
  const bound = (rtu: typeof MODBUS) => ({ ...rtu, config: { ...rtu.config, profileId: PROFILE_ID } });
  const draft = { location: PLACE, rtus: [bound(MODBUS), bound(MODBUS_2)] } as OnboardingDraft;
  const ambiguous = await turn("ingest on", draft);
  assert(ambiguous.assistantMessage.startsWith(`I did not change the draft. ${INGEST_ON_TARGET_AMBIGUOUS}`), `got ${ambiguous.assistantMessage}`);
  const picked = await turn("ingest on for RTU-3.", draft);
  assert(picked.draftPatch.rtus?.[1]?.ingestEnabled === true && picked.draftPatch.rtus?.[0]?.ingestEnabled !== true, `got ${JSON.stringify(picked.draftPatch)}`);
  // One profiled Modbus RTU beside an unprofiled one: no ambiguity; naming the unprofiled one refuses.
  const mixed = { location: PLACE, rtus: [MODBUS, bound(MODBUS_2)] } as OnboardingDraft;
  const single = await turn("ingest on", mixed);
  assert(single.draftPatch.rtus?.[1]?.ingestEnabled === true, `the one profiled RTU, got ${JSON.stringify(single.draftPatch)}`);
  const unprofiled = await turn("ingest on for RTU-1", mixed);
  assert(unprofiled.assistantMessage.startsWith(`I did not change the draft. ${INGEST_ON_NEEDS_PROFILE}`), `got ${unprofiled.assistantMessage}`);
}

/**
 * CP8 — `F1.3` plan T11.2 (ADR 0143 decision 15): `profile: <code>` on a BACnet RTU looks the code
 * up for BACnet, writes the profile's id, and says its points are copied; `ingest on` then applies.
 */
export async function assertAProfileTurnNamesABacnetProfile(): Promise<void> {
  const asked: string[] = [];
  const protocols: string[] = [];
  const result = await turn("profile: ahu-demo", { location: PLACE, rtus: [MQTT, BACNET] }, lookup(asked, protocols));
  assert(JSON.stringify(protocols) === JSON.stringify(["bacnet"]), `looked up for BACnet, got ${JSON.stringify(protocols)}`);
  assert(config(result, 1).profileId === BACNET_PROFILE_ID, `profileId on RTU 1, got ${JSON.stringify(result.draftPatch)}`);
  assert(
    result.assistantMessage.startsWith(
      "Device profile **ahu-demo** set on **'AHU-1'** as version 1; a newer version saved later is not picked up. Its points are copied at commit. Say **ingest on**",
    ),
    `got ${result.assistantMessage}`,
  );
  const bound = { ...BACNET, config: { ...BACNET.config, profileId: BACNET_PROFILE_ID } };
  const on = await turn("ingest on", { location: PLACE, rtus: [MQTT, bound] });
  assert(on.draftPatch.rtus?.[1]?.ingestEnabled === true, `ingest on for the BACnet RTU, got ${JSON.stringify(on.draftPatch)}`);
}

/**
 * CP9 — the lookup follows the target's protocol: a Modbus profile code on a BACnet RTU is "not
 * found" (and the reverse); with a Modbus and a BACnet RTU the bare turn is ambiguous, and
 * `for <RTU code>` picks either. Every refusal names both protocols, never a typed value.
 */
export async function assertTheLookupFollowsTheTargetsProtocol(): Promise<void> {
  const draft = { location: PLACE, rtus: [MODBUS, BACNET] } as OnboardingDraft;
  const ambiguous = await turn("profile: ahu-demo", draft);
  assert(ambiguous.assistantMessage.startsWith(`I did not change the draft. ${PROFILE_TARGET_AMBIGUOUS}`), `got ${ambiguous.assistantMessage}`);
  const crossed = await turn("profile: pm5110 for AHU-1", draft);
  assert(crossed.assistantMessage.startsWith(`I did not change the draft. ${PROFILE_NOT_FOUND}`), `got ${crossed.assistantMessage}`);
  const reverse = await turn("profile: ahu-demo for RTU-1", draft);
  assert(reverse.assistantMessage.startsWith(`I did not change the draft. ${PROFILE_NOT_FOUND}`), `got ${reverse.assistantMessage}`);
  const picked = await turn("profile: ahu-demo for ahu-1", draft);
  assert(config(picked, 1).profileId === BACNET_PROFILE_ID && config(picked, 0).profileId === undefined, `got ${JSON.stringify(picked.draftPatch)}`);
  for (const sentence of [PROFILE_NEEDS_POLL_RTU, PROFILE_NOT_FOUND, PROFILE_TARGET_AMBIGUOUS, INGEST_ON_NEEDS_PROFILE, INGEST_ON_TARGET_AMBIGUOUS, TARGET_RTU_NOT_FOUND]) {
    assert(sentence.includes("BACnet/IP") || sentence.includes("protocol"), `the sentence names BACnet: ${sentence}`);
    assert(!sentence.includes("a Modbus TCP RTU only"), `no Modbus-only wording: ${sentence}`);
  }
}

/**
 * CP10 — the 2026-12-04 Docker-stack defect: `ingest on` for a Modbus or BACnet RTU with no
 * `rtuCode` writes the RTU's code as the device key in the same patch (as `add_rtu` does for
 * MQTT, ruling Q5), so the draft passes the validator and ingest can route the RTU. A device key
 * the draft already holds is kept.
 */
export async function assertIngestOnWritesTheDeviceKey(): Promise<void> {
  const modbus = { ...MODBUS, config: { ...MODBUS.config, profileId: PROFILE_ID } };
  const bacnet = { ...BACNET, config: { ...BACNET.config, profileId: BACNET_PROFILE_ID } };
  for (const [rtu, index] of [[modbus, 0], [bacnet, 1]] as const) {
    const rtus = index === 0 ? [rtu, MQTT] : [MQTT, rtu];
    const on = await turn(`ingest on for ${rtu.code}`, { location: PLACE, rtus } as OnboardingDraft);
    const written = on.draftPatch.rtus?.[index];
    assert(written?.ingestEnabled === true, `${rtu.protocol}: ingest on, got ${JSON.stringify(on.draftPatch)}`);
    assert(written?.rtuCode === rtu.code, `${rtu.protocol}: the device key is the RTU code, got ${String(written?.rtuCode)}`);
    const keyed = { ...rtu, rtuCode: "DEV-KEY-9" };
    const kept = await turn(`ingest on for ${rtu.code}`, { location: PLACE, rtus: index === 0 ? [keyed, MQTT] : [MQTT, keyed] } as OnboardingDraft);
    assert(kept.draftPatch.rtus?.[index]?.rtuCode === "DEV-KEY-9", `${rtu.protocol}: an existing device key is kept, got ${JSON.stringify(kept.draftPatch)}`);
  }
}
