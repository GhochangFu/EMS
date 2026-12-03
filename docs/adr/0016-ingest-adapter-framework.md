# ADR 0016 — Ingest adapter framework (`IngestAdapter`, pluggable)

## Status

Accepted (2026-08-04). Backlog item `F1.1` (Wave 0, P0, ⭐ enabler, 4–5).

All eight questions raised during drafting are resolved — see **Resolved
decisions**. Two were settled by querying the database rather than by opinion,
and one of those corrects a claim made in the Context below.

This ADR freezes an interface. `F1.2` (Modbus TCP/RTU), `F1.3` (BACnet),
`F1.4` (OPC-UA), `F1.5` (SNMP/REST) and `F1.6` (DCS) are planned as a parallel
agent fan-out in which each implements *this* interface in *its own* file
(`docs/BACKLOG.md` §1b slot 6). Everything below is written for that reader.

Per AGENTS.md §10 the corresponding `chore(agents):` edit — §2 stack table row,
§6 wording, `docs/roadmap.md` — is **owed separately** and does not ride along
in the feature PR. This follows the precedent set by ADR 0013 and ADR 0014.

## Context

### What exists today

`apps/ingest` is the one real adapter in the repository: a 234-line
`src/index.js` that subscribes to ThinkIoT MQTT over TLS for the PHE pilot and
writes `telemetry.point_values` + `pg_notify('bms_telemetry', …)` (ADR 0007).
It is **live** — the `ingest` / `pilot` / `phe` compose profiles run it.

Read as a design document, `index.js` already contains every piece the
framework needs, fused into one file with no seams:

| Concern | Where it lives today | Where it belongs |
| --- | --- | --- |
| Binding query (`rtus` ⋈ `assets` ⋈ `asset_points` ⋈ `rtu_connection_configs`) | `loadMapping()`, hardcoded `source_type = 'mqtt'` | host |
| Credential decrypt | `rtu-config.js` `resolveMqttConnection()` | host |
| Transport (connect/subscribe/reconnect) | `mqtt.connect()` in `main()` | **adapter** |
| Payload parse (`dev_id`, `values`, `ts`) | `parsePayload()` | **adapter** |
| `source_data_key → (assetId, pointKey, unit)` | inline in `handleMessage()` | host |
| Insert + NOTIFY chunking | `handleMessage()` / `chunkReadings()` | host |
| Health endpoint | inline `http.createServer` | host |

### One connection can serve many RTUs

> **Correction applied at acceptance.** An earlier draft of this section claimed
> the pilot *already* multiplexes several RTUs onto one topic. It does not. The
> database was queried at acceptance:
>
> ```
> mqtt_rtus | distinct_topics
>         1 |               1
> ```
>
> Every seeded RTU carries its own topic (`Airsprint-1051/Data/<devid>`), and
> `apps/ingest/src/index.js:81` filters to `source_type = 'mqtt'`, of which there
> is exactly one — consistent with ADR 0007's "one pilot RTU only". The
> `new Set(...)` de-duplication is **defensive, not currently load-bearing**.
>
> The design conclusion below stands, but on forward-looking grounds rather than
> on evidence from the pilot. Do not cite the pilot as proof.

The ingest host routes by device *inside* the message handler today:

- `const topics = [...new Set(topicByRtu.values())]` — the `Set` anticipates
  topic sharing even though the current data does not exhibit it.
- One `mqtt.connect()` and one `client.on("message")` serve every subscription.
- `mappingByRtu.get(parsed.devId)` — a message is attributed to an RTU by
  matching the payload's `dev_id` against `rtus.rtu_code`, not by topic.

The real justification for endpoint-as-unit-of-supervision is protocol
mechanics, not the pilot: a **Modbus TCP gateway serves many slave unit ids over
one socket**, an **OPC-UA session carries many nodes**, and an SNMP agent
exposes many OIDs per host. A naive "one adapter instance per RTU" framework
forces either N connections to one endpoint or N instances each re-filtering
every message. Those are real costs for F1.2/F1.4/F1.5 on day one — which is
what makes the endpoint/device split worth freezing into the interface now,
while it is still free to change.

`chunkReadings()` in `apps/ingest/src/index.js` and
`chunkReadingsForNotify()` in `apps/sim/src/index.js` are the *same function*,
copy-pasted, with the same `MAX_NOTIFY_UTF8_BYTES = 7000` constant. A third
copy per protocol is the default outcome if F1.1 does not claim that code.

### Failure handling is currently absent, and it is load-bearing

Three lines set the bar this ADR has to clear:

- `main().catch((err) => { console.error(err); process.exit(1); })` — any
  startup fault kills the process.
- `handleMessage(topic, payload).catch(() => { /* logged via metrics in future sprint */ })`
  — every per-message failure is silently discarded.
- `setInterval(() => { loadMapping().catch(() => {}); }, 60000)` — binding
  reloads fail invisibly.

With one adapter and one RTU that is survivable. With six protocols under one
supervisor it is not: one misconfigured Modbus slave must not take down the PHE
pilot, and a silent `catch {}` per protocol is six independent silent-failure
classes — precisely what ADR 0014 was written to eliminate.

### Two structural facts that shape the design

1. **`apps/ingest` is plain JavaScript.** `.js` + JSDoc, no `tsconfig.json`, no
   build step. `package.json` is `"start": "node src/index.js"` and
   `apps/ingest/Dockerfile` ends `CMD ["pnpm", "start"]` with no compile stage.
   A "TypeScript interface" is therefore not free here — see Options A.
2. **`bms.protocol_catalog` does not exist in any database.** It is declared in
   `packages/db/src/schema/bms-schema.ts:216` but appears in **no** migration
   under `packages/db/drizzle/` and in **no** seed. `OnboardingProtocolService.listCatalog()`
   wraps its query in `try { … } catch { return []; }`, so the missing relation
   is swallowed and the catalog silently reads empty. This is the orphaned-artefact
   shape from ADR 0014 §Context, third instance. The registry designed below
   therefore **must not** treat that table as its source of truth.

### What downstream items need from this interface

`F1.7` (MQTT beyond one RTU), `F1.10` (backoff + 1 h disk buffer), `F1.11`
(ingest as the only `telemetry.*` writer), `F3.16` (device health / last-seen),
`F3.24` (agent-driven protocol onboarding with per-adapter discovery), `E5.4`,
`E6.1` and `E7.2` all list `F1.1` as a dependency. Each is a place where a
missing seam becomes an interface break later. They are accounted for
explicitly in the Decision.

## Options considered

### A. Language of the adapter layer

**A1 — JSDoc only, stay pure JS.** Zero build change, Dockerfile untouched,
`node src/index.js` keeps working. But a `@implements` annotation is enforced
by nothing unless `checkJs` is wired into CI, and even then the ergonomics for
five cold agents writing five adapters are poor. An interface that the compiler
does not check is not frozen; it is a suggestion.

**A2 — TypeScript adapter layer, compiled to `dist/`. Recommended.**
`strict: true` and "no `any`" (AGENTS.md §4.1) become enforceable, the fan-out
agents get red squiggles instead of runtime surprises, and every other package
in the repo is already TS — including `apps/ingest/vitest.config.ts`, which is
a `.ts` file typechecked by the root `typecheck:tests` script today. Cost: a
`tsconfig.json`, a `typescript` devDependency in `apps/ingest` (exact precedent:
`packages/shared/package.json`), a `build` script, and one added
`RUN pnpm build` line in the Dockerfile.

The Dockerfile cost is the reason to choose A2 rather than fear it: adding the
build **before** the unchanged `CMD` means a compile error fails at *image build*
time, loudly, before deployment — rather than at runtime on the pilot. The
failure mode moves in the right direction.

**A3 — TS with `tsx` at runtime.** Rejected: adds a transpiler to a production
container to avoid a 30-second build step.

### B. Push versus poll — the central problem

**B1 — Two unrelated interfaces (`PushAdapter`, `PollAdapter`).** The host
ends up with two supervisors, two backoff implementations, two health paths.
F1.10 (backoff + buffering) would then have to be built twice.

**B2 — One interface where everything is poll; push adapters buffer
internally and drain on `poll()`.** Uniform, but it makes MQTT — the one
adapter that actually works today — the awkward case, adds latency to the
push path, and pushes an unbounded internal queue into every push adapter.
Exactly the "bolted on" outcome to avoid.

**B3 — One base contract plus a `mode` discriminant; the host owns every
timer. Recommended.** All adapters share `connect` / `disconnect` / `health`.
`mode: "push"` adds `subscribe(emit)`; `mode: "poll"` adds
`defaultPollIntervalMs` + `poll()`. The **host** runs the poll loop, the
overlap guard, the backoff, the jitter and the bounded queue. No adapter owns
a timer.

The discriminant is an explicit literal field, not duck-typing on which method
exists — so the host narrows the union at compile time and a fan-out agent
cannot half-implement both halves.

Checked against all six planned adapters: MQTT push · OPC-UA subscription push ·
Modbus TCP/RTU poll · SNMP poll · REST poll · BACnet/IP poll (COV is a later
push variant) · DCS/SCADA either, declared per deployment. Neither half is a
special case for its own protocols.

### C. Adapter registration

**C1 — Filesystem scan / dynamic `import()` of `adapters/*.js`.** Looks
pluggable; is a silent-failure generator. A typo'd filename yields a protocol
that is simply absent at runtime with no compile error — the orphaned-spec and
orphaned-migration pattern this repo has now shipped three times.

**C2 — DB-driven from `bms.protocol_catalog`.** Attractive on paper and the
table already has an `ingest_wired` boolean. Rejected on evidence: the table
has no migration and no seed (Context §2), and a runtime registry keyed on a
row someone can edit is a way to break ingest from a SQL prompt.

**C3 — Static map in `apps/ingest`, keyed on the protocol union, checked with
`satisfies`. Recommended.** One explicit object literal; adding an adapter is a
one-line diff; the compiler rejects an unknown key. `protocol_catalog` becomes
*metadata seeded from* this map (documentation for the onboarding UI), never
the runtime source of truth.

## Decision

### 1. The interface

`packages/shared/src/ingest.ts` — **data contracts** (needed outside ingest,
because F3.24's onboarding UI and the admin screens describe protocols and
their config shapes):

```ts
/** Protocols an ingest adapter can serve. Must remain a subset of `OnboardingProtocol`. */
export const INGEST_PROTOCOLS = [
  "mqtt",
  "modbus_tcp",
  "bacnet",
  "opc_ua",
  "snmp",
  "rest_poller",
] as const;

export type IngestProtocol = (typeof INGEST_PROTOCOLS)[number];

/** Compile-time drift guard: every ingest protocol must be expressible in onboarding. */
const _ingestProtocolsAreOnboardable: readonly OnboardingProtocol[] = INGEST_PROTOCOLS;

/** Whether the host drives the adapter (poll) or the adapter drives the host (push). */
export type AdapterMode = "push" | "poll";

/** One raw reading, keyed as the *device* names it (`bms.asset_points.source_data_key`). */
export type SourceSample = {
  readonly sourceKey: string;
  readonly value: number;
  /**
   * Which device produced this, when one adapter instance serves several
   * (MQTT `dev_id`, Modbus unit id, OPC-UA node prefix). Required when the
   * instance has more than one binding; omit when it has exactly one.
   */
  readonly deviceKey?: string;
  /** Device timestamp where the protocol carries one; host substitutes receive time otherwise. */
  readonly at?: Date;
  /** Protocol quality flag. `false` → host discards the sample and counts it. */
  readonly good?: boolean;
};

/** Operator-facing adapter state. Never carries secrets. */
export type AdapterHealth = {
  readonly state: "connected" | "degraded" | "disconnected";
  readonly detail?: string;
  readonly lastSampleAt?: Date;
};

/** One point an adapter can offer during onboarding (F3.24). */
export type DiscoveredPoint = {
  readonly sourceKey: string;
  readonly label?: string;
  readonly unit?: string;
  readonly sampleValue?: number;
};
```

`apps/ingest/src/adapter/types.ts` — the **behavioural interface**. It stays in
`apps/ingest` because nothing outside `apps/ingest` implements or invokes it:

```ts
import type { ZodType } from "zod";

import type {
  AdapterMode,
  AdapterHealth,
  DiscoveredPoint,
  IngestProtocol,
  SourceSample,
} from "@bms/shared/ingest";

/** Minimal logger the host binds to `{ rtuCode, protocol }`. Adapters must use only this. */
export type AdapterLogger = {
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
};

/** One device served by an adapter instance. */
export type RtuBinding<TDevice> = {
  readonly rtuId: string;
  readonly rtuCode: string;
  /** How the device identifies itself on the wire; matches `SourceSample.deviceKey`. */
  readonly deviceKey: string;
  /** Validated per-device config (MQTT topic, Modbus unit id, OPC-UA node prefix). */
  readonly device: TDevice;
  /** `source_data_key`s this RTU is mapped for; adapters may use it to scope a read set. */
  readonly sourceKeys: readonly string[];
};

/** Everything an adapter is given. It must not reach outside this object for state. */
export type AdapterContext<TConfig, TDevice> = {
  readonly protocol: IngestProtocol;
  /** Identity of the endpoint this instance serves — the host's grouping key. */
  readonly endpointKey: string;
  /** Validated connection-level config. Non-secret by definition. */
  readonly config: TConfig;
  /** Plaintext endpoint secrets, decrypted by the host. Never log, never echo, never persist. */
  readonly credentials: Readonly<Record<string, string>>;
  /** Devices on this endpoint. Exactly one for connection-per-device protocols. */
  readonly bindings: readonly RtuBinding<TDevice>[];
  readonly logger: AdapterLogger;
  /** Aborted on shutdown or supervisor restart. Long operations must honour it. */
  readonly signal: AbortSignal;
};

/** Lifecycle every adapter shares, regardless of mode. */
type IngestAdapterBase<TConfig, TDevice> = {
  /** Establishes the transport. Must reject rather than throw synchronously. */
  connect(context: AdapterContext<TConfig, TDevice>): Promise<void>;
  /** Releases the transport. Must be idempotent and must not reject. */
  disconnect(): Promise<void>;
  /** Synchronous, cheap, never throws — callable before connect and after disconnect. */
  health(): AdapterHealth;
  /** Optional point discovery for F3.24 onboarding. Omit when the protocol cannot browse. */
  discover?(): Promise<readonly DiscoveredPoint[]>;
};

export type PushIngestAdapter<TConfig, TDevice> = IngestAdapterBase<TConfig, TDevice> & {
  readonly mode: "push";
  /** Attaches the sink. Resolves once the subscription is established. */
  subscribe(emit: (samples: readonly SourceSample[]) => void): Promise<void>;
};

export type PollIngestAdapter<TConfig, TDevice> = IngestAdapterBase<TConfig, TDevice> & {
  readonly mode: "poll";
  /** Cadence floor. The host may widen it under backoff; it never shortens it. */
  readonly defaultPollIntervalMs: number;
  /** One complete read cycle across every binding. The host guarantees no overlap. */
  poll(): Promise<readonly SourceSample[]>;
};

export type IngestAdapter<TConfig = unknown, TDevice = unknown> =
  | PushIngestAdapter<TConfig, TDevice>
  | PollIngestAdapter<TConfig, TDevice>;

/** What an adapter module default-exports; the host builds one instance per endpoint. */
export type IngestAdapterFactory<TConfig = unknown, TDevice = unknown> = {
  readonly protocol: IngestProtocol;
  readonly mode: AdapterMode;
  /** Zod schema for the connection-level slice of `config` JSONB. Validated before `connect`. */
  readonly configSchema: ZodType<TConfig>;
  /** Zod schema for the per-device slice. Validated per binding before `connect`. */
  readonly deviceSchema: ZodType<TDevice>;
  /**
   * Grouping key. Return the connection identity (`host:port`) when one
   * connection serves many devices; return `rtuId` when each device needs its
   * own connection. This single function replaces a `scope` flag — the flag
   * would only ever be derivable from it.
   */
  endpointKey(config: TConfig, rtuId: string): string;
  /** Lets F3.24 filter for browsable protocols without constructing an instance. */
  readonly supportsDiscovery?: boolean;
  create(): IngestAdapter<TConfig, TDevice>;
};
```

**The unit of supervision is the endpoint, not the RTU.** The host groups
bindings by `(protocol, endpointKey(config, rtuId))` and creates **one adapter
instance per group**. MQTT returns `` `${host}:${port}` `` and gets one
connection serving every PHE RTU — matching the pilot's actual behaviour rather
than fighting it. A REST poller returns `rtuId` and gets one instance per
device. Modbus TCP may return either, per gateway topology, without a
framework change.

Correspondingly, `config` is split: `configSchema` validates the
connection-level slice (host, port, timeouts), `deviceSchema` the per-device
slice (MQTT topic, Modbus unit id, OPC-UA node prefix). This is the split the
data already has — `rtus.mqtt_topic` is per-RTU while broker host/port is not.

Test seams are provided by a second, named export per adapter rather than by a
generic dependency slot on the factory — see §9.

### 2. Adapters never touch Postgres

This is the clause that makes the fan-out safe, and it is a hard contract term,
not a guideline.

An adapter's total output is `SourceSample[]`. The **host** owns the
`source_data_key → (assetId, pointKey, unit)` lookup, the batched
`INSERT … ON CONFLICT` into `telemetry.point_values`, the
`pg_notify('bms_telemetry', …)` chunking (the single deduplicated
`chunkReadings` implementation), the timestamp fallback, and the counters.

Consequences that follow directly:

- Six adapters cannot produce six different write paths or six different
  NOTIFY chunkers.
- An adapter unit test needs a fake transport, not a database (§9).
- `F1.11` — "formalise ingest normaliser as the only `telemetry.*` writer" —
  becomes a one-module change rather than a six-module migration.
- `apps/sim` can adopt the same normaliser later without touching adapters.

### 3. Registration, discovery and binding to an RTU

`apps/ingest/src/adapter/registry.ts`:

```ts
const ADAPTERS = {
  mqtt: mqttAdapterFactory,
  // F1.2 adds `modbus_tcp:`, F1.4 `opc_ua:`, F1.5 `snmp:`/`rest_poller:`, F1.6 its own.
} satisfies Partial<Record<IngestProtocol, IngestAdapterFactory>>;
```

`Partial<Record<…>>` because most protocols have no adapter yet; `satisfies`
because an unknown key must be a compile error.

**This file is the one file every fan-out agent touches.** Each adds exactly
one line and one import. Keep the keys alphabetically ordered so a merge
conflict is a one-line, mechanically resolvable conflict. It is called out
here because `docs/build-operating-model.md` §3 forbids two agents editing the
same file — this is the single, deliberate, minimal exception.

**Binding.** `bms.rtus.ingest_enabled = true` remains the on/off switch.
Protocol resolution is:

```
protocol := rtu_connection_configs.protocol ?? rtus.source_type
```

with the `LEFT JOIN` the pilot query already uses, because the pilot RTU may
have no config row. If the resolved protocol is not a key of `ADAPTERS`, the
host logs it **once per RTU per process** and skips that RTU. It never throws.

**Where protocol-specific config lives.** `bms.rtu_connection_configs.config`
(JSONB, ADR 0012). The host reads it once per RTU and validates it twice — the
connection slice with `configSchema`, the device slice with `deviceSchema` —
before `connect`. No new columns on `bms.rtus` for any protocol, ever;
`mqtt_topic`, `station_code` and `external_rtu_id` are grandfathered, not a
pattern.

`deviceKey` resolves to `rtus.rtu_code`, which is what the PHE payload's
`dev_id` is already matched against in `mappingByRtu.get(parsed.devId)`. No new
column, no new concept — the existing routing key, named.

**F1.1 introduces no migration.** `mqtt_topic` lives as a column on `bms.rtus`,
so during the strangler phase the host applies one compatibility shim, scoped
to `protocol === "mqtt"` only, when assembling the device slice:

```
device := { topic: rtus.mqtt_topic, ...(config.device ?? {}) }
```

so a written `device.topic` wins once it exists. Backfilling it and retiring the
column is owed follow-up, not F1.1 — keeping this enabler out of the
migration-review path entirely.

### 4. Credential seam (ADR 0012)

ADR 0012 §4: decryption happens only in ingest runtime. The exact seam:

1. Host selects `config`, `credentials_ciphertext`, `credentials_iv` in the
   binding query — the join `loadMapping()` already performs.
2. Host decrypts via the **existing, unmodified** `decryptCredentials()` in
   `apps/ingest/src/rtu-config.js`, which is the file ADR 0012 established and
   the only ingest file with a CI-wired test.
3. Host narrows the decrypted object with a Zod schema and passes it as
   `context.credentials` — already plaintext — to `connect()`.

Therefore:

- An adapter never sees ciphertext, an IV, a key version, or
  `CREDENTIAL_ENCRYPTION_KEY`.
- An adapter never reads `process.env` for a secret **or** for a connection
  setting. Everything arrives via `context`. New adapters get **no environment
  fallback at all**.
- `MQTT_USERNAME` / `MQTT_PASSWORD` remain as a pilot-era compatibility path
  for the MQTT adapter only, because the pilot RTU may currently have no
  `rtu_connection_configs` row. It is retired in the cutover commit (§6), not
  extended to any other protocol.
- `context.credentials` must not appear in `health().detail`, in any
  `context.logger` call, or in a thrown `Error` message (AGENTS.md §9.6). §9
  makes this a mechanically asserted conformance test, not a review note.

### 5. Error handling, backoff, and what an adapter must NOT do

**Host: one supervisor per endpoint.** Each `(protocol, endpointKey)` group
gets an independent supervisor. A supervisor that fails restarts only its own
adapter instance. Sibling endpoints — including the live PHE MQTT broker
connection — are untouched by another protocol's failure. This is the direct
replacement for today's `main().catch(… process.exit(1))`.

The blast radius of a failure is therefore *the endpoint*, which for
connection-per-device protocols is exactly one RTU, and for multiplexed
protocols is the set of RTUs that genuinely share a connection and would have
failed together anyway. Enumerating that set in `health()` is what F3.16
(device health / last-seen) consumes.

Concrete numbers, stated so five agents do not invent five policies (the host
implements all of it; adapters implement none of it):

| Parameter | Value |
| --- | --- |
| Reconnect backoff | exponential, base 1 s, factor 2, cap 60 s |
| Jitter | ±20%, full-random within the band |
| `connect()` timeout | 30 s, then `signal` aborts and the supervisor backs off |
| `disconnect()` timeout | 5 s, then the supervisor abandons the instance |
| Poll overlap | forbidden — next tick is scheduled only after `poll()` settles |
| Consecutive poll failures before `degraded` | 3 |
| In-memory sample queue | bounded, default 10 000 samples, drop-oldest with a counter |
| Disk buffering | ~~out of scope — `F1.10`~~ **in scope since Amendment 4 (2026-09-06):** spill on write failure, 1 h by receipt time and 256 MiB host-wide, oldest-first replay after live |

The host installs `process.on("unhandledRejection")` and
`process.on("uncaughtException")` handlers that log and mark the owning
supervisor unhealthy. The process exits only on a genuinely
process-wide fault (loss of the Postgres pool), never on an adapter fault.

**An adapter MUST NOT:**

1. Call `process.exit()`, `process.abort()`, or register any `process.on(…)`
   handler. Process lifetime is the host's.
2. Open a Postgres connection, import `pg`, or write anything to `telemetry.*`
   or `bms.*` (§2, and `F1.11`).
3. Read `process.env` — for credentials, hosts, ports, intervals or anything
   else. `context` is the only input.
4. Own a timer. No `setInterval`, no self-scheduling `setTimeout` poll loop, no
   `while (true)`. The host owns cadence (Options B3).
5. Throw synchronously from `health()`, or return a `detail` derived from
   credentials.
6. Block the event loop: no synchronous I/O, no busy-wait, no unbounded
   synchronous parse of an arbitrarily large payload.
7. Buffer without bound. Anything an adapter cannot hand over promptly it must
   drop and count. The bounded queue is the host's.
8. Call `emit` before `subscribe()` resolves, or after `disconnect()` is called.
9. Swallow errors silently — the `catch {}` in today's `index.js` is the
   anti-pattern. Reject, or log through `context.logger` with a reason.
10. Use `console.*` (AGENTS.md §4.5) or log a full payload containing PII
    (§9.6).

**A failing adapter's blast radius is exactly one endpoint.** That sentence is
the acceptance criterion for the whole error-handling section.

### 6. Migrating the live PHE pilot — strangler, not rewrite

Requirement: the pilot must not be at risk at any point.

**Commit 1 — toolchain, additive.** Add `apps/ingest/tsconfig.json`
(`strict: true`, `allowJs: true`, `checkJs: false`, `outDir: dist`),
`typescript` devDependency, `"build": "tsc -p tsconfig.build.json"`. `"start"`
is **unchanged** (`node src/index.js`). `tsconfig.build.json` excludes
`src/index.js` and `src/**/*.test.js`. `src/index.js` is not edited — not one
line. Dockerfile gains `RUN pnpm build` **before** the existing
`CMD ["pnpm", "start"]`, so a compile fault fails the image build, not the
running pilot.

**Commit 2 — the framework, alongside.** `src/adapter/` (types, registry,
conformance spec), `src/host/` (binding query, credential resolution,
normaliser, NOTIFY chunker, supervisor, health server), `src/main.ts` as the
new entry, and `src/adapters/mqtt.ts` — the MQTT adapter, whose body is
`parsePayload()` and the `mqtt.connect()` block lifted out of `index.js` with
their logic intact. New script `"start:host": "node dist/main.js"`.
`src/index.js` still untouched and still what `pnpm start` runs.

**Commit 3 — verify in parallel.** Run `start:host` against the pilot database
alongside the legacy process. Both write the same rows through
`ON CONFLICT (time, asset_id, point_key) DO UPDATE` — which the existing
`handleMessage()` already uses — so concurrent *writes* are idempotent, not
corrupting.

**Concurrent `pg_notify` is not.** `telemetry-notify.service.ts` holds a
`LISTEN bms_telemetry` and fans every payload to Socket.IO clients, so two
processes notifying would deliver every PHE reading to the live dashboards
twice. The new host therefore starts with `INGEST_NOTIFY=off`: it writes and
counts but does not notify. The flag lives in `main.ts`, so `index.js` is still
never edited. Compare row counts, timestamps and per-RTU sample rates over the
window, then set `INGEST_NOTIFY=on` and flip the compose `ingest` service to
`command: ["pnpm", "start:host"]` in the same step, stopping the legacy
process. **No image rebuild, no code edit, and reverting is deleting one
compose line.**

The suppression flag is deleted in commit 4 — it must not survive as a
permanent way to run ingest with realtime silently off.

**Commit 4 — cutover, after the pilot is confirmed.** Delete `src/index.js`,
point `"start"` at `dist/main.js`, remove the compose `command:` override,
delete the `INGEST_NOTIFY` flag, and retire the `MQTT_USERNAME` /
`MQTT_PASSWORD` fallback once the pilot RTU has a `rtu_connection_configs` row.

`rtu-config.js` is **reused with zero logic changes** throughout. It keeps its
`resolveMqttConnection()` export so `rtu-config.test.js` — the one ingest test
CI runs today, and part of the `test:onboarding` substring filter — keeps
passing unmodified. The host imports `decryptCredentials()` and
`isCredentialKeyConfigured()` from it directly. Preserving that file preserves
both the ADR 0012 seam and the existing coverage contribution.

*Deviation noted:* an `INGEST_HOST_ENABLED` env flag was considered instead of
a separate entrypoint. Rejected — a runtime flag requires adding a branch
*inside* `index.js`, the live file. A separate entrypoint achieves the same
gate with zero edits to the live path, which is strictly safer.

### 7. New-adapter author checklist

This is the contract for the F1.2 / F1.4 / F1.5 / F1.6 agents. Everything not
on this list is the host's job — if you find yourself writing it, stop.

- [ ] Add the protocol to `INGEST_PROTOCOLS` in `packages/shared/src/ingest.ts`
      **only if absent**. `modbus_rtu` and `dcs` are not in the union yet.
- [ ] Create `apps/ingest/src/adapters/<protocol>.ts` — **one file**. Do not
      edit another adapter's file.
- [ ] Export a Zod `configSchema` (connection-level: host, port, timeouts) and
      a Zod `deviceSchema` (per-device: topic, unit id, node prefix). Non-secret
      fields only. Every field documented with a one-line JSDoc (AGENTS.md §4.1).
- [ ] Implement `endpointKey(config, rtuId)`. **Ask: does one connection serve
      several devices?** If yes, return the connection identity
      (`` `${config.host}:${config.port}` ``) — the host will hand you every
      binding on it. If each device needs its own connection, return `rtuId`.
      Getting this wrong is the one mistake that costs a broker N connections.
- [ ] Choose `mode` deliberately and declare it as a literal. If unsure:
      does the device call you, or do you call the device?
- [ ] Implement `connect` / `disconnect` / `health`, plus `subscribe` (push)
      **or** `defaultPollIntervalMs` + `poll` (poll). Never both halves.
      Serve **every** entry in `context.bindings`, not just the first.
- [ ] Emit `SourceSample[]` keyed by the **device's own** identifier. Set
      `deviceKey` whenever `context.bindings.length > 1`. Do not map to
      `point_key`. Do not touch `assetId`.
- [ ] Set `at` only when the protocol genuinely carries a device timestamp.
      Otherwise omit it — the host substitutes receive time.
- [ ] Take credentials and every connection setting from `context`. No
      `process.env`. No env fallback.
- [ ] Log only through `context.logger`. No `console.*`. No secrets, no full
      payloads.
- [ ] Own no timer, no process handler, no Postgres client, no unbounded queue.
- [ ] Honour `context.signal` in every await that can hang.
- [ ] Export a second, named factory taking an injected transport for tests:
      `export function createModbusTcpAdapter(transport: ModbusTransport = realTransport)`.
      The default-exported `IngestAdapterFactory.create()` calls it with no
      argument. This is how the adapter becomes testable without hardware.
- [ ] Add `<protocol>.spec.ts` (assertions) + `<protocol>.test.ts` (wrapper)
      per AGENTS.md §4.6. The wrapper must invoke
      `runAdapterContractTests(factory, fixtures)` **and** your
      protocol-specific cases.
- [ ] Register: one line in `apps/ingest/src/adapter/registry.ts`, keys
      alphabetical.
- [ ] `discover()` is optional. Implement it only if your protocol can browse
      (OPC-UA can; SNMP walk can; Modbus generally cannot). Set
      `supportsDiscovery: true` on the factory when you do, so F3.24 can filter
      without constructing an instance. F3.24 consumes both.
- [ ] **Your protocol library needs its own ADR** (AGENTS.md:160). Do not add a
      dependency in the adapter PR — see Dependencies.
- [ ] `pnpm typecheck && pnpm test:coverage` green, coverage not regressed.

### 8. Where the types live

Split, deliberately:

- **`packages/shared/src/ingest.ts`** — `IngestProtocol`, `INGEST_PROTOCOLS`,
  `AdapterMode`, `SourceSample`, `AdapterHealth`, `DiscoveredPoint`. These are
  consumed *outside* ingest: F3.24's onboarding agent and the `/admin/*` RTU
  screens need to name protocols and describe config shapes.
- **`apps/ingest/src/adapter/types.ts`** — `IngestAdapter`, `AdapterContext`,
  `RtuBinding`, `AdapterLogger`, `IngestAdapterFactory`. Nothing outside
  `apps/ingest` implements or calls these; exporting them would widen the
  shared surface for no consumer.

**Not appended to `packages/shared/src/index.ts`.** Two concrete reasons:

1. It is 818 lines against the 1000-line-per-file cap in AGENTS.md §4.5. The
   adapter types plus per-protocol config types would land it at or over the
   cap within the fan-out, and the ceiling would then be hit by whichever
   agent happened to go last.
2. `packages/shared/package.json` declares an `exports` map with only `"."`, so
   a new module needs an explicit subpath entry regardless. Given that the
   packaging work is unavoidable, spend it on a real module boundary rather
   than on growing a file that is already the package's single point of churn.

Two packaging details that will bite if missed:

- The new `"./ingest"` entry in the `exports` map needs **both** `import` and
  `require` conditions, mirroring the existing `"."` entry. `apps/sim`
  consumes `@bms/shared` through `createRequire(import.meta.url)`, so an
  `import`-only condition would break it.
- `ingest.ts` references `OnboardingProtocol` from `index.ts` while `index.ts`
  re-exports `ingest.ts`. Use `import type` — type-only imports are erased at
  emit, so there is no runtime cycle. If that ever becomes awkward, move
  `OnboardingProtocol` into `ingest.ts` and re-export it from `index.ts`
  instead.

### 9. Testability without hardware

- **Injected transport.** Each adapter's named factory takes its transport as a
  defaulted parameter (§7). Tests pass a fake; production passes nothing. No DI
  container, no module mocking, no `vi.mock` on a protocol library.
- **No database.** Adapters emit `SourceSample[]` and nothing else (§2), so
  every adapter test is pure in-memory.
- **A shared conformance suite — the highest-leverage artefact in F1.1.**
  `apps/ingest/src/adapter/adapter-contract.spec.ts` exports
  `runAdapterContractTests(factory, { validConfig, invalidConfig, validDevice, makeFakeTransport })`.
  Every adapter's `.test.ts` calls it. It asserts:
  - `factory.protocol` matches the registry key it is filed under;
  - `configSchema` accepts `validConfig` and rejects `invalidConfig`;
  - `health()` never throws — before `connect`, after `connect`, after
    `disconnect`;
  - `disconnect()` is idempotent and does not reject;
  - push: nothing is emitted before `subscribe()` resolves, nothing after
    `disconnect()`;
  - poll: `poll()` resolves an array and a second call after the first settles
    is clean;
  - emitted samples are well-formed — `sourceKey` non-empty string, `value`
    finite, `at` a `Date` when present;
  - `endpointKey()` is pure and stable: called twice with the same arguments it
    returns the same string;
  - **multi-binding**: given a context with two bindings, every emitted sample
    carries a `deviceKey` matching one of them, and no binding is silently
    ignored. This is the assertion that catches the
    `activeMqttConnection`-style "only the first row counts" bug at build time;
  - `process.exit` is never called (spied) on a `connect()` failure;
  - **no value from `context.credentials` appears in any `context.logger` call
    or in `health().detail`** — asserted by seeding a sentinel secret and
    scanning captured output.

  This turns §7's checklist from prose into a build gate.

- **Gate wiring (AGENTS.md §4.6: "a check that CI does not execute is not a
  gate").** Two edits are mandatory in the same PR or the entire new suite is
  invisible:
  1. `apps/ingest/vitest.config.ts` — `include` is `["src/**/*.test.js"]`
     today. Must become `["src/**/*.test.{js,ts}"]`, or every `.ts` adapter
     test silently never runs.
  2. Root `vitest.config.ts` — coverage `include` is
     `"apps/ingest/src/**/*.js"`. Must become `"apps/ingest/src/**/*.{js,ts}"`,
     with `apps/ingest/dist/**` excluded. Otherwise the adapter layer sits
     outside the denominator and the ratchet reports a number that means
     nothing.
- Root `build` gains `pnpm --filter ingest build` so `pnpm typecheck` covers
  `apps/ingest`. Root `typecheck:tests` already names
  `apps/ingest/vitest.config.ts`.
- `apps/ingest` has no `.spec.ts` today; its single test keeps assertions in
  the production module as an explicitly documented ADR 0014 exception. **New
  adapter tests do not inherit that exception** — `.spec.ts` holds assertions,
  `.test.ts` wraps, enforced by `tests/repo-invariants.test.ts`.
- Coverage thresholds are ratcheted upward once, at the F1.1 baseline
  measurement. Never lowered (AGENTS.md §4.6).

## Dependencies

Per AGENTS.md:160, every new dependency needs an ADR. This ADR covers exactly
two, both "already-approved library, new consumer" — **plus `@types/pg`, added
later by Amendment 2 when the host was built. The full approved list is
these two and that one.**

- **`zod` `^3.24.1`** in `apps/ingest` `dependencies`. Present in the repo
  (`apps/api`) but not in this package, so it is a new dependency here.
  Justification: each adapter owns a Zod schema for its own JSONB config and
  the host validates before `connect`. Without it, five agents hand-roll five
  validators over untyped JSONB — the exact rework this enabler exists to
  prevent. AGENTS.md §4.3 already mandates Zod for validating untrusted input,
  and `rtu_connection_configs.config` is untrusted input. **Fan-out agents may
  and should `import { z }`.**
- **`typescript` `~5.7.3`** in `apps/ingest` `devDependencies`. Already a root
  devDependency and a `packages/shared` devDependency; needed here explicitly
  because `apps/ingest/Dockerfile` runs `pnpm install --filter ingest`, which
  does not install root devDependencies.

**No new dependency for anything else.** Specifically:

- No logging library. `AdapterLogger` is a three-method interface implemented
  by the host over `process.stdout.write` with JSON lines — the pattern
  `apps/sim` already uses. Swapping in Pino later is a one-file change.
- No metrics library. The existing plain-text health endpoint is extended with
  per-RTU state. `prom-client` is deferred to F1.10 / F3.16.
- **No protocol library.** `mqtt` `^5.10.4` is already present (ADR 0007) and
  is the only transport F1.1 touches. `modbus-serial`, `node-opcua`,
  `net-snmp`, `bacstack` and any DCS SDK are **explicitly not decided here** —
  each of F1.2 / F1.3 / F1.4 / F1.5 / F1.6 brings its own ADR under
  AGENTS.md:160, covering licence, maintenance status and transitive footprint.
  F1.1 must not import any protocol library beyond `mqtt`.

**No schema migration.** F1.1 adds no table and no column (§3). The missing
`bms.protocol_catalog` migration is real but is not F1.1's — see Open questions.

## Consequences

**Positive.**

- The F1.4 / F1.5 / F1.6 fan-out becomes safe: one interface, one file each,
  one shared line in `registry.ts`, one conformance suite that mechanically
  enforces the contract. The cleanest parallel batch in the plan stays clean.
- A failing adapter's blast radius drops from "the whole ingest process" to
  "one endpoint". The live PHE pilot survives a broken Modbus config.
- The duplicated `chunkReadings` implementation collapses to one, and F1.11
  becomes a one-module change rather than a six-module migration.
- F1.7 (MQTT beyond one RTU) gets its two hardest obstacles removed — the
  hardcoded `source_type = 'mqtt'` filter and the `activeMqttConnection`
  singleton that keeps only the *first* row's connection. It is **not**
  delivered outright: F1.7 still owns enabling additional RTUs, their catalog
  rows and the per-RTU credential story. The framework makes it a
  configuration change rather than a rewrite.
- `health()` + `lastSampleAt` is the seam F3.16 (device health / last-seen)
  needs; optional `discover()` is the seam F3.24 needs. Neither will require
  breaking the frozen interface.
- Credential handling stops being MQTT-shaped and becomes a host concern with
  one enforcement point — and one asserted test.

**Negative.**

- `apps/ingest` gains a build step. `pnpm start` semantics change at commit 4,
  and the Dockerfile grows a compile stage on the live pilot path. Mitigated by
  the four-commit strangler (§6) and by the build failing at image-build time.
- Two entrypoints coexist between commit 2 and commit 4. Mitigated by
  `src/index.js` being frozen — not one line edited — so the legacy path cannot
  regress, and by the `ON CONFLICT` upsert making parallel operation
  idempotent.
- One shared file (`registry.ts`) is touched by every fan-out agent, against
  the operating-model rule. Mitigated to a one-line, alphabetically-ordered
  diff.
- The four-to-five-unit estimate assumes the MQTT adapter is a *lift*, not a
  rewrite. If review demands the MQTT payload parser be redesigned at the same
  time, that is a separate item.

**Neutral.**

- `apps/sim` is untouched. It keeps its own write path until F1.11 decides
  otherwise.
- `bms.rtus.source_type` stays as a coarse marker; `rtu_connection_configs.protocol`
  becomes authoritative where a row exists.

## Resolved decisions

Eight questions were open at drafting. All are settled. Two were answered by
querying the database rather than by opinion.

1. **ADR number is 0016.** `0015` is now `docs/adr/0015-asset-template-schema.md`
   (F2.1, accepted the same day). No renumbering needed.
2. **`bms.protocol_catalog` is not F1.1's to fix.** Confirmed at acceptance: the
   table is declared at `packages/db/src/schema/bms-schema.ts:216`, appears in
   **zero** migrations and **zero** seeds, and `listCatalog()`'s
   `catch { return []; }` has been silently returning an empty catalog to the
   onboarding wizard since ADR 0011 shipped. Tracked as its own standalone item.
   F1.1 keeps its registry in code (a static map) and does not depend on the
   table.
3. **`modbus_rtu` and `dcs` are added to the shared `OnboardingProtocol` union
   in F1.1**, not later by F1.2 and F1.6. One edit to `packages/shared` now
   beats two concurrent edits during the slot-6 fan-out.
4. **Cutover (commit 4) needs a named owner.** Deliberately left as a human
   decision — see Owed follow-up. Until someone owns deleting `src/index.js`,
   the two-entrypoint window stays open, and that duplication becoming permanent
   is the realistic failure mode of a strangler migration.
5. **The env credential fallback survives cutover.** Queried at acceptance: **no
   RTU has an `rtu_connection_configs` row** (`has_conn_config = f` for all 20+
   RTUs including the PHE pilot). So `MQTT_USERNAME` / `MQTT_PASSWORD` cannot be
   retired in commit 4 — there is no encrypted credential row to read instead.
   Writing that row is prerequisite work for anyone who wants the ADR 0012 path.
   *Caveat: this was the local seeded database; confirm against the production
   pilot before acting on it.*
6. **Backpressure: bounded 10,000-sample queue, drop-oldest, accepted for the
   pilot.** Any poll adapter going live at a **customer site** is gated behind
   F1.10 (backoff + disk buffering) so that telemetry loss during a database
   outage is bounded and recorded rather than silent. State that gate in F1.10's
   scope. *(Stated, and discharged — **Amendment 4**, 2026-09-06.)*
7. **Topic sharing is not real in the pilot today** — 1 MQTT RTU, 1 distinct
   topic. See the correction in Context. The endpoint/device split is justified
   by Modbus/OPC-UA/SNMP mechanics, not by current MQTT data.
8. **The AGENTS.md promotion is owed separately**, per ADR 0013/0014 precedent —
   §2 stack-table row, §6 wording (which currently reads against a pluggable
   adapter framework), and `docs/roadmap.md`. Not in the feature PR (§9.10).

### Approved dependencies (AGENTS.md:160 / §9.4)

Two approved at acceptance, both "already-approved library, new consumer".
**A third, `@types/pg`, was approved later by Amendment 2** — see the end of
this ADR; it is not listed here because this subsection records what was
decided *at acceptance*.

- **`zod` `^3.24.1`** in `apps/ingest` dependencies — each adapter owns a Zod
  schema for its own JSONB config; `rtu_connection_configs.config` is untrusted
  input, which §4.3 already requires Zod for. Fan-out agents should import it.
- **`typescript` `~5.7.3`** in `apps/ingest` devDependencies — needed explicitly
  because the Dockerfile's `pnpm install --filter ingest` does not pull root
  devDependencies.

`apps/ingest` becomes TypeScript with a build step (Option A2). An interface the
compiler does not check is not frozen; it is a suggestion — and five cold agents
will implement against it. `RUN pnpm build` goes **before** the unchanged `CMD`,
so a compile fault fails at image-build time rather than at runtime on the live
pilot.

**No protocol library is approved here.** `modbus-serial`, `node-opcua`,
`net-snmp`, `bacstack` and any DCS SDK each need their own ADR under
AGENTS.md:160. F1.1 must import no transport beyond the existing `mqtt`.

### Mandatory in the same PR — two gates that would otherwise not exist

- `apps/ingest/vitest.config.ts` currently includes only `src/**/*.test.js`, so
  a TypeScript adapter layer would be **invisible to the test runner**.
- Root `vitest.config.ts` coverage includes only `apps/ingest/src/**/*.js`, so
  the same layer would be **invisible to the coverage ratchet**.

Both must be widened to `.ts` in the PR that introduces the TypeScript layer.
Shipping the layer without them recreates precisely the orphaned-artefact class
this repository has now hit three times (migrations 0018/0021/0022, two
unwrapped specs, and `protocol_catalog`).

## Amendment 1 — `configSchema` / `deviceSchema` input type (2026-08-05)

Found while building the host (§6 commit 2), by the first adapter written
against the frozen interface.

§1 declares:

```ts
readonly configSchema: ZodType<TConfig>;
readonly deviceSchema: ZodType<TDevice>;
```

`ZodType` takes three parameters — `ZodType<Output, Def, Input>` — and `Input`
**defaults to `Output`**. So `ZodType<TConfig>` means "a schema whose input type
equals its output type", which excludes every schema built with `.default()`,
`.transform()`, or an optional-with-fallback: those deliberately accept an input
in which the defaulted fields are absent.

This is not a corner case. The MQTT adapter in this same ADR needs

```ts
rejectUnauthorized: z.boolean().default(true)
```

to carry `index.js`'s `MQTT_TLS_REJECT_UNAUTHORIZED !== "false"` behaviour, and
it failed to compile against the signature above. Every one of `F1.2`–`F1.6`
would have hit the same wall on its first schema, five times over, against an
interface whose entire purpose is to be built against in parallel.

**Amended to:**

```ts
readonly configSchema: ZodType<TConfig, ZodTypeDef, unknown>;
readonly deviceSchema: ZodType<TDevice, ZodTypeDef, unknown>;
```

`unknown` is also the honest input type: the host parses
`bms.rtu_connection_configs.config`, which is untrusted JSONB, and the parse is
exactly where that becomes a `TConfig`.

This is a **widening** — every schema that satisfied the original signature
still satisfies this one — so no existing code changes and nothing already
written against §1 is invalidated. `apps/ingest/src/adapter/types.spec.ts`
carries fixtures using `.default()` and `.transform()`, so tightening the
signature back stops the build rather than silently re-breaking the fan-out.

§7's author checklist is unchanged: adapters still export a Zod `configSchema`
and `deviceSchema`, and may now use defaults in them.

## Amendment 2 — `@types/pg` in `apps/ingest` (2026-08-05)

The Dependencies section above states "This ADR covers exactly two". Building
the host (§6 commit 2) needs a third, and it is recorded here rather than
slipped into a manifest.

- **`@types/pg` `^8.11.10`** in `apps/ingest` **devDependencies**.

Same category as the other two: **already-approved library, new consumer.** It
is already a devDependency of `apps/api` and of `packages/db` at this exact
version. `pg` itself has been a runtime dependency of `apps/ingest` since
ADR 0007 — only the type declarations are new, and they are erased at emit, so
this adds no runtime code and no transitive runtime footprint.

Why it cannot be left to the root: `apps/ingest/Dockerfile` runs
`pnpm install --filter ingest...`, which does not install root devDependencies,
and then `pnpm --filter ingest build`. Without the declaration in this
package's own manifest the image build fails on `new pg.Pool(…)` under
`strict` — the same reason `typescript` had to be declared explicitly rather
than inherited.

The alternative considered was hand-writing a structural type for the slice of
`pg` the host uses. `bindings.ts` and `normaliser.ts` already do exactly that
for their *arguments* (`BindingQueryable`, `QueryableClient`), which is what
keeps them database-free in tests — but `main.ts` has to **construct** a real
`pg.Pool`, and a hand-written ambient declaration for a third-party
constructor is a silent-drift generator: it keeps compiling after the library
changes shape. The published types are the honest option.

## Amendment 3 — Resolved decisions 4 and 5 at §6 commit 4 (2026-08-14)

Written at the §6 commit 4 gate. It closes decision 4, discharges decision 5's
caveat, and records that decision 5's *conclusion* survives — which is what
makes commit 4 land four of its five actions rather than all five.

### Decision 4 — the owner is named

Decision 4 left the cutover needing a named owner and AGENTS.md §6 restates it
as "do not do it unprompted". **The repository owner owns §6 commit 4**,
instructed 2026-08-14. The two-entrypoint window closes with this commit, which
is the outcome decision 4 called the realistic failure mode of a strangler
migration if nobody claimed it.

Recorded because the gate names an owner and not merely an instruction: an agent
asked to "start `F1.1`" has cleared *unprompted*, which is a weaker warrant than
this. The distinction is the same one AGENTS.md §6 draws about the commit 3
parallel run, where the act was covered by a broader request that never named
it.

### Decision 5 — the caveat is discharged, the conclusion is not

Decision 5 found no RTU carried an `rtu_connection_configs` row, concluded the
`MQTT_USERNAME` / `MQTT_PASSWORD` fallback could not be retired in commit 4, and
carried a caveat: *"this was the local seeded database; confirm against the
production pilot before acting on it."*

**Both halves are now settled, and they point in opposite directions.**

The caveat is discharged: the database the pilot writes to is the compose
`postgres` service, so the database that needed confirming *is* the pilot's.
That was already true at the 2026-08-06 cutover; it is stated here because
§10.1 makes this ADR authoritative and AGENTS.md only the index, and the index
has been carrying the discharge alone since the cutover sweep.

The conclusion is **re-measured and still true.** Queried 2026-08-14 against
that database, `postgres` up and `ingest` down:

```
    rtu_code     | source_type | ingest_enabled | has_config_row | has_ciphertext
-----------------+-------------+----------------+----------------+----------------
 861736076104923 | mqtt        | t              | f              | f

 conn_config_rows
------------------
                0
```

Zero rows in `bms.rtu_connection_configs`, and the one `ingest_enabled` RTU —
the PHE pilot — has neither a config row nor a ciphertext. So the env fallback
is still the only working credential path, and deleting it in commit 4 would
leave the pilot unable to authenticate.

**This is a measurement with a date, not a standing fact.** E8.3 shipped a
credentials UI on 2026-08-10, so the wizard can now write that table; re-query
before relying on the emptiness again. `CREDENTIAL_ENCRYPTION_KEY` **is** set
(verified present, 44 base64 characters — a 32-byte key), so the ADR 0012 path
is available and merely unpopulated: the blocker is data, not configuration.
That is a change from acceptance, when the key's state was not recorded.

### What commit 4 therefore does

Four of §6 commit 4's five actions land:

1. `apps/ingest/src/index.js` is deleted.
2. `"start"` points at `dist/main.js`; `start:host` is removed rather than kept
   as an alias, because two names for one entrypoint is the duplication the
   strangler exists to end.
3. The compose `command:` override is removed — `pnpm start` is now the host.
4. The `INGEST_NOTIFY` flag is deleted and `pg_notify` becomes unconditional.

The fifth — retiring `MQTT_USERNAME` / `MQTT_PASSWORD` — **does not land, and is
reassigned to `E8.4`**, which already owns the credential surface (rotation, the
unconfigured-key visibility, and the fallback that reports `source: "db"` while
serving env values). It is named in a backlog row rather than left in this ADR's
prose, because ADR 0016 §6 commit 4 is itself the precedent for how deferred
work goes unowned when only an ADR names it.

Nothing about the interface frozen in §1 changes, so `F1.2`–`F1.6` are
unaffected.

### Why deleting the flag is the point of this commit, not tidying

§6 wrote `INGEST_NOTIFY=off` as the default because during the parallel-run
window `index.js` was still notifying and two notifying processes would deliver
every PHE reading to the dashboards twice. **That reasoning expired at the
commit 3 cutover.** With the host serving alone nothing can double, and the
default became the dangerous direction: drop compose's `INGEST_NOTIFY: "on"` and
rows keep landing while every dashboard goes dead — no error, no alarm, the only
signal being `notify=off` in the health body.

So the flag's deletion removes a live failure mode. The two edits are coupled
and must land together: making `notifyEnabled` unconditional while compose still
sets the variable is harmless, but removing the compose line while the flag
still exists reintroduces exactly the outage described above. They are one
commit for that reason.

**Correction, from the security review of this commit: "unreachable" above is
too broad, and the accurate claim is "unreachable by ingest configuration".**
The same silent outage — rows landing, every dashboard dead, no error and no
alarm — is still reachable one hop downstream. `apps/api`'s
`telemetry-notify.service.ts` connects once and issues `LISTEN bms_telemetry`
with **no `error` handler and no reconnect**, so a dropped listener connection
reproduces it exactly, with `notify=on` still showing in the ingest health body.
That is pre-existing and outside this commit, but stating it here rather than
letting the stronger claim stand is the difference between a decision record and
a press release. It is raised as its own backlog row.

**One more boundary, because this commit will be cited as precedent.** A stale
`INGEST_NOTIFY` is *ignored* rather than refused, and that is right only because
the flag governed **delivery, not access or crypto**: ignoring it fails towards
realtime being on, the gateway still enforces per-asset scope on every reading,
so the worst case is the dead dashboard the operator was trying to avoid.
**Do not generalise it.** A stale value for a flag governing TLS verification
(`MQTT_TLS_REJECT_UNAUTHORIZED`), `AUTH_MODE`, or the local-JWT fallback must
still refuse startup, because there the fail-open direction weakens a security
property rather than restoring one.

## Amendment 4 — Disk buffering leaves §5's out-of-scope row (`F1.10`, 2026-09-06)

**Status: Accepted — 2026-09-06.** Ruled by the repository owner at the `F1.10`
scope gate, before any code, as the four rulings below.

Written at the `F1.10` gate. It flips one §5 row, discharges Resolved decision
6's customer-site gate, and records the buffer's on-disk format so that `E7.2`
(edge store-and-forward) extends one format rather than inventing a second.

### Why an amendment and not a new ADR

`docs/BACKLOG.md` §5 already settled the scope question — *"`F1.7` and `F1.10`
are the exceptions: MQTT is already promoted (ADR 0007) and backpressure is
host-side, so neither reopens the protocol question."* Nothing is promoted out
of AGENTS.md §6 and no dependency is added (ruling 2), so neither §9.4 nor §10
fires. What does change is a row in **this** ADR's §5 table — `Disk buffering |
out of scope — F1.10` — and a Resolved decision that accepts the loss the row
describes. An accepted ADR still saying "out of scope" after the feature ships
is exactly the drift §10.1 exists to prevent, and amending the record that
carries the row is the smallest true fix. Same shape as ADR 0007 Amendment 1.

### The four rulings

1. **The record is this amendment**, not a new ADR and not code-plus-docs only.
2. **No library.** Node core `fs` only; append-only JSON-lines segment files. A
   persistent-queue library or SQLite would each be a §9.4 dependency, and the
   format would then not be ours to extend at `E7.2`.
3. **Two bounds, not one.** `docs/AGENTS.production.md` §7's "rolling 1 h" by
   receipt time, **plus** a byte cap, default 256 MiB (≈600 samples/s for an
   hour at ~120 bytes a line). A time bound alone lets a fast fleet fill the
   disk inside the hour, and a full disk takes the host down *with* the data it
   was keeping. Every sample erased by either bound is counted.
4. **`INGEST_BUFFER_DIR`, a named Compose volume, fail loud.** Default
   `/var/lib/bms-ingest` in the image; the compose `ingest` service mounts a
   named volume there so the buffer survives a container replace; a directory
   that cannot be created or written **refuses start-up** with the path in the
   error. A host that cannot buffer does not meet §7, and a host that runs
   without the guarantee and says nothing is the failure mode §6 commit 4 exists
   to remove — the *degrade instead* option was considered and declined for
   that reason.

### What the buffer is for, and the half of `F1.10` that already exists

The backlog title reads *"broker-disconnect backoff + 1 h disk buffer"*. The
first half shipped with the host: reconnect backoff is the §5 table, lives in
`packages/shared/src/ingest.ts` since `F4.34`, and the MQTT adapter switches the
library's own `reconnectPeriod` off so that one policy governs (§5 rule 4).
This amendment is the second half only.

**The buffer survives a database outage, not a broker outage.** When the broker
is down nothing reaches the host and there is nothing to buffer; the edge-side
store-and-forward that covers *that* window is `E7.2`. When Postgres is down,
`writeSamples` throws, and until now the supervisor counted the batch in
`writeFailures` and let it go — which `docs/ingest-host.md` records as *"a batch
lost to a failed write is gone"* and this ADR's §5 accepted for the pilot. That
is the loss this amendment bounds and records.

### Decision — the disk tier

1. **Placement.** A second tier under the supervisor's existing drain loop, in
   `apps/ingest/src/host/disk-buffer.ts`. The in-memory ring queue (§5: 10 000,
   drop-oldest, counted) is unchanged — it is still the seam that keeps a push
   adapter's `emit` off the database round trip. Adapters are untouched and the
   §1 interface does not change, so `F1.2`–`F1.6` are unaffected.
2. **One store, one directory, per-endpoint subtrees.** `main.ts` builds one
   `DiskBufferStore` over `INGEST_BUFFER_DIR` and hands each supervisor a
   per-endpoint handle. The store owns the bounds (decision 6) host-wide, since
   the disk is host-wide; the handle owns the endpoint's segments and counters,
   so one endpoint's backlog is still that endpoint's blast radius (§5). **The
   accounting is per endpoint; the filesystem queue is not** — every operation
   of the store runs through one promise chain, because a spill racing an
   erasure on the same segment is a silent loss, so a slow append on one
   endpoint delays every other endpoint's spill and replay. `INGEST_BUFFER_DIR`
   must be an absolute path: a relative one resolves against the container
   working directory, which puts the buffer on the writable layer with the
   named volume unused and nothing able to detect it.
3. **Spill on failure, then breaker.** A batch whose write throws is appended
   to the disk buffer instead of dropped. The supervisor then enters a
   *buffering* state in which every later batch goes to disk **without** a
   database attempt. Attempting each one would cost `writeTimeoutMs` (30 s) per
   500-sample batch and starve the memory queue into drop-oldest — loss by
   another route, with `dropped=` rising while `writeFailures=` explained it.
4. **Probe on the §5 backoff, and the probe is the replay.** A replay loop
   runs for the life of the supervisor. Whenever the endpoint's buffer is
   non-empty it tries to write the oldest segment's next batch. A failure marks
   the supervisor *buffering* and sleeps `backoffDelayMs(attempt)` — base 1 s,
   factor 2, cap 60 s, ±20 % jitter, from the same shared module the connect
   path uses, for the reason §5 gives: one policy, not two. A success clears
   the state and resets the attempt. There is no separate probe query: the next
   real write is the probe.
5. **Live before backlog.** Once a write succeeds, live batches resume through
   the normal drain path at once, and the replay loop drains segments
   oldest-first, one batch at a time, yielding `drainIdleMs` between batches so
   live writes are never queued behind an hour of backlog. A dashboard shows
   *now* before it shows the hour it missed — the priority the memory queue's
   newest-wins already encodes. Replay is safe because `writeResolved` is
   `ON CONFLICT DO UPDATE`: a replayed row is idempotent. Replayed rows are
   notified like any upsert; a listener sees the backlog arrive once.
6. **Bounds (ruling 3), host-wide.** `INGEST_BUFFER_MAX_AGE_MS` (default
   `3600000`) and `INGEST_BUFFER_MAX_BYTES` (default `268435456`), parsed by
   `host/config.ts` under the same digits-only, safe-integer, per-caller-ceiling
   rules as the existing values. Enforced on every append: every segment whose
   minute is older than the age bound is unlinked, then the oldest segment in
   the store — across endpoints — is unlinked while the store total exceeds the
   byte bound. Each unlinked segment's line count is added to the **owning
   endpoint's** `bufferDropped`. Sizes are tracked in memory from one scan at
   start-up and updated on append and unlink, so enforcement costs no `stat`
   on the append path.
   **Also on the failure path, and on a sweep.** An append that fails enforces
   the bounds and retries once before counting the loss — `ENOSPC` is the state
   the bounds exist to leave, and a catch that returns first makes a full disk
   permanent. And every supervisor calls `sweep()` once a minute — drained or
   not, since the outage that needs it most is the broker down *and* the
   database down, where the buffer is not empty and nothing appends — which
   applies both bounds with no append at all: the age bound is a rolling hour,
   not a rolling hour of appends, and an endpoint whose broker went down stops
   appending exactly when its segments start ageing out.
   **An erasure the volume refuses does not count.** The file is unlinked
   first and the record dropped only on success or `ENOENT`; otherwise one
   `error` names it and the record — and its bytes — stay. Forgetting first
   would leave a file nothing counts, so the byte bound would stop bounding it
   and `bufferDropped` would count samples still on disk. The refused record is
   then **skipped** by both bounds and by replay — the byte bound goes on to the
   next-oldest and the endpoint's later segments still replay, so one refusal
   costs that file rather than the host's whole byte bound, and it is logged
   once until an operator clears it.
7. **Format.** `INGEST_BUFFER_DIR/<protocol>/<encodeURIComponent(endpointKey)>/
   <epoch-minute>.jsonl`. One append-only segment per minute of *receipt* time.
   One `SourceSample` per line, `at` as ISO-8601 text, `deviceKey` kept. The
   sample is stored **before** normalisation, so the point index at replay time
   applies — a mapping corrected during the outage corrects the backlog too. A
   segment is only ever appended to or unlinked; nothing rewrites in place.
8. **Crash safety.** One append is one `appendFile` of whole lines, so a
   process killed mid-write leaves at most one partial last line. Replay skips a
   line that does not parse, counts it in `bufferDropped`, and logs it once per
   segment. Progress is per segment: a segment is unlinked only after every
   parseable line in it is written, so a write failure mid-segment re-replays
   at most one minute, idempotently, when the database returns. A segment that
   fails three consecutive reads — anything but "the file is gone" — is
   unlinked, counted into `bufferDropped` and logged once at `error`; without
   that ceiling it is immortal, because the replay loop retries it for ever and
   `buffered>0` keeps the host degraded with nothing able to clear it. The
   replay loop waits the §5 backoff between those attempts rather than
   re-reading on the `drainIdleMs` tick. On start-up the
   store scans the directory and the supervisors replay whatever an earlier
   process left, under the same bounds — a host restart during an outage loses
   nothing the bounds would have kept. *Measured at step 6 (2026-09-06): a host
   restarted while the database is still down scans the volume and then exits
   1, because the binding plan is read from the database before any supervisor
   exists (pre-existing, `main.ts`); the segments wait on the volume and
   replayed in 9 s on the first start after the database returned. The compose
   `ingest` service carries no `restart:` policy, so that start is an
   operator's — unchanged by this amendment, and left as a question for the
   owner rather than decided here.*
9. **Health.** Each `endpoint` line gains `buffered=` (samples on disk),
   `bufferDropped=` (samples erased by a bound or unparseable) and `replayed=`
   (samples written from disk since start). **A non-empty buffer degrades the
   host verdict** — `ingest-host degraded` while any endpoint has `buffered>0`
   — because a host that reports `ok` with an hour of telemetry on disk is the
   healthy-looking state the `writeTimeoutMs` comment already warns against.
   `writeFailures=` keeps counting the write that triggered each spill.
   **And `writePath=` (`ok` / `buffering` / `losing`), which degrades the host
   unless it is `ok`.** The gauge alone cannot see the worst case: a batch that
   fails to write *and* fails to spill leaves `buffered` at 0, the endpoint
   `connected` and every RTU fresh, so the verdict read `ok` while the samples
   were being destroyed and only the lifetime `bufferDropped` moved. A state
   and not a counter, deliberately — the verdict must not turn on a lifetime
   total, or a host stays degraded for ever over one batch it lost an hour ago
   (AGENTS.md §4.6). The next successful write returns it to `ok`.
10. **Start-up (ruling 4).** `main.ts` creates `INGEST_BUFFER_DIR`
    recursively and probes it with one write-and-unlink before any supervisor
    starts. A failure is a start-up fault: exit 1 with the path in the message,
    the same treatment as a missing `DATABASE_URL`. **A bad file is skipped; a
    bad directory refuses.** The scan measures each candidate and leaves alone,
    with one `warn`, anything larger than the byte bound or that it cannot
    read — one stray oversized file must not make the host unstartable for
    ever, and erasing something the store never wrote is not the store's call.
    A `readdir` that fails is still fatal, for the reason ruling 4 gives: a
    subtree the store cannot enumerate is a backlog it can neither replay nor
    bound. Directories are created `0700` and segments `0600`, so on a POSIX
    host the telemetry on the volume is readable only by the account running
    the host. Once running, a buffer
    write that fails is logged and counted, never thrown into the drain loop —
    the disk failing must not also take the memory tier down with it.
11. **Not in scope, stated.** `prom-client` — §Dependencies deferred it "to
    F1.10 / F3.16"; it stays with `F3.16`, because a metrics library is a §9.4
    dependency and the plain-text health line carries every counter this
    amendment adds. Edge-side store-and-forward — `E7.2`, which extends decision
    7's format. Reconciling the endpoint set on reload — unchanged; see
    `docs/ingest-host.md` *Known limits*.

### Resolved decision 6 — the gate is stated and discharged

Decision 6 accepted the bounded drop-oldest queue "for the pilot", gated any
poll adapter at a customer site behind `F1.10`, and asked that the gate be
stated in `F1.10`'s scope. It is stated here. It is **discharged when this
amendment's code lands**: telemetry loss during a database outage is bounded by
ruling 3 and recorded in `bufferDropped`, which is what decision 6 asked for.
`F1.2`–`F1.6` no longer carry that gate. They still each carry their own
protocol ADR under §10 — this amendment changes nothing about that.

### What is owed separately

Per §10 and §9.10, the `chore(agents):` sweep after merge: the AGENTS.md §2
*Ingest adapters* row ("bounded queue" gains the disk tier), the
`docs/roadmap.md` Phase 2 "buffer + backpressure rules" line and its
`F1.10`-owed sentence, `docs/BACKLOG.md` §5's `F1.10` row, and the two `F1.10`
sentences in `docs/ingest-host.md` *Health endpoint* and *Known limits* — the
last of which lands with the feature, not the sweep, because it documents the
host.

## Amendment 5 — the segment line carries the receive time (`F4.57`, 2026-09-10)

Required by [ADR 0061](./0061-ingest-receive-time-and-device-time.md) Amendment 2,
ruling 4. **Amendment 4 decisions 5 and 8 do not change — this amendment is what
keeps them true.** Decision 7's format changes.

### Why the format has to move

ADR 0061 makes `telemetry.point_values.time` the ingest **receive** time. On the
live path that is the batch's own `new Date()`. On the replay path,
`main.ts:165` would hand a replayed sample a *fresh* `new Date()` on every
replay — a fresh primary key, and therefore duplicate rows. Decision 5's
*"a replayed row is idempotent"* and decision 8's *"re-replays at most one
minute, idempotently"* both rest on a replayed row keeping the same
`(time, asset_id, point_key)`, which is exactly what `disk-buffer.ts:330-333`
says the spill stamp exists to guarantee.

The stamp guaranteed it while `time` came from `at`. Once `time` comes from the
receive time, the receive time is what must survive a round trip to disk.

**The segment path is not enough.** Decision 7 already names
`<epoch-minute>.jsonl` as *"one append-only segment per minute of receipt
time"*, so the receipt minute is recoverable from the filename. But it is
minute-granular and shared by every line in the file, so under ADR 0061
decision 6 a whole minute of one point would collapse to one row. The receive
time must be **per line**.

### Decision 7, amended

The line gains a receive time and `at` becomes optional:

| Field | Before | After |
|---|---|---|
| `at` | required; the device time, or the **spill instant** substituted when the sample carried none | **optional**; the device time and nothing else. Absent when the device sent none. |
| `rx` | — | **required**; the instant the host received the sample, ISO-8601, written once at spill and never rewritten. |

Everything else in decision 7 stands: one `SourceSample` per line, `deviceKey`
kept, the sample stored **before** normalisation so a mapping corrected during
the outage corrects the backlog, and a segment only ever appended to or
unlinked.

**`serialise` stops substituting.** The substitution it performs today is the
thing this amendment removes: `at` is written only when the sample really has
one, and `rx` carries what the stamp used to stand in for. `toSample` therefore
stops always setting `sample.at`.

**`SourceSample` does not change**, and no adapter gains a receive time.
`adapter-contract.spec.ts:414-418` forbids an adapter fabricating a time, and a
receive time supplied by an adapter is exactly that. `rx` travels from the buffer
to the normaliser through a host-internal shape, never through the adapter
contract.

### Segments written before this amendment are ambiguous

An old line's `at` is either a real device time or a spill stamp, and nothing
stored distinguishes them. They cannot be migrated, only read wrongly or not at
all. **So the deploy sequence gains a gate: every endpoint's health entry must
read `buffered = 0` before the migration and the new image go out.** The buffer
is empty unless an outage is in progress, so in the normal case this is a check,
not a wait.

This is deliberately a deploy-time gate rather than a compatibility branch in
`lineSchema`. A branch would have to guess which of the two meanings an old `at`
carried, and guessing wrong writes a fabricated `device_time` — the invention
ADR 0061 ruling 2 declined.

### Two sentences of this ADR are superseded, and are left standing

`:232` (the `SourceSample` sketch) and `:613` both say the host **substitutes**
receive time when `at` is absent. Since ADR 0061 decision 2 the host substitutes
nothing: it stamps its own receive time on **every** row's `time`, and an absent
`at` means `device_time IS NULL` rather than "receive time was copied in".

They are recorded here rather than edited, because this repository amends an ADR
instead of rewriting the decision it made. The live contract is
`packages/shared/src/ingest.ts`, whose `SourceSample.at` docblock was corrected
with this work; a reader who reaches `:232` or `:613` should follow that file.

### What this does not change

- Decisions 5 and 8 keep their wording. A replayed row is idempotent, and a
  mid-segment failure re-replays at most one minute idempotently, **because**
  `rx` is written once and read back unchanged.
- Decision 6's bounds, decision 7's path layout and decision 8's crash safety
  are untouched. A partial last line still fails `lineSchema` and is still
  counted in `bufferDropped` — with `rx` required, a truncated line fails for one
  more reason, not a new way.

- **The bounds are untouched; the capacity Amendment 4 derives from them is
  not.** `:1113-1114` reads the 256 MiB cap as "≈600 samples/s for an hour at
  ~120 bytes a line". Adding `rx` while keeping `at` moves a pilot-shaped line —
  `sourceKey` `flow_rate`, `deviceKey` `861736076128211`, both timestamps — from
  **104 to 136 bytes**, measured on this branch's own `serialise` output. It
  stays 104 when the device sends no `ts`, because `at` is now absent rather
  than stamped. At 136 bytes the cap holds **~460 samples/s** for an hour, not
  ~600, so the rolling-hour guarantee degrades sooner than Amendment 4 says
  under a fast fleet.

  Recorded rather than re-tuned: the bound is a deliberate ceiling and no
  operator default changes. This branch re-derived
  `MAX_ROWS_PER_STATEMENT` for the same reason — a stale derivation is the kind
  of number a later reader divides a real batch size by — and the review that
  caught that one caught this.
- The health endpoint's `buffered` and `bufferDropped` counters are unchanged.

### Verification this amendment expects

- **A round trip preserves `rx`.** Spill a sample, replay it, and assert the
  resolved row's `time` equals the original receive time — not the replay
  instant. The mutation that must redden it is passing `new Date()` at replay.
- **Replaying one segment twice writes one row.** The count is unchanged and
  `time` is identical across both replays — the assertion that owns decision 5.
- **A sample with no device time round-trips to `at` absent**, and its resolved
  row has `device_time IS NULL` rather than the spill instant. The mutation is
  to restore `serialise`'s substitution.
- **`disk-buffer.spec.ts:267` and `:319-320` invert.** They pin the stamp today;
  they must pin its absence after, and the replacement assertions carry the
  reason so a later reader does not restore the old behaviour as a fix.

## Amendment 6 — `rtu-config.js` is modified, and its test is gone (`E8.4`, 2026-09-11)

§6 commit 4's paragraph says `rtu-config.js` is **"reused with zero logic
changes"** and keeps its `resolveMqttConnection()` export "so
`rtu-config.test.js` — the one ingest test CI runs today, and part of the
`test:onboarding` substring filter — keeps passing unmodified."

**Both halves stopped being true on 2026-09-11**, under ADR 0062 and the
`E8.4` plan. The historical text stays as written; this amendment is what a
reader needs beside it.

1. **The file changed.** ADR 0062 decision 2 puts the credential *key
   selection* in `packages/shared/src/credential-keys.ts`, because the ingest
   carries its own AES-GCM implementation and two copies of a rotation window
   disagree about which key reads which row in a way two copies of a pinned
   version never could. `rtu-config.js` now imports
   `@bms/shared/credential-keys`, and `decryptCredentials` takes a third
   `keyVersion` argument. **The `createDecipheriv` call itself is untouched** —
   the cipher may stay duplicated; the key selection may not.

2. **`rtu-config.test.js` is deleted**, by ruling 4 of the plan's §12
   (2026-09-10). The carve-out's stated reason was that the file was the
   unmodified pilot file; point 1 ends that reason. Its checks moved to
   `rtu-config.spec.ts` / `rtu-config.test.ts`, which are type-checked against
   the new JSDoc signatures — the reason the move was worth making, since those
   JSDoc types are what make `main.ts`'s forwarding arity-checked.

3. **Two clauses of that paragraph still hold, and are the reason the file was
   not simply absorbed.** The ADR 0012 seam survives:
   `isCredentialKeyConfigured()` and `resolveMqttConnection()` are still
   exported from this file. And it is still part of the `test:onboarding`
   substring filter — measured after the rename, `vitest run rtu-config`
   collects one file and nine tests, so the filter did not quietly empty.

4. **Commit 4's fifth action is still outstanding**, as Amendment 3 recorded
   when it reassigned that action to `E8.4`. ADR 0062 decision 10 keeps the
   `MQTT_USERNAME`/`MQTT_PASSWORD` fallback: `bms.rtu_connection_configs` still
   held **0 rows** when re-measured on 2026-09-10, so the condition this ADR
   itself set is still unmet. What `E8.4` changed is that the fallback is now
   **honest** — `resolveMqttConnection` reports `credentialSource: "env"` when
   it hands back the environment's credentials, and the host logs it — rather
   than retired. `E8.4` stays open on that action.

---

## Amendment 7 — `rtus.rtu_code` is unique fleet-wide where it is set (`F4.60`, 2026-09-12)

**Status:** Accepted, ruled 2026-09-12 by the owner. The uniqueness itself was
ruled to need no new ADR at `F4.60`'s step-2 gate; this amendment was then
raised by the migration review and ruled to land after the merge, because the
part that is genuinely new is **not** the uniqueness.

**What §3 already said, and what it did not.** §3 (line 428) says `deviceKey`
resolves to `rtus.rtu_code` — "No new column, no new concept — the existing
routing key, named." A routing key that does not route is a defect against that
sentence, which is why migration `0071` needed no new decision. But §3 never
says **unique**, and it never decides what happens when two *organizations*
claim one device identity. That second question is a tenancy decision, and it
is the one recorded here.

**What two RTUs sharing a `rtu_code` actually did.** Not merely duplicate
`stale rtu=<code>` reporting, which is how `F1.7`'s review filed it.
`bindings.ts:644` reads `group.index.get(deviceKey)` and **merges** the point
targets of both RTUs under that one key, so a payload from either device writes
**both** RTUs' assets on every shared `source_data_key` — telemetry attributed
to a station that never sent it.

**Decision — the key is `(rtu_code)`, not `(organization_id, rtu_code)`.**
Migration `0071` creates `rtus_rtu_code_idx`, unique on the bare column, partial
on `WHERE rtu_code IS NOT NULL AND rtu_code <> ''`.

Two measurements decide it, and they are recorded because the shape is the
opposite of the direction ADR 0043 moved two other identity keys:

1. **`BINDING_QUERY` (`bindings.ts:112-144`) carries no `organization_id`
   filter.** The ingest host reads the whole fleet and groups it by
   `(protocol, endpointKey)`. A key scoped per organization would therefore
   leave the merge above reachable across two tenants that share one broker —
   it would not close the defect this migration exists to close.
2. **The two sibling identity keys on this same table are already global**
   partial uniques on a bare column: `rtus_mqtt_topic_idx` and
   `rtus_external_rtu_idx`, migration `0016` lines 65 and 67.

**Why this is not ADR 0043 decisions 6 and 7.** Those moved identity keys to
`(organization_id, code)` for names an *operator* chooses inside their own
estate, where two tenants may legitimately both use `GW-01`. A `rtu_code` is
not that: it is the identifier a device puts **on the wire**, matched against
the payload's `dev_id`, and for the PHE fleet it is the station's IMEI. Two
tenants cannot both own one wire identity on a shared broker without the
merge above. The distinction is *operator-chosen name* versus *wire identity*,
and only the first is tenant-scoped.

**The accepted cost, stated rather than hidden.** A collision across an
organization boundary refuses a write against a row the caller cannot see.
Postgres withholds the offending value — `BuildIndexValueDescription` returns
NULL on a policied relation — so as `bms_tenant` (the role `withTenant`
connects as) and as `bms_owner`, the `23505` arrives with `code`, `constraint`,
`table` and `schema` and **no `DETAIL` at all**; only a `BYPASSRLS` role sees
the key. The refusal is therefore a bare existence signal, and both refusal
messages are constants that never imply a second organization exists. This is
the same exposure `rtus_mqtt_topic_idx`, `rtus_external_rtu_idx` and
`locations_slug_unique` already ship, and it is accepted on the same terms.

**The predicate excludes `''`, and that is load-bearing.** `bindings.ts:414`
skips an RTU whose `rtu_code` is `NULL` **or** `''` as `missing-rtu-code`, so
to the host `''` means *no code*. `rtus.schema.ts` has no `.min(1)` and the
PATCH body is optional-but-not-nullable, which makes `''` the only way an
operator can clear the column. A predicate of `WHERE rtu_code IS NOT NULL`
alone — which is how `F4.60` was filed — would make two *cleared* RTUs collide.
That `''` remains writable at all is the open tension recorded as `F4.143`.

**Consequence for the adapters still to come.** `F1.2`–`F1.6` bring RTUs whose
`mqtt_topic` is NULL, which the partial index on that column does not constrain
at all. This amendment is what stops two Modbus gateways sharing one
`deviceKey`, which is the case `F1.7`'s review raised and could not reach.

## Amendment 8 — who can reach the health endpoint (`F4.61`, 2026-09-28)

**Status:** Accepted, ruled 2026-09-28 by the owner at `F4.61`'s step-2 gate.
No ADR was required — no dependency (§9.4) and no scope promotion (§10) — and
the owner chose an amendment on the precedent of ADR 0063 Amendment 2 (Redis on
loopback) and ADR 0066 decision 8 (MinIO on loopback): a network boundary that
a security review raised is recorded in the ADR that owns the service.

**What this ADR said, and what it did not.** The component table (line 40) puts
the health endpoint on an inline `http.createServer` owned by the host, and
§Dependencies (line 755) says the plain-text body is extended with per-RTU
state. Neither names a path, a method, or who may ask. Since `F1.7` the body
names every enabled RTU, when each last reported and which are silent — for
remote unattended water stations a targeting signal, served without
authentication. `F1.7`'s security review found two open doors: the compose
publication `127.0.0.1:9102:9102` closes the host side, but every sibling
container on the default bridge could `GET http://ingest:9102/`; and the handler
answered any method on any path with no `Host` check, so a browser on the
operator's workstation was a DNS-rebinding path to a loopback-only service.

**Decision 1 — the handler answers one request shape.** Checked in this order,
so the rebinding defence fires first whatever else is wrong:

| Check | Accepted | Refusal |
|---|---|---|
| `Host` | exactly one `Host` header, and it is `localhost`, `127.0.0.1` or `[::1]`, each with an optional `:port`, case-insensitive, anchored at both ends; a missing or repeated `Host` is refused | `421`, body `refused: host` |
| method | `GET` | `405`, `Allow: GET`, body `refused: method` |
| path | exactly `/` or `/health`; a query string or a trailing slash is refused | `404`, body `refused: path` |

A refusal body is one fixed `text/plain` line. It never carries the roster,
never echoes the value it refused, and never starts with `ingest-host`, so a
liveness check that matches that prefix cannot pass on a refusal. `/health` is
accepted beside `/` because ADR 0075 (fact 5) already calls the endpoint
`/health`. A repeated `Host` is refused because Node keeps the first value;
RFC 9112 asks for a refusal, and a request that names two hosts has not named
one.

**Decision 2 — the ingest container shares a network with `postgres` only.**
`docker-compose.yml` declares a user-defined bridge `ingest`. The `ingest`
service joins it and nothing else; `postgres` joins it and `default`; every
other service stays on `default` alone. The network is **not**
`internal: true`: the host dials the PHE broker on the internet.

**Decision 3 — the port is not published to the host.** The ingest service has
no `ports:`. The security review found that on Docker Desktop every container
can reach a port published on the host's `127.0.0.1` through
`host.docker.internal`, and a raw client sets any `Host` it likes: from `web`
and from `api`, `GET http://host.docker.internal:9102/` with `Host: 127.0.0.1`
returned the roster (measured 2026-09-28). A Linux engine does not forward
that path, but the boundary must not depend on the engine. An operator reads
the page from inside the container:
`docker compose exec ingest wget -qO- http://127.0.0.1:9102/` — the image is
`node:20-alpine`, whose busybox `wget` sends a loopback `Host`. With no
publication the browser path is closed too, and Decision 1 stays as a second
boundary.

`tests/f4.61-ingest-network-isolation.test.ts` holds Decisions 2 and 3 as text,
because CI never runs `docker compose`. It reads the compose file without a
YAML parser, so it refuses the forms it cannot read — a `networks:` key on any
other service, YAML merge keys and `extends:` — rather than pass over them.

**What this does not change.** The body format, `renderHealth`, and the `500`
path are untouched. No authentication is added, and there is still no compose
`healthcheck:` on ingest — nothing `depends_on` it. A healthcheck added later
must call `http://127.0.0.1:9102/` from inside the container, which sends a
loopback `Host`. The operator command `curl 127.0.0.1:9102` on the host no
longer works; that is the cost of Decision 3, accepted by the owner. Segmenting the other services from each other is not decided
here.

## Amendment 9 — notification is keyed on the row's time (`E7.2`, 2026-11-10)

**Status:** Accepted. The owner ruled ADR 0123 Q9 "as recommended" on
2026-11-10; ADR 0123 decision 10 is the decision and this amendment records
what it changes here. Parts (b) (the public uplink route, amending Amendment 8
decision 2) and (c) (the edge entry point, amending §6 commit 4's "one entry
point") are `E7.2` PR 4 and PR 5.

**(a) "Unconditional" now reads "every row inside the live window".** Two
sentences of this ADR say every written row is notified:

- §6 commit 4 (and Amendment 3, *What commit 4 therefore does*, item 4): "the
  `INGEST_NOTIFY` flag is deleted and `pg_notify` becomes unconditional."
- Amendment 4 decision 5: "Replayed rows are notified like any upsert; a
  listener sees the backlog arrive once."

Both now mean: **`writeResolved` notifies every row whose `time` is no more
than the live window before the host's clock**, and writes, without notifying,
every row older than that. The window is `INGEST_NOTIFY_LIVE_WINDOW_MS`,
default `NOTIFY_LIVE_WINDOW_MS` (5 minutes, the API's manual-entry rule, moved
to `packages/shared/src/ingest.ts`); `writeResolved(client, rows, { now,
liveWindowMs })` takes it as a required option and reports `rowsNotNotified`.
A row ahead of the clock is live.

**Why.** Amendment 4 decision 5 was written for a one-hour buffer, where a
replay is minutes old. An edge gateway (ADR 0123) replays up to six days. A
`pg_notify` reaches the alarm engine, the streaming host and the WebSocket
gateway, all of which treat a reading as current: a six-day-old breach would
raise a live alarm and live tiles would move backwards. The rule is keyed on
the row's time and not on the path, so an `F1.10` replay older than the
window lands silently too. Alarms are not evaluated retrospectively.

**What does not change — commit 4's point.** There is still no flag, option,
environment value or default that stops a *live* row being notified. The
window is bounded at start-up to 60 000 – 900 000 ms and the host refuses to
start outside it (`host/config.ts`), because a window of 0 would be the
deleted `INGEST_NOTIFY` switch under a new name. The health body's
`notify=on` stays a literal. `tests/repo-invariants.test.ts` still forbids
any read of `INGEST_NOTIFY`; its `\bINGEST_NOTIFY\b` pattern does not match
`INGEST_NOTIFY_LIVE_WINDOW_MS`, which is the bounded window and not the
switch. The positive assertion in `normaliser.spec.ts` now states that a write
of live rows always notifies; `normaliser-notify-window.spec.ts` holds the
window itself.

**Superseded sentences are left standing**, as Amendment 5 did: §6 commit 4,
Amendment 3 item 4 and Amendment 4 decision 5 are read through this
amendment, not rewritten.

**(b) The public uplink route (amending Amendment 8 decision 2)** (`E7.2`
PR 4, ADR 0123 Q3b, owner ruling 2026-11-10). Amendment 8 decision 2 said
nothing reaches `ingest` but `postgres`, over the one network `ingest`. It now
reads: **`ingest` is reachable from `postgres` over `ingest`, and from the
public nginx container (`web`) over a second network, `edge-uplink`, and from
nothing else.** `ingest` joins exactly `ingest` and `edge-uplink` (still not
`default`); `web` joins `default` and `edge-uplink`; `postgres` never joins
`edge-uplink`. Both compose files carry it, and
`tests/f4.61-ingest-network-isolation.test.ts` and
`tests/e7.2-edge-uplink-route.test.ts` hold it statically.

What keeps the body Amendment 8 protected away from the new network is the
bind: **`startHealthServer` listens on `127.0.0.1` only**, so a container on
`edge-uplink` cannot reach it, and `Host` gating (decision 1) stays as the
second wall. The uplink listener is the one socket meant to be reached, so it
binds every interface and answers only `/edge/v1/batches` behind a bearer
token. Decision 3 (no `ports:` on `ingest`) is unchanged: the route is
`web`'s `location /edge/` in `deploy/aws/nginx.conf`, not a host publication.
Part (c) below was written first because PR 5 does not depend on the route.

**(c) "One entry point" becomes "exactly `main.ts` and `edge-main.ts`, and
only `main.ts` reaches Postgres"** (`E7.2` PR 5, ADR 0123 decision 2). §6
commit 4 deleted `src/index.js` so that `apps/ingest/src` held one entry
point, and `tests/repo-invariants.test.ts` pinned it. ADR 0123 Q2 (ruled B)
adds a second: `src/edge-main.ts`, started as `node dist/edge-main.js` from
the same image, runs the same registry, adapters, supervisor and disk buffer
on a site box, with an HTTPS uplink client as its `writeSamples`.

What commit 4 protected was not the count but the absence of a second,
drifting copy of the host. That still holds, by two static checks:

- `tests/repo-invariants.test.ts` matches `index` and any `*main` file under
  `apps/ingest/src` (the pattern was widened to `[\w-]*main` first and seen
  red with `edge-main.ts` present) and requires exactly
  `["edge-main.ts", "main.ts"]`. A third entry point fails it.
- `tests/e7.2-edge-entry-point.test.ts` walks the runtime import graph from
  `edge-main.ts`, skipping `import type`, and requires that it reaches no
  `pg`, no `@bms/db` and none of `host/normaliser`, `host/bindings`,
  `host/reconcile`, `rtu-config.js`, `host/uplink-server`, `host/uplink-write`,
  `host/uplink-receiver`, `host/uplink-gateways` or `host/aggregate-repair`.
  The same walk from `main.ts` must reach `pg`. The edge therefore cannot
  write, normalise or notify: it forwards un-normalised samples, and the
  cloud's `writeResolved` stays the one write path.

`edge-main.ts` is wiring only, as `main.ts` is; its decisions live in tested
modules (`host/edge-config.ts`, `edge-plan.ts`, `edge-clock.ts`,
`uplink-client.ts`). `start` stays `node dist/main.js`. A `start:edge` script
is owed to the owner (an agent may not edit a `package.json`); until then
`deploy/edge/docker-compose.yml` runs `node dist/edge-main.js` directly.

## Amendment 10 — poll interval, reload and reconnect for poll adapters (`F1.2`, 2026-11-22)

**Status:** Accepted 2026-11-22 (owner, in chat: "Accept both, open PR";
proposed the same day). [ADR 0141](./0141-modbus-tcp-adapter-and-device-profiles.md)
(the Modbus TCP adapter, `F1.2`) decision 10 and the owner's plan rulings
P5, P9 and P10 (2026-11-22, asked one at a time; plan
[`docs/plans/f1.2-modbus-tcp-adapter-and-device-profiles.md`](../plans/f1.2-modbus-tcp-adapter-and-device-profiles.md)
§12) change this record. `F1.2` brings the first poll adapter, so the poll
half of §B3 runs for the first time. Part (a) and part (c) are plan PR 3;
part (b) is plan PR 8. Neither PR starts before this amendment is accepted.

**(a) The host resolves the poll interval (ADR 0141 decision 10, P9).**

§1 and §B3 say the host sleeps `adapter.defaultPollIntervalMs` between polls,
and `host/supervisor.ts:548` does exactly that. Now:

```
interval := config.pollIntervalMs                     -- the endpoint
         ?? organizations.default_poll_interval_ms   -- the organization
         ?? adapter.defaultPollIntervalMs            -- the adapter
```

- `pollIntervalMs` is one optional field in the connection slice of **every
  poll protocol**. The host reads it and removes it before the adapter's
  `configSchema` sees the slice, so no adapter declares it and no adapter
  can disagree about it *(drafter)*. Push endpoints ignore it: MQTT stays device-paced
  and its plan is unchanged byte for byte.
- `defaultPollIntervalMs` stays on the factory and becomes what its name
  says: the last fallback.
- Both stored values are bounded 1,000–3,600,000 ms (ADR 0141 decision 10)
  by one schema in `@bms/shared` (`ingest-poll-interval.ts` *(drafter)*). A
  stored value outside the bounds is logged once and replaced by the next
  level down (decision 10). *(drafter)* The log is a plan warning
  `poll-interval-out-of-bounds` naming the level (`endpoint` or
  `organization`), never the number, once per RTU per process. On the edge
  an out-of-bounds value refuses the file, as every other bad key does
  *(drafter)*.
- **One endpoint, several RTUs (P9).** RTUs behind one gateway share one
  endpoint and one poll loop but each has its own configuration row (§3).
  The endpoint uses **the shortest interval any of its RTUs resolves to**, so
  no device is read more slowly than its own setting.
- **The host still owns the timer.** §5 rule 4 stands: an adapter owns no
  timer, and the host sleeps the resolved interval after `poll()` settles.
- **Reload.** §3's reload diff (`host/reconcile.ts`) gains two `replace`
  reasons, checked after the device set and the decoder fingerprint:
  `poll-interval-changed` (decision 10: "takes effect at the next binding
  reload") and `device-config-changed` (a fingerprint of the connection
  slice and every device slice) *(drafter: without it, a re-bind to a new
  profile version would reach a running endpoint only at a restart, which
  ADR 0141 decision 15's bind does not intend)*. The sentence at
  `reconcile.ts:24-27` — a connection-config change on a running endpoint
  "still needs a restart" — no longer holds for these two cases: a new
  interval or new registers reach the running endpoint at the next binding
  reload, as the organization ingest switch does (ADR 0115). A save with
  unchanged values replaces nothing.

**(b) A network for the Modbus simulator (P5) — amends Amendment 8
decision 2.** Amendment 8 decision 2, as Amendment 9 (b) widened it, puts
the `ingest` service on the `ingest` network (shared with `postgres`) and the
`edge-uplink` network (shared with `web`) and nothing else
(`docker-compose.yml:759-764`, `:914-917`). A Modbus simulator reachable from
the cloud host must not join either, because `ingest` reaches `postgres`.

- A third user-defined bridge, `modbus-sim`. **`ingest` and the new
  `modbus-sim` service join it, and nothing else.** `postgres` and `web`
  never join it.
- The `modbus-sim` service exists only under the compose profile `modbus`,
  publishes no `ports:`, carries no `DATABASE_URL`, and runs
  `apps/sim/src/modbus-sim.js`.
- `tests/f4.61-ingest-network-isolation.test.ts` changes from "`ingest` joins
  exactly `ingest` and `edge-uplink`" to "exactly `ingest`, `edge-uplink` and
  `modbus-sim`", and gains the `modbus-sim` service's own checks. Its rule
  that no other service declares `networks:` widens by one service name.
- **Why Amendment 8 still holds.** Amendment 8 rests on one claim: nothing
  new can reach `GET ingest:9102`. That stays true for the same reason it
  stayed true under Amendment 9 (b): the health listener binds to loopback
  (`startHealthServer`; `docker-compose.yml:760-761`), so no bridge network
  reaches it. On `modbus-sim` the simulator can reach only the ingest
  container's non-loopback listeners — today the uplink receiver
  (`INGEST_UPLINK_PORT`, when set), which refuses any request without a
  gateway's bearer token (ADR 0123 decision 5). The ingest host reaches the
  simulator's Modbus port, which is the purpose.
- `modbus-sim` is declared `internal: true` *(drafter)*: neither member
  needs the internet through it, because `ingest` keeps its egress on the
  `ingest` network.
- Decisions 1 and 3 of Amendment 8 (the request shape of the health
  endpoint; no published port) are untouched.
- *2026-12-03 (`F1.3`, plan PR 10):* a fourth network, `bacnet-sim`, with the
  same shape, joins `ingest` and the BACnet simulator alone; the authority is
  ADR 0143 decision 17 (plan ruling P11 (a)).

**(c) A poll adapter that lost its connection is restarted (P10).**

Today a rejected `poll()` is counted, marks the endpoint `degraded` after
`pollFailuresBeforeDegraded` failures, and is called again after the
interval (`host/supervisor.ts:530-545`). It never reconnects: only a throw
out of the poll loop reaches the reconnect and backoff path (`:594-623`).
That was the right rule for a device that is merely slow, and it stays — a
flapping sensor must not become a reconnect storm. But a poll adapter whose
socket is gone can never recover under it.

- **After a rejected `poll()`, the host reads `adapter.health()`. If the
  state is `disconnected`, the poll loop throws, and the existing §5 backoff
  disconnects, waits and reconnects the adapter** — the same path a push
  adapter takes (`:506-509`). If the state is `connected` or `degraded`,
  today's behaviour holds unchanged.
- The rule applies to **every poll protocol**, so `F1.3`, `F1.5` and `E6.1`
  inherit it with no further work.
- **Adapter obligation, added to §7's checklist:** a poll adapter whose
  transport is lost reports `disconnected` from `health()` until `connect()`
  succeeds again. The conformance suite gains one case for poll adapters: a
  lost transport rejects `poll()` and `health().state` is `disconnected`.

**What this does not change.** The `IngestAdapter` types (one docblock on
`defaultPollIntervalMs` aside), the push path, the MQTT adapter, the
normaliser, the `F1.10` disk buffer, the uplink and `notify` rules of
Amendment 9, and the health endpoint's request shape.

## Amendment 11 — a `hybrid` mode: push and poll in one adapter (`F1.3`, 2026-12-03)

**Status:** Accepted 2026-12-03 (owner, in chat: "Accept ADR 0143 and ADR
0016 Amendment 11"; proposed the same day). The owner ruled
[ADR 0143](./0143-bacnet-ip-read-adapter.md) Q3 "COV in v1, poll as the
fallback" and Q3a "a new `hybrid` mode" on 2026-12-03, asked one at a time,
and R1 (every poll reads every point) after the review the same day. This
amendment changes the frozen interface (`IngestAdapter`, which Amendment 10
left unchanged). Lines marked *(drafter)* are drafter calls the plan
may refine.

**Why.** §B3 made the mode an explicit discriminant — `"push"` with
`subscribe(emit)`, or `"poll"` with `defaultPollIntervalMs` and `poll()` —
and §5 rule 4 gives every timer to the host. BACnet COV (ADR 0143 decision
4) needs both halves: notifications arrive by push, and points must be read
and subscriptions renewed on a timer. A push adapter with its own renewal
timer breaks rule 4; a poll adapter that drains buffered notifications
delays every COV value to the next poll. OPC-UA subscriptions (`F1.4`) have
the same shape.

**(a) The third mode.** `apps/ingest/src/adapter/types.ts` gains

```ts
export type HybridIngestAdapter<TConfig, TDevice> = IngestAdapterBase<TConfig, TDevice> & {
  readonly mode: "hybrid";
  readonly defaultPollIntervalMs: number;
  subscribe(emit: (samples: readonly SourceSample[]) => void): Promise<void>;
  poll(): Promise<readonly SourceSample[]>;
};
```

and `IngestAdapter` becomes the union of three. Both halves are required, as
§B3 required each half of its own mode, so a hybrid adapter cannot
half-implement either. `AdapterMode` in `packages/shared/src/ingest.ts`
widens to `"push" | "poll" | "hybrid"`; it is used only inside
`apps/ingest` and has no Zod enum in `contracts/`, so no API or web contract
changes.

**(b) What the host does with it.** The supervisor runs the push sink and
the poll loop for one hybrid endpoint:

- After `connect`, it calls `subscribe(emit)` once, as for a push adapter;
  emitted samples go through the same bounded queue and the same
  superseded-instance check (`accept`). A hybrid adapter's `subscribe`
  should only attach the sink and resolve at once *(drafter, as ADR 0143
  does)*: the host awaits it with no timeout, and the poll loop starts only
  after it resolves.
- It then runs the poll loop of a poll adapter at the interval Amendment 10
  (a) resolves, with the same overlap guard; the poll's samples go through
  the same queue.
- **Health and restart follow the poll rules, not the push ones.** A
  rejected `poll()` follows Amendment 10 (c): counted, `degraded` after the
  threshold, and a restart through the backoff when `health()` reads
  `disconnected`. The backoff attempt counter resets on the first good poll,
  as for a poll endpoint, not on `connect` as for a push endpoint (a UDP
  `connect` cannot fail, so a reset there would retry a dark endpoint every
  second). `watchPushHealth` does not run for a hybrid endpoint. A restart
  re-runs `connect` and `subscribe`.
- **Every poll-only branch takes `hybrid` too.** Amendment 10 (a)'s interval
  resolution, the removal of `pollIntervalMs` from the connection slice, the
  reload reasons, and ADR 0141 Amendment 2 (a)'s one-organization-per-
  endpoint guard apply to a hybrid endpoint as to a poll endpoint. The
  `mode` branches become exhaustive (`switch` with `assertNever`), so a
  fourth mode cannot fall silently into one of them. Measured on `main`
  `df7d9cda`: `apps/ingest/src/host/supervisor.ts:518`, `:602`, `:609`,
  `:612`; `apps/ingest/src/host/bindings.ts:778`, `:860`;
  `apps/ingest/src/host/edge-config.ts:311`; the mode checks in
  `apps/ingest/src/adapter/adapter-contract.spec.ts:135`, `:280`, `:361`.
  Today a hybrid endpoint would keep `pollIntervalMs`, skip the
  organization guard, and restart-loop (`runPollLoop` returns at once for
  any mode but `"poll"`).
- §5 rule 4 is unchanged: the adapter owns no timer. Everything periodic it
  does (reads, subscription renewal) runs inside `poll()`.

**(c) The conformance suite.** `runAdapterContractTests` gains hybrid
cases: nothing delivered before `subscribe()` was called is emitted, and
nothing after `disconnect()` (§5 rule 8, as the push cases check);
`poll()` resolves an array of well-formed samples; a sample emitted by push
and a sample returned by poll for one point are both well-formed; a lost
transport rejects `poll()` and `health()` reads `disconnected`.
`adapter-contract-meta.spec.ts` gains a hybrid fake, so the new cases are
proven to fail a broken adapter. Host cases go in the supervisor specs: the
host never runs two `poll()` calls of one hybrid endpoint at once; an emit
from a superseded instance is refused; a hybrid endpoint resets its backoff
on a good poll and not on `connect`. The registry's `satisfies` typing
covers the new member.

**(d) What this does not change.** The push and poll modes and their
behaviour, the MQTT and Modbus adapters, the normaliser, the disk buffer,
the uplink, and the health endpoint's request shape. The edge runtime
builds the same supervisor, so it gains hybrid support with no code of its
own beyond `edge-config.ts:311`. The health body reports a hybrid endpoint
like a poll endpoint, with its `pollFailures` counter; a subscription count
would need a new `SupervisorHealth` field and is not added *(drafter)*.

**(e) Text this amendment supersedes.** §B3's "BACnet/IP poll (COV is a
later push variant)": BACnet is hybrid. §7's author checklist line
"`subscribe` (push) **or** `defaultPollIntervalMs` + `poll` (poll). Never
both halves" now reads: one mode's halves, all of them; a hybrid adapter
implements both. The comment at `packages/shared/src/ingest.ts:114-121`
changes with the type. §5 rule 8 applies to a hybrid adapter's `emit`
unchanged.
