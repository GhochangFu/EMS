import { expect } from "vitest";

import {
  BACNET_DRAFT_PROFILE_EXCLUDES_POINTS_MESSAGE,
  BACNET_DRAFT_PROFILE_NEEDS_DEVICE_INSTANCE_MESSAGE,
  BACNET_INSTANCE_MAX,
  BACNET_OBJECT_TYPES,
  BACNET_POINTS_MAX,
  bacnetConfigSchema,
  bacnetDeviceProfileSchema,
  bacnetDeviceSchema,
  bacnetDraftConfigSchema,
  bacnetPointSchema,
  bacnetPointsSchema,
} from "./ingest-bacnet";
import { deviceProfileReferenceSchema, deviceProfileSourceSchema } from "./ingest-device-profile";
import { MODBUS_REGISTERS_MAX } from "./ingest-modbus";

/**
 * `F1.3` plan T5.2 (C1, C2) / ADR 0143 decisions 5, 6, 7, 12 and Amendment 1
 * (b) — the BACnet point, point list, connection, device, draft and profile
 * schemas.
 *
 * Assertions live here; `ingest-bacnet.test.ts` is the vitest entry point
 * (ADR 0014). One claim per function, so a mutation reddens the `it` that
 * owns it.
 */

const point = (over: Record<string, unknown> = {}) => ({
  sourceKey: "supply_temp",
  objectType: "analog-input",
  objectInstance: 1,
  ...over,
});

const points = (count: number) =>
  Array.from({ length: count }, (_, i) => point({ sourceKey: `key_${i}`, objectInstance: i }));

const device = (over: Record<string, unknown> = {}) => ({ deviceInstance: 260001, points: points(2), ...over });

const issuePaths = (result: { success: boolean; error?: { issues: { path: (string | number)[] }[] } }) =>
  (result.error?.issues ?? []).map((issue) => issue.path.join("."));

const issueMessages = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  (result.error?.issues ?? []).map((issue) => issue.message);

export function assertTheNineObjectTypesOfDecision7(): void {
  expect([...BACNET_OBJECT_TYPES]).toEqual([
    "analog-input",
    "analog-output",
    "analog-value",
    "binary-input",
    "binary-output",
    "binary-value",
    "multi-state-input",
    "multi-state-output",
    "multi-state-value",
  ]);
  for (const objectType of BACNET_OBJECT_TYPES) {
    expect(bacnetPointSchema.safeParse(point({ objectType })).success, objectType).toBe(true);
  }
}

export function assertATenthObjectTypeIsRefused(): void {
  for (const objectType of ["device", "trend-log", "schedule", "analog_input", "Analog-Input", "", 0]) {
    const result = bacnetPointSchema.safeParse(point({ objectType }));
    expect(result.success, String(objectType)).toBe(false);
    expect(issuePaths(result)).toEqual(["objectType"]);
  }
}

export function assertThePointDefaults(): void {
  const parsed = bacnetPointSchema.parse(point());
  expect(parsed).toEqual({ sourceKey: "supply_temp", objectType: "analog-input", objectInstance: 1, scale: 1, offset: 0 });
  expect(bacnetPointSchema.parse(point({ scale: 0.1, offset: -40, unit: "degC" }))).toMatchObject({
    scale: 0.1,
    offset: -40,
    unit: "degC",
  });
  expect(bacnetPointSchema.safeParse(point({ scale: Number.POSITIVE_INFINITY })).success).toBe(false);
  expect(bacnetPointSchema.safeParse(point({ offset: Number.NaN })).success).toBe(false);
  expect(bacnetPointSchema.safeParse(point({ unit: "" })).success).toBe(false);
  expect(bacnetPointSchema.safeParse(point({ sourceKey: "__proto__" })).success).toBe(false);
  expect(bacnetPointSchema.safeParse(point({ sourceKey: "" })).success).toBe(false);
}

export function assertTheInstanceIsZeroTo4194302(): void {
  expect(BACNET_INSTANCE_MAX).toBe(4_194_302);
  const pointOk = (objectInstance: unknown) => bacnetPointSchema.safeParse(point({ objectInstance })).success;
  const deviceOk = (deviceInstance: unknown) => bacnetDeviceSchema.safeParse(device({ deviceInstance })).success;
  for (const value of [0, 4_194_302]) {
    expect(pointOk(value), `object ${value}`).toBe(true);
    expect(deviceOk(value), `device ${value}`).toBe(true);
  }
  // 4,194,303 is the wildcard instance (ADR 0143 Amendment 1 (c)): never a configured one.
  for (const value of [4_194_303, -1, 1.5, "1", null]) {
    expect(pointOk(value), `object ${String(value)}`).toBe(false);
    expect(deviceOk(value), `device ${String(value)}`).toBe(false);
  }
}

export function assertADuplicateSourceKeyIsRefusedAtTheSecondIndex(): void {
  const result = bacnetPointsSchema.safeParse([
    point({ sourceKey: "a", objectInstance: 1 }),
    point({ sourceKey: "b", objectInstance: 2 }),
    point({ sourceKey: "a", objectInstance: 3 }),
  ]);
  expect(result.success).toBe(false);
  expect(issuePaths(result)).toEqual(["2.sourceKey"]);
}

export function assertTwoPointsOnOneObjectAreRefusedAtTheSecondIndex(): void {
  const result = bacnetPointsSchema.safeParse([
    point({ sourceKey: "a", objectType: "analog-value", objectInstance: 7 }),
    point({ sourceKey: "b", objectType: "binary-value", objectInstance: 7 }),
    point({ sourceKey: "c", objectType: "analog-value", objectInstance: 7 }),
  ]);
  expect(result.success).toBe(false);
  expect(issuePaths(result)).toEqual(["2.objectInstance"]);
  // One instance number under two object types is two objects.
  expect(bacnetPointsSchema.safeParse(points(1).concat(point({ sourceKey: "z", objectType: "binary-input", objectInstance: 0 }))).success).toBe(true);
}

export function assertTheListHoldsOneTo256Points(): void {
  expect(BACNET_POINTS_MAX).toBe(256);
  // The table's `registers` CHECK (1 to 256) bounds both protocols (ADR 0143 decision 12).
  expect(BACNET_POINTS_MAX).toBe(MODBUS_REGISTERS_MAX);
  expect(bacnetPointsSchema.safeParse([]).success).toBe(false);
  expect(bacnetPointsSchema.safeParse(points(1)).success).toBe(true);
  expect(bacnetPointsSchema.safeParse(points(256)).success).toBe(true);
  expect(bacnetPointsSchema.safeParse(points(257)).success).toBe(false);
}

export function assertTheConnectionDefaults(): void {
  expect(bacnetConfigSchema.parse({ host: "10.0.0.5" })).toEqual({
    host: "10.0.0.5",
    port: 47808,
    timeoutMs: 3000,
    retries: 1,
    covLifetimeSeconds: 300,
  });
}

export function assertTheConnectionBounds(): void {
  const ok = (over: Record<string, unknown>) => bacnetConfigSchema.safeParse({ host: "bacnet-sim", ...over }).success;
  for (const over of [
    { port: 1 },
    { port: 65_535 },
    { timeoutMs: 100 },
    { timeoutMs: 30_000 },
    { retries: 0 },
    { retries: 3 },
    { covLifetimeSeconds: 60 },
    { covLifetimeSeconds: 3_600 },
  ]) {
    expect(ok(over), JSON.stringify(over)).toBe(true);
  }
  for (const over of [
    { port: 0 },
    { port: 65_536 },
    { timeoutMs: 99 },
    { timeoutMs: 30_001 },
    { retries: -1 },
    { retries: 4 },
    { retries: 1.5 },
    { covLifetimeSeconds: 59 },
    { covLifetimeSeconds: 3_601 },
    { covLifetimeSeconds: 300.5 },
  ]) {
    expect(ok(over), JSON.stringify(over)).toBe(false);
  }
}

export function assertTheDeviceDefaultsAndBounds(): void {
  const parsed = bacnetDeviceSchema.parse(device());
  expect(parsed.covMaxSubscriptions).toBe(32);
  expect(parsed.profile).toBeUndefined();
  expect(parsed.points).toHaveLength(2);
  const ok = (covMaxSubscriptions: unknown) => bacnetDeviceSchema.safeParse(device({ covMaxSubscriptions })).success;
  // 0 is poll only.
  for (const value of [0, 256]) expect(ok(value), String(value)).toBe(true);
  for (const value of [-1, 257, 1.5]) expect(ok(value), String(value)).toBe(false);
  const withProfile = bacnetDeviceSchema.parse(device({ profile: { code: "bacserv-demo", version: 2 } }));
  expect(withProfile.profile).toEqual({ code: "bacserv-demo", version: 2 });
  expect(bacnetDeviceSchema.shape.profile.unwrap()).toBe(deviceProfileReferenceSchema);
  expect(bacnetDeviceSchema.safeParse(device({ points: [] })).success).toBe(false);
}

export function assertUnknownKeysAreRefused(): void {
  expect(bacnetPointSchema.safeParse(point({ property: "present-value" })).success).toBe(false);
  expect(bacnetConfigSchema.safeParse({ host: "bacnet-sim", pollIntervalMs: 60_000 }).success).toBe(false);
  expect(bacnetDeviceSchema.safeParse(device({ network: 5 })).success).toBe(false);
  expect(bacnetDraftConfigSchema.safeParse({ host: "bacnet-sim", bbmd: "x" }).success).toBe(false);
  expect(bacnetDraftConfigSchema.safeParse({ host: "bacnet-sim", device: { deviceInstance: 1, mac: 1 } }).success).toBe(
    false,
  );
}

export function assertTheHostRefusesIpv6APortASlashAndWhitespace(): void {
  for (const host of [
    "",
    "fe80::1",
    "::1",
    "2001:db8::a",
    "::ffff:10.0.0.1",
    "controller:47808",
    "10.0.0.5:47808",
    "controller/1",
    "10.0.0.0/24",
    "bacnet://controller",
    "controller one",
    " controller",
    "controller\t",
    "999.1.1.1",
    "a".repeat(254),
  ]) {
    const result = bacnetConfigSchema.safeParse({ host });
    expect(result.success, JSON.stringify(host)).toBe(false);
    expect([...new Set(issuePaths(result))], JSON.stringify(host)).toEqual(["host"]);
  }
}

export function assertTheHostIsOneLowerCasedName(): void {
  expect(bacnetConfigSchema.parse({ host: "Controller.Local." }).host).toBe("controller.local");
  expect(bacnetConfigSchema.parse({ host: "BACNET-SIM" }).host).toBe("bacnet-sim");
  expect(bacnetConfigSchema.parse({ host: "192.168.1.20" }).host).toBe("192.168.1.20");
  expect(bacnetDraftConfigSchema.parse({ host: "Controller.Local." }).host).toBe("controller.local");
}

export function assertTheDraftAllowsAnIntervalAndNoPoints(): void {
  const draft = bacnetDraftConfigSchema.parse({
    host: "Controller.Local",
    pollIntervalMs: 30_000,
    device: { deviceInstance: 260001 },
  });
  expect(draft).toEqual({ host: "controller.local", pollIntervalMs: 30_000, device: { deviceInstance: 260001 } });
  // The draft reads the ingest schemas' own fields.
  expect(bacnetDraftConfigSchema.safeParse({ host: "c", pollIntervalMs: 999 }).success).toBe(false);
  expect(bacnetDraftConfigSchema.safeParse({ host: "c", covLifetimeSeconds: 59 }).success).toBe(false);
  expect(bacnetDraftConfigSchema.safeParse({ host: "c", device: { deviceInstance: 4_194_303 } }).success).toBe(false);
  expect(
    bacnetDraftConfigSchema.safeParse({ host: "c", device: { deviceInstance: 1, points: [point(), point()] } }).success,
  ).toBe(false);
  expect(bacnetDraftConfigSchema.safeParse({ host: "fe80::1" }).success).toBe(false);
}

const PROFILE_ID = "6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b";

export function assertTheDraftMayNameAProfileById(): void {
  const draft = bacnetDraftConfigSchema.parse({ host: "c", profileId: PROFILE_ID, device: { deviceInstance: 7 } });
  expect(draft).toEqual({ host: "c", profileId: PROFILE_ID, device: { deviceInstance: 7 } });
  expect(bacnetDraftConfigSchema.safeParse({ host: "c", profileId: "nope", device: { deviceInstance: 7 } }).success).toBe(
    false,
  );
}

export function assertAProfileNeedsADeviceInstance(): void {
  const result = bacnetDraftConfigSchema.safeParse({ host: "c", profileId: PROFILE_ID });
  expect(result.success).toBe(false);
  expect(issuePaths(result)).toEqual(["device.deviceInstance"]);
  expect(issueMessages(result)).toEqual([BACNET_DRAFT_PROFILE_NEEDS_DEVICE_INSTANCE_MESSAGE]);
  expect(BACNET_DRAFT_PROFILE_NEEDS_DEVICE_INSTANCE_MESSAGE).toBe(
    "a BACnet draft that names a device profile needs the device's instance number",
  );
}

export function assertAProfileExcludesPointsAndProvenance(): void {
  for (const extra of [{ points: points(1) }, { profile: { code: "bacserv-demo", version: 1 } }]) {
    const result = bacnetDraftConfigSchema.safeParse({
      host: "c",
      profileId: PROFILE_ID,
      device: { deviceInstance: 7, ...extra },
    });
    expect(result.success, Object.keys(extra)[0]).toBe(false);
    expect(issuePaths(result)).toEqual(["profileId"]);
    expect(issueMessages(result)).toEqual([BACNET_DRAFT_PROFILE_EXCLUDES_POINTS_MESSAGE]);
  }
  expect(BACNET_DRAFT_PROFILE_EXCLUDES_POINTS_MESSAGE).toBe(
    "a BACnet draft names a device profile or lists its own points, not both",
  );
}

/** §9.6: every issue is fixed text; none repeats the refused value. */
export function assertNoMessageEchoesTheRefusedValue(): void {
  const SENTINEL = "s3ntinel-bacnet-value";
  const result = bacnetDraftConfigSchema.safeParse({
    host: `${SENTINEL}:1`,
    profileId: SENTINEL,
    device: {
      deviceInstance: 1,
      points: [point({ objectType: SENTINEL }), point({ sourceKey: "supply_temp", objectInstance: 1 })],
    },
  });
  expect(result.success).toBe(false);
  const messages = issueMessages(result);
  expect(messages.length).toBeGreaterThanOrEqual(3);
  for (const message of messages) expect(message).not.toContain(SENTINEL);
}

const profile = (over: Record<string, unknown> = {}) => ({
  code: "bacserv-demo",
  version: 1,
  vendor: "bacnet-stack",
  model: "bacserv",
  source: { document: "bacnet-stack bacserv demo objects", revision: "bacnet-stack-1.7.0", pages: "all" },
  verified: false,
  registers: points(3),
  ...over,
});

export function assertADeviceProfileParses(): void {
  const parsed = bacnetDeviceProfileSchema.parse(profile());
  expect(parsed.registers).toHaveLength(3);
  expect(parsed.registers[0]).toMatchObject({ scale: 1, offset: 0 });
  expect(bacnetDeviceProfileSchema.shape.source).toBe(deviceProfileSourceSchema);
}

export function assertADeviceProfileIsBoundedAndStrict(): void {
  expect(bacnetDeviceProfileSchema.safeParse(profile({ version: 0 })).success).toBe(false);
  expect(bacnetDeviceProfileSchema.safeParse(profile({ code: "has space" })).success).toBe(false);
  expect(bacnetDeviceProfileSchema.safeParse(profile({ vendor: " " })).success).toBe(false);
  expect(bacnetDeviceProfileSchema.safeParse(profile({ source: { document: "d", revision: "r" } })).success).toBe(false);
  expect(bacnetDeviceProfileSchema.safeParse(profile({ protocol: "bacnet" })).success).toBe(false);
  expect(bacnetDeviceProfileSchema.safeParse(profile({ registers: points(257) })).success).toBe(false);
  // A Modbus register list is not a BACnet point list.
  const modbusList = [{ sourceKey: "kw", table: "input", address: 0, type: "float32" }];
  expect(bacnetDeviceProfileSchema.safeParse(profile({ registers: modbusList })).success).toBe(false);
}
