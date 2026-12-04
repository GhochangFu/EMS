# The edge gateway

Operator notes for the edge runtime of `E7.2`
(**[ADR 0123](./adr/0123-edge-store-and-forward.md)**, plan
[`docs/plans/e7.2-edge-store-and-forward.md`](./plans/e7.2-edge-store-and-forward.md)
PR 5). The cloud side — the receiver it posts to — is *The uplink receiver*
in [`ingest-host.md`](./ingest-host.md).

A site box runs the ingest image with its second entry point,
`node dist/edge-main.js`. It collects from local devices with the same
adapters, supervisor and `F1.10` disk buffer the cloud host uses, keeps
samples on disk while the uplink is down (72 h by default, 6 d at most), and
posts them over HTTPS to the cloud. Each sample keeps the receive time the
edge stamped (`rx`), so a retried batch writes the same row.

**What it does not do** (ADR 0123 decision 1): no database, no point mapping,
no alarms, no dashboard, no commands to devices. Samples leave un-normalised;
the cloud maps, scales and writes them. `tests/e7.2-edge-entry-point.test.ts`
holds that `edge-main.ts` reaches no `pg`, no `@bms/db` and none of the
cloud-only modules.

## Running it

```bash
cd deploy/edge
install -m 600 .env.example .env          # 0600 from the start: it holds the token and EDGE_CRED_* values
cp edge-config.example.json edge-config.json
docker compose up -d --build
docker compose exec edge wget -qO- http://127.0.0.1:9103/
```

`deploy/edge/docker-compose.yml` is its own file, not a profile of the root
compose file (plan C14). It runs `command: ["node", "dist/edge-main.js"]`,
keeps the buffer on the named volume `edge-buffer` at `/var/lib/bms-edge`,
mounts the config read-only, publishes no port, sets no `DATABASE_URL`, and
gives shutdown 30 s (`stop_grace_period`) to spill and write the clock mark.

**Owed to the owner:** a `start:edge` script (`node dist/edge-main.js`) in
`apps/ingest/package.json`, as the plan's T5.6 asks. An agent may not edit a
`package.json`, so until it is added the compose file runs the command
directly. `pnpm start` stays the cloud host.

**Before a box is switched on**, its RTUs must be assigned to its gateway on
the admin page (plan P10 (a)): until then the cloud answers `200` and counts
every sample `foreignDevice`, and the edge deletes them as delivered.

**The public route** (`location /edge/` in nginx, the `edge-uplink` network)
is `E7.2` PR 4. Until it is deployed the cloud answers nothing on
`/edge/v1/batches`, and the edge keeps everything on disk and retries.

### Box requirements

A battery-backed clock or NTP (see *The clock guard*), a writable volume for
the buffer, outbound HTTPS to the cloud origin, and the network path to the
site's broker. Hardware, OS image and remote access are out of scope
(ADR 0123 decision 13). The image is built for `amd64` in CI; an `arm64` box
needs a local build:

```bash
docker buildx build --platform linux/arm64 -f apps/ingest/Dockerfile -t bms-ingest:edge-arm64 .
```

## Environment

Read by `src/host/edge-config.ts`, the edge's one environment reader. Every
refusal exits 1 with `edge gateway failed to start` and names the variable or
the place in the file — **never the value**: not the token, not a URL that
might carry credentials, not a credential, not a config value.

| Variable | Default | Rule |
| --- | --- | --- |
| `EDGE_CONFIG_FILE` | required | Absolute path to the JSON file below. |
| `EDGE_UPLINK_URL` | required | An `https://` **origin**: no `http:`, no credentials, no path, query or fragment. There is no exception, not even loopback, and no switch to lower certificate verification. The client posts to `/edge/v1/batches` itself. A private CA is trusted with `NODE_EXTRA_CA_CERTS`. |
| `EDGE_GATEWAY_TOKEN` | required | `bmsgw_` and 43 characters, minted once on the admin page. Sent as `authorization: Bearer …`; never logged. |
| `EDGE_BUFFER_DIR` | `/var/lib/bms-edge` | Absolute. Segments live in `<dir>/segments`, the clock mark at `<dir>/clock-mark.json` (C10). Directories `0700`, files `0600`. |
| `EDGE_BUFFER_MAX_AGE_MS` | `259200000` (72 h) | Ceiling `518400000` (6 d), which keeps a backlog out of compressed chunks. |
| `EDGE_BUFFER_MAX_BYTES` | `1073741824` (1 GiB) | Both bounds drop oldest first and count it in `bufferDropped`. |
| `EDGE_REPLAY_MAX_SAMPLES_PER_S` | `500` | Floor `50`. Caps backlog batches only; live batches never wait. |
| `INGEST_HOST_HEALTH_PORT` | `9103` | The health listener, as on the cloud. |
| `INGEST_STALE_AFTER_MS` | `300000` | As on the cloud. |
| `NODE_TLS_REJECT_UNAUTHORIZED` | unset | `0` refuses the start: the edge never lowers certificate verification. |
| `MQTT_PLAINTEXT_HOSTS` | empty | Plain MQTT (`"tls": false`) only to a broker host listed here (ADR 0114, plan P6). |
| `EDGE_CRED_<NAME>` | — | One per credential the config file names. |

No dotenv file is read: the environment is what compose passes.

## The configuration file

Schema: `edgeConfigFileSchema` in `packages/shared/src/ingest-edge-config.ts`,
then each adapter's own `configSchema` and `deviceSchema`. Strict: a
misspelt key is refused by name. The shipped example is
`deploy/edge/edge-config.example.json` (a spec checks it parses).

```json
{
  "endpoints": [
    {
      "protocol": "mqtt",
      "config": { "host": "broker.site.local", "port": 8883 },
      "credentials": { "username": "EDGE_CRED_SITE_BROKER_USER", "password": "EDGE_CRED_SITE_BROKER_PASSWORD" },
      "devices": [
        { "deviceKey": "SITE-RTU-01", "device": { "topic": "site/rtu-01/data" }, "sourceKeys": ["kw", "kwh"] }
      ]
    }
  ]
}
```

- `deviceKey` is the RTU's `rtu_code` in the cloud; each appears once.
- `credentials` maps a key the adapter reads to an **environment variable
  name** matching `^EDGE_CRED_[A-Z0-9_]+$`. A value that is not such a name
  — a password pasted into the file — refuses the start. A variable that is
  not set is named.
- `rejectUnauthorized` is refused, whatever its value.
- MQTT: `sourceKeys` is **required** per device, because the adapter emits
  only the listed keys. A payload format other than the built-in envelope is
  written inline on the device (`"device": { "topic": …, "payloadFormat":
  { "code": …, "definition": … } }`); an endpoint-level `payloadFormat` code
  is refused, because there is no catalog on the box.
- Two endpoints that resolve to one adapter endpoint key (one broker) are
  refused: list their devices under one.

### A Modbus TCP endpoint (ADR 0141, `F1.2`)

**The edge is the field deployment for Modbus.** The box polls the meters on the
site LAN, and only outbound HTTPS leaves the site. Polling Modbus from the cloud
host is for a host on the same private network as the devices
([`ingest-host.md`](./ingest-host.md), *Modbus TCP*). Modbus has no
authentication and no encryption: never expose port 502 to the internet.

```json
{
  "endpoints": [
    {
      "protocol": "modbus_tcp",
      "config": { "host": "10.20.0.15", "port": 502, "timeoutMs": 1000, "pollIntervalMs": 10000 },
      "devices": [
        {
          "deviceKey": "SITE-MFM-01",
          "device": {
            "unitId": 1,
            "profile": { "code": "elmeasure-lg-plus-5310", "version": 1 },
            "registers": [
              { "sourceKey": "kw", "table": "holding", "address": 100, "type": "float32", "scale": 0.001 },
              { "sourceKey": "pf", "table": "holding", "address": 116, "type": "float32" }
            ]
          }
        }
      ]
    }
  ]
}
```

- `config` is `{ host, port = 502, timeoutMs = 1000, interRequestDelayMs = 0 }`
  plus the optional `pollIntervalMs` (1,000–3,600,000 ms). The edge reads
  `pollIntervalMs` itself and removes it before the adapter's schema; an
  out-of-bounds value refuses the file by path. The edge has no database, so it
  has no organization default: the file's value, else the adapter's 10 s.
- `device` is `{ unitId, profile?, registers }`; `profile` is provenance only.
  Register fields are in [`modbus-device-profiles.md`](./modbus-device-profiles.md).
- **No `sourceKeys` is needed.** With none, the adapter reads every register
  listed. (MQTT needs it, as above.) `MODBUS_TCP_HOSTS` does not apply on the
  box.
- Several units behind one gateway are several `devices` under one endpoint.

**Export it from the product.** Do not write the registers by hand when the
product already holds them. Bind each RTU to a device profile on the RTUs page,
assign the RTUs to the edge gateway, then run, from the repository root:

```bash
tsx packages/db/src/edge-config-export-cli.ts --organization <code> --gateway <code> [--out <file>] [--force]
```

(`pnpm edge:export …` once the owner adds the script line
`pnpm -C packages/db pkg set "scripts.edge:export=tsx src/edge-config-export-cli.ts"`;
until then use the command above.) It reads `DATABASE_URL_FLEET`, else
`DATABASE_URL`, in a read-only transaction. It writes the file to `--out`
(mode `0600`; it refuses to overwrite unless `--force`) or to stdout, and what
it left out to stderr:

- **Mapped registers only** (ADR 0141 Amendment 1 (d)). A device carries the
  registers whose `sourceKey` an active measured point of that RTU maps. The
  rest are listed by `sourceKey` as `registers left out of <rtu>`. **A new
  mapping needs a new export**, or the box never reads that register.
- **The resolved `pollIntervalMs`** is written into each endpoint: the RTU's
  own value, else the organization's default, and the shortest on a shared
  `host:port`. If every RTU on an endpoint falls through to the adapter
  default, no key is written.
- **No `sourceKeys` key** is written.
- Every RTU left out is listed with its reason (`not exported: <rtu>: …`): not
  Modbus TCP, inactive, ingest off, no device ID, not bound to a profile, no
  register mapped. Exit 1 when the arguments are wrong, the gateway is unknown
  or nothing can be exported.

The export is a snapshot. Editing a profile or the interval in the product does
not reach a running box (a cloud-to-edge push is not built): export again and
replace the file.

### A BACnet/IP endpoint (ADR 0143, `F1.3`)

**The edge is the field deployment for BACnet.** The box reads the controllers on
the site LAN with unicast requests, so no BBMD and no inbound route is needed; only
outbound HTTPS leaves the site. Reading BACnet from the cloud host is for a host on
the same private network as the controllers
([`ingest-host.md`](./ingest-host.md), *BACnet/IP*). BACnet/IP has no
authentication: never forward UDP 47808 to the internet.

```json
{
  "endpoints": [
    {
      "protocol": "bacnet",
      "config": { "host": "10.20.0.30", "port": 47808, "timeoutMs": 3000, "retries": 1, "covLifetimeSeconds": 300 },
      "devices": [
        {
          "deviceKey": "SITE-AHU-01",
          "device": {
            "deviceInstance": 1234,
            "covMaxSubscriptions": 32,
            "profile": { "code": "site-ahu-points", "version": 1 },
            "points": [
              { "sourceKey": "supply_air_temp", "objectType": "analog-input", "objectInstance": 3, "scale": 1, "offset": 0, "unit": "degC" },
              { "sourceKey": "fan_status", "objectType": "binary-input", "objectInstance": 7, "scale": 1, "offset": 0 }
            ]
          }
        }
      ]
    }
  ]
}
```

- `config` is `{ host, port = 47808, timeoutMs = 3000, retries = 1,
  covLifetimeSeconds = 300 }` plus the optional `pollIntervalMs`
  (1,000–3,600,000 ms; the adapter default is 60 s). `host` is an IPv4 literal or
  a host name, never an IPv6 literal. The edge reads `pollIntervalMs` itself and
  removes it before the adapter's schema, as for Modbus.
- `device` is `{ deviceInstance, covMaxSubscriptions = 32, profile?, points }`;
  `profile` is provenance only. `deviceInstance` is **checked**, not only stored:
  the box reads the Device object with the wildcard instance and reads no point
  until the answer matches. Point fields are in
  [`bacnet-device-profiles.md`](./bacnet-device-profiles.md).
- **No `sourceKeys` is needed.** With none, the adapter reads and subscribes every
  point listed. `BACNET_HOSTS` does not apply on the box.
- Several devices behind one address are not supported in v1 (one device per
  address, because of the identity check); RTUs on one `host:port` must agree on
  `timeoutMs`, `retries` and `covLifetimeSeconds`.
- **COV through Docker NAT.** The box runs on a bridge network
  (`deploy/edge/docker-compose.yml`, no `ports:`). A COV notification reaches the
  container only while the kernel holds the UDP mapping that the last request
  made. How long that is **has not been measured** (to be measured at the
  real-device read, ADR 0143 plan P9). A notification that is dropped is repaired
  by the next poll; the poll interval is the guaranteed freshness.

**Export it from the product.** The same CLI as Modbus writes both protocols into
one file (Modbus endpoints first). Bind each RTU to a BACnet profile on the RTUs
page (or in onboarding), assign the RTUs to the edge gateway, then run, from the
repository root:

```bash
tsx packages/db/src/edge-config-export-cli.ts --organization <code> --gateway <code> [--out <file>] [--force]
```

(The `pnpm edge:export` script line is still owed, as above.) The rules are the
Modbus ones, with these BACnet details (`packages/db/src/edge-config-export-bacnet.ts`):

- **Mapped points only** (ADR 0143 Amendment 1 (a)). A device carries the points
  whose `sourceKey` an active measured point of that RTU maps. The rest are listed
  on stderr as `BACnet points left out of <rtu>`. **A new mapping needs a new
  export.**
- **One endpoint per `host:port`.** The first RTU by code keeps the connection
  settings; a later RTU whose `timeoutMs`, `retries` or `covLifetimeSeconds`
  differ is left out with a `not exported: <rtu>: …` line, never written onto the
  first RTU's values (Amendment 2 (b)).
- **The resolved `pollIntervalMs`**: the RTU's own value, else the organization's
  default, the shortest on a shared `host:port`; if every RTU falls through to the
  adapter default, no key is written. **No `sourceKeys` key.**
- An RTU that is not bound to a profile, or has no point mapped, is left out with
  its reason, as for Modbus.

## The uplink

`src/host/uplink-client.ts` is the supervisor's `writeSamples`: a resolve is
done, a reject is a spill to disk and a probe on the §5 backoff, exactly as a
database failure is on the cloud. The rule is that **only the receiver,
refusing the content, can make the edge drop a batch** (ADR 0123 Amendment 2).

| Answer | What the edge does |
| --- | --- |
| `200` with a body that passes `uplinkResponseSchema` | Delivered, whatever its reject counts (ruling Q7a). The counts are added to the health line in their own units (`accepted` is rows, the rejections are samples). If any sample was rejected `futureRx` or `tooOld`, health is `degraded` for ten minutes and one line a minute says so. |
| `200` with any other body (a proxy or captive-portal page) | Kept and retried. |
| `400` whose body is `{ "error": "bad-schema" }` | The batch can never be accepted: counted `uplinkRefused`, logged, **dropped**, so one poison batch cannot hold the queue (plan M4). Every sample is pre-checked against the same schema, so this means the two ends disagree on the version. Health is `degraded` for ten minutes. |
| `400` `bad-encoding`/`bad-gzip`/`bad-json`, `413` `too-large` (the receiver's transport refusals, `UPLINK_REFUSAL_STATUS` in `@bms/shared/ingest`) | Kept and retried — a middlebox rewriting the body must not drain the backlog. Health is `degraded` for ten minutes. |
| `400`/`413` with any other body, `422` | Kept and retried — a proxy's error page is not the receiver refusing the data. |
| `401`, `403` | Kept and retried — a token being rotated or an organization switched off must not delete data. |
| `429`, `503` | Kept and retried; `Retry-After` (capped at 5 min) is a not-before time. |
| network error, 20 s timeout, a response body over 64 KiB, any other status | Kept and retried. |

Before a batch is encoded, each sample is checked against the wire schema: a
device time that does not fit is left off (the cloud uses `rx`;
`deviceTimeDropped`), and a sample that still does not fit is dropped alone
(`invalid`). One bad sample never sinks its batch.

**One post at a time, gateway-wide.** The receiver answers `429` to a second
batch in flight for one gateway, so every endpoint of the box shares one
post slot (a waiting live batch goes before a waiting backlog one), and a
`429` or `503` with `Retry-After` defers **every** endpoint of the gateway,
not only the one that was answered. That is the box's throughput ceiling: one
batch of up to 500 samples per round trip.

A batch is `backlog` when its oldest sample is more than 10 s old on the edge
clock; backlog batches wait on a schedule at `EDGE_REPLAY_MAX_SAMPLES_PER_S`.
The schedule runs on the monotonic clock, so a clock resync cannot freeze
replay. A wait past ≈50 s (the write timeout less the lock wait and one post)
is refused at once without reserving, and a batch that never posts gives its
share back: five endpoints replaying full batches at the 50/s floor all fit.
A refused wait is a failed replay write, so that endpoint's breaker opens and
its live batches spill until the next probe succeeds — delayed, not lost. No post starts that could finish after the supervisor's 90 s write
timeout. A body over 500 samples or 256 KiB compressed is split; if any half fails, the whole
batch is retried at the same `rx`. Every batch carries `buffered` (samples on
disk) and `clock`. On shutdown the client refuses new posts and aborts the
one in flight, so the batches are spilled, not lost.

## The clock guard

`src/host/edge-clock.ts` (ADR 0123 decision 8 and Amendment 2). The edge
persists a high-water mark of the time it hands out to `clock-mark.json`
(written to a unique temp file, `fsync`ed, renamed; at most once a minute,
and on shutdown with `"clean": true`).

- **At start**, if the wall clock is behind the mark — plus 75 s (one persist
  interval and one tick) unless the mark is from a clean shutdown, so a crash
  can never re-issue an `rx` already sent (a clean mark is replaced by an
  unclean one as soon as it is read) — the edge stamps `rx` as mark plus
  monotonic elapsed time and reports `clock=unsynced`. Order is kept across a
  reboot with a reset clock.
- **`unsynced` ends** when the wall clock reaches that estimate, or at the
  first `200` with a schema-valid body whose `Date` header is within 30 s of
  the wall clock: the cloud says the wall clock is right and the mark was
  wrong. The edge returns to the wall clock and resets the mark — the one case
  `rx` steps backwards, logged at `warn` whenever the step is over a second.
- A wall clock that steps back while running goes `unsynced` the same way, and
  returns at the next trusted response.
- **While `synced`**, a trusted cloud time more than 60 s from the wall clock
  shows `clock=skewed` on the health line (degraded). `rx` is never shifted by
  the offset (ADR 0123 Q7a: the cloud rejects and counts instead).
- A mark that is not a time within a four-digit year is a warning and counts
  as none.

**Manual reset:** stop the box, delete `clock-mark.json` from the buffer
volume (`docker compose run --rm --entrypoint rm edge /var/lib/bms-edge/clock-mark.json`),
start it. The segments are not touched.

## Health

The same body as the cloud host, with `notify=cloud` in the header (the edge
notifies nothing; the cloud does), plus one line:

```
edge clock=synced lastUplink=200 notBefore=none lastRefused=never batchesSent=12 accepted=40 uplinkRefused=0 unattributed=0 invalid=0 deviceTimeDropped=0 foreignDevice=0 futureRx=0 tooOld=0 unresolved=0
```

`clock=unsynced`, `clock=skewed` and a batch refused in the last ten minutes
degrade the verdict. An outage shows on the endpoint line as `buffered>0
writePath=buffering`, which degrades it too. The counters are lifetime
counters and never part of the verdict.

## Known limits

- The container runs as root (the ingest image's default). Owed as a
  follow-up backlog row: a non-root user that owns the buffer volume.
- Throughput is one post at a time per gateway (see *The uplink*).
- A box whose RTC is more than 60 s ahead, with the cloud reachable, shows
  `clock=skewed` (degraded) and **its samples are rejected by the cloud
  (`futureRx`) until the clock is fixed** — ruling Q7a working as ruled. A
  box whose *mark* is ahead loses at most the batches before its first good
  reply, which resyncs it.
- The trusted-`Date` rule trusts what arrives over the verified TLS
  connection; a TLS-inspecting proxy at the site that stamps `Date` from the
  same wrong clock would make a wrong wall clock look right.
- Not built, for the owner to rule on: while `skewed`, stamp `rx` from the
  last trusted cloud time plus monotonic elapsed time.

## Before turning the receiver on (owner checklist)

The public route is `location /edge/` in `deploy/aws/nginx.conf` (ADR 0016
Amendment 9 (b)). With buffering on, nginx reads up to 300k from an
unauthenticated client before the receiver's 401; the per-client `limit_req`
bounds that once enforced, and it is in dry run (log only) until step 5.

1. On the host: Caddy forwards `/edge/*` to the web container; its
   `X-Forwarded-For` ends with the real client address; nothing sits in front
   of Caddy; and its request-body limit is at least 300k.
2. Docker address pools: the deploy creates a new network, `edge-uplink`. Run
   `docker network ls` first and check the pool has room.
3. Right after the deploy, with ingest still off: `nginx -t` passes in the web
   container; `POST /edge/v1/batches` returns 502; and `/`, `/health`, an
   `/api/` call, a `/socket.io/` handshake and the Keycloak well-known URL
   behave as before.
4. To turn it on: add `@bms/db` to `apps/ingest/package.json` and wire the
   aggregate repair loop FIRST (ADR 0123 Amendment 1). Then set
   `INGEST_UPLINK_PORT=9103` and start ingest. An unauthenticated POST returns
   401 with a JSON `error` body; the health port answers on `127.0.0.1` inside
   the ingest container and is refused from the web container; the ingest log
   still shows the broker connection (ingest is now on two networks, so its
   egress bridge may change).
5. Then remove `limit_req_dry_run on;` (and its assertion in
   `tests/e7.2-edge-uplink-route.test.ts`). About 30 rapid unauthenticated
   POSTs from one address should start getting 429 while a second address
   still gets 401.

Known limits of the route: nginx's own 429 carries no `Retry-After`; the nginx
upstream port 9103 and `INGEST_UPLINK_PORT` agree by convention only; while
ingest is off nginx's lookup of `ingest` goes to the host resolver (the same
pattern as `api` and `keycloak`).

## What is not yet proved

The plan's §8 outage drill (a real TLS proxy, a real broker, a 20-minute
outage, a kill mid-replay, the clock and secret checks) needs the running
stack and PR 4's route, and has not been run. The in-process round trip
(`src/host/edge-roundtrip.spec.ts`) and its Postgres twin
(`edge-roundtrip.integration.spec.ts`) are the evidence so far.
