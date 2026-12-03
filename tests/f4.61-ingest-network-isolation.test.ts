import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const composePath = join(repoRoot, "docker-compose.yml");
const modbusSimPath = join(repoRoot, "apps/sim/src/modbus-sim.js");
const bacnetSimDir = join(repoRoot, "infra/bacnet-sim");

/**
 * `F4.61` / ADR 0016 Amendment 8, Decisions 2 and 3 — the compose network
 * topology, and the absence of a host publication, are repo invariants, held
 * statically because CI never runs `docker compose`.
 *
 * The health endpoint's body is unauthenticated and, since `F1.7`, names
 * every enabled RTU, when each last reported and which are silent — a
 * targeting signal for remote unattended water stations. Before this row the
 * compose file declared no `networks:` at all, so every sibling container on
 * the default bridge could `GET http://ingest:9102/`. After: `ingest` joins a
 * user-defined network `ingest` and nothing else; `postgres` joins `default`
 * and `ingest`, so the ingest host can still reach it; every other service
 * stays on `default` alone. And `ingest` publishes no port: on Docker Desktop
 * a port on the host's `127.0.0.1` is reachable from every container through
 * `host.docker.internal`.
 *
 * **There is no YAML parser here** (the repo has none, and adding one is a
 * §9.4 dependency), so the file refuses what it cannot read instead of
 * passing over it: `networksOf` throws on a form it does not parse, any
 * `networks:` key on a service other than `ingest` and `postgres` fails (the
 * ruling is that every other service stays on `default` alone, so the key has
 * no legitimate use there), and a YAML merge key or `extends:` fails, because
 * either can bring a key in that no text match sees.
 *
 * `F1.2` plan PR 8 (ADR 0016 Amendment 10 (b), ruling P5) adds a third
 * network, `modbus-sim`, `internal`, joined by `ingest` and the Modbus
 * simulator alone, so the cloud host can poll the simulator while the
 * simulator still reaches neither `postgres` nor any other service. The
 * simulator's own service runs only under the `modbus` profile, publishes no
 * port, carries no database URL, and its entry file is socket plumbing over
 * the shared `serveModbusFrame` with one listener.
 *
 * `F1.3` plan PR 10 (ADR 0143 decision 17, ADR 0016 Amendment 10 (b) by
 * cross-reference) adds a fourth, `bacnet-sim`, on the same pattern: internal,
 * joined by `ingest` and the BACnet simulator alone, the simulator under the
 * `bacnet` profile with no port, no database URL and no env file. Its image is
 * a C build of a pinned `bacnet-stack` tag that CI never builds (plan M13,
 * ruling P10 (a)), so the Dockerfile's tag and commit hash, and the absence of any
 * write tool outside `infra/bacnet-sim/`, are held here statically.
 *
 * Helpers `withoutComments` and `serviceBlock` are copied from
 * `tests/f3.3-object-storage-invariants.test.ts` (file-local there, not
 * imported); the compose-reader shape follows `tests/f1.10-ingest-buffer-volume.test.ts`.
 * Comments are stripped before any parse so a comment that merely mentions
 * `ingest:` cannot satisfy an assertion.
 */

/** Strip `#` comments so a commented-out line cannot satisfy an assertion. */
function withoutComments(yaml: string): string {
  return yaml
    .split("\n")
    .map((line) => line.replace(/\s+#.*$/, "").replace(/^\s*#.*$/, ""))
    .join("\n");
}

/** One top-level `<name>:` service block: from its heading to the next two-space service key. */
function serviceBlock(composeText: string, name: string): string {
  const start = new RegExp(`^ {2}${name}:\\s*$`, "m").exec(composeText);
  expect(start, `docker-compose.yml must declare a \`${name}\` service`).not.toBeNull();
  const after = composeText.slice(start?.index ?? 0);
  const next = /\n {2}[A-Za-z_][\w-]*:\s*$/m.exec(after.slice(1));
  return next === null ? after : after.slice(0, next.index + 1);
}

/**
 * The text of a top-level `<key>:` block (e.g. `networks:`, `volumes:`,
 * `services:`), from its heading to the next zero-indent key, or `""` when
 * the heading is absent.
 */
function topLevelSection(compose: string, key: string): string {
  const start = new RegExp(`^${key}:\\s*$`, "m").exec(compose);
  if (start === null) return "";
  const after = compose.slice(start.index + start[0].length);
  const next = /\n[A-Za-z_][\w-]*:\s*$/m.exec(after);
  return next === null ? after : after.slice(0, next.index + 1);
}

/**
 * Every service name declared under the top-level `services:` block — the
 * 2-space headings, in document order. T5b is its positive control, so a
 * walker that reads nothing cannot pass T5 vacuously.
 */
function serviceNames(compose: string): string[] {
  const section = topLevelSection(compose, "services");
  const names: string[] = [];
  const heading = /^ {2}([A-Za-z_][\w-]*):\s*$/gm;
  let match: RegExpExecArray | null;
  while ((match = heading.exec(section)) !== null) {
    names.push(match[1]);
  }
  return names;
}

/** A bare network name, or a throw: a quoted or aliased item is a form this file does not read. */
function plainName(item: string): string {
  if (!/^[A-Za-z_][\w-]*$/.test(item)) {
    throw new Error(`networksOf cannot read the item ${JSON.stringify(item)}`);
  }
  return item;
}

/**
 * The network names a service block joins: the `- name` items under its
 * 4-space `networks:` key, or the flow form `networks: [a, b]`. `[]` when the
 * service declares no `networks:` at all (compose then puts it on the
 * implicit `default`). **Any other form throws** — a map (`ingest: {}`), an
 * alias, a quoted item, a compact sequence at 4 spaces — so an assertion over
 * the result fails loudly rather than comparing against an empty list.
 */
function networksOf(block: string): string[] {
  const key = /^ {4}networks:(.*)$/m.exec(block);
  if (key === null) return [];
  const rest = key[1].trim();
  if (rest !== "") {
    const flow = /^\[([^\]]*)\]$/.exec(rest);
    if (flow === null) throw new Error(`networksOf cannot read "networks: ${rest}"`);
    return flow[1]
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .map(plainName);
  }
  const names: string[] = [];
  for (const line of block.slice(key.index + key[0].length).split("\n")) {
    if (line.trim() === "") continue;
    const item = /^ {6}-\s*(\S+)\s*$/.exec(line);
    if (item !== null) {
      names.push(plainName(item[1]));
      continue;
    }
    // The next key of this service (4 spaces) or of the file ends the list;
    // anything else — a map entry at 6 spaces, a `-` at 4 — is unread.
    if (/^ {0,4}[A-Za-z_]/.test(line)) break;
    throw new Error(`networksOf cannot read the line ${JSON.stringify(line)}`);
  }
  if (names.length === 0) throw new Error("networksOf found a `networks:` key with no items");
  return names;
}

describe("F4.61 — the ingest network topology (ADR 0016 Amendment 8, Decisions 2 and 3)", () => {
  const compose = withoutComments(readFileSync(composePath, "utf8"));

  it("declares a top-level `ingest` network", () => {
    // T1
    const networks = topLevelSection(compose, "networks");
    expect(networks).toMatch(/^ {2}ingest:/m);
  });

  it("the ingest network is not `internal`", () => {
    // T2 — the host still dials the PHE broker on the internet. Scoped to the
    // `ingest` entry since ADR 0135 (E1.1): the `ml` network is internal on
    // purpose (tests/e1.1-ml-compose.test.ts).
    const networks = topLevelSection(compose, "networks");
    const ingest = /^ {2}ingest:(.*)$/m.exec(networks);
    expect(ingest, "a top-level `ingest` network").not.toBeNull();
    const entry = networks.slice(ingest?.index ?? 0).split(/\n(?= {2}[A-Za-z_])/)[0] ?? "";
    expect(entry).toMatch(/^ {2}ingest:/);
    expect(entry).not.toMatch(/internal/);
  });

  it("the ingest service joins exactly `ingest`, `edge-uplink`, `modbus-sim` and `bacnet-sim`", () => {
    // T3 — ADR 0123 Q3b amends Decision 2: the public nginx container reaches
    // the uplink receiver over `edge-uplink`; the health listener binds to
    // loopback, so that second network cannot reach it. `default` stays out.
    // ADR 0016 Amendment 10 (b) adds `modbus-sim`, for the same reason the
    // health listener stays unreachable on it.
    // ADR 0143 decision 17 adds `bacnet-sim` on the same pattern.
    expect([...networksOf(serviceBlock(compose, "ingest"))].sort()).toEqual([
      "bacnet-sim",
      "edge-uplink",
      "ingest",
      "modbus-sim",
    ]);
  });

  it("declares a top-level `edge-uplink` network", () => {
    // T3b
    expect(topLevelSection(compose, "networks")).toMatch(/^ {2}edge-uplink:/m);
  });

  it("only `ingest` and `web` join `edge-uplink`, and `postgres` never does", () => {
    // T3c — ADR 0123 Q3b: the network is for the public nginx container and
    // ingest. A third member would be a new path to the uplink listener.
    const members = serviceNames(compose).filter((name) =>
      networksOf(serviceBlock(compose, name)).includes("edge-uplink"),
    );
    expect(members.sort()).toEqual(["ingest", "web"]);
    expect(networksOf(serviceBlock(compose, "postgres"))).not.toContain("edge-uplink");
  });

  it("the web service joins `default` and `edge-uplink`", () => {
    // T3d — naming any network drops the implicit `default`.
    expect([...networksOf(serviceBlock(compose, "web"))].sort()).toEqual(["default", "edge-uplink"]);
  });

  it("declares a top-level `modbus-sim` network, `internal`", () => {
    // T3e — Amendment 10 (b): neither member needs the internet through it;
    // `ingest` keeps its egress on the `ingest` network.
    const networks = topLevelSection(compose, "networks");
    expect(networks).toMatch(/^ {2}modbus-sim:\s*\{\s*internal:\s*true\s*\}\s*$/m);
  });

  it("only `ingest` and `modbus-sim` join `modbus-sim`, and `postgres` never does", () => {
    // T3f — Amendment 10 (b), ruling P5. A third member would share a network
    // with the simulator; `postgres` would put the database one hop from it.
    const members = serviceNames(compose).filter((name) =>
      networksOf(serviceBlock(compose, name)).includes("modbus-sim"),
    );
    expect(members.sort()).toEqual(["ingest", "modbus-sim"]);
    expect(networksOf(serviceBlock(compose, "postgres"))).not.toContain("modbus-sim");
  });

  it("the modbus-sim service joins `modbus-sim` and nothing else", () => {
    // T3g — not `default` (every other service, `postgres` included, is
    // there), not `ingest` (shared with `postgres`).
    expect(networksOf(serviceBlock(compose, "modbus-sim"))).toEqual(["modbus-sim"]);
  });

  it("declares a top-level `bacnet-sim` network, `internal`", () => {
    // T3h — ADR 0143 decision 17: the host reaches the simulator over it and
    // neither side needs the internet through it.
    const networks = topLevelSection(compose, "networks");
    expect(networks).toMatch(/^ {2}bacnet-sim:\s*\{\s*internal:\s*true\s*\}\s*$/m);
  });

  it("only `ingest` and `bacnet-sim` join `bacnet-sim`, and `postgres` never does", () => {
    // T3i — a third member would share a network with the simulator;
    // `postgres` would put the database one hop from it.
    const members = serviceNames(compose).filter((name) =>
      networksOf(serviceBlock(compose, name)).includes("bacnet-sim"),
    );
    expect(members.sort()).toEqual(["bacnet-sim", "ingest"]);
    expect(networksOf(serviceBlock(compose, "postgres"))).not.toContain("bacnet-sim");
  });

  it("the bacnet-sim service joins `bacnet-sim` and nothing else", () => {
    // T3j — not `default`, not `ingest`, not `modbus-sim`.
    expect(networksOf(serviceBlock(compose, "bacnet-sim"))).toEqual(["bacnet-sim"]);
  });

  it("the postgres service joins `default`, `ingest` and `ml`", () => {
    // T4 — naming any network drops the implicit `default`, so it must be
    // listed explicitly for postgres to still be reached by every other
    // service that stays on `default` alone. `ml` is the batch scorer's
    // internal network (ADR 0135, E1.1).
    const networks = [...networksOf(serviceBlock(compose, "postgres"))].sort();
    expect(networks).toEqual(["default", "ingest", "ml"]);
  });

  it("no service other than ingest, postgres, web, ml, modbus-sim and bacnet-sim declares `networks:`", () => {
    // T5 — every other service stays on `default` alone, so the key has no use
    // there, and refusing the key itself holds in every YAML form: a map, an
    // alias or a quoted item would each slip past a parse of the list. `ml`
    // joins its internal network alone (tests/e1.1-ml-compose.test.ts);
    // `modbus-sim` its own (T3g), `bacnet-sim` its own (T3j).
    const declared = new Set(["postgres", "ingest", "web", "ml", "modbus-sim", "bacnet-sim"]);
    const others = serviceNames(compose).filter((name) => !declared.has(name));
    const declaring = others.filter((name) => /^ {4}networks:/m.test(serviceBlock(compose, name)));
    expect(declaring).toEqual([]);
  });

  it("the enumeration of other services is not vacuous", () => {
    // T5b — a `serviceNames` that reads nothing would pass T5 trivially.
    expect(serviceNames(compose)).toEqual(
      expect.arrayContaining([
        "api",
        "web",
        "keycloak",
        "grafana",
        "prometheus",
        "worker",
        "api-replica",
        "sim",
        "redis",
        "minio",
        "migrate",
        "modbus-sim",
        "bacnet-sim",
      ]),
    );
  });

  it("no service uses `network_mode`", () => {
    // T6 — `network_mode: host` would bypass the network boundary entirely.
    const withNetworkMode = serviceNames(compose).filter((name) =>
      /^ {4}network_mode:/m.test(serviceBlock(compose, name)),
    );
    expect(withNetworkMode).toEqual([]);
  });

  it("the ingest service publishes no port to the host", () => {
    // T7 — Decision 3. A port on the host's `127.0.0.1` is reachable from
    // every container on Docker Desktop through `host.docker.internal`. The
    // key itself is refused, so no short, long or random-port form survives.
    expect(serviceBlock(compose, "ingest")).not.toMatch(/^ {4}ports:/m);
  });

  it("the ingest service's MODBUS_TCP_HOSTS defaults to empty (fail closed)", () => {
    // T7b — ADR 0141 decision 22: unset or empty, the cloud host dials no
    // Modbus endpoint. The compose line passes the operator's `.env` value
    // through; it never names `modbus-sim` itself, so a stack without the
    // `modbus` profile allows no Modbus host.
    expect(serviceBlock(compose, "ingest")).toMatch(/^ {6}MODBUS_TCP_HOSTS: \$\{MODBUS_TCP_HOSTS:-\}\s*$/m);
  });

  it("the ingest service's BACNET_HOSTS defaults to empty (fail closed)", () => {
    // T7c — ADR 0143 decision 10: unset or empty, the cloud host dials no
    // BACnet device. The line passes the operator's `.env` value through and
    // never names `bacnet-sim` itself.
    expect(serviceBlock(compose, "ingest")).toMatch(/^ {6}BACNET_HOSTS: \$\{BACNET_HOSTS:-\}\s*$/m);
  });

  it("the compose file uses no YAML merge key and no `extends:`", () => {
    // T8 — either can bring `networks:` or `ports:` into a service where no
    // text match above would see it.
    expect(compose).not.toMatch(/^\s*<<\s*:|^ {4}extends:/m);
  });
});

describe("F1.2 — the Modbus simulator service (ADR 0016 Amendment 10 (b), ADR 0141 decision 20)", () => {
  const compose = withoutComments(readFileSync(composePath, "utf8"));
  const block = () => serviceBlock(compose, "modbus-sim");

  it("runs only under the `modbus` compose profile", () => {
    // M1 — `docker compose up` without `--profile modbus` creates no simulator.
    expect(block()).toMatch(/^ {4}profiles:\s*\["modbus"\]\s*$/m);
  });

  it("publishes no port to the host", () => {
    // M2 — the key itself is refused, as for `ingest` (T7).
    expect(block()).not.toMatch(/^ {4}ports:/m);
  });

  it("carries no database URL and reads no env file", () => {
    // M3 — the simulator is socket plumbing; an `env_file:` could bring a
    // `DATABASE_URL` in that no text match here sees.
    expect(block()).not.toMatch(/DATABASE_URL/);
    expect(block()).not.toMatch(/^ {4}env_file:/m);
  });

  it("its command runs `src/modbus-sim.js`", () => {
    // M4 — the sim image's own `CMD` is the database simulator (`src/index.js`).
    expect(block()).toMatch(/^ {4}command:\s*\["node",\s*"src\/modbus-sim\.js"\]\s*$/m);
  });

  it("the entry file serves through the shared `serveModbusFrame`", () => {
    // M5 — one server half for the simulator and the test server (plan C3).
    const source = withoutJsComments(readFileSync(modbusSimPath, "utf8"));
    expect(source).toMatch(/\{[^}]*\bserveModbusFrame\b[^}]*\}\s*=\s*require\("@bms\/shared\/ingest"\)/);
    expect(source).toMatch(/\bserveModbusFrame\(/);
  });

  it("the entry file answers only with what `serveModbusFrame` returns", () => {
    // M7 — PR 8 security review: no second handler can build a reply (a write
    // acknowledgement, say) beside the shared server half. One socket write,
    // of `reply`, and `reply` is assigned once, from `serveModbusFrame`.
    const source = withoutJsComments(readFileSync(modbusSimPath, "utf8"));
    // Any `.write(`/`.end(` but the start-up log's `process.stdout.write(`.
    const writes = (source.match(/\b\w+\.(?:write|end)\(/g) ?? []).filter((call) => call !== "stdout.write(");
    expect(writes).toEqual(["socket.write("]);
    expect(source).toMatch(/\bsocket\.write\(reply\)/);
    expect(source.match(/\breply\s*=(?!=)/g) ?? []).toHaveLength(1);
    expect(source).toMatch(/\bconst reply = serveModbusFrame\(/);
  });

  it("the entry file binds exactly one listener, a TCP one, and opens no database", () => {
    // M6 — no metrics, health or HTTP port beside the Modbus one, and no
    // database client (the service has no URL to give it).
    const source = withoutJsComments(readFileSync(modbusSimPath, "utf8"));
    expect(source.match(/\.listen\(/g) ?? []).toHaveLength(1);
    expect(source.match(/\bcreateServer\(/g) ?? []).toHaveLength(1);
    expect(source).toMatch(/from "node:net"/);
    expect(source).not.toMatch(/["'](?:node:)?(?:http|https|http2|dgram|tls)["']|["'](?:pg|prom-client|dotenv)["']/);
    expect(source).not.toMatch(/DATABASE_URL/);
  });
});

describe("F1.3 — the BACnet simulator service (ADR 0143 decision 17, plan PR 10)", () => {
  const compose = withoutComments(readFileSync(composePath, "utf8"));
  const block = () => serviceBlock(compose, "bacnet-sim");
  const dockerfile = () => readFileSync(join(bacnetSimDir, "Dockerfile"), "utf8");

  it("runs only under the `bacnet` compose profile", () => {
    // B1 — `docker compose up` without `--profile bacnet` creates no simulator.
    expect(block()).toMatch(/^ {4}profiles:\s*\["bacnet"\]\s*$/m);
  });

  it("publishes no port to the host", () => {
    // B2 — docker-proxy drops BACnet/IP UDP across a published port (decision
    // 17), and the key itself is refused as for `ingest` (T7).
    expect(block()).not.toMatch(/^ {4}ports:/m);
  });

  it("carries no database URL and reads no env file", () => {
    // B3 — an `env_file:` could bring a `DATABASE_URL` in that no text match sees.
    expect(block()).not.toMatch(/DATABASE_URL/);
    expect(block()).not.toMatch(/^ {4}env_file:/m);
  });

  it("builds from `infra/bacnet-sim/Dockerfile`", () => {
    // B4 — a C build of a pinned tag, not the pnpm sim image.
    expect(block()).toMatch(/^ {6}context: infra\/bacnet-sim\s*$/m);
    expect(block()).toMatch(/^ {6}dockerfile: Dockerfile\s*$/m);
  });

  it("the Dockerfile pins the tag and the commit hash and fails unless the fetched commit equals it", () => {
    // B5 — ruling P10 (a), amended by the owner 2026-12-03: the image is not
    // built in CI, so what it fetches is pinned here, by tag AND by commit
    // hash (not by a tarball digest). The tag is `bacnet-stack-1.7.0`, the
    // commit `03acade7…`; the build fetches the tag shallowly and stops unless
    // `FETCH_HEAD` resolves to that commit. Comment lines are stripped, so
    // prose about the check cannot satisfy it.
    const text = dockerfile().replace(/^\s*#.*$/gm, "");
    expect(text).toMatch(/^ARG BACNET_STACK_TAG=bacnet-stack-1\.7\.0\s*$/m);
    expect(text).toMatch(/^ARG BACNET_STACK_COMMIT=03acade70f4586b4f9aacd77c13d63f6192a021c\s*$/m);
    // Fetch, check and checkout are ONE `&&` chain (continuation lines), so a
    // failed check stops the build; a `;` or a separate RUN would not.
    expect(text).toMatch(
      /git fetch --depth 1 https:\/\/github\.com\/bacnet-stack\/bacnet-stack "refs\/tags\/\$\{BACNET_STACK_TAG\}" \\\n && test "\$\(git rev-parse 'FETCH_HEAD\^\{commit\}'\)" = "\$\{BACNET_STACK_COMMIT\}" \\\n && git checkout --detach "\$\{BACNET_STACK_COMMIT\}"/,
    );
    expect(text).not.toMatch(/git clone|sha256sum|\.tar\.gz/);
  });

  it("git is installed in the build stage only", () => {
    // B5b — the runtime image carries `bacserv`, `bacwpm` and the driver, no git.
    const stages = dockerfile()
      .replace(/^\s*#.*$/gm, "")
      .split(/^FROM /m)
      .filter((stage) => stage.trim() !== "");
    expect(stages).toHaveLength(2);
    expect(stages[0]).toMatch(/apt-get install[^\n]*\bgit\b|apt-get install[^\n]*\\\n[^\n]*\bgit\b/);
    expect(stages[1]).not.toMatch(/\bgit\b/);
  });

  it("the Dockerfile builds `bacserv` and the one write tool, and copies the driver beside them", () => {
    // B6 — decision 17: `bacserv` plus a value driver in one container.
    // Comment lines are stripped, so a commented-out `make` cannot satisfy it.
    const text = dockerfile().replace(/^\s*#.*$/gm, "");
    expect(text).toMatch(/\bmake\b[^\n]*\bserver\b/);
    expect(text).toMatch(/\bmake\b[^\n]*\bwritepropm\b/);
    expect(text).toMatch(/^COPY drive-values\.sh /m);
    expect(text).not.toMatch(/^EXPOSE\b/m);
  });

  it("the runtime stage runs as a non-root user", () => {
    // B5c — security review: `bacserv` binds 47808 and the write tool 47809,
    // both above 1024, so nothing needs root. The last `USER` of the runtime
    // stage is a numeric, non-zero uid.
    const stages = dockerfile()
      .replace(/^\s*#.*$/gm, "")
      .split(/^FROM /m)
      .filter((stage) => stage.trim() !== "");
    const users = [...stages[1].matchAll(/^USER\s+(\S+)\s*$/gm)].map((match) => match[1]);
    expect(users.length).toBeGreaterThan(0);
    expect(users[users.length - 1]).toMatch(/^(?!0$)[0-9]+$/);
    expect(stages[1]).toMatch(/\buseradd\b[^\n]*-u 10001\b/);
  });

  it("no file outside `infra/bacnet-sim/` and `docs/` names a BACnet write tool", () => {
    // B7 — decision 17: the driver's writes are the simulator's own and never
    // pass through the adapter. The tool names are `bacwp` and `bacwpm`;
    // prose in `docs/` (the ADR, the plan, the setup guide) may name them.
    const files = execFileSync("git", ["ls-files", "-z"], {
      cwd: repoRoot,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    })
      .split("\0")
      .filter((file) => file !== "")
      .filter((file) => !file.startsWith("infra/bacnet-sim/") && !file.startsWith("docs/"))
      .filter((file) => file !== "tests/f4.61-ingest-network-isolation.test.ts")
      .filter((file) => !/\.(?:png|jpe?g|gif|ico|woff2?|ttf|pdf|zip|gz|lock|svg)$/i.test(file));
    expect(files.length).toBeGreaterThan(100);
    const offenders = files.filter((file) => {
      try {
        return /\bbacwpm?\b/.test(readFileSync(join(repoRoot, file), "utf8"));
      } catch {
        return false;
      }
    });
    expect(offenders).toEqual([]);
  });
});

/** Strip `//` line comments and `/* *\/` blocks from a JS file (no string in the entry file holds either). */
function withoutJsComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
}
