import {
  BACNET_DRAFT_PROFILE_EXCLUDES_POINTS_MESSAGE,
  BACNET_DRAFT_PROFILE_NEEDS_DEVICE_INSTANCE_MESSAGE,
  MODBUS_DRAFT_PROFILE_NEEDS_UNIT_ID_MESSAGE,
  type OnboardingDraft,
} from "@bms/shared";

import { UNRECOGNIZED_CONFIG_KEY_MESSAGE } from "./onboarding-config-issues";
import { EMPTY_PLACEMENT } from "./onboarding-location-parent";
import { EMPTY_TEMPLATE_CONTEXT } from "./onboarding-template-refs";
import {
  ONBOARDING_PROFILE_POLL_ONLY_MESSAGE,
  OnboardingValidateService,
  POLL_RTU_CODE_REQUIRED_MESSAGE,
} from "./onboarding-validate.service";

/**
 * `F1.2` plan PR 11 (ADR 0141 Amendment 1 (f), decision 23) — the validator and a draft that names
 * a device profile. The Modbus draft schema's own issues reach the wizard at their paths with
 * their fixed text; a profile named on an RTU of another protocol is refused at
 * `config.profileId` (the commit binds a profile to a Modbus TCP RTU only, never to an MQTT one).
 */

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

type DraftRtu = NonNullable<OnboardingDraft["rtus"]>[number];

const PROFILE_ID = "6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b";

function modbusRtu(config: Record<string, unknown>, overrides: Partial<DraftRtu> = {}): DraftRtu {
  return { code: "RTU-1", displayName: "RTU-1", protocol: "modbus_tcp", config, ...overrides };
}

function errorsOf(rtu: DraftRtu): { path: string; message: string }[] {
  const draft: OnboardingDraft = {
    location: { name: "Lotapata", slug: "lotapata", code: "LOTAPATA", type: "smoc_campus", latitude: 1, longitude: 1 },
    rtus: [rtu],
  };
  return new OnboardingValidateService()
    .validate(draft, ["smoc_campus"], EMPTY_TEMPLATE_CONTEXT, EMPTY_PLACEMENT)
    .errors.filter((error) => error.path.startsWith("rtus.0"));
}

/** VP1 — a Modbus RTU naming a profile beside a unit id has no RTU error. */
export function assertAModbusProfileWithAUnitIdValidates(): void {
  const errors = errorsOf(modbusRtu({ host: "meter", profileId: PROFILE_ID, device: { unitId: 1 } }));
  assert(errors.length === 0, `no rtus.0 error, got ${JSON.stringify(errors)}`);
}

/** VP2 — the schema's unit-id issue reaches the wizard at its path, as fixed text. */
export function assertAProfileWithoutAUnitIdIsReportedAtTheUnitId(): void {
  const errors = errorsOf(modbusRtu({ host: "meter", profileId: PROFILE_ID }));
  assert(
    errors.some((e) => e.path === "rtus.0.config.device.unitId" && e.message === MODBUS_DRAFT_PROFILE_NEEDS_UNIT_ID_MESSAGE),
    `the unit-id issue at rtus.0.config.device.unitId, got ${JSON.stringify(errors)}`,
  );
}

/** VP3 — a profile on an MQTT RTU (or any protocol other than Modbus TCP and BACnet/IP) is refused at config.profileId. */
export function assertAProfileOnAnotherProtocolIsRefused(): void {
  for (const protocol of ["mqtt", "snmp", "catalog"] as const) {
    const errors = errorsOf(
      modbusRtu(
        { host: "broker", topic: "a/b", profileId: PROFILE_ID },
        { protocol, credentialsSet: true, rtuCode: "RTU-1", ingestEnabled: protocol === "mqtt" },
      ),
    );
    assert(
      errors.some((e) => e.path === "rtus.0.config.profileId" && e.message === ONBOARDING_PROFILE_POLL_ONLY_MESSAGE),
      `${protocol}: the poll-only refusal at rtus.0.config.profileId, got ${JSON.stringify(errors)}`,
    );
  }
}

/** VP4 — §9.6: no forwarded message repeats a refused profile reference. */
export function assertNoProfileMessageEchoesTheValue(): void {
  const SENTINEL = "s3ntinel-profile-ref";
  for (const rtu of [
    modbusRtu({ host: "meter", profileId: SENTINEL, device: { unitId: 1 } }),
    modbusRtu({ host: "b", topic: "a/b", profileId: SENTINEL }, { protocol: "snmp" }),
  ]) {
    const errors = errorsOf(rtu);
    assert(errors.length > 0, `the reference is refused, got ${JSON.stringify(errors)}`);
    for (const error of errors) {
      assert(!error.message.includes(SENTINEL), `no echo of the value, got ${error.message}`);
    }
  }
}

/** VP5 — PR 11 security review L2: an unknown config key is fixed text, never the key's name. */
export function assertAnUnknownConfigKeyIsFixedText(): void {
  const errors = errorsOf(modbusRtu({ host: "meter", s3ntinelKey: 1 }));
  assert(
    errors.some((e) => e.path === "rtus.0.config" && e.message === UNRECOGNIZED_CONFIG_KEY_MESSAGE),
    `the fixed sentence at rtus.0.config, got ${JSON.stringify(errors)}`,
  );
  assert(!JSON.stringify(errors).includes("s3ntinel"), `no key name, got ${JSON.stringify(errors)}`);
}

function bacnetRtu(config: Record<string, unknown>): DraftRtu {
  return { code: "RTU-1", displayName: "RTU-1", protocol: "bacnet", config };
}

/**
 * VP6 — `F1.3` plan T11.2 (ADR 0143 decision 15): a BACnet RTU naming a profile beside its device
 * instance validates; without the instance, or beside its own points, the BACnet draft schema's
 * fixed sentence reaches the wizard at its path, and the poll-only refusal does not fire.
 */
export function assertABacnetProfileValidatesUnderItsOwnSchema(): void {
  const ok = errorsOf(bacnetRtu({ host: "ahu.local", profileId: PROFILE_ID, device: { deviceInstance: 1234 } }));
  assert(ok.length === 0, `no rtus.0 error, got ${JSON.stringify(ok)}`);
  const noInstance = errorsOf(bacnetRtu({ host: "ahu.local", profileId: PROFILE_ID }));
  assert(
    noInstance.some(
      (e) => e.path === "rtus.0.config.device.deviceInstance" && e.message === BACNET_DRAFT_PROFILE_NEEDS_DEVICE_INSTANCE_MESSAGE,
    ),
    `the instance issue at rtus.0.config.device.deviceInstance, got ${JSON.stringify(noInstance)}`,
  );
  const both = errorsOf(
    bacnetRtu({
      host: "ahu.local",
      profileId: PROFILE_ID,
      device: { deviceInstance: 1, points: [{ sourceKey: "t", objectType: "analog-input", objectInstance: 1 }] },
    }),
  );
  assert(
    both.some((e) => e.path === "rtus.0.config.profileId" && e.message === BACNET_DRAFT_PROFILE_EXCLUDES_POINTS_MESSAGE),
    `the exclusion at rtus.0.config.profileId, got ${JSON.stringify(both)}`,
  );
  for (const errors of [ok, noInstance, both]) {
    assert(!errors.some((e) => e.message === ONBOARDING_PROFILE_POLL_ONLY_MESSAGE), "BACnet is not refused as a protocol");
  }
}

/**
 * VP7 — the 2026-12-04 Docker-stack defect (owner ruling: refuse, as ruling Q5 does for MQTT): a
 * Modbus TCP or BACnet/IP RTU with ingest on and no `rtuCode` committed with `rtu_code` NULL, and
 * ingest skipped it (`missing-rtu-code`) with nothing shown. Ingest routes by `rtus.rtu_code`
 * (ADR 0016 §3), so the validator refuses it at `rtus.N.rtuCode`; with the code, or with ingest
 * off, there is no such error.
 */
export function assertAPollRtuWithIngestOnNeedsAnRtuCode(): void {
  const rtus: DraftRtu[] = [
    modbusRtu({ host: "meter", profileId: PROFILE_ID, device: { unitId: 1 } }),
    bacnetRtu({ host: "ahu.local", profileId: PROFILE_ID, device: { deviceInstance: 1234 } }),
  ];
  for (const rtu of rtus) {
    for (const rtuCode of [undefined, "", "   "]) {
      const errors = errorsOf({ ...rtu, ingestEnabled: true, rtuCode });
      assert(
        errors.some((e) => e.path === "rtus.0.rtuCode" && e.message === POLL_RTU_CODE_REQUIRED_MESSAGE),
        `${rtu.protocol} rtuCode ${JSON.stringify(rtuCode)}: the refusal at rtus.0.rtuCode, got ${JSON.stringify(errors)}`,
      );
    }
    const keyed = errorsOf({ ...rtu, ingestEnabled: true, rtuCode: "RTU-1" });
    assert(keyed.length === 0, `${rtu.protocol} with an rtuCode: no rtus.0 error, got ${JSON.stringify(keyed)}`);
    const off = errorsOf({ ...rtu, ingestEnabled: false });
    assert(!off.some((e) => e.path === "rtus.0.rtuCode"), `${rtu.protocol} with ingest off needs no rtuCode`);
    // Code review C2: without a profile the commit writes ingest off (`committedIngestEnabled`),
    // so the draft's switch needs no device key.
    const { profileId: _unbound, ...unbound } = rtu.config as Record<string, unknown>;
    const noProfile = errorsOf({ ...rtu, config: unbound, ingestEnabled: true });
    assert(!noProfile.some((e) => e.path === "rtus.0.rtuCode"), `${rtu.protocol} with no profile needs no rtuCode`);
  }
}
