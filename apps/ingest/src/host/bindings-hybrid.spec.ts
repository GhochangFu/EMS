import { parseBacnetHosts, type IngestProtocol } from "@bms/shared/ingest";
import { expect } from "vitest";
import { z } from "zod";

import type { IngestAdapterFactory } from "../adapter/types.js";
import { mqttAdapterFactory } from "../adapters/mqtt.js";

import { planEndpoints, type BindingRow, type PlanResult } from "./bindings.js";
import { makeOptions, row } from "./bindings.spec.js";

/**
 * `F1.3` plan T3.5 / ADR 0016 Amendment 11 (b) — "every poll-only branch takes
 * `hybrid` too": the planner strips `pollIntervalMs` from a hybrid endpoint's
 * connection slice, resolves its interval, and holds it to one organization
 * (ADR 0141 Amendment 2 (a)). No hybrid adapter exists until PR 6, so the
 * factory here is a fake filed under `bacnet`.
 *
 * Its config schema is **strict**, so a `pollIntervalMs` that reached it would
 * skip the RTU as `invalid-connection-config`: the strip is observed, not
 * assumed. Fixtures are `bindings.spec.ts`'s.
 *
 * Assertions live here; `bindings-hybrid.test.ts` is the vitest entry point.
 */

const seen: unknown[] = [];

const strictHybridFactory: IngestAdapterFactory = {
  protocol: "bacnet",
  mode: "hybrid",
  configSchema: z
    .object({ host: z.string(), port: z.number().int() })
    .strict()
    .transform((config) => {
      seen.push(config);
      return config;
    }),
  deviceSchema: z.object({ deviceInstance: z.number().int() }),
  endpointKey: (config) => {
    const c = config as { host: string; port: number };
    return `bacnet://${c.host}:${c.port}`;
  },
  create: () => {
    throw new Error("not constructed in these tests");
  },
};

const mqttFactory = mqttAdapterFactory as unknown as IngestAdapterFactory;

const options = () => ({
  ...makeOptions({
    lookup: (protocol: IngestProtocol) =>
      protocol === "bacnet" ? strictHybridFactory : protocol === "mqtt" ? mqttFactory : undefined,
  }),
  // PR 6: the fake is filed under `bacnet`, so the cloud host's BACNET_HOSTS guard applies to it.
  bacnetHosts: parseBacnetHosts("10.0.0.9"),
});

/** One BACnet RTU row behind 10.0.0.9, with its own device instance and stored interval. */
const bacnetRow = (
  rtu: string,
  connection: Record<string, unknown>,
  organizationInterval: number | null = null,
): BindingRow =>
  row({
    rtu_id: `rtu-${rtu}`,
    rtu_code: rtu,
    source_type: "catalog",
    config_protocol: "bacnet",
    telemetry_source: "catalog",
    connection_config: {
      host: "10.0.0.9",
      port: 47808,
      ...connection,
      device: { deviceInstance: Number(rtu.replace(/\D/g, "")) },
    },
    organization_default_poll_interval_ms: organizationInterval,
  });

const only = (result: PlanResult) => {
  expect(result.skipped).toEqual([]);
  expect(result.endpoints).toHaveLength(1);
  return result.endpoints[0] as PlanResult["endpoints"][number];
};

/** The adapter's schema never sees `pollIntervalMs`, and the plan's config does not carry it. */
export function assertTheHybridSchemaNeverSeesTheInterval(): void {
  seen.length = 0;
  const plan = only(planEndpoints([bacnetRow("B1", { pollIntervalMs: 2_000 })], options()));
  expect(seen).toEqual([{ host: "10.0.0.9", port: 47808 }]);
  expect(plan.config).toEqual({ host: "10.0.0.9", port: 47808 });
}

/** Endpoint, then organization, then the adapter default (`null`). */
export function assertTheHybridPlanCarriesTheResolvedInterval(): void {
  expect(only(planEndpoints([bacnetRow("B1", { pollIntervalMs: 2_000 }, 60_000)], options())).pollIntervalMs).toBe(2_000);
  const inherited = only(planEndpoints([bacnetRow("B1", {}, 60_000)], options()));
  expect(inherited.pollIntervalMs).toBe(60_000);
  expect(inherited.pollIntervalUsesDefault).toBe(false);
  const none = only(planEndpoints([bacnetRow("B1", {})], options()));
  expect(none.pollIntervalMs).toBeNull();
  expect(none.pollIntervalUsesDefault).toBe(true);
}

/** A second organization's RTU on the same hybrid endpoint is skipped by name. */
export function assertASecondOrganizationIsRefusedOnAHybridEndpoint(): void {
  const mine = { ...bacnetRow("B1", {}), organization_code: "ORG-A" };
  const theirs = { ...bacnetRow("B2", {}), organization_code: "ORG-B" };
  const result = planEndpoints([mine, theirs], options());
  expect(result.endpoints).toHaveLength(1);
  expect(result.endpoints[0]?.bindings.map((b) => b.deviceKey)).toEqual(["B1"]);
  expect(result.skipped).toEqual([
    { rtuId: "rtu-B2", rtuCode: "B2", reason: "endpoint-organization-conflict", detail: "bacnet://10.0.0.9:47808" },
  ]);
}

/** An MQTT plan is the same whether or not a hybrid factory is registered. */
export function assertAnMqttPlanIsUnchangedBesideAHybridFactory(): void {
  const mqttOnly = () => makeOptions({ lookup: (p: IngestProtocol) => (p === "mqtt" ? mqttFactory : undefined) });
  const rows = [row({ connection_config: { pollIntervalMs: 2_000 } })];
  const before = planEndpoints(rows, mqttOnly());
  const after = planEndpoints(rows, options());
  expect(after).toEqual(before);
  const plan = only(after);
  expect(plan.pollIntervalMs).toBeNull();
  expect(plan.configFingerprint).toBe("");
}
