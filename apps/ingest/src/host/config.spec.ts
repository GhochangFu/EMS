import { randomBytes } from "node:crypto";

import { NOTIFY_LIVE_WINDOW_MS } from "@bms/shared/ingest";

import {
  DEFAULT_BUFFER_DIR,
  DEFAULT_BUFFER_MAX_AGE_MS,
  DEFAULT_BUFFER_MAX_BYTES,
  DEFAULT_HEALTH_PORT,
  DEFAULT_RELOAD_MS,
  DEFAULT_STALE_AFTER_MS,
  readHostConfig,
} from "./config.js";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

function expectThrow(fn: () => unknown, message: string): void {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  assert(threw, message);
}

type ThrownShape = { readonly name?: unknown; readonly message?: unknown };

/** Runs `fn`, returns what it threw, and fails when it threw nothing. */
function thrownBy(fn: () => unknown, what: string): ThrownShape {
  try {
    fn();
  } catch (err) {
    if (typeof err === "object" && err !== null) {
      return err as ThrownShape;
    }
    throw new Error(`${what} threw a non-object: ${String(err)}`);
  }
  throw new Error(`expected ${what} to throw`);
}

function nameOf(err: ThrownShape): string {
  return String(err.name);
}

function messageOf(err: ThrownShape): string {
  return String(err.message);
}

/** A base64 key of exactly `bytes` bytes. Generated, never a fixture. */
function keyOf(bytes: number): string {
  return randomBytes(bytes).toString("base64");
}

const BASE = { DATABASE_URL: "postgres://localhost/bms" };

/** Host environment parsing (ADR 0016 §6). */
export function runHostConfigTests(): void {
  // ---- there is no NOTIFY switch any more (ADR 0016 §6 commit 4) ----------

  {
    // Commit 4 deleted `INGEST_NOTIFY`, and this is the assertion that keeps it
    // deleted. The host always notifies every live row, so no environment can
    // run ingest with realtime silently off (the live window of ADR 0123
    // decision 10 is bounded below, `runNotifyLiveWindowConfigTests`) — rows landing while every dashboard is dead, with no
    // error and no alarm, was the live failure mode the flag had become.
    //
    // Asserting the *absence* of the key is what makes this fail if the flag is
    // reinstated. A behavioural assertion cannot: `readHostConfig` has no way to
    // observe whether anything notifies.
    const config: Record<string, unknown> = { ...readHostConfig({ ...BASE }) };
    assert(
      !("notifyEnabled" in config),
      "HostConfig must carry no notify switch — commit 4 removed the only way to " +
        "run ingest with realtime silently off, and a reinstated flag restores it",
    );
  }

  {
    // A stale `INGEST_NOTIFY` in an operator's `.env` is **ignored**, not
    // refused: refusing to start over a variable that can no longer do anything
    // would take the pilot down for nothing.
    //
    // The assertion is that these values **no longer throw**, which is the half
    // that actually changed — `"true"`, `"1"`, `"yes"` and `"enabled"` each
    // refused startup before commit 4, on the reasoning that a typo must not
    // silently pick a side. There is no side left to pick. Asserting key-absence
    // in a loop would not have worked: `readHostConfig` never reads the
    // variable, so the loop value cannot influence the outcome and every
    // iteration would assert the same thing as the block above.
    for (const stale of ["off", "on", "true", "1", "yes", "enabled", "garbage", ""]) {
      let threw = false;
      try {
        readHostConfig({ ...BASE, INGEST_NOTIFY: stale });
      } catch {
        threw = true;
      }
      assert(
        !threw,
        `INGEST_NOTIFY="${stale}" must be inert, not refused — a value left in an ` +
          `operator's .env can no longer change anything, and failing startup over ` +
          `it trades a real outage for a no-op`,
      );
    }
  }

  // ---- the health port default survives the entry point that caused it ----

  {
    // The ADR 0007 pilot bound 9102 as `INGEST_METRICS_PORT`, and §6 commit 3
    // needed both processes up at once, so the host could not share it. Commit 4
    // deleted that entry point and the variable with it. The default stays 9103
    // rather than being "tidied" to 9102, so two hosts side by side still need
    // only one variable set.
    const RETIRED_METRICS_PORT = 9102;
    const config = readHostConfig({ ...BASE });
    assert(
      config.healthPort !== RETIRED_METRICS_PORT,
      `the host must not default to the retired ${RETIRED_METRICS_PORT}. Got ${config.healthPort}.`,
    );
    assert(
      config.healthPort === DEFAULT_HEALTH_PORT,
      `the default health port should be ${DEFAULT_HEALTH_PORT}, got ${config.healthPort}`,
    );
  }

  {
    // `INGEST_METRICS_PORT` no longer exists anywhere. A copy left in an old
    // `.env` must not move the host's port.
    const config = readHostConfig({ ...BASE, INGEST_METRICS_PORT: "9102" });
    assert(
      config.healthPort === DEFAULT_HEALTH_PORT,
      "the retired INGEST_METRICS_PORT must not move the host's port",
    );
  }

  assert(
    readHostConfig({ ...BASE, INGEST_HOST_HEALTH_PORT: "9999" }).healthPort === 9999,
    "the health port is overridable",
  );

  // ---- numeric parsing is strict ------------------------------------------

  // `1e21` and `0x493e0` are the ones `Number.isInteger` waves through. They
  // matter most for `INGEST_STALE_AFTER_MS`: a silently-accepted 1e21 ms window
  // means no RTU is ever stale and the alarm is off with nothing said.
  for (const bad of ["0", "-1", "abc", "80.5", "1e21", "0x493e0", "3e5", " 12 34"]) {
    expectThrow(
      () => readHostConfig({ ...BASE, INGEST_HOST_HEALTH_PORT: bad }),
      `port "${bad}" must be rejected — a typo that silently falls back to the ` +
        `default is how two processes end up fighting over one port`,
    );
    expectThrow(
      () => readHostConfig({ ...BASE, INGEST_RELOAD_MS: bad }),
      `reload interval "${bad}" must be rejected`,
    );
    expectThrow(
      () => readHostConfig({ ...BASE, INGEST_STALE_AFTER_MS: bad }),
      `staleness window "${bad}" must be rejected — a window that silently ` +
        `falls back to the default is a fleet reported healthy on the wrong rule`,
    );
    expectThrow(
      () => readHostConfig({ ...BASE, INGEST_BUFFER_MAX_AGE_MS: bad }),
      `buffer max age "${bad}" must be rejected`,
    );
    expectThrow(
      () => readHostConfig({ ...BASE, INGEST_BUFFER_MAX_BYTES: bad }),
      `buffer max bytes "${bad}" must be rejected`,
    );
  }

  // ---- and a magnitude the digit check waves through ----------------------

  // The `/^\d+$/` guard above closed `1e21` and left the plain-decimal door
  // open, which is the same failure in different clothes. Measured before
  // fixing: `100000000000000000000` passes the regex, passes `Number.isInteger`
  // and is > 0 — so the staleness alarm switched off for ever with no error and
  // no log line, which is exactly what the digit check was added to prevent.
  for (const huge of ["100000000000000000000", "99999999999999999999999"]) {
    expectThrow(
      () => readHostConfig({ ...BASE, INGEST_STALE_AFTER_MS: huge }),
      `staleness window "${huge}" is not a safe integer and must be rejected — ` +
        `an accepted one means no RTU is ever stale`,
    );
    expectThrow(
      () => readHostConfig({ ...BASE, INGEST_BUFFER_MAX_AGE_MS: huge }),
      `buffer max age "${huge}" is not a safe integer and must be rejected`,
    );
    expectThrow(
      () => readHostConfig({ ...BASE, INGEST_BUFFER_MAX_BYTES: huge }),
      `buffer max bytes "${huge}" is not a safe integer and must be rejected`,
    );
  }

  // `setInterval` clamps anything over 2^31-1 to **1 ms** and carries on with a
  // `TimeoutOverflowWarning`. Measured: a delay of 100000000000 fired twice in
  // 25 ms. So a typo meant to slow the reload down instead turns the four-table
  // binding query into a ~1 ms loop against the Postgres the API also reads.
  expectThrow(
    () => readHostConfig({ ...BASE, INGEST_RELOAD_MS: "100000000000" }),
    "a reload interval above 2^31-1 must be rejected — Node clamps it to 1 ms " +
      "and the binding query becomes a hot loop",
  );
  assert(
    readHostConfig({ ...BASE, INGEST_RELOAD_MS: String(2 ** 31 - 1) }).reloadMs === 2 ** 31 - 1,
    "the largest delay setInterval honours is still accepted — the bound is a ceiling, not a fence",
  );

  // A port is not a timer. 65535 is the constraint, and 65536 must not pass
  // merely because it is a small safe integer.
  expectThrow(
    () => readHostConfig({ ...BASE, INGEST_HOST_HEALTH_PORT: "65536" }),
    "a port above 65535 must be rejected",
  );
  assert(
    readHostConfig({ ...BASE, INGEST_HOST_HEALTH_PORT: "65535" }).healthPort === 65535,
    "the highest valid port is accepted",
  );

  assert(readHostConfig({ ...BASE }).reloadMs === DEFAULT_RELOAD_MS, "the reload default is 60 s");
  assert(DEFAULT_RELOAD_MS === 60_000, "the ADR 0007 pilot reloaded every 60 s; the host matches it");
  assert(
    readHostConfig({ ...BASE, INGEST_RELOAD_MS: "5000" }).reloadMs === 5_000,
    "the reload interval is overridable",
  );

  // ---- the staleness window (`F1.7`) ---------------------------------------

  assert(
    readHostConfig({ ...BASE }).staleAfterMs === DEFAULT_STALE_AFTER_MS,
    "the staleness default applies when the variable is unset",
  );
  // Measured, not chosen: the nine live PHE RTUs publish every ~60 s (probe,
  // 2026-08-22, 600 s window, 9–10 messages each — `docs/f1.7-fleet-probe.md`).
  //
  // **Stated as its own constant, not as a multiple of `DEFAULT_RELOAD_MS`.**
  // The reload interval is how often point mappings are refreshed; it happens
  // to be 60_000 too, and pinning to it made this assertion mean nothing it
  // said: widening the reload for an unrelated reason would go red citing
  // publish cycles, and a fleet that slowed to five-minute publishing would
  // stay green while the window became one missed cycle instead of five.
  const MEASURED_PUBLISH_INTERVAL_MS = 60_000;
  assert(
    DEFAULT_STALE_AFTER_MS >= 5 * MEASURED_PUBLISH_INTERVAL_MS,
    "the staleness window must clear five publish cycles, or one lost message reads as a dead RTU",
  );
  assert(
    readHostConfig({ ...BASE, INGEST_STALE_AFTER_MS: "900000" }).staleAfterMs === 900_000,
    "a slower protocol can widen the window",
  );

  // ---- the on-disk buffer (ADR 0016 Amendment 4) ---------------------------

  {
    const config = readHostConfig({ ...BASE });
    assert(
      config.bufferDir === DEFAULT_BUFFER_DIR,
      `the buffer directory default should be ${DEFAULT_BUFFER_DIR}, got ${config.bufferDir}`,
    );
    assert(
      DEFAULT_BUFFER_DIR === "/var/lib/bms-ingest",
      "the default buffer directory is the path ruling 4 names and compose mounts",
    );
    assert(
      config.bufferMaxAgeMs === DEFAULT_BUFFER_MAX_AGE_MS,
      "the buffer max-age default applies when the variable is unset",
    );
    assert(
      DEFAULT_BUFFER_MAX_AGE_MS === 60 * 60 * 1000,
      "the buffer keeps a rolling 1 h, per docs/AGENTS.production.md:218",
    );
    assert(
      config.bufferMaxBytes === DEFAULT_BUFFER_MAX_BYTES,
      "the buffer max-bytes default applies when the variable is unset",
    );
    assert(
      DEFAULT_BUFFER_MAX_BYTES === 256 * 1024 * 1024,
      "the buffer caps at 256 MiB, per Amendment 4 ruling 3",
    );
  }

  assert(
    readHostConfig({ ...BASE, INGEST_BUFFER_DIR: " /tmp/x " }).bufferDir === "/tmp/x",
    "the buffer directory is overridable, and trimmed",
  );
  assert(
    readHostConfig({ ...BASE, INGEST_BUFFER_DIR: "/var/lib/x" }).bufferDir === "/var/lib/x",
    "an absolute path is accepted as given",
  );

  // A relative value resolves against the container's working directory
  // (`/app/apps/ingest`), so the buffer lands on the writable layer, the named
  // volume mounted at `/var/lib/bms-ingest` is never touched, and the backlog
  // is destroyed by the next container replace — with `disk buffer opened`
  // logged as though everything were well. Nothing downstream can see it, so
  // it has to be refused here.
  expectThrow(
    () => readHostConfig({ ...BASE, INGEST_BUFFER_DIR: "data/buffer" }),
    "a relative INGEST_BUFFER_DIR must be rejected",
  );
  expectThrow(
    () => readHostConfig({ ...BASE, INGEST_BUFFER_DIR: "  ./buffer  " }),
    "a relative INGEST_BUFFER_DIR is still relative after trimming",
  );
  assert(
    readHostConfig({ ...BASE, INGEST_BUFFER_MAX_AGE_MS: "60000" }).bufferMaxAgeMs === 60_000,
    "the buffer max age is overridable",
  );
  assert(
    readHostConfig({ ...BASE, INGEST_BUFFER_MAX_BYTES: "1048576" }).bufferMaxBytes === 1_048_576,
    "the buffer max bytes is overridable",
  );

  // A blank directory must fall back to the default, not become an empty
  // string — an empty path would reach `mkdir("")` and fail with a message
  // naming nothing, which is unusable for diagnosing a startup failure.
  assert(
    readHostConfig({ ...BASE, INGEST_BUFFER_DIR: "   " }).bufferDir === DEFAULT_BUFFER_DIR,
    "a blank INGEST_BUFFER_DIR must fall back to the default, not an empty string",
  );

  // The buffer max age shares `MAX_TIMER_MS` with the other timers: Node
  // clamps a `setInterval` delay above 2^31-1 to 1 ms.
  expectThrow(
    () => readHostConfig({ ...BASE, INGEST_BUFFER_MAX_AGE_MS: String(2 ** 31) }),
    "a buffer max age above 2^31-1 must be rejected",
  );
  assert(
    readHostConfig({ ...BASE, INGEST_BUFFER_MAX_AGE_MS: String(2 ** 31 - 1) }).bufferMaxAgeMs ===
      2 ** 31 - 1,
    "the largest delay setInterval honours is still accepted for the buffer max age",
  );

  // The buffer max bytes ceiling is 1 TiB — a fact about a disk, not about
  // integers, so it is its own constant rather than reusing a timer's bound.
  expectThrow(
    () => readHostConfig({ ...BASE, INGEST_BUFFER_MAX_BYTES: String(2 ** 40 + 1) }),
    "a buffer max bytes above 1 TiB must be rejected",
  );
  assert(
    readHostConfig({ ...BASE, INGEST_BUFFER_MAX_BYTES: String(2 ** 40) }).bufferMaxBytes ===
      2 ** 40,
    "1 TiB itself is accepted — the bound is a ceiling, not a fence",
  );

  // ---- DATABASE_URL is required -------------------------------------------

  expectThrow(() => readHostConfig({}), "a missing DATABASE_URL must fail at startup");
  expectThrow(
    () => readHostConfig({ DATABASE_URL: "   " }),
    "a blank DATABASE_URL must fail too — it would otherwise reach pg as an empty string",
  );

  // ---- the MQTT TLS escape hatch is transcribed, not reinterpreted --------

  {
    // The ADR 0007 pilot tested `MQTT_TLS_REJECT_UNAUTHORIZED !== "false"`, so
    // *only* the exact string "false" turns verification off.
    assert(
      readHostConfig({ ...BASE }).mqttConnectionDefaults.rejectUnauthorized === true,
      "TLS verification defaults on",
    );
    assert(
      readHostConfig({ ...BASE, MQTT_TLS_REJECT_UNAUTHORIZED: "false" }).mqttConnectionDefaults
        .rejectUnauthorized === false,
      '"false" turns TLS verification off, matching the ADR 0007 pilot',
    );
    for (const value of ["FALSE", "0", "no", "", "true"]) {
      assert(
        readHostConfig({ ...BASE, MQTT_TLS_REJECT_UNAUTHORIZED: value }).mqttConnectionDefaults
          .rejectUnauthorized === true,
        `"${value}" must leave TLS verification ON — only the exact string "false" disables it`,
      );
    }
  }
}

/**
 * `E8.4` / ADR 0062 decision 5 with Amendment 1 — the credential key window is
 * resolved here, so dead configuration is the ingest's **refused boot**.
 *
 * `readHostConfig` is where it lives rather than `main.ts` for the reason this
 * module's header already gives: `main.ts` is the piece with no test around it.
 * A `CredentialKeyConfigError` thrown here reaches `main().catch`, which logs
 * `ingest host failed to start` and exits 1 — the same treatment a missing
 * `DATABASE_URL` gets.
 *
 * **The refusal functions below all assert on one error class**, and
 * `resolveCredentialKeys` throws `CredentialKeyConfigError` from **five**
 * different guards in one function, in this order: the version parse, the
 * current-key length, the previous-key length, the version-0 window, and the
 * previous-without-current window. So a fixture that leaves an earlier guard
 * live cannot gate a later one — the test sees a throw and cannot tell which
 * guard produced it. That defect passed review twice on this branch (plan §13
 * corrections 1 and 4). Each **refusal** function therefore states which guard
 * it reaches, pins a phrase belonging to that guard, and asserts the
 * **neighbouring** guard's phrase is absent.
 *
 * `runCredentialKeyOpenWindowAcceptedTests` and `runCredentialKeyUnsetTests`
 * are the exceptions, deliberately: they assert a *successful* boot and never
 * see an error, so they have no guard to name. They are the positive controls
 * for the refusals — without them, a `resolveCredentialKeys` that threw on
 * everything would satisfy every other function in this file.
 *
 * This docblock previously said "four functions" and "four guards" and claimed
 * the negative-assertion rule held for all of them. All three were wrong; the
 * 2026-09-11 code review found them. A file whose subject is *which guard
 * answered* had miscounted its own subject.
 */

/**
 * A previous key with no version bump makes the previous key version 0, and no
 * row can hold version 0 (decision 5).
 *
 * **Reaches guard 4.** Both keys are a valid 32 bytes and `VERSION` is unset, so
 * the two length guards and the version parse are all satisfied and cannot be
 * what threw. `32 bytes` is asserted absent because that is the neighbouring
 * guard's phrase: deleting the version-0 rule alone would otherwise let this row
 * go green on a length refusal.
 */
export function runCredentialKeyVersionZeroRefusedTests(): void {
  const err = thrownBy(
    () =>
      readHostConfig({
        ...BASE,
        CREDENTIAL_ENCRYPTION_KEY: keyOf(32),
        CREDENTIAL_ENCRYPTION_KEY_PREVIOUS: keyOf(32),
      }),
    "a previous key with no version bump",
  );
  assert(
    nameOf(err) === "CredentialKeyConfigError",
    `dead configuration is refused by name, got ${nameOf(err)}: ${messageOf(err)}`,
  );
  assert(
    messageOf(err).includes("version 0"),
    `the refusal must name version 0, got ${messageOf(err)}`,
  );
  assert(
    !messageOf(err).includes("32 bytes"),
    `a length refusal answered instead of the version-0 one, so this row would go green ` +
      `with decision 5's guard deleted: ${messageOf(err)}`,
  );
}

/**
 * The positive control for the two refusals: an **open** window boots, and says
 * the key is configured.
 *
 * Without this, a `readHostConfig` that refused every window carrying a previous
 * key would satisfy both refusal functions.
 */
export function runCredentialKeyOpenWindowAcceptedTests(): void {
  const config = readHostConfig({
    ...BASE,
    CREDENTIAL_ENCRYPTION_KEY: keyOf(32),
    CREDENTIAL_ENCRYPTION_KEY_PREVIOUS: keyOf(32),
    CREDENTIAL_ENCRYPTION_KEY_VERSION: "2",
  });
  assert(
    config.credentialKeyConfigured,
    "an open rotation window boots, and reports a configured key",
  );
}

/**
 * An **unset** key is not dead configuration — it is unconfigured. The host
 * boots and every fail-closed path downstream reads `false`
 * (`planEndpoints` skips decryption entirely on it).
 *
 * Reddens if Amendment 1's "malformed refuses, unset does not" line is
 * collapsed into a single refusal.
 */
export function runCredentialKeyUnsetTests(): void {
  const config = readHostConfig({ ...BASE });
  assert(
    !config.credentialKeyConfigured,
    "an unset CREDENTIAL_ENCRYPTION_KEY is unconfigured, not dead — the host still boots",
  );
}

/**
 * A previous key that is not 32 bytes is dead configuration too (decision 5).
 *
 * **Reaches guard 3, and `VERSION=2` is what makes that true.** The length check
 * runs *before* the version-0 check, so with `VERSION` unset this row would
 * still throw — from the version-0 guard — and would go green against a build
 * with the length rule deleted. That is plan §13 correction 4, one task later
 * and in a different file. The absent `version 0` is what proves which guard
 * answered.
 */
export function runCredentialKeyShortPreviousRefusedTests(): void {
  const err = thrownBy(
    () =>
      readHostConfig({
        ...BASE,
        CREDENTIAL_ENCRYPTION_KEY: keyOf(32),
        CREDENTIAL_ENCRYPTION_KEY_PREVIOUS: keyOf(16),
        CREDENTIAL_ENCRYPTION_KEY_VERSION: "2",
      }),
    "a 16-byte previous key",
  );
  assert(
    nameOf(err) === "CredentialKeyConfigError",
    `a short key is refused by name, got ${nameOf(err)}: ${messageOf(err)}`,
  );
  assert(
    messageOf(err).includes("32 bytes"),
    `the refusal must name the required length, got ${messageOf(err)}`,
  );
  assert(
    !messageOf(err).includes("version 0"),
    `the version-0 refusal answered instead of the length one, so this row would go green ` +
      `with the length rule deleted: ${messageOf(err)}`,
  );
}

/**
 * `F4.326` / ADR 0114 decision 1 — `MQTT_PLAINTEXT_HOSTS` is parsed here, the
 * host's one `process.env` reader, with the shared parser.
 *
 * Unset is the empty set (today's behaviour); a listed value is trimmed and
 * lower-cased; a bad entry escapes `readHostConfig` so the host refuses to
 * start, with a message that names the entry's position and not its text.
 * Reddens if the parse is wrapped in a swallowing `try/catch`.
 */
export function runMqttPlaintextHostsConfigTests(): void {
  assert(
    readHostConfig({ ...BASE }).mqttPlaintextHosts.size === 0,
    "an unset MQTT_PLAINTEXT_HOSTS allows no host to connect plain",
  );
  const listed = readHostConfig({ ...BASE, MQTT_PLAINTEXT_HOSTS: " Broker.Example , b.example" });
  assert(
    [...listed.mqttPlaintextHosts].sort().join(",") === "b.example,broker.example",
    `the list is trimmed and lower-cased, got ${[...listed.mqttPlaintextHosts].join(",")}`,
  );
  const err = thrownBy(
    () => readHostConfig({ ...BASE, MQTT_PLAINTEXT_HOSTS: "ok.example,secret.example:1883" }),
    "a bad MQTT_PLAINTEXT_HOSTS entry",
  );
  assert(nameOf(err) === "MqttPlaintextHostsConfigError", `wrong error: ${nameOf(err)}`);
  assert(
    messageOf(err) === "MQTT_PLAINTEXT_HOSTS entry 2 is not a host name",
    `the refusal names the position: ${messageOf(err)}`,
  );
  assert(!messageOf(err).includes("secret.example"), "the refusal never echoes the entry");
}

/**
 * `F1.2` / ADR 0141 decision 22 — `MODBUS_TCP_HOSTS` is parsed here with the
 * shared parser.
 *
 * Unset is the empty list, so the cloud host dials no Modbus endpoint; a bad
 * entry escapes `readHostConfig` so the host refuses to start, with a message
 * that names the entry's position and not its text. Reddens if the parse is
 * wrapped in a swallowing `try/catch` or reads the wrong variable.
 */
export function runModbusTcpHostsConfigTests(): void {
  const unset = readHostConfig({ ...BASE }).modbusTcpHosts;
  assert(
    unset.names.size === 0 && unset.ipv4Cidrs.length === 0,
    "an unset MODBUS_TCP_HOSTS allows the cloud host to dial no Modbus endpoint",
  );
  const listed = readHostConfig({ ...BASE, MODBUS_TCP_HOSTS: " Meter.Site , 10.0.0.7/24" }).modbusTcpHosts;
  assert(
    [...listed.names].join(",") === "meter.site" &&
      listed.ipv4Cidrs.length === 1 &&
      listed.ipv4Cidrs[0]!.base === 0x0a000000 &&
      listed.ipv4Cidrs[0]!.prefix === 24,
    `the list is trimmed, lower-cased and normalized, got ${[...listed.names].join(",")}`,
  );
  const err = thrownBy(
    () => readHostConfig({ ...BASE, MODBUS_TCP_HOSTS: "ok.site,secret.site:502" }),
    "a bad MODBUS_TCP_HOSTS entry",
  );
  assert(nameOf(err) === "ModbusTcpHostsConfigError", `wrong error: ${nameOf(err)}`);
  assert(
    messageOf(err) === "MODBUS_TCP_HOSTS entry 2 is not a host name, an IP address or an IPv4 CIDR block",
    `the refusal names the position: ${messageOf(err)}`,
  );
  assert(!messageOf(err).includes("secret.site"), "the refusal never echoes the entry");
}

/**
 * `F1.3` / ADR 0143 decision 10 (plan C17, T6.6) — `BACNET_HOSTS`, the same
 * format and parser as `MODBUS_TCP_HOSTS`. Unset reads no BACnet endpoint; a
 * bad entry refuses to boot with a message naming `BACNET_HOSTS` and the
 * position, never the Modbus variable and never the entry. Reddens if the
 * parse reads the Modbus variable or is wrapped in a swallowing `try/catch`.
 */
export function runBacnetHostsConfigTests(): void {
  const unset = readHostConfig({ ...BASE }).bacnetHosts;
  assert(
    unset.names.size === 0 && unset.ipv4Cidrs.length === 0,
    "an unset BACNET_HOSTS allows the cloud host to read no BACnet endpoint",
  );
  const listed = readHostConfig({
    ...BASE,
    BACNET_HOSTS: " Controller.Site , 10.0.1.7/24",
    MODBUS_TCP_HOSTS: "meter.site",
  }).bacnetHosts;
  assert(
    [...listed.names].join(",") === "controller.site" &&
      listed.ipv4Cidrs.length === 1 &&
      listed.ipv4Cidrs[0]!.base === 0x0a000100 &&
      listed.ipv4Cidrs[0]!.prefix === 24,
    `BACNET_HOSTS is read on its own, trimmed and lower-cased, got ${[...listed.names].join(",")}`,
  );
  const err = thrownBy(
    () => readHostConfig({ ...BASE, BACNET_HOSTS: "ok.site,hidden.site:47808" }),
    "a bad BACNET_HOSTS entry",
  );
  assert(nameOf(err) === "BacnetHostsConfigError", `wrong error: ${nameOf(err)}`);
  assert(
    messageOf(err) === "BACNET_HOSTS entry 2 is not a host name, an IP address or an IPv4 CIDR block",
    `the refusal names BACNET_HOSTS and the position: ${messageOf(err)}`,
  );
  assert(!messageOf(err).includes("hidden.site"), "the refusal never echoes the entry");
}

/**
 * `E7.2` / ADR 0123 decision 10 — `INGEST_NOTIFY_LIVE_WINDOW_MS`, the window
 * inside which `writeResolved` notifies a row.
 *
 * Unset is `NOTIFY_LIVE_WINDOW_MS` (5 min, the API's rule). Accepted from
 * 60 000 to 900 000 ms (plan P4, ruled "as recommended"); anything else
 * refuses start-up. The floor is the point: a window of `0` would notify
 * nothing, which is the deleted `INGEST_NOTIFY=off` under a new name, and a
 * very small one is the same failure for any reading that waits a few seconds
 * in a queue. The ceiling keeps a replay of a long outage from being announced
 * as live. Reddens if the floor is dropped.
 */
export function runNotifyLiveWindowConfigTests(): void {
  const unset = readHostConfig({ ...BASE }).notifyLiveWindowMs;
  assert(
    unset === NOTIFY_LIVE_WINDOW_MS && unset === 300_000,
    `an unset INGEST_NOTIFY_LIVE_WINDOW_MS is the shared five-minute window, got ${unset}`,
  );
  const blank = readHostConfig({ ...BASE, INGEST_NOTIFY_LIVE_WINDOW_MS: " " }).notifyLiveWindowMs;
  assert(blank === 300_000, `a blank value is unset, got ${blank}`);

  for (const [raw, expected] of [
    ["60000", 60_000],
    ["120000", 120_000],
    [" 900000 ", 900_000],
  ] as const) {
    const got = readHostConfig({ ...BASE, INGEST_NOTIFY_LIVE_WINDOW_MS: raw }).notifyLiveWindowMs;
    assert(got === expected, `INGEST_NOTIFY_LIVE_WINDOW_MS="${raw}" must read ${expected}, got ${got}`);
  }

  for (const raw of ["0", "59999", "900001", "abc", "5m", "1e5", "-60000", "60000.5"]) {
    const err = thrownBy(
      () => readHostConfig({ ...BASE, INGEST_NOTIFY_LIVE_WINDOW_MS: raw }),
      `INGEST_NOTIFY_LIVE_WINDOW_MS="${raw}"`,
    );
    assert(
      messageOf(err).startsWith("INGEST_NOTIFY_LIVE_WINDOW_MS must be an integer between 60000 and 900000"),
      `INGEST_NOTIFY_LIVE_WINDOW_MS="${raw}" must refuse start-up and name the variable and its ` +
        `bounds — a window of 0 is the deleted INGEST_NOTIFY switch; got: ${messageOf(err)}`,
    );
  }
}

/**
 * `E7.2` / ADR 0123 decision 4 — `INGEST_UPLINK_PORT`. Unset is "no
 * listener", never a default port: the receiver is internet-facing once PR 4
 * routes it, so it exists only where someone asked for it.
 */
export function runUplinkPortConfigTests(): void {
  const unset = readHostConfig({ ...BASE }).uplinkPort;
  assert(unset === undefined, `an unset INGEST_UPLINK_PORT means no listener, got ${String(unset)}`);
  const blank = readHostConfig({ ...BASE, INGEST_UPLINK_PORT: "  " }).uplinkPort;
  assert(blank === undefined, `a blank INGEST_UPLINK_PORT means no listener, got ${String(blank)}`);

  const set = readHostConfig({ ...BASE, INGEST_UPLINK_PORT: "9110" }).uplinkPort;
  assert(set === 9110, `INGEST_UPLINK_PORT=9110 must read 9110, got ${String(set)}`);

  for (const raw of ["0", "65536", "abc", "9110.5", "-1", "1e4"]) {
    const err = thrownBy(() => readHostConfig({ ...BASE, INGEST_UPLINK_PORT: raw }), `INGEST_UPLINK_PORT="${raw}"`);
    assert(
      messageOf(err).startsWith("INGEST_UPLINK_PORT must be"),
      `INGEST_UPLINK_PORT="${raw}" must refuse start-up and name the variable; got: ${messageOf(err)}`,
    );
  }

  const clash = thrownBy(
    () => readHostConfig({ ...BASE, INGEST_HOST_HEALTH_PORT: "9102", INGEST_UPLINK_PORT: "9102" }),
    "the same port twice",
  );
  assert(
    messageOf(clash).includes("INGEST_UPLINK_PORT") && messageOf(clash).includes("INGEST_HOST_HEALTH_PORT"),
    `an uplink port equal to the health port must refuse start-up naming both; got: ${messageOf(clash)}`,
  );
}

/** `E7.2` security review M2 and L2 — the uplink's rate and connection bounds. */
export function runUplinkLimitsConfigTests(): void {
  const unset = readHostConfig({ ...BASE });
  assert(unset.uplinkMaxSamplesPerS === 2000, `default rate is 2000/s, got ${unset.uplinkMaxSamplesPerS}`);
  assert(unset.uplinkMaxConnections === 256, `default max connections is 256, got ${unset.uplinkMaxConnections}`);
  const set = readHostConfig({ ...BASE, INGEST_UPLINK_MAX_SAMPLES_PER_S: "500", INGEST_UPLINK_MAX_CONNECTIONS: "10000" });
  assert(set.uplinkMaxSamplesPerS === 500 && set.uplinkMaxConnections === 10_000, "the bounds themselves are accepted");
  for (const raw of ["499", "100001", "0", "abc", "1e4"]) {
    const err = thrownBy(
      () => readHostConfig({ ...BASE, INGEST_UPLINK_MAX_SAMPLES_PER_S: raw }),
      `INGEST_UPLINK_MAX_SAMPLES_PER_S="${raw}"`,
    );
    assert(
      messageOf(err).startsWith("INGEST_UPLINK_MAX_SAMPLES_PER_S must be"),
      `INGEST_UPLINK_MAX_SAMPLES_PER_S="${raw}" must refuse start-up naming the variable; got: ${messageOf(err)}`,
    );
  }
  for (const raw of ["0", "10001", "x"]) {
    const err = thrownBy(
      () => readHostConfig({ ...BASE, INGEST_UPLINK_MAX_CONNECTIONS: raw }),
      `INGEST_UPLINK_MAX_CONNECTIONS="${raw}"`,
    );
    assert(messageOf(err).startsWith("INGEST_UPLINK_MAX_CONNECTIONS must be"), `got: ${messageOf(err)}`);
  }
}

/** `F3.16` / ADR 0127 decision 16 — the health flush interval and the host key. */
export function runDeviceHealthConfigTests(): void {
  const unset = readHostConfig({ ...BASE });
  assert(unset.healthFlushMs === 10_000, `default flush is 10 s, got ${unset.healthFlushMs}`);
  assert(unset.hostKey === "cloud", `default host key is cloud, got ${unset.hostKey}`);
  const set = readHostConfig({ ...BASE, INGEST_HEALTH_FLUSH_MS: "1000", INGEST_HOST_KEY: " edge-site-7 " });
  assert(set.healthFlushMs === 1_000 && set.hostKey === "edge-site-7", "the floor and a trimmed key are accepted");
  assert(readHostConfig({ ...BASE, INGEST_HEALTH_FLUSH_MS: "15000" }).healthFlushMs === 15_000, "the ceiling is accepted");
  assert(readHostConfig({ ...BASE, INGEST_HOST_KEY: "k".repeat(64) }).hostKey.length === 64, "64 characters are accepted");
  for (const raw of ["999", "15001", "0", "abc", "1e4"]) {
    const err = thrownBy(() => readHostConfig({ ...BASE, INGEST_HEALTH_FLUSH_MS: raw }), `INGEST_HEALTH_FLUSH_MS="${raw}"`);
    assert(messageOf(err).startsWith("INGEST_HEALTH_FLUSH_MS must be"), `INGEST_HEALTH_FLUSH_MS="${raw}": ${messageOf(err)}`);
  }
  for (const raw of ["Cloud", "k".repeat(65), "a b", "a_b", "a\nb"]) {
    const err = thrownBy(() => readHostConfig({ ...BASE, INGEST_HOST_KEY: raw }), `INGEST_HOST_KEY=${JSON.stringify(raw)}`);
    assert(messageOf(err).startsWith("INGEST_HOST_KEY must be"), `INGEST_HOST_KEY=${JSON.stringify(raw)}: ${messageOf(err)}`);
  }
}
