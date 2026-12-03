/**
 * Host configuration, read from the environment (ADR 0016 §6).
 *
 * Kept in its own tested module rather than inline in `main.ts` for one
 * reason: `main.ts` is the piece with no test around it, so every branch that
 * lives there is a branch nothing checks. Parsing is branches.
 *
 * **`process.env` is read here and nowhere else in the host** — adapters may
 * never read it at all (§4), and the MQTT compatibility path reaches them as
 * ordinary `config` and `credentials` values.
 */

import { isAbsolute } from "node:path";

import {
  resolveCredentialKeys,
  type Base64Decoder,
} from "@bms/shared/credential-keys";
import {
  MAX_NOTIFY_LIVE_WINDOW_MS,
  MIN_NOTIFY_LIVE_WINDOW_MS,
  NOTIFY_LIVE_WINDOW_MS,
  parseBacnetHosts,
  parseModbusTcpHosts,
  parseMqttPlaintextHosts,
  type BacnetHostAllowList,
  type ModbusTcpHostAllowList,
} from "@bms/shared/ingest";

export type HostConfig = {
  readonly databaseUrl: string;
  /**
   * Health endpoint port.
   *
   * **The default is 9103 and not 9102 for a historical reason worth keeping.**
   * The ADR 0007 pilot entry point bound 9102 as `INGEST_METRICS_PORT`, and §6
   * commit 3 required both processes running at once — a shared variable would
   * have made the host fail to bind, or raced the legacy process for the port.
   * Commit 4 deleted that entry point and the variable with it, so the collision
   * is gone; the default stays 9103 so a side-by-side run of two hosts (a future
   * `F1.10`/`E7.2` concern) still needs only one variable set.
   *
   * The compose service sets this to 9102 inside the container, and since
   * `F4.61` publishes no port to the host (ADR 0016 Amendment 8, Decision 3).
   */
  readonly healthPort: number;
  /**
   * How often the point-lookup tables are refreshed. The ADR 0007 pilot used
   * 60 s and this preserves it.
   */
  readonly reloadMs: number;
  /**
   * How long one RTU may publish nothing before health calls it stale (`F1.7`).
   *
   * **Five minutes because the fleet was measured, not guessed.** The nine live
   * PHE RTUs publish every 50–75 s (probe, 2026-08-22), so five minutes is
   * four-to-six missed cycles — long enough that a single dropped message never
   * raises it, short enough that a station down overnight is not discovered the
   * next morning. A protocol that polls far slower than MQTT pushes will want
   * its own value, which is why this is configuration rather than a constant.
   */
  readonly staleAfterMs: number;
  /**
   * MQTT-only connection defaults taken from the environment.
   *
   * `MQTT_TLS_REJECT_UNAUTHORIZED` is honoured because the ADR 0007 pilot
   * honoured it and the PHE broker is why that escape hatch exists; dropping it
   * would mean a TLS failure against a pilot configured with it. Merged *under*
   * the stored JSONB, so a database value always wins.
   */
  readonly mqttConnectionDefaults: Readonly<Record<string, unknown>>;
  /**
   * Where spilled batches land when the database is unreachable (ADR 0016
   * Amendment 4, ruling 4). The host refuses to start if this directory
   * cannot be created and written — there is no "no buffer" mode.
   */
  readonly bufferDir: string;
  /**
   * How long a spilled segment survives, by receipt time, before the bound
   * erases it. Amendment 4 states this as "rolling 1 h"
   * (`docs/AGENTS.production.md:218`); the default preserves it.
   */
  readonly bufferMaxAgeMs: number;
  /**
   * Total bytes the on-disk buffer may hold across every endpoint before the
   * oldest segment is erased. 256 MiB is Amendment 4's ruling 3.
   */
  readonly bufferMaxBytes: number;
  /**
   * Whether a current credential encryption key is loaded (`E8.4`, ADR 0062
   * decision 5 with Amendment 1).
   *
   * `false` is **unconfigured**, not broken: `planEndpoints` then skips
   * decryption entirely and every RTU connects with the environment's
   * credential, which is what the pilot does today. *Dead* configuration — a
   * malformed version, a key of the wrong length, a previous key at version 0,
   * a previous key with no current key — never reaches this field at all,
   * because `readHostConfig` lets the resolver's `CredentialKeyConfigError`
   * escape and the host refuses to start.
   */
  readonly credentialKeyConfigured: boolean;
  /**
   * The broker hosts an MQTT RTU with `tls: false` may reach without TLS
   * (`MQTT_PLAINTEXT_HOSTS`, ADR 0114 decision 1). Empty — the default — means
   * no host may, which is the behaviour before ADR 0114. A bad entry never
   * reaches this field: the shared parser throws and the host refuses to start.
   */
  readonly mqttPlaintextHosts: ReadonlySet<string>;
  /**
   * The Modbus hosts the cloud host may dial (`MODBUS_TCP_HOSTS`, ADR 0141
   * decision 22): host names, IP literals and IPv4 CIDR blocks. Empty — the
   * default — means the cloud host dials no Modbus endpoint. A bad entry never
   * reaches this field: the shared parser throws and the host refuses to start.
   */
  readonly modbusTcpHosts: ModbusTcpHostAllowList;
  /**
   * The BACnet hosts the cloud host may read (`BACNET_HOSTS`, ADR 0143 decision
   * 10): the same format and parser as `MODBUS_TCP_HOSTS`. Empty — the default —
   * means the cloud host reads no BACnet endpoint. A bad entry never reaches
   * this field: the host refuses to start.
   */
  readonly bacnetHosts: BacnetHostAllowList;
  /**
   * How old a written row's `time` may be and still be sent on `bms_telemetry`
   * (`INGEST_NOTIFY_LIVE_WINDOW_MS`, ADR 0123 decision 10). Defaults to the
   * shared `NOTIFY_LIVE_WINDOW_MS` (5 min); 60 s to 15 min is accepted and
   * anything else refuses start-up — see `readNotifyLiveWindowMs`.
   */
  readonly notifyLiveWindowMs: number;
  /**
   * The edge uplink receiver's port (`INGEST_UPLINK_PORT`, `E7.2`, ADR 0123
   * decision 4). `undefined` — the default — means **no listener**: the
   * receiver is the host's internet-facing surface once the public route
   * exists, so it runs only where it was asked for. It must differ from the
   * health port.
   */
  readonly uplinkPort: number | undefined;
  /**
   * Samples per second one gateway may post (`INGEST_UPLINK_MAX_SAMPLES_PER_S`,
   * security review M2). Default 2000, four times the edge's own replay cap.
   * Floor 500 — one full batch — so a batch can always be admitted; ceiling
   * 100 000.
   */
  readonly uplinkMaxSamplesPerS: number;
  /** `server.maxConnections` on the uplink listener (`INGEST_UPLINK_MAX_CONNECTIONS`, L2). Default 256, 1–10 000. */
  readonly uplinkMaxConnections: number;
  /**
   * How often the device-health heartbeat and counters are flushed
   * (`INGEST_HEALTH_FLUSH_MS`, `F3.16`, ADR 0127 decision 16). Default 10 s;
   * 1 s to 15 s, so at least two beats land inside the API's 30 s
   * `INGEST_HOST_STALE_SECONDS` and one late flush never reads as a dead host.
   */
  readonly healthFlushMs: number;
  /**
   * This host's row in `bms.ingest_hosts` (`INGEST_HOST_KEY`, ADR 0127
   * decision 10). Default `cloud`; `[a-z0-9-]{1,64}` after trimming.
   */
  readonly hostKey: string;
};

/**
 * Annotated `number` rather than left as literal types.
 *
 * Without the annotation TypeScript infers `9103` and narrows any comparison
 * against it, so the spec's "must not default to the retired 9102 port"
 * assertion becomes a provable tautology that checks nothing at run time.
 * `tsc` caught exactly that — `TS2367: types '9103' and '9102' have no overlap`.
 */
export const DEFAULT_HEALTH_PORT: number = 9103;
export const DEFAULT_RELOAD_MS: number = 60_000;
export const DEFAULT_STALE_AFTER_MS: number = 300_000;
export const DEFAULT_BUFFER_DIR: string = "/var/lib/bms-ingest";
export const DEFAULT_BUFFER_MAX_AGE_MS: number = 3_600_000;
export const DEFAULT_BUFFER_MAX_BYTES: number = 268_435_456;
export const DEFAULT_UPLINK_MAX_SAMPLES_PER_S: number = 2_000;
export const DEFAULT_UPLINK_MAX_CONNECTIONS: number = 256;
export const DEFAULT_HEALTH_FLUSH_MS: number = 10_000;
export const DEFAULT_HOST_KEY: string = "cloud";
const MIN_HEALTH_FLUSH_MS = 1_000;
const MAX_HEALTH_FLUSH_MS = 15_000;
const HOST_KEY_PATTERN = /^[a-z0-9-]{1,64}$/;
/** One full uplink batch (`UPLINK_MAX_SAMPLES`): a lower rate could never admit one. */
const MIN_UPLINK_SAMPLES_PER_S = 500;

/**
 * The largest delay `setInterval` honours.
 *
 * Node clamps anything above a 32-bit signed integer to **1 ms** and prints a
 * `TimeoutOverflowWarning` — measured: a delay of `100000000000` fired twice in
 * 25 ms. For `INGEST_RELOAD_MS` that turns the four-table binding query into a
 * ~1 ms loop against the pilot Postgres the API also reads, so a typo meant to
 * slow the reload down speeds it up without bound.
 */
const MAX_TIMER_MS = 2 ** 31 - 1;

/**
 * The largest byte cap the on-disk buffer accepts.
 *
 * Unlike a timer this ceiling is not a fact about the language runtime — it
 * is a fact about a disk: 1 TiB is more than any pilot host provisions for
 * `INGEST_BUFFER_DIR`, so anything above it is a typo (a missing `*1024`) and
 * not a deliberately large buffer.
 */
const MAX_BUFFER_BYTES = 2 ** 40;

export function positiveInt(
  raw: string | undefined,
  fallback: number,
  name: string,
  max: number,
): number {
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }
  // Plain decimal digits only. `Number()` alone accepts `1e21` and `0x493e0`,
  // both of which are integers, so `INGEST_STALE_AFTER_MS=1e21` would start
  // cleanly and disable the staleness alarm for ever with no error and no log
  // line. A parser that fails open is worse the more the value matters, and
  // this one now gates a monitoring control rather than only a port.
  if (!/^\d+$/.test(raw.trim())) {
    throw new Error(`${name} must be a positive integer, got "${raw}"`);
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    // Loud, not silent: a typo'd port that quietly falls back to the default is
    // how two processes end up fighting over 9102.
    throw new Error(`${name} must be a positive integer, got "${raw}"`);
  }
  // The digits check closed `1e21` and left the plain-decimal door open, which
  // is the same failure in different clothes: `INGEST_STALE_AFTER_MS` at 1e20
  // passes every test above, is not a safe integer, and switches the staleness
  // alarm off for ever in silence. Each caller states its own ceiling, because
  // "positive integer" is not the constraint — a port has 65535, a timer has
  // 2^31-1, and neither is a fact about integers.
  if (!Number.isSafeInteger(value) || value > max) {
    throw new Error(`${name} must be between 1 and ${max}, got "${raw}"`);
  }
  return value;
}


/**
 * The live window `writeResolved` notifies inside, **bounded at both ends**.
 *
 * The floor is the reason this is not `positiveInt`: a window of `0` notifies
 * no row at all, which is the `INGEST_NOTIFY=off` switch ADR 0016 §6 commit 4
 * deleted, back under a new name — rows landing while every dashboard goes
 * dead, with no error. A window of a few seconds is the same failure for any
 * reading that waits in a queue. 60 s is the smallest value that still
 * notifies a reading the host was a little slow to write. The ceiling stops a
 * replay of a long outage being announced as live: past 15 minutes a reading
 * is history to the alarm engine.
 */
function readNotifyLiveWindowMs(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") {
    return NOTIFY_LIVE_WINDOW_MS;
  }
  const value = /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : Number.NaN;
  if (
    !Number.isSafeInteger(value) ||
    value < MIN_NOTIFY_LIVE_WINDOW_MS ||
    value > MAX_NOTIFY_LIVE_WINDOW_MS
  ) {
    throw new Error(
      `INGEST_NOTIFY_LIVE_WINDOW_MS must be an integer between ${MIN_NOTIFY_LIVE_WINDOW_MS} and ` +
        `${MAX_NOTIFY_LIVE_WINDOW_MS}, got "${raw}"`,
    );
  }
  return value;
}

/**
 * The buffer directory, trimmed, defaulted, and **required to be absolute**.
 *
 * A relative value resolves against the process working directory — `/app/apps/
 * ingest` in the image — so the buffer would land on the container's writable
 * layer, the named volume mounted at `/var/lib/bms-ingest` would sit unused,
 * and every spilled segment would vanish with the next `docker compose up`.
 * Nothing in the store can detect that: the directory it is handed is created
 * and written perfectly well. Ruling 4 says a host that cannot buffer refuses
 * to start; a host that buffers into a place nothing preserves is the same
 * failure with a `disk buffer opened` line in front of it.
 */
function readBufferDir(raw: string | undefined): string {
  const trimmed = raw === undefined ? "" : raw.trim();
  if (trimmed === "") {
    return DEFAULT_BUFFER_DIR;
  }
  if (!isAbsolute(trimmed)) {
    throw new Error(`INGEST_BUFFER_DIR must be an absolute path, got "${trimmed}"`);
  }
  return trimmed;
}

/**
 * `packages/shared` has no `@types/node` reachable, so `resolveCredentialKeys`
 * works over `Uint8Array` and takes its base64 decoder from the caller. This is
 * the host's half; `rtu-config.js` injects the same one.
 */
const decodeKey: Base64Decoder = (value) => Buffer.from(value, "base64");

/** `INGEST_UPLINK_PORT`: unset or blank is no listener; otherwise a port that is not the health port. */
function readUplinkPort(raw: string | undefined, healthPort: number): number | undefined {
  if (raw === undefined || raw.trim() === "") {
    return undefined;
  }
  const port = positiveInt(raw, 0, "INGEST_UPLINK_PORT", 65535);
  if (port === healthPort) {
    throw new Error(`INGEST_UPLINK_PORT must differ from INGEST_HOST_HEALTH_PORT, both are ${port}`);
  }
  return port;
}

/** `INGEST_UPLINK_MAX_SAMPLES_PER_S`, bounded at both ends. */
function readUplinkRate(raw: string | undefined): number {
  const value = positiveInt(raw, DEFAULT_UPLINK_MAX_SAMPLES_PER_S, "INGEST_UPLINK_MAX_SAMPLES_PER_S", 100_000);
  if (value < MIN_UPLINK_SAMPLES_PER_S) {
    throw new Error(
      `INGEST_UPLINK_MAX_SAMPLES_PER_S must be between ${MIN_UPLINK_SAMPLES_PER_S} and 100000, got "${raw ?? ""}"`,
    );
  }
  return value;
}

/** `INGEST_HEALTH_FLUSH_MS`, bounded at both ends (ADR 0127 decision 16). */
function readHealthFlushMs(raw: string | undefined): number {
  const value = positiveInt(raw, DEFAULT_HEALTH_FLUSH_MS, "INGEST_HEALTH_FLUSH_MS", MAX_HEALTH_FLUSH_MS);
  if (value < MIN_HEALTH_FLUSH_MS) {
    throw new Error(
      `INGEST_HEALTH_FLUSH_MS must be between ${MIN_HEALTH_FLUSH_MS} and ${MAX_HEALTH_FLUSH_MS}, got "${raw ?? ""}"`,
    );
  }
  return value;
}

/** `INGEST_HOST_KEY`: trimmed, defaulted, and refused unless `[a-z0-9-]{1,64}` (the `varchar(64)` key). */
function readHostKey(raw: string | undefined): string {
  const trimmed = raw === undefined ? "" : raw.trim();
  if (trimmed === "") {
    return DEFAULT_HOST_KEY;
  }
  if (!HOST_KEY_PATTERN.test(trimmed)) {
    throw new Error(`INGEST_HOST_KEY must be 1 to 64 of a-z, 0-9 and '-', got ${JSON.stringify(trimmed)}`);
  }
  return trimmed;
}

/**
 * The plain-MQTT broker allow-list (ADR 0114 decision 1). Exported so the edge
 * entry point reads the variable through this module too (`E7.2` plan M16, P6):
 * `host/config.ts` stays the one file in `apps/ingest` that names it. A bad
 * entry throws, and the process refuses to start.
 */
export function readMqttPlaintextHosts(env: NodeJS.ProcessEnv): ReadonlySet<string> {
  return parseMqttPlaintextHosts(env.MQTT_PLAINTEXT_HOSTS);
}

/**
 * The Modbus host allow-list (ADR 0141 decision 22). Unset means the cloud host
 * dials no Modbus endpoint. A bad entry throws, and the process refuses to
 * start. The edge does not read it: its devices are on the site LAN by design.
 */
export function readModbusTcpHosts(env: NodeJS.ProcessEnv): ModbusTcpHostAllowList {
  return parseModbusTcpHosts(env.MODBUS_TCP_HOSTS);
}

/**
 * The BACnet host allow-list (ADR 0143 decision 10). Unset means the cloud host
 * reads no BACnet endpoint. A bad entry throws, naming `BACNET_HOSTS` and the
 * entry's position, and the process refuses to start. The edge does not read it.
 */
export function readBacnetHosts(env: NodeJS.ProcessEnv): BacnetHostAllowList {
  return parseBacnetHosts(env.BACNET_HOSTS);
}

/** Pure over its input, so the parsing rules are testable without mutating `process.env`. */
export function readHostConfig(env: NodeJS.ProcessEnv): HostConfig {
  const databaseUrl = env.DATABASE_URL;
  if (databaseUrl === undefined || databaseUrl.trim() === "") {
    throw new Error("DATABASE_URL is required");
  }

  // ADR 0062 decision 5 with Amendment 1 — **the ingest's refused boot.**
  //
  // The call is deliberately not wrapped: a `CredentialKeyConfigError` escapes
  // to `main().catch`, which logs `ingest host failed to start` and exits 1,
  // the same treatment a missing `DATABASE_URL` gets. Dead configuration that
  // waits for the first decrypt surfaces in production, at a broker connection,
  // on one RTU — and a rotation whose version bump was forgotten would look
  // like a single flaky station rather than like a mistake in the environment.
  //
  // It lives here rather than in `main.ts` because this is the tested module:
  // `main.ts` is the piece with no test around it, so a branch there is a
  // branch nothing checks. `config.spec.ts` names which of the resolver's four
  // refusals each of its rows reaches.
  const credentialKeys = resolveCredentialKeys(env, decodeKey);

  // `INGEST_NOTIFY` was deleted at ADR 0016 §6 commit 4 and is deliberately
  // **ignored** rather than refused. A stale `INGEST_NOTIFY=off` left in an
  // operator's `.env` now does nothing, which is the safe direction: realtime
  // stays on. Refusing to start on its presence would take the pilot down over a
  // variable that no longer has any effect.
  //
  // There is no `notifyEnabled` here on purpose. The host always notifies every
  // row inside the live window (ADR 0123 decision 10), and that window is
  // bounded below, so there is no configuration that can run ingest with
  // realtime silently off — the failure mode commit 4 exists to remove.
  //
  // Four things carry that guarantee: the positive `pg_notify` assertion in
  // `normaliser.spec.ts`, which fails if any suppression path returns; the
  // `tests/repo-invariants.test.ts` check that nothing reads the deleted
  // `INGEST_NOTIFY` variable; the floor in `readNotifyLiveWindowMs` above, held
  // by `config.spec.ts`; and `writeResolved` refusing a window outside the same
  // bounds, held by `normaliser-notify-window.spec.ts`.
  const healthPort = positiveInt(
    env.INGEST_HOST_HEALTH_PORT,
    DEFAULT_HEALTH_PORT,
    "INGEST_HOST_HEALTH_PORT",
    65535,
  );
  return {
    databaseUrl,
    healthPort,
    reloadMs: positiveInt(
      env.INGEST_RELOAD_MS,
      DEFAULT_RELOAD_MS,
      "INGEST_RELOAD_MS",
      MAX_TIMER_MS,
    ),
    staleAfterMs: positiveInt(
      env.INGEST_STALE_AFTER_MS,
      DEFAULT_STALE_AFTER_MS,
      "INGEST_STALE_AFTER_MS",
      MAX_TIMER_MS,
    ),
    mqttConnectionDefaults: {
      // The ADR 0007 pilot tested `!== "false"`, so anything other than the exact
      // string "false" leaves verification on. Transcribed rather than
      // reinterpreted.
      rejectUnauthorized: env.MQTT_TLS_REJECT_UNAUTHORIZED !== "false",
    },
    bufferDir: readBufferDir(env.INGEST_BUFFER_DIR),
    bufferMaxAgeMs: positiveInt(
      env.INGEST_BUFFER_MAX_AGE_MS,
      DEFAULT_BUFFER_MAX_AGE_MS,
      "INGEST_BUFFER_MAX_AGE_MS",
      MAX_TIMER_MS,
    ),
    bufferMaxBytes: positiveInt(
      env.INGEST_BUFFER_MAX_BYTES,
      DEFAULT_BUFFER_MAX_BYTES,
      "INGEST_BUFFER_MAX_BYTES",
      MAX_BUFFER_BYTES,
    ),
    credentialKeyConfigured: credentialKeys.current !== null,
    // ADR 0114 decision 1: not wrapped, so a bad entry escapes to `main().catch`
    // and the host refuses to start, like the credential-key refusal above.
    mqttPlaintextHosts: readMqttPlaintextHosts(env),
    // ADR 0141 decision 22: not wrapped either, so a bad entry refuses start.
    modbusTcpHosts: readModbusTcpHosts(env),
    // ADR 0143 decision 10: not wrapped either, so a bad entry refuses start.
    bacnetHosts: readBacnetHosts(env),
    notifyLiveWindowMs: readNotifyLiveWindowMs(env.INGEST_NOTIFY_LIVE_WINDOW_MS),
    uplinkPort: readUplinkPort(env.INGEST_UPLINK_PORT, healthPort),
    uplinkMaxSamplesPerS: readUplinkRate(env.INGEST_UPLINK_MAX_SAMPLES_PER_S),
    uplinkMaxConnections: positiveInt(
      env.INGEST_UPLINK_MAX_CONNECTIONS,
      DEFAULT_UPLINK_MAX_CONNECTIONS,
      "INGEST_UPLINK_MAX_CONNECTIONS",
      10_000,
    ),
    healthFlushMs: readHealthFlushMs(env.INGEST_HEALTH_FLUSH_MS),
    hostKey: readHostKey(env.INGEST_HOST_KEY),
  };
}
