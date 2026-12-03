import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * `F1.3` plan T6.8 / ADR 0143 decisions 2 and 16, plan ruling P6 — the BACnet
 * client is read only, and the beta library is held in one place.
 *
 * - Among the runtime files of `apps/` and `packages/`, only the transport
 *   (`apps/ingest/src/adapters/bacnet-transport.ts`) and the loopback test
 *   device P6 allows (`apps/ingest/src/testing/bacnet-test-device.ts`, which
 *   never ships) import `@bacnet-js/client`.
 * - The transport calls only `readProperty`, `readPropertyMultiple`,
 *   `subscribeCov`, `on` and `close` on the client: an allow-list.
 * - No scanned file names a write, device-management, discovery or
 *   private-transfer service of the library (`client.d.ts`, 3.3.2).
 * - The adapter files own no repeating timer, no endless loop, and no
 *   self-scheduling `setTimeout`: the one `setTimeout` is the one-shot
 *   cancellation deadline in `bacnet.ts`'s `disconnect()` (ADR 0016 §5 rule 4).
 *
 * Every pattern has a positive control. Inline assertions are the `tests/`
 * carve-out in AGENTS.md §4.6.
 */

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const read = (file: string) => readFileSync(join(repoRoot, file), "utf8");

const TRANSPORT = "apps/ingest/src/adapters/bacnet-transport.ts";
const TEST_DEVICE = "apps/ingest/src/testing/bacnet-test-device.ts";

/** The adapter files: no timer, no loop, no write service. Asserted by name, not by count. */
const ADAPTER_FILES = [
  "apps/ingest/src/adapters/bacnet.ts",
  TRANSPORT,
  "apps/ingest/src/adapters/bacnet-read-plan.ts",
  "apps/ingest/src/adapters/bacnet-cov.ts",
] as const;

/** Every file the service-name scan reads: the adapter files and the test device. */
const SERVICE_SCAN = [...ADAPTER_FILES, TEST_DEVICE] as const;

/** Removes `//` and `/* *\/` comments outside string literals, keeping newlines (as `f1.2-modbus-read-only`). */
function stripComments(source: string): string {
  let out = "";
  let quote: string | null = null;
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i] as string;
    const next = source[i + 1];
    if (quote) {
      out += c;
      if (c === "\\") {
        out += next ?? "";
        i += 1;
      } else if (c === quote) {
        quote = null;
      }
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      quote = c;
      out += c;
      continue;
    }
    if (c === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
      out += "\n";
      continue;
    }
    if (c === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        if (source[i] === "\n") out += "\n";
        i += 1;
      }
      i += 1;
      continue;
    }
    out += c;
  }
  return out;
}

/** Runtime source files under `apps/*\/src` and `packages/*\/src`: no spec, no test, no build output. */
function runtimeFiles(): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name === "dist") continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        walk(path);
      } else if (/\.(?:ts|tsx|js|mjs|cjs)$/.test(name) && !/\.(?:spec|test)\.[cm]?[jt]sx?$/.test(name)) {
        found.push(relative(repoRoot, path).split("\\").join("/"));
      }
    }
  };
  for (const root of ["apps", "packages"]) {
    for (const pkg of readdirSync(join(repoRoot, root))) {
      const src = join(repoRoot, root, pkg, "src");
      if (existsSync(src)) walk(src);
    }
  }
  return found.sort();
}

const IMPORTS_LIBRARY = /(?:\bfrom\s*|\brequire\s*\(\s*|\bimport\s*\(\s*)["']@bacnet-js\/client(?:\/[^"']*)?["']/;

/** Methods the transport may call on the library client (plan T6.8). */
const CLIENT_ALLOW = ["close", "on", "readProperty", "readPropertyMultiple", "subscribeCov"];
const CLIENT_CALL = /\bclient\??\.(\w+)\s*\(/g;
const clientCallsIn = (source: string): string[] => [...source.matchAll(CLIENT_CALL)].map((m) => m[1] as string);

/** The write, management, discovery and transfer services of `client.d.ts` 3.3.2. */
const FORBIDDEN_SERVICES = [
  "writeProperty",
  "writePropertyMultiple",
  "whoIs",
  "whoIsThroughBBMD",
  "registerForeignDevice",
  "deviceCommunicationControl",
  "reinitializeDevice",
  "createObject",
  "deleteObject",
  "addListElement",
  "removeListElement",
  "writeFile",
  "timeSync",
  "timeSyncUTC",
  "subscribeProperty",
  "confirmedPrivateTransfer",
  "unconfirmedPrivateTransfer",
  "acknowledgeAlarm",
];
const FORBIDDEN = new RegExp(`\\b(?:${FORBIDDEN_SERVICES.join("|")})\\b`);

const REPEATING_TIMER = /\bsetInterval\s*\(/;
const ENDLESS_LOOP = /\bwhile\s*\(\s*true\s*\)|\bfor\s*\(\s*[^;)]*;\s*;/;
const SET_TIMEOUT = /\bsetTimeout\s*\(/g;

describe("F1.3 — the BACnet client is read only (ADR 0143 decisions 2, 16; plan T6.8)", () => {
  it("scans exactly the named files, and each exists", () => {
    expect([...SERVICE_SCAN]).toEqual([
      "apps/ingest/src/adapters/bacnet.ts",
      "apps/ingest/src/adapters/bacnet-transport.ts",
      "apps/ingest/src/adapters/bacnet-read-plan.ts",
      "apps/ingest/src/adapters/bacnet-cov.ts",
      "apps/ingest/src/testing/bacnet-test-device.ts",
    ]);
    for (const file of SERVICE_SCAN) {
      expect(existsSync(join(repoRoot, file)), `${file} is in the scan but does not exist`).toBe(true);
    }
  });

  it("only the transport and the test device import @bacnet-js/client", () => {
    const files = runtimeFiles();
    expect(files.length, "the runtime walk found nothing; this check is vacuous").toBeGreaterThan(100);
    expect(files).toContain(TRANSPORT);
    const importers = files.filter((file) => IMPORTS_LIBRARY.test(stripComments(read(file))));
    expect(importers).toEqual([TRANSPORT, TEST_DEVICE].sort());
  });

  it("the transport calls only readProperty, readPropertyMultiple, subscribeCov, on and close on the client", () => {
    const calls = clientCallsIn(stripComments(read(TRANSPORT)));
    expect(calls.length, "no client call was found; this check is vacuous").toBeGreaterThan(0);
    expect([...new Set(calls)].filter((name) => !CLIENT_ALLOW.includes(name))).toEqual([]);
    for (const name of ["readProperty", "readPropertyMultiple", "subscribeCov", "on", "close"]) {
      expect(calls, name).toContain(name);
    }
  });

  it("no scanned file names a write, management, discovery or transfer service", () => {
    for (const file of SERVICE_SCAN) {
      const offending = stripComments(read(file))
        .split("\n")
        .map((line, index) => ({ line, number: index + 1 }))
        .filter(({ line }) => FORBIDDEN.test(line))
        .map(({ number, line }) => `${file}:${number}: ${line.trim()}`);
      expect(offending, "a BACnet write or management service appears in the read-only client").toEqual([]);
    }
  });

  it("the adapter files own no repeating timer, no endless loop, and only the one cancellation deadline", () => {
    for (const file of ADAPTER_FILES) {
      const source = stripComments(read(file));
      expect(REPEATING_TIMER.test(source), file).toBe(false);
      expect(ENDLESS_LOOP.test(source), file).toBe(false);
      const timeouts = [...source.matchAll(SET_TIMEOUT)].length;
      expect(timeouts, file).toBe(file === "apps/ingest/src/adapters/bacnet.ts" ? 1 : 0);
    }
    // The one `setTimeout` sits in `disconnect()`, and nothing it calls schedules again.
    const adapter = stripComments(read("apps/ingest/src/adapters/bacnet.ts"));
    const disconnect = adapter.slice(adapter.indexOf("async disconnect()"), adapter.indexOf("health: () => health"));
    expect(disconnect).toMatch(/deadline = setTimeout\(resolve, bound\);/);
    expect(disconnect).toMatch(/clearTimeout\(deadline\);/);
  });

  it("each pattern catches what it claims (positive controls)", () => {
    expect(IMPORTS_LIBRARY.test('import bacnet from "@bacnet-js/client";')).toBe(true);
    expect(IMPORTS_LIBRARY.test('import { encode } from "@bacnet-js/client/dist/lib/npdu.js";')).toBe(true);
    expect(IMPORTS_LIBRARY.test('const lib = require("@bacnet-js/client");')).toBe(true);
    expect(IMPORTS_LIBRARY.test('await import("@bacnet-js/client")')).toBe(true);
    expect(IMPORTS_LIBRARY.test('import x from "@bacnet-js/other";')).toBe(false);
    expect(clientCallsIn("this.client.writeProperty(r, o, 85, v, {});")).toEqual(["writeProperty"]);
    expect(clientCallsIn("client?.close(); client.on('error', f)")).toEqual(["close", "on"]);
    for (const line of ["client.writeProperty(a)", "x.whoIs()", "c.timeSyncUTC(r, d)", "reinitializeDevice", "c.subscribeProperty("]) {
      expect(FORBIDDEN.test(line), line).toBe(true);
    }
    for (const line of ["client.subscribeCov(r, o, 1, false, false, 300)", "readPropertyMultiple", "writeFileSync"]) {
      expect(FORBIDDEN.test(line), line).toBe(false);
    }
    expect(REPEATING_TIMER.test("setInterval(tick, 1000)")).toBe(true);
    expect(ENDLESS_LOOP.test("while (true) {")).toBe(true);
    expect(ENDLESS_LOOP.test("for (;;) {")).toBe(true);
    expect(ENDLESS_LOOP.test("for (let i = 0; ; i += 1) {")).toBe(true);
    expect(ENDLESS_LOOP.test("for (let i = 0; i < n; i += 1) {")).toBe(false);
    expect([..."setTimeout(a, 1); setTimeout (b, 2)".matchAll(SET_TIMEOUT)]).toHaveLength(2);
  });
});
