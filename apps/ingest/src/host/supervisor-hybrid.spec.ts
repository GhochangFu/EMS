import { z } from "zod";

import type { AdapterHealth, SourceSample } from "@bms/shared/ingest";

import type { AdapterContext, HybridIngestAdapter, IngestAdapterFactory } from "../adapter/types.js";
import type { EndpointPlan } from "./bindings.js";
import { createSupervisor } from "./supervisor.js";
import {
  makeFakeScheduler,
  makeMemoryBuffer,
  makePlan,
  nextTick,
  sample,
  stopSupervisor,
} from "./supervisor.spec.js";

/**
 * `F1.3` plan T3.4 / ADR 0016 Amendment 11 (b) — the host runs the push sink
 * and the poll loop for one hybrid endpoint, and its health and restart follow
 * the poll rules, not the push ones.
 *
 * Its own file: `supervisor.spec.ts` sits at the 1,000-line cap. The fake
 * scheduler, the plan and the memory buffer are that file's, shared rather
 * than copied; the scripted adapter is this file's, because that one's mode
 * parameter is `"push" | "poll"`.
 */

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

/** The plan's interval; the scripted adapter's own default is 60,000. */
/** Not a backoff step (1, 2, 4 s), so the backoff filters below cannot mistake it for one. */
const PLAN_INTERVAL_MS = 2_500;
const ADAPTER_DEFAULT_MS = 60_000;
/** Distinct from every backoff step, so a health watch would be visible in the delays. */
const HEALTH_POLL_MS = 777;

/** A hybrid adapter whose connect, poll, emit and health the test drives. */
type ScriptedHybrid = {
  readonly adapter: HybridIngestAdapter<unknown, unknown>;
  finishConnect(): void;
  /** Resolves a pending `subscribe()`; a no-op unless the adapter was built with `deferSubscribe`. */
  finishSubscribe(): void;
  emit(samples: readonly SourceSample[]): void;
  finishPoll(samples: readonly SourceSample[]): void;
  failPoll(reason?: string): void;
  setHealth(state: AdapterHealth["state"], detail?: string): void;
  /** `connect`, `subscribe` and `poll`, in the order the host called them. */
  readonly calls: string[];
  readonly pollCalls: number;
  readonly maxInFlightPolls: number;
  readonly disconnects: number;
};

/**
 * `deferSubscribe` holds `subscribe()` open until the test resolves it, so a
 * host that does not await it before polling is visible; by default it
 * resolves at once, as Amendment 11 (b) says a hybrid adapter's should.
 */
function makeScriptedHybrid(options: { deferSubscribe?: boolean } = {}): ScriptedHybrid {
  let resolveConnect: (() => void) | null = null;
  let resolveSubscribe: (() => void) | null = null;
  let sink: ((samples: readonly SourceSample[]) => void) | null = null;
  let resolvePoll: ((samples: readonly SourceSample[]) => void) | null = null;
  let rejectPoll: ((error: Error) => void) | null = null;
  let health: AdapterHealth = { state: "disconnected" };
  const calls: string[] = [];
  const counts = { pollCalls: 0, inFlight: 0, maxInFlight: 0, disconnects: 0 };

  const adapter: HybridIngestAdapter<unknown, unknown> = {
    mode: "hybrid",
    defaultPollIntervalMs: ADAPTER_DEFAULT_MS,
    async connect(_context: AdapterContext<unknown, unknown>) {
      calls.push("connect");
      await new Promise<void>((resolve) => {
        resolveConnect = resolve;
      });
      health = { state: "connected" };
    },
    async disconnect() {
      counts.disconnects += 1;
    },
    health: () => health,
    async subscribe(emit) {
      calls.push("subscribe");
      sink = emit;
      if (options.deferSubscribe === true) {
        await new Promise<void>((resolve) => {
          resolveSubscribe = resolve;
        });
      }
    },
    async poll() {
      calls.push("poll");
      counts.pollCalls += 1;
      counts.inFlight += 1;
      counts.maxInFlight = Math.max(counts.maxInFlight, counts.inFlight);
      try {
        return await new Promise<readonly SourceSample[]>((resolve, reject) => {
          resolvePoll = resolve;
          rejectPoll = reject;
        });
      } finally {
        counts.inFlight -= 1;
      }
    },
  };

  return {
    adapter,
    calls,
    finishConnect: () => resolveConnect?.(),
    finishSubscribe: () => resolveSubscribe?.(),
    emit: (samples) => sink?.(samples),
    finishPoll: (samples) => resolvePoll?.(samples),
    failPoll: (reason = "no device answered") => rejectPoll?.(new Error(reason)),
    setHealth: (state, detail) => {
      health = detail === undefined ? { state } : { state, detail };
    },
    get pollCalls() {
      return counts.pollCalls;
    },
    get maxInFlightPolls() {
      return counts.maxInFlight;
    },
    get disconnects() {
      return counts.disconnects;
    },
  };
}

/** Hands out the scripted instances in order, then repeats the last — one per restart. */
function hybridFactory(instances: readonly ScriptedHybrid[]): IngestAdapterFactory {
  let index = 0;
  return {
    protocol: "bacnet",
    mode: "hybrid",
    configSchema: z.unknown(),
    deviceSchema: z.unknown(),
    endpointKey: () => "bacnet://10.0.0.9:47808",
    create: () => {
      const instance = instances[Math.min(index, instances.length - 1)];
      index += 1;
      return instance.adapter;
    },
  };
}

function hybridPlan(): EndpointPlan {
  return {
    ...makePlan(),
    protocol: "bacnet",
    endpointKey: "bacnet://10.0.0.9:47808",
    pollIntervalMs: PLAN_INTERVAL_MS,
    pollIntervalUsesDefault: false,
  };
}

type Logged = { level: string; message: string; fields: Record<string, unknown> | undefined };

/** Starts one hybrid supervisor over the given instances. */
function startHybrid(instances: readonly ScriptedHybrid[]) {
  const fake = makeFakeScheduler();
  const written: SourceSample[] = [];
  const logged: Logged[] = [];
  const record = (level: string) => (message: string, fields?: Record<string, unknown>) => {
    logged.push({ level, message, fields });
  };
  const supervisor = createSupervisor({
    factory: hybridFactory(instances),
    plan: hybridPlan(),
    logger: { info: record("info"), warn: record("warn"), error: record("error") },
    buffer: makeMemoryBuffer(),
    scheduler: fake.scheduler,
    random: () => 0.5,
    timings: { healthPollMs: HEALTH_POLL_MS },
    writeSamples: async (samples) => {
      written.push(...samples.map((one) => one.sample));
    },
  });
  supervisor.start();
  return { supervisor, fake, written, logged };
}

/** Connects `scripted` and lets the host reach its first `poll()`. */
async function connect(scripted: ScriptedHybrid): Promise<void> {
  await nextTick();
  scripted.finishConnect();
  await nextTick();
  await nextTick();
}

/**
 * H1: `subscribe` once, after `connect`, and the first `poll` only after
 * `subscribe` has resolved — the host awaits it (Amendment 11 (b)).
 */
export async function assertSubscribeRunsOnceBetweenConnectAndTheFirstPoll(): Promise<void> {
  const scripted = makeScriptedHybrid({ deferSubscribe: true });
  const { supervisor, fake } = startHybrid([scripted]);
  await connect(scripted);
  await fake.flush(1);
  assert(
    scripted.calls.join(",") === "connect,subscribe" && scripted.pollCalls === 0,
    `no poll may start while subscribe() is pending; saw ${scripted.calls.join(",")}`,
  );
  scripted.finishSubscribe();
  await nextTick();
  await nextTick();
  assert(
    scripted.calls.join(",") === "connect,subscribe,poll",
    `the host must connect, subscribe, then poll; saw ${scripted.calls.join(",")}`,
  );
  scripted.finishPoll([sample(1)]);
  await nextTick();
  await fake.flush(2);
  scripted.finishPoll([sample(2)]);
  await nextTick();
  await fake.flush(2);
  const subscribes = scripted.calls.filter((call) => call === "subscribe").length;
  assert(subscribes === 1, `subscribe must be called once per instance, saw ${subscribes}`);
  assert(scripted.pollCalls >= 2, `the poll loop must keep reading, saw ${scripted.pollCalls} poll(s)`);
  await stopSupervisor(supervisor, fake);
}

/** H2: the plan's interval between polls, and never two polls at once. */
export async function assertPollsArePacedByThePlanAndNeverOverlap(): Promise<void> {
  const scripted = makeScriptedHybrid();
  const { supervisor, fake } = startHybrid([scripted]);
  await connect(scripted);
  const before = fake.delays.length;
  scripted.finishPoll([sample(1)]);
  await nextTick();
  await nextTick();
  const after = fake.delays.slice(before);
  assert(after.includes(PLAN_INTERVAL_MS), `the plan's ${PLAN_INTERVAL_MS} must be the sleep, saw ${after.join(",")}`);
  assert(!after.includes(ADAPTER_DEFAULT_MS), `the adapter default must not be slept, saw ${after.join(",")}`);
  // A push that arrives while the host sleeps must not start a read.
  scripted.emit([sample(9)]);
  await nextTick();
  assert(scripted.pollCalls === 1, `no second poll before the sleep ends, saw ${scripted.pollCalls}`);
  await fake.flush(2);
  assert(scripted.pollCalls === 2, `the next poll starts after the sleep, saw ${scripted.pollCalls}`);
  assert(scripted.maxInFlightPolls === 1, `two poll() calls overlapped (${scripted.maxInFlightPolls})`);
  await stopSupervisor(supervisor, fake);
}

/** H3: a pushed sample and a polled sample both reach the write seam. */
export async function assertPushedAndPolledSamplesAreBothWritten(): Promise<void> {
  const scripted = makeScriptedHybrid();
  const { supervisor, fake, written } = startHybrid([scripted]);
  await connect(scripted);
  scripted.emit([sample(11)]);
  scripted.finishPoll([sample(22, "RTU-2")]);
  await nextTick();
  await fake.flush(2);
  const values = written.map((one) => one.value);
  assert(values.includes(11), `the pushed sample must be written, saw ${values.join(",")}`);
  assert(values.includes(22), `the polled sample must be written, saw ${values.join(",")}`);
  await stopSupervisor(supervisor, fake);
}

/**
 * H4: a rejected poll with `health()` `disconnected` restarts the
 * adapter; the restart runs `connect` and `subscribe` again; and the old
 * instance's sink is refused once it has been superseded.
 */
export async function assertADisconnectedHybridRestartsAndItsOldSinkIsRefused(): Promise<void> {
  const first = makeScriptedHybrid();
  const second = makeScriptedHybrid();
  const { supervisor, fake, written } = startHybrid([first, second]);
  await connect(first);
  first.setHealth("disconnected", "socket error");
  first.failPoll("no device answered");
  await nextTick();
  await nextTick();
  assert(first.disconnects === 1, `the dead instance must be disconnected once, saw ${first.disconnects}`);
  await fake.flush(1);
  await connect(second);
  assert(
    second.calls.join(",") === "connect,subscribe,poll",
    `the restart must connect and subscribe again; saw ${second.calls.join(",")}`,
  );
  first.emit([sample(66)]);
  second.finishPoll([sample(77)]);
  await nextTick();
  await fake.flush(2);
  const values = written.map((one) => one.value);
  assert(!values.includes(66), `an emit from a superseded instance was written: ${values.join(",")}`);
  assert(values.includes(77), `the live instance's poll must be written, saw ${values.join(",")}`);
  await stopSupervisor(supervisor, fake);
}

/** Fails the first poll of each instance in turn with `disconnected`. */
async function failFirstPolls(instances: readonly ScriptedHybrid[], fake: { flush(rounds?: number): Promise<void> }) {
  for (const scripted of instances) {
    await connect(scripted);
    scripted.setHealth("disconnected", "socket error");
    scripted.failPoll("no device answered");
    await nextTick();
    await nextTick();
    await fake.flush(1);
  }
}

function backoffSteps(delays: readonly number[]): number[] {
  return delays.filter((ms) => ms === 1_000 || ms === 2_000 || ms === 4_000);
}

/**
 * H5: the backoff is not reset by `connect` (a UDP connect cannot fail, so a
 * reset there would re-dial a dark endpoint every second) …
 */
export async function assertConnectDoesNotResetTheBackoff(): Promise<void> {
  const instances = [1, 2, 3, 4].map(() => makeScriptedHybrid());
  const { supervisor, fake } = startHybrid(instances);
  await failFirstPolls(instances.slice(0, 3), fake);
  const steps = backoffSteps(fake.delays);
  assert(
    JSON.stringify(steps) === JSON.stringify([1_000, 2_000, 4_000]),
    `three restarts must back off 1 s, 2 s, 4 s; saw ${fake.delays.join(",")}`,
  );
  await stopSupervisor(supervisor, fake);
}

/** H6: … and IS reset by the first good poll. */
export async function assertAGoodPollResetsTheBackoff(): Promise<void> {
  const instances = [1, 2, 3].map(() => makeScriptedHybrid());
  const [first, second] = instances as [ScriptedHybrid, ScriptedHybrid];
  const { supervisor, fake } = startHybrid(instances);
  await failFirstPolls([first], fake);
  await connect(second);
  second.finishPoll([sample(1)]);
  await nextTick();
  await fake.flush(1);
  await nextTick();
  second.setHealth("disconnected", "socket error");
  second.failPoll("no device answered");
  await nextTick();
  await nextTick();
  const steps = backoffSteps(fake.delays);
  assert(
    JSON.stringify(steps) === JSON.stringify([1_000, 1_000]),
    `a good poll must reset the backoff; saw ${fake.delays.join(",")}`,
  );
  await stopSupervisor(supervisor, fake);
}

/** H7: `watchPushHealth` does not run — a `disconnected` between polls restarts nothing by itself. */
export async function assertNoPushHealthWatchRuns(): Promise<void> {
  const first = makeScriptedHybrid();
  const second = makeScriptedHybrid();
  const { supervisor, fake } = startHybrid([first, second]);
  await connect(first);
  first.setHealth("disconnected", "socket error");
  await fake.flush(3);
  assert(!fake.delays.includes(HEALTH_POLL_MS), `a push health watch ran: delays ${fake.delays.join(",")}`);
  assert(first.disconnects === 0, `a health read between polls must not restart, saw ${first.disconnects}`);
  assert(second.calls.length === 0, `no second instance may connect, saw ${second.calls.join(",")}`);
  await stopSupervisor(supervisor, fake);
}

/** H8: the "endpoint connected" line carries the resolved `pollIntervalMs`. */
export async function assertTheConnectedLineCarriesTheInterval(): Promise<void> {
  const scripted = makeScriptedHybrid();
  const { supervisor, fake, logged } = startHybrid([scripted]);
  await connect(scripted);
  const line = logged.find((one) => one.message === "endpoint connected");
  assert(line !== undefined, "an endpoint connected line must be logged");
  assert(
    line?.fields?.pollIntervalMs === PLAN_INTERVAL_MS,
    `the connected line must carry pollIntervalMs ${PLAN_INTERVAL_MS}, saw ${JSON.stringify(line?.fields)}`,
  );
  await stopSupervisor(supervisor, fake);
}
