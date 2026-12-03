import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * `F1.1` / ADR 0016 — the ingest contract surface, asserted where it can
 * actually break.
 *
 * These live in the repo project rather than in `apps/ingest` because two of
 * the three are *packaging* invariants: they are about how `@bms/shared`
 * publishes its subpath, which no application-level test would notice breaking.
 * Inline assertions are the `tests/` carve-out in AGENTS.md §4.6.
 */

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const sharedPkgPath = join(repoRoot, "packages", "shared", "package.json");
const require_ = createRequire(import.meta.url);

/** The six ADR 0016 froze. `modbus_rtu` and `dcs` are deliberately absent. */
const FROZEN_PROTOCOLS = ["mqtt", "modbus_tcp", "bacnet", "opc_ua", "snmp", "rest_poller"];

describe("ADR 0016 ingest contracts", () => {
  // Resolved through `createRequire` rather than a bare `import`: this project
  // runs from the repo root, where Vite's resolver has no workspace link to
  // `@bms/shared`. Node's own resolution does — and it is the resolution that
  // matters, because `apps/sim` loads the package exactly this way.
  const loadIngest = () =>
    require_("@bms/shared/ingest") as { INGEST_PROTOCOLS: readonly string[] };

  it("freezes the protocol union, so adding one is a deliberate change", () => {
    // Order matters as little as membership, but asserting the exact array
    // means an adapter PR that adds a protocol has to say so in this diff —
    // which is the point. ADR 0016 §7 makes it a one-line change on purpose.
    expect([...loadIngest().INGEST_PROTOCOLS]).toEqual(FROZEN_PROTOCOLS);
  });

  it("keeps every ingest protocol expressible in onboarding", () => {
    const { INGEST_PROTOCOLS } = loadIngest();

    // **This used to scrape the union out of `index.ts` as text**, because
    // `OnboardingProtocol` was a type and types are erased before a test can
    // see them. `F4.23` (ADR 0030) made the schema the source and the type
    // `z.infer` of it, so the union is now a RUNTIME value and can simply be
    // read. Strictly better: a source scan cannot tell a real union from one
    // inside a comment, and it breaks whenever the declaration is reformatted.
    //
    // The old form did not fail silently when it broke — its anti-vacuity
    // floor caught the migration on the first run, which is the whole reason
    // §4.4 asks for one.
    const { onboardingProtocolSchema } = require_("@bms/shared/contracts") as {
      onboardingProtocolSchema: { options: readonly string[] };
    };
    const onboarding = [...onboardingProtocolSchema.options];

    expect(
      onboarding.length,
      "onboardingProtocolSchema exposed no options — the schema shape changed and this check is now vacuous",
    ).toBeGreaterThan(0);

    const missing = INGEST_PROTOCOLS.filter((p) => !onboarding.includes(p));
    expect(missing, `ingest protocols absent from OnboardingProtocol: ${missing.join(", ")}`).toEqual(
      [],
    );
  });

  it("publishes the MQTT config, device and draft schemas through ./ingest", () => {
    // `F3.24a` (ADR 0093 decision 4): the ingest host and this project load
    // `dist/ingest.js` through the subpath, not the source, so a schema the
    // source exports but the built subpath does not would pass every
    // source-level spec and break the ingest host at boot.
    const ingest = require_("@bms/shared/ingest") as Record<string, unknown>;
    for (const name of ["mqttConfigSchema", "mqttDeviceSchema", "mqttDraftConfigSchema"]) {
      const schema = ingest[name] as { safeParse?: unknown } | undefined;
      expect(typeof schema, `${name} is not exported by @bms/shared/ingest`).toBe("object");
      expect(typeof schema?.safeParse, `${name} has no safeParse function`).toBe("function");
    }
  });

  it("publishes the plain-MQTT allowlist parser and predicate through ./ingest", () => {
    // `F4.326` (ADR 0114 decision 1): the ingest host loads `dist/ingest.js`, so
    // a parser the source exports but the built subpath does not would boot the
    // host with no allowlist check at all.
    const ingest = require_("@bms/shared/ingest") as Record<string, unknown>;
    for (const name of ["parseMqttPlaintextHosts", "mqttPlaintextDecision"]) {
      expect(typeof ingest[name], `${name} is not exported by @bms/shared/ingest`).toBe("function");
    }
    expect(ingest.MQTT_PLAINTEXT_NOT_ALLOWED_MESSAGE).toBe(
      "Plain MQTT is not allowed for this broker host; ask the operator to add it to MQTT_PLAINTEXT_HOSTS",
    );
  });

  it("publishes the Modbus TCP host allow-list parser and predicate through ./ingest", () => {
    // `F1.2` (ADR 0141 decision 22): the ingest host loads `dist/ingest.js`, so
    // a parser the source exports but the built subpath does not would leave
    // the cloud host with no Modbus allow-list check at all.
    const ingest = require_("@bms/shared/ingest") as Record<string, unknown>;
    for (const name of ["parseModbusTcpHosts", "modbusTcpHostAllowed"]) {
      expect(typeof ingest[name], `${name} is not exported by @bms/shared/ingest`).toBe("function");
    }
    expect(ingest.MODBUS_TCP_HOSTS_ENV).toBe("MODBUS_TCP_HOSTS");
  });

  it("publishes the payload format decoder and schema through ./ingest", () => {
    // `F4.334` (ADR 0116 decision 3): the ingest host and the worker load the
    // built subpath, so the decoder must be in `dist/ingest.js`, not only in source.
    const ingest = require_("@bms/shared/ingest") as Record<string, unknown>;
    expect(typeof ingest.decodeMqttPayload, "decodeMqttPayload is not exported").toBe("function");
    const schema = ingest.mqttPayloadFormatDefinitionSchema as { safeParse?: unknown } | undefined;
    expect(typeof schema?.safeParse, "mqttPayloadFormatDefinitionSchema is not exported").toBe("function");
    expect(ingest.MQTT_BUILTIN_PAYLOAD_FORMAT_CODE).toBe("thinkiot-envelope");
  });

  it("publishes the binary payload format pieces through ./ingest", () => {
    // `F4.343` (ADR 0119 decision 2): the binary decoder and the hex parser ride
    // the same built subpath the ingest host and the worker load.
    const ingest = require_("@bms/shared/ingest") as Record<string, unknown>;
    expect(typeof ingest.hexToBytes, "hexToBytes is not exported").toBe("function");
    expect(typeof ingest.decodeBinary, "decodeBinary is not exported").toBe("function");
    expect(ingest.MQTT_DECODE_FAILURES as readonly string[]).toContain("binary-length-mismatch");
  });

  it("publishes the uplink wire schema and its bounds through ./ingest", () => {
    // `E7.2` (ADR 0123 decision 4): the edge client and the cloud receiver both
    // load the built subpath, so a schema only the source exports would pass
    // every shared spec and leave both ends of the uplink without a parser.
    const ingest = require_("@bms/shared/ingest") as Record<string, unknown>;
    for (const name of ["uplinkBatchSchema", "uplinkSampleSchema", "uplinkResponseSchema"]) {
      const schema = ingest[name] as { safeParse?: unknown } | undefined;
      expect(typeof schema?.safeParse, `${name} is not exported by @bms/shared/ingest`).toBe("function");
    }
    expect(ingest.UPLINK_MAX_SAMPLES).toBe(500);
    expect(ingest.UPLINK_MAX_BODY_BYTES).toBe(262_144);
    expect(ingest.UPLINK_MAX_DECODED_BYTES).toBe(1_048_576);
    expect(ingest.UPLINK_MAX_FUTURE_MS).toBe(60_000);
    expect(ingest.UPLINK_MAX_AGE_MS).toBe(561_600_000);
    expect(String(ingest.UPLINK_TOKEN_PATTERN)).toBe("/^bmsgw_[A-Za-z0-9_-]{43}$/");
    // ADR 0123 Amendment 2: the edge drops a batch only on one of the receiver's own codes.
    expect(ingest.UPLINK_REFUSAL_STATUS).toMatchObject({ "bad-schema": 400, "too-large": 413, unauthorized: 401 });
  });

  it("publishes the edge configuration file schema and its bounds through ./ingest", () => {
    // `E7.2` (ADR 0123 decisions 3 and 7): the edge entry point loads the built
    // subpath, so a schema only the source exports would leave the box unable to start.
    const ingest = require_("@bms/shared/ingest") as Record<string, unknown>;
    const schema = ingest.edgeConfigFileSchema as { safeParse?: unknown } | undefined;
    expect(typeof schema?.safeParse, "edgeConfigFileSchema is not exported by @bms/shared/ingest").toBe("function");
    expect(ingest.EDGE_DEFAULT_BUFFER_MAX_AGE_MS).toBe(259_200_000);
    expect(ingest.EDGE_MAX_BUFFER_MAX_AGE_MS).toBe(518_400_000);
    expect(ingest.EDGE_DEFAULT_BUFFER_MAX_BYTES).toBe(1_073_741_824);
    expect(ingest.EDGE_MIN_REPLAY_MAX_SAMPLES_PER_S).toBe(50);
    expect(String(ingest.EDGE_CREDENTIAL_ENV_PATTERN)).toBe("/^EDGE_CRED_[A-Z0-9_]+$/");
  });

  it("publishes the Modbus schemas, codec and poll interval bound through ./ingest", () => {
    // `F1.2` (ADR 0141 decisions 2, 7, 10): the ingest host, the edge, the API
    // and the simulator load the built subpath, so a schema or codec function
    // only the source exports would leave the adapter with nothing to parse
    // or encode with.
    const ingest = require_("@bms/shared/ingest") as Record<string, unknown>;
    for (const name of [
      "modbusRegisterSchema",
      "modbusRegistersSchema",
      "modbusConfigSchema",
      "modbusDeviceSchema",
      "modbusDraftConfigSchema",
      "deviceProfileSchema",
      "pollIntervalMsSchema",
    ]) {
      const schema = ingest[name] as { safeParse?: unknown } | undefined;
      expect(typeof schema?.safeParse, `${name} is not exported by @bms/shared/ingest`).toBe("function");
    }
    for (const name of [
      "encodeReadRequest",
      "decodeReadResponse",
      "decodeRegisterValue",
      "createMbapFrameAssembler",
      "serveModbusFrame",
    ]) {
      expect(typeof ingest[name], `${name} is not exported by @bms/shared/ingest`).toBe("function");
    }
    expect(ingest.POLL_INTERVAL_MIN_MS).toBe(1_000);
    expect(ingest.POLL_INTERVAL_MAX_MS).toBe(3_600_000);
    expect(ingest.MODBUS_REGISTERS_MAX).toBe(256);
    expect([...(ingest.MODBUS_READ_FUNCTION_CODES as readonly number[])]).toEqual([1, 2, 3, 4]);
  });

  it("publishes the BACnet schemas, host allow-list, stock profiles and poll interval through ./ingest", () => {
    // `F1.3` (ADR 0143 decisions 5, 7, 10, 12, 14; plan T5.5): the ingest host, the edge, the API
    // and the web load the built subpath, so a piece only the source exports would leave the
    // adapter with nothing to parse with, or the cloud host with no BACnet allow-list check.
    const ingest = require_("@bms/shared/ingest") as Record<string, unknown>;
    for (const name of [
      "bacnetPointSchema",
      "bacnetPointsSchema",
      "bacnetHostSchema",
      "bacnetConfigSchema",
      "bacnetDeviceSchema",
      "bacnetDraftConfigSchema",
      "bacnetDeviceProfileSchema",
      "deviceProfileCodeSchema",
      "deviceProfileReferenceSchema",
      "deviceProfileSourceSchema",
    ]) {
      const schema = ingest[name] as { safeParse?: unknown } | undefined;
      expect(typeof schema?.safeParse, `${name} is not exported by @bms/shared/ingest`).toBe("function");
    }
    for (const name of [
      "parseBacnetHosts",
      "bacnetHostAllowed",
      "BacnetHostsConfigError",
      "canonicalBacnetHost",
      "isBacnetHost",
    ]) {
      expect(typeof ingest[name], `${name} is not exported by @bms/shared/ingest`).toBe("function");
    }
    expect(ingest.BACNET_HOSTS_ENV).toBe("BACNET_HOSTS");
    expect(ingest.BACNET_INSTANCE_MAX).toBe(4_194_302);
    expect(ingest.BACNET_POINTS_MAX).toBe(256);
    expect(ingest.BACNET_DEFAULT_PORT).toBe(47_808);
    expect(Array.isArray(ingest.BACNET_OBJECT_TYPES)).toBe(true);
    expect(ingest.BACNET_DEFAULT_POLL_INTERVAL_MS).toBe(60_000);
    expect(ingest.DEVICE_PROFILE_PROTOCOLS).toEqual(["modbus_tcp", "bacnet"]);
    expect(Array.isArray(ingest.STOCK_BACNET_PROFILES)).toBe(true);
    // The allow-list's shared format helpers stay inside the package (plan C4).
    for (const name of ["parseHostAllowList", "hostAllowListAllows", "parseIpv4", "isHostName"]) {
      expect(ingest[name], `${name} leaked through @bms/shared/ingest`).toBeUndefined();
    }
  });

  it("publishes the notify live window through ./ingest", () => {
    // `E7.2` (ADR 0123 decision 10): the API's manual-entry write and the
    // ingest host's `writeResolved` gate `pg_notify` on one constant.
    const ingest = require_("@bms/shared/ingest") as Record<string, unknown>;
    expect(ingest.NOTIFY_LIVE_WINDOW_MS).toBe(300_000);
  });

  it("publishes ./ingest under both import and require conditions", () => {
    // ADR 0016 §8 calls this out specifically: `apps/sim` consumes @bms/shared
    // through `createRequire(import.meta.url)`, so an import-only condition
    // would break it — at runtime, in the simulator, with nothing else failing.
    const pkg = JSON.parse(readFileSync(sharedPkgPath, "utf8")) as {
      exports: Record<string, Record<string, string>>;
    };
    const entry = pkg.exports["./ingest"];
    expect(entry, "packages/shared must export the ./ingest subpath").toBeTruthy();
    for (const condition of ["types", "import", "require"]) {
      expect(entry[condition], `./ingest is missing its "${condition}" condition`).toBeTruthy();
    }

    // And the declared targets must exist once built, or the map is a promise
    // the package does not keep.
    const sharedDir = join(repoRoot, "packages", "shared");
    for (const condition of ["types", "import", "require"]) {
      const target = join(sharedDir, entry[condition]);
      expect(
        existsSync(target),
        `${entry[condition]} is declared for "${condition}" but missing — run \`pnpm --filter @bms/shared build\``,
      ).toBe(true);
    }
  });

  it("loads the declared import target as ESM", async () => {
    // The require condition is covered by every other case here. This one
    // proves the *import* condition's target is genuinely loadable rather than
    // merely present on disk — the two can diverge, and a broken import
    // condition would surface only in whichever consumer used ESM.
    const pkg = JSON.parse(readFileSync(sharedPkgPath, "utf8")) as {
      exports: Record<string, Record<string, string>>;
    };
    const target = join(repoRoot, "packages", "shared", pkg.exports["./ingest"].import);
    const loaded = (await import(pathToFileURL(target).href)) as {
      INGEST_PROTOCOLS?: readonly string[];
    };
    expect([...(loaded.INGEST_PROTOCOLS ?? [])]).toEqual(FROZEN_PROTOCOLS);
  });
});
