import { BadRequestException, ConflictException, InternalServerErrorException } from "@nestjs/common";
import { expect } from "vitest";

import type { BmsDb } from "@bms/db";
import { bacnetConfigSchema, bacnetDeviceSchema, type OnboardingDraft } from "@bms/shared";

import type { BmsTx } from "../../database/tenant-context";
import { RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE } from "../rtus/rtu-poll-endpoint";
import { RTU_BACNET_PROFILE_NOT_FOUND_MESSAGE } from "../rtus/rtus-bacnet.service";
import {
  assertDraftPollEndpoints,
  boundProfilesAuditPayload,
  committedIngestEnabled,
  draftPollRtus,
  pollCommitConnection,
} from "./onboarding-commit-poll";
import { UNRECOGNIZED_CONFIG_KEY_MESSAGE } from "./onboarding-config-issues";

/**
 * `F1.3` plan T11.2 (ADR 0143 decisions 11 and 15) — the pure half of the onboarding commit's
 * poll-protocol dispatcher: a `bacnet` RTU of the draft goes through the same gates as a Modbus
 * one (parsed config, endpoint lock, cross-organization check, the RTUs page bind's copy path).
 * The database is a recording fake; the rows themselves are
 * `onboarding-commit.bacnet-profile.integration.spec.ts`.
 */

const PROFILE_ID = "6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b";
const POINTS = [
  { sourceKey: "temp_0", objectType: "analog-input", objectInstance: 1, scale: 1, offset: 0 },
  { sourceKey: "temp_1", objectType: "binary-value", objectInstance: 2, scale: 1, offset: 0 },
];

type DraftRtu = NonNullable<OnboardingDraft["rtus"]>[number];

const rtu = (protocol: DraftRtu["protocol"], config: Record<string, unknown>, code = "RTU-1"): DraftRtu => ({
  code,
  displayName: code,
  protocol,
  config,
});

/** A fake transaction: records advisory-lock keys, answers `rows` to a select, and counts the selects. */
function fakeTx(rows: unknown[] = []): { tx: BmsTx; keys: string[]; selects: () => number } {
  const keys: string[] = [];
  let selects = 0;
  const chain = { from: () => chain, where: () => chain, limit: async () => rows };
  const tx = {
    execute: async (query: { queryChunks?: unknown[] }) => {
      for (const chunk of query.queryChunks ?? []) {
        if (typeof chunk === "string") {
          keys.push(chunk);
        }
      }
      return { rows: [] };
    },
    select: () => {
      selects += 1;
      return chain;
    },
  } as unknown as BmsTx;
  return { tx, keys, selects: () => selects };
}

/** A fake `bms_fleet` handle whose cross-organization read answers `held`, and counts its reads. */
function fakeFleet(held: { host: unknown; port: unknown }[]): { fleetDb: BmsDb; reads: () => number } {
  let reads = 0;
  const chain = {
    from: () => chain,
    innerJoin: () => chain,
    where: async () => {
      reads += 1;
      return held;
    },
  };
  return { fleetDb: { select: () => chain } as unknown as BmsDb, reads: () => reads };
}

async function rejection(run: Promise<unknown>): Promise<unknown> {
  return run.then(
    () => new Error("expected a refusal, got a result"),
    (err: unknown) => err,
  );
}

const quiet = { error: () => undefined };

/** OP1 — Modbus and BACnet RTUs by draft index, each parsed by its own draft schema; the BACnet host canonical, 47808 by default. */
export function assertBothPollProtocolsAreReadWithACanonicalEndpoint(): void {
  const found = draftPollRtus({
    rtus: [
      rtu("mqtt", { host: "broker", topic: "a/b" }, "M"),
      rtu("bacnet", { host: "AHU.Site.Local.", profileId: PROFILE_ID, device: { deviceInstance: 1234 } }, "B"),
      rtu("modbus_tcp", { host: "meter", port: 5020 }, "D"),
      rtu("snmp", { host: "x" }, "S"),
    ],
  });
  expect([...found.entries()].map(([index, entry]) => [index, entry.protocol, entry.code])).toEqual([
    [1, "bacnet", "B"],
    [2, "modbus_tcp", "D"],
  ]);
  expect(found.get(1)?.endpoint).toEqual({ host: "ahu.site.local", port: 47808 });
  expect(found.get(1)?.config).toEqual({ host: "ahu.site.local", profileId: PROFILE_ID, device: { deviceInstance: 1234 } });
  expect(found.get(2)?.endpoint).toEqual({ host: "meter", port: 5020 });
}

/** OP2 — a BACnet config that does not parse is the validation 400 at its path, as fixed text, never the value. */
export function assertAnUnparsableBacnetConfigIsTheValidation400(): void {
  for (const [config, path, message] of [
    [{ host: "ahu", profileId: "s3ntinel" }, "rtus.0.config.profileId", undefined],
    [{ host: "ahu", s3ntinelKey: 1 }, "rtus.0.config", UNRECOGNIZED_CONFIG_KEY_MESSAGE],
  ] as const) {
    let caught: unknown;
    try {
      draftPollRtus({ rtus: [rtu("bacnet", config)] });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(BadRequestException);
    const body = (caught as BadRequestException).getResponse() as { errors: { path: string; message: string }[] };
    expect(body.errors.map((error) => error.path)).toContain(path);
    if (message !== undefined) {
      expect(body.errors).toContainEqual({ path, message });
    }
    expect(JSON.stringify(body)).not.toContain("s3ntinel");
  }
}

/** OP3 — ingest at commit: a BACnet RTU keeps the draft's switch only with a profile, as a Modbus one does. */
export function assertIngestIsKeptForABoundBacnetRtuOnly(): void {
  expect(committedIngestEnabled("bacnet", true, true)).toBe(true);
  expect(committedIngestEnabled("bacnet", false, true)).toBe(false);
  expect(committedIngestEnabled("bacnet", undefined, true)).toBe(false);
  expect(committedIngestEnabled("bacnet", true, false)).toBe(false);
  expect(committedIngestEnabled("modbus_tcp", true, true)).toBe(true);
  expect(committedIngestEnabled("mqtt", true, false)).toBe(true);
  expect(committedIngestEnabled("opc_ua", true, true)).toBe(false);
}

/**
 * OP4 — the PR 9 security finding: a BACnet RTU of the draft is locked by its `bacnet:` key and
 * checked against other organizations' BACnet rows, with or without a profile; a Modbus RTU of the
 * same draft keeps its own key. Another organization's BACnet endpoint is the BACnet 409.
 */
export async function assertABacnetEndpointIsLockedAndChecked(): Promise<void> {
  const found = draftPollRtus({
    rtus: [
      rtu("bacnet", { host: "ahu-2", device: { deviceInstance: 1, points: POINTS } }, "RAW"),
      rtu("bacnet", { host: "AHU-1", port: 47809, profileId: PROFILE_ID, device: { deviceInstance: 2 } }, "BOUND"),
      rtu("modbus_tcp", { host: "meter" }, "MB"),
    ],
  });
  const free = fakeTx();
  const fleet = fakeFleet([]);
  await assertDraftPollEndpoints(free.tx, fleet.fleetDb, "org", [...found.values()]);
  expect(free.keys).toEqual(["modbus_tcp:meter:502", "bacnet:ahu-1:47809", "bacnet:ahu-2:47808"]);
  expect(fleet.reads()).toBe(2);

  const rawOnly = draftPollRtus({ rtus: [rtu("bacnet", { host: "AHU-2.", device: { deviceInstance: 1, points: POINTS } })] });
  const err = await rejection(
    assertDraftPollEndpoints(fakeTx().tx, fakeFleet([{ host: "ahu-2", port: 47808 }]).fleetDb, "org", [...rawOnly.values()]),
  );
  expect(err).toBeInstanceOf(ConflictException);
  expect((err as ConflictException).message).toBe(RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE);

  const none = fakeFleet([{ host: "ahu-2", port: 47808 }]);
  await assertDraftPollEndpoints(fakeTx().tx, none.fleetDb, "org", []);
  expect(none.reads()).toBe(0);
}

/**
 * OP5 — a BACnet draft that lists its own `device.points` and names no profile (the open
 * question of the PR 9 review): stored as the draft schema parsed it, the host canonical, no
 * profile read, no profile reference — and `committedIngestEnabled` then commits it with ingest off.
 */
export async function assertRawBacnetPointsAreStoredParsedWithNoProfile(): Promise<void> {
  const [entry] = draftPollRtus({
    rtus: [rtu("bacnet", { host: "AHU.local", pollIntervalMs: 30_000, device: { deviceInstance: 7, points: POINTS } })],
  }).values();
  const fake = fakeTx();
  const connection = await pollCommitConnection(fake.tx, "org", entry, quiet);
  expect(connection).toEqual({
    protocol: "bacnet",
    config: { host: "ahu.local", pollIntervalMs: 30_000, device: { deviceInstance: 7, points: POINTS } },
    profile: null,
    count: 2,
  });
  expect(fake.selects()).toBe(0);
  expect(committedIngestEnabled("bacnet", true, connection.profile !== null)).toBe(false);
}

/**
 * OP6 — with `profileId`, the profile row is copied by the RTUs page bind's helper: the stored
 * config passes the adapter's own schemas, holds `profile: { code, version }` and the points, the
 * draft's connection fields and `covMaxSubscriptions`, and no `profileId` key.
 */
export async function assertABacnetProfileIsCopiedByTheBindHelper(): Promise<void> {
  const [entry] = draftPollRtus({
    rtus: [
      rtu("bacnet", {
        host: "ahu.local",
        port: 47809,
        retries: 2,
        pollIntervalMs: 15_000,
        profileId: PROFILE_ID,
        device: { deviceInstance: 1234, covMaxSubscriptions: 4 },
      }),
    ],
  }).values();
  const connection = await pollCommitConnection(
    fakeTx([{ id: PROFILE_ID, code: "ahu-demo", version: 3, registers: POINTS }]).tx,
    "org",
    entry,
    quiet,
  );
  expect(connection.protocol).toBe("bacnet");
  expect(connection.profile).toEqual({ code: "ahu-demo", version: 3 });
  expect(connection.count).toBe(2);
  const { device, pollIntervalMs, ...slice } = connection.config as { device: unknown; pollIntervalMs?: number };
  expect(slice).toEqual({ host: "ahu.local", port: 47809, retries: 2 });
  expect(pollIntervalMs).toBe(15_000);
  expect(device).toEqual({ deviceInstance: 1234, covMaxSubscriptions: 4, profile: { code: "ahu-demo", version: 3 }, points: POINTS });
  expect(bacnetConfigSchema.safeParse(slice).success).toBe(true);
  expect(bacnetDeviceSchema.safeParse(device).success).toBe(true);
}

/**
 * OP7 — an unknown or foreign BACnet profile id is the 400 at `config.profileId` with the bind's
 * "not found" sentence; a stored row that no longer parses is a 500 logged by id only.
 */
export async function assertAMissingOrBrokenBacnetProfileIsRefused(): Promise<void> {
  const [entry] = draftPollRtus({
    rtus: [rtu("bacnet", { host: "ahu", profileId: PROFILE_ID, device: { deviceInstance: 1 } })],
  }).values();
  const missing = await rejection(pollCommitConnection(fakeTx([]).tx, "org", entry, quiet));
  expect(missing).toBeInstanceOf(BadRequestException);
  expect(((missing as BadRequestException).getResponse() as { errors: unknown[] }).errors).toEqual([
    { path: "rtus.0.config.profileId", message: RTU_BACNET_PROFILE_NOT_FOUND_MESSAGE },
  ]);

  const logged: string[] = [];
  const broken = await rejection(
    pollCommitConnection(
      fakeTx([{ id: PROFILE_ID, code: "ahu-demo", version: 1, registers: [{ sourceKey: "s3ntinel" }] }]).tx,
      "org",
      entry,
      { error: (line: string) => logged.push(line) },
    ),
  );
  expect(broken).toBeInstanceOf(InternalServerErrorException);
  expect(logged).toEqual([`device profile ${PROFILE_ID}: stored points do not parse; onboarding commit refused`]);
}

/** OP8 — the audit payload: Modbus keeps its `modbusProfiles` shape; BACnet gets `bacnetProfiles` with a point count. */
export function assertTheAuditPayloadNamesEachProtocolsProfiles(): void {
  expect(boundProfilesAuditPayload([])).toEqual({});
  const profile = { code: "p", version: 1 };
  expect(
    boundProfilesAuditPayload([
      { protocol: "modbus_tcp", rtuCode: "M", profile, count: 3, ingestEnabled: true },
      { protocol: "bacnet", rtuCode: "B", profile, count: 2, ingestEnabled: false },
    ]),
  ).toEqual({
    modbusProfiles: [{ rtuCode: "M", profile, registerCount: 3, ingestEnabled: true }],
    bacnetProfiles: [{ rtuCode: "B", profile, pointCount: 2, ingestEnabled: false }],
  });
}
