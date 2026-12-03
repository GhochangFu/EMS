import { ConflictException } from "@nestjs/common";
import { expect } from "vitest";

import type { BmsDb } from "@bms/db";

import type { BmsTx } from "../../database/tenant-context";
import {
  assertPollEndpointsServeOneOrganization,
  assertStoredPollEndpointServesOneOrganization,
  BACNET_POLL_ENDPOINT,
  lockPollEndpoints,
  MODBUS_POLL_ENDPOINT,
  RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE,
} from "./rtu-poll-endpoint";
import { RTU_MODBUS_ENDPOINT_OTHER_ORGANIZATION_MESSAGE } from "./rtu-modbus-endpoint";

/**
 * `F1.3` (ADR 0143 decision 11, plan T9.2, builder call C19) — the endpoint lock and the
 * one-organization check, parameterised by protocol. The Modbus behaviour is pinned by the
 * unedited `rtu-modbus-endpoint.spec.ts` and `rtus-modbus.integration.spec.ts`; the SQL filters
 * (active, cloud-served, another organization) by `rtus-bacnet.integration.spec.ts`. Pure: the
 * database is a recording fake. The sibling `.test.ts` carries the `it()`s.
 */

/** A fake transaction that records every advisory-lock key and answers `rows` to a select. */
function fakeTx(rows: unknown[] = []): { tx: BmsTx; keys: unknown[] } {
  const keys: unknown[] = [];
  const chain = {
    from: () => chain,
    where: () => chain,
    limit: async () => rows,
  };
  const tx = {
    execute: async (query: { queryChunks?: unknown[] }) => {
      for (const chunk of query.queryChunks ?? []) {
        if (typeof chunk === "string") {
          keys.push(chunk);
        }
      }
      return { rows: [] };
    },
    select: () => chain,
  } as unknown as BmsTx;
  return { tx, keys };
}

/** A fake `bms_fleet` handle whose one cross-organization read answers `held`, and counts its reads. */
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
    () => undefined,
    (err: unknown) => err,
  );
}

/** PE1 — a BACnet lock key is `bacnet:<host>:<port>`, once each, sorted; the Modbus kind keeps its key byte for byte. */
export async function assertTheLockKeyNamesTheProtocol(): Promise<void> {
  const bacnet = fakeTx();
  await lockPollEndpoints(bacnet.tx, BACNET_POLL_ENDPOINT, [
    { host: "ahu-2", port: 47808 },
    { host: "ahu-1", port: 47809 },
    { host: "ahu-2", port: 47808 },
  ]);
  expect(bacnet.keys).toEqual(["bacnet:ahu-1:47809", "bacnet:ahu-2:47808"]);
  const modbus = fakeTx();
  await lockPollEndpoints(modbus.tx, MODBUS_POLL_ENDPOINT, [{ host: "meter-a", port: 502 }]);
  expect(modbus.keys).toEqual(["modbus_tcp:meter-a:502"]);
}

/**
 * PE2 — another organization's BACnet endpoint is the BACnet 409, compared in the canonical host
 * spelling, a stored row with no port read as 47808; another port is another endpoint.
 */
export async function assertABacnetEndpointHeldElsewhereIs409(): Promise<void> {
  const held = [{ host: "AHU.Site.Local.", port: null }];
  const err = await rejection(
    assertPollEndpointsServeOneOrganization(fakeFleet(held).fleetDb, BACNET_POLL_ENDPOINT, "rtu", "org", [
      { host: "ahu.site.local", port: 47808 },
    ]),
  );
  expect(err).toBeInstanceOf(ConflictException);
  expect((err as ConflictException).message).toBe(RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE);
  expect(RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE).not.toBe(RTU_MODBUS_ENDPOINT_OTHER_ORGANIZATION_MESSAGE);
  await assertPollEndpointsServeOneOrganization(fakeFleet(held).fleetDb, BACNET_POLL_ENDPOINT, "rtu", "org", [
    { host: "ahu.site.local", port: 47809 },
  ]);
  // No endpoint, no read.
  const none = fakeFleet(held);
  await assertPollEndpointsServeOneOrganization(none.fleetDb, BACNET_POLL_ENDPOINT, "rtu", "org", []);
  expect(none.reads()).toBe(0);
}

/**
 * PE3 — reactivation: a stored `bacnet` row is locked and checked as a BACnet bind would be; an
 * edge-served RTU, an MQTT row and a row with no host are never checked.
 */
export async function assertTheStoredCheckDispatchesOnTheRowsProtocol(): Promise<void> {
  const rtu = { id: "rtu", organizationId: "org", edgeGatewayId: null };
  const bacnetRow = { protocol: "bacnet", config: { host: "AHU.local", device: { deviceInstance: 1 } } };
  const held = fakeFleet([{ host: "ahu.local", port: 47808 }]);
  const stored = fakeTx([bacnetRow]);
  const err = await rejection(assertStoredPollEndpointServesOneOrganization(stored.tx, held.fleetDb, rtu));
  expect((err as ConflictException).message).toBe(RTU_BACNET_ENDPOINT_OTHER_ORGANIZATION_MESSAGE);
  expect(stored.keys).toEqual(["bacnet:ahu.local:47808"]);

  for (const row of [{ protocol: "mqtt", config: { host: "ahu.local", port: 47808 } }, { protocol: "bacnet", config: {} }]) {
    const quiet = fakeFleet([{ host: "ahu.local", port: 47808 }]);
    await assertStoredPollEndpointServesOneOrganization(fakeTx([row]).tx, quiet.fleetDb, rtu);
    expect(quiet.reads()).toBe(0);
  }
  const edge = fakeFleet([{ host: "ahu.local", port: 47808 }]);
  await assertStoredPollEndpointServesOneOrganization(fakeTx([bacnetRow]).tx, edge.fleetDb, { ...rtu, edgeGatewayId: "gw" });
  expect(edge.reads()).toBe(0);
}
