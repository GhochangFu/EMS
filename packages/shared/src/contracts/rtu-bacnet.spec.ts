import { expect } from "vitest";

import { BACNET_INSTANCE_MAX } from "../ingest-bacnet";
import { POLL_INTERVAL_MAX_MS, POLL_INTERVAL_MIN_MS } from "../ingest-poll-interval";
import { adminRtuDtoSchema } from "./admin";
import { rtuBacnetDtoSchema, setRtuBacnetBodySchema } from "./rtu-bacnet";

/**
 * `F1.3` (ADR 0143 decisions 5, 6, 15; Amendment 1 (b); plan T9.1, builder call C19) — the body of
 * `PUT /admin/rtus/:id/bacnet` and the `bacnet` field of the admin RTU row. Pure: no database. The
 * sibling `.test.ts` carries the `it()`s.
 */

const PROFILE_ID = "22222222-2222-4222-8222-222222222222";
const BIND = { host: "10.0.0.9", pollIntervalMs: null, deviceInstance: 1234, profileId: PROFILE_ID };

/** BC1 — the smallest bind passes; every optional field passes; the host is canonical; an omitted port stays omitted. */
export function runTheBacnetBindBodyPasses(): void {
  expect(setRtuBacnetBodySchema.safeParse(BIND).success).toBe(true);
  const full = setRtuBacnetBodySchema.parse({
    ...BIND,
    host: "Ahu-Ctl.Site.LOCAL.",
    port: 47809,
    timeoutMs: 5000,
    retries: 3,
    covLifetimeSeconds: 600,
    covMaxSubscriptions: 0,
    pollIntervalMs: 30_000,
    deviceInstance: BACNET_INSTANCE_MAX,
  });
  expect(full.host).toBe("ahu-ctl.site.local");
  expect(full).toMatchObject({ port: 47809, timeoutMs: 5000, retries: 3, covLifetimeSeconds: 600, covMaxSubscriptions: 0 });
  const bare = setRtuBacnetBodySchema.parse(BIND);
  // Omitted stays omitted: the stored defaults are the service's, not a parse side effect.
  for (const key of ["port", "timeoutMs", "retries", "covLifetimeSeconds", "covMaxSubscriptions"] as const) {
    expect(bare[key], key).toBeUndefined();
  }
}

/** BC2 — `pollIntervalMs` is required (`null` inherits) and is the shared 1 s to 1 h bound. */
export function runTheBacnetBindIntervalIsTheSharedBound(): void {
  const { pollIntervalMs: _omit, ...withoutInterval } = BIND;
  expect(setRtuBacnetBodySchema.safeParse(withoutInterval).success).toBe(false);
  expect(setRtuBacnetBodySchema.safeParse({ ...BIND, pollIntervalMs: POLL_INTERVAL_MIN_MS - 1 }).success).toBe(false);
  expect(setRtuBacnetBodySchema.safeParse({ ...BIND, pollIntervalMs: POLL_INTERVAL_MIN_MS }).success).toBe(true);
  expect(setRtuBacnetBodySchema.safeParse({ ...BIND, pollIntervalMs: POLL_INTERVAL_MAX_MS }).success).toBe(true);
  expect(setRtuBacnetBodySchema.safeParse({ ...BIND, pollIntervalMs: POLL_INTERVAL_MAX_MS + 1 }).success).toBe(false);
}

/** BC3 — a bad scalar, an IPv6 literal, a point list, a Modbus field or any extra key is refused (`.strict()`). */
export function runABadBacnetBindBodyIsRefused(): void {
  const ok = (patch: Record<string, unknown>) => setRtuBacnetBodySchema.safeParse({ ...BIND, ...patch }).success;
  expect(ok({ deviceInstance: -1 })).toBe(false);
  // 4,194,303 is the wildcard (Amendment 1 (c)), never a configured instance.
  expect(ok({ deviceInstance: BACNET_INSTANCE_MAX + 1 })).toBe(false);
  expect(ok({ deviceInstance: 1.5 })).toBe(false);
  expect(ok({ host: "fd00::1" })).toBe(false);
  expect(ok({ host: "10.0.0.9:47808" })).toBe(false);
  expect(ok({ host: "http://ctl" })).toBe(false);
  expect(ok({ port: 0 })).toBe(false);
  expect(ok({ timeoutMs: 99 })).toBe(false);
  expect(ok({ retries: 4 })).toBe(false);
  expect(ok({ covLifetimeSeconds: 59 })).toBe(false);
  expect(ok({ covMaxSubscriptions: 257 })).toBe(false);
  expect(ok({ profileId: "not-a-uuid" })).toBe(false);
  // The points come from the profile row, never from the caller (decision 15).
  expect(ok({ points: [] })).toBe(false);
  expect(ok({ registers: [] })).toBe(false);
  expect(ok({ device: { deviceInstance: 1 } })).toBe(false);
  expect(ok({ unitId: 1 })).toBe(false);
  expect(ok({ organizationId: PROFILE_ID })).toBe(false);
  for (const key of ["deviceInstance", "profileId", "host"] as const) {
    const { [key]: _drop, ...without } = BIND;
    expect(setRtuBacnetBodySchema.safeParse(without).success, key).toBe(false);
  }
}

const RTU = {
  id: "r1",
  locationId: "l1",
  locationName: "Loc",
  organizationCode: "ORG",
  code: "RTU-1",
  displayName: "RTU 1",
  sourceType: "catalog",
  domain: null,
  externalRtuId: null,
  rtuCode: "B1",
  mqttTopic: null,
  releasedMqttTopic: null,
  expectedIntervalSeconds: null,
  stationCode: null,
  stationName: null,
  ingestEnabled: false,
  organizationIngestEnabled: true,
  active: true,
  meta: null,
  createdAt: "2026-12-03T00:00:00.000Z",
  tls: null,
  payloadFormat: null,
  credentialsSet: false,
  modbus: null,
  organizationDefaultPollIntervalMs: null,
};

const BACNET = {
  host: "10.0.0.9",
  port: 47808,
  deviceInstance: 1234,
  timeoutMs: null,
  retries: null,
  covLifetimeSeconds: null,
  covMaxSubscriptions: 32,
  pollIntervalMs: null,
  profile: { code: "bacserv-demo", version: 1 },
  pointCount: 4,
};

/** BC4 — the RTU DTO requires `bacnet` (null when not BACnet); the summary is response side, so not strict. */
export function runTheRtuDtoRequiresTheBacnetField(): void {
  expect(adminRtuDtoSchema.safeParse({ ...RTU, bacnet: BACNET }).success).toBe(true);
  expect(adminRtuDtoSchema.safeParse({ ...RTU, bacnet: null }).success).toBe(true);
  expect(adminRtuDtoSchema.safeParse(RTU).success).toBe(false);
  // A row onboarding stored before a bind: no device instance read yet, no profile, no points.
  expect(
    rtuBacnetDtoSchema.safeParse({ ...BACNET, deviceInstance: null, covMaxSubscriptions: null, profile: null, pointCount: 0 })
      .success,
  ).toBe(true);
  expect(rtuBacnetDtoSchema.safeParse({ ...BACNET, later: true }).success).toBe(true);
  expect(rtuBacnetDtoSchema.safeParse({ ...BACNET, pointCount: -1 }).success).toBe(false);
  const { pointCount: _count, ...withoutCount } = BACNET;
  expect(rtuBacnetDtoSchema.safeParse(withoutCount).success).toBe(false);
}
