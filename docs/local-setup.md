# Local Development Setup

Single-developer setup for the completed prototype and Phase 1 Sprint C.
Target environment:

- **Host:** Windows 11
- **Dev shell:** WSL2 + Ubuntu 22.04 LTS
- **Editor:** Cursor (Windows) connected to WSL via the Remote-WSL extension
- **Runtime:** Node 24 LTS, pnpm 9
- **Database:** Postgres 16 + TimescaleDB 2.x, installed natively in WSL
  for the lightest local loop, or via Docker Compose for Phase 1.
- **Identity:** Keycloak is used by the compose/pilot path in Sprint C.
  Native WSL may still use local auth while Sprint C is in progress.

If you are setting up a brand-new laptop, follow the sections in order.
Each section is idempotent — re-running the steps is safe.

---

## 1. Enable WSL2 and install Ubuntu

Open **PowerShell as Administrator** on Windows and run:

```powershell
wsl --install -d Ubuntu-22.04
wsl --set-default-version 2
```

After reboot, launch **Ubuntu 22.04** from the Start menu and create
your Linux user when prompted.

Verify:

```powershell
wsl -l -v
# NAME            STATE           VERSION
# Ubuntu-22.04    Running         2
```

---

## 2. Update Ubuntu and install build essentials

Inside the **Ubuntu** terminal:

```bash
sudo apt update && sudo apt -y upgrade
sudo apt -y install build-essential curl git ca-certificates gnupg lsb-release
```

---

## 3. Install Node 24 via fnm

We use [fnm](https://github.com/Schniz/fnm) so we can switch Node
versions later without sudo.

```bash
sudo apt update && sudo apt install -y unzip
curl -fsSL https://fnm.vercel.app/install | bash
exec $SHELL -l
fnm install 24
fnm default 24
node --version   # v24.x.x
```

Add this to `~/.bashrc` (already done by the installer, verify):

```bash
eval "$(fnm env --use-on-cd)"
```

---

## 4. Install pnpm 9

```bash
corepack enable
corepack prepare pnpm@9 --activate
pnpm --version   # 9.x.x
```

---

## 5. Install Postgres 16

Use the official PGDG apt repository so we can pin to 16:

```bash
sudo install -d /usr/share/postgresql-common/pgdg
sudo curl -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc \
  --fail https://www.postgresql.org/media/keys/ACCC4CF8.asc

echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] \
https://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" \
| sudo tee /etc/apt/sources.list.d/pgdg.list

sudo apt update
sudo apt -y install postgresql-16 postgresql-client-16
```

Start the cluster (WSL doesn't run systemd by default for Postgres):

```bash
sudo pg_ctlcluster 16 main start
sudo pg_lsclusters   # should show 16 main online
```

Optional but recommended — auto-start on shell login. Add to `~/.bashrc`:

```bash
sudo pg_ctlcluster 16 main start >/dev/null 2>&1 || true
```

---

## 6. Install TimescaleDB 2.x

```bash
sudo apt -y install gnupg postgresql-common apt-transport-https lsb-release wget

echo "deb https://packagecloud.io/timescale/timescaledb/ubuntu/ $(lsb_release -cs) main" \
| sudo tee /etc/apt/sources.list.d/timescaledb.list

wget --quiet -O - https://packagecloud.io/timescale/timescaledb/gpgkey \
| gpg --dearmor | sudo tee /etc/apt/trusted.gpg.d/timescaledb.gpg >/dev/null

sudo apt update
sudo apt -y install timescaledb-2-postgresql-16
```

Tune Postgres for Timescale (auto-edits `postgresql.conf`):

```bash
sudo timescaledb-tune --quiet --yes
sudo pg_ctlcluster 16 main restart
```

---

## 7. Create the BMS database and the bootstrap user

`bms_app` needs `SUPERUSER`, not just ownership — but **since ADR 0045 it is a
*provisioning* identity, not the identity the stack runs as.** It exists to do
the three things nothing else can: `CREATE EXTENSION timescaledb`,
`CREATE ROLE`, and `ALTER ROLE … BYPASSRLS` (Postgres lets a role grant
`BYPASSRLS` only when it holds the attribute itself; `CREATEROLE` alone is not
enough). Docker's official Postgres image makes its `POSTGRES_USER` a superuser
for the same reason; this matches that here.

The five roles the stack actually uses — `bms_owner`, `bms_tenant`,
`bms_fleet`, `bms_auth` and `bms_rollup` — are **not** created here. Step 10's
`pnpm --filter @bms/db roles` creates all five, because their passwords come
from the environment and a migration file is committed while a password is not.

```bash
sudo -u postgres psql <<'SQL'
CREATE ROLE bms_app WITH LOGIN SUPERUSER PASSWORD 'bms_app_dev';
CREATE DATABASE bms OWNER bms_app;
\c bms
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE SCHEMA IF NOT EXISTS bms       AUTHORIZATION bms_app;
CREATE SCHEMA IF NOT EXISTS telemetry AUTHORIZATION bms_app;
SQL
```

`AUTHORIZATION bms_app` above is correct and deliberate: it bootstraps a
database that has no other roles yet. Migration `0041` transfers both schemas —
and every table, view and sequence in them — to `bms_owner`, which is **not** a
superuser; `0042` then moves the four continuous aggregates on to `bms_rollup`. That transfer is the whole point of
ADR 0045: `FORCE ROW LEVEL SECURITY` binds a table's owner and does **not**
bind a superuser, so leaving `bms_app` as the owner makes every tenant policy
in the repo a no-op, silently.

Verify Timescale is loaded:

```bash
psql -U bms_app -h localhost -d bms -c "\dx"
# should list timescaledb
```

If `psql` prompts for a password, use `bms_app_dev`. To skip the
prompt, add to `~/.pgpass` (chmod 600):

```
localhost:5432:bms:bms_app:bms_app_dev
```

---

## 8. Clone the repo (inside WSL, not /mnt/c)

Filesystem performance on `/mnt/c` is poor. Clone into the Linux
filesystem:

```bash
mkdir -p ~/projects && cd ~/projects
git clone <your-git-url> bms
cd bms
```

> If you are bootstrapping the repo for the first time, just `mkdir bms && cd bms`
> and let Sprint 1 generate the scaffolding.

---

## 9. Environment variables

Create `apps/api/.env` (do not commit):

```env
# The owner connection. `db:seed`, `apps/sim` and `apps/ingest` read this —
# the API never does. **It must name `bms_owner`, not `bms_app`** (ADR 0045):
# `bms_owner` is the non-superuser schema owner that FORCE ROW LEVEL SECURITY
# binds. Pointing it back at bms_app silently restores a superuser here, and a
# superuser bypasses every tenant policy regardless of FORCE.
DATABASE_URL=postgres://bms_owner:bms_owner_dev@localhost:5432/bms

# The provisioning superuser (ADR 0045 decision 3). Read by `db:roles`,
# `db:migrate` and `db:seed`, and outside those only by the integration-test
# gate, which never ships — never by the running API. `db:roles` needs it for
# CREATE ROLE and ALTER ROLE ... BYPASSRLS; `db:migrate` needs it because a
# fresh database replays migration 0039, whose line 33 requires SUPERUSER;
# `db:seed` needs it since E7.1b for the three identity functions only,
# because bms.users has FORCE ROW LEVEL SECURITY and every seeded login is
# org-less. Leave this unset and db:seed derives bms_app:bms_app_dev from
# DATABASE_URL, which fails with 42501 if that password is not yours.
DATABASE_URL_SUPERUSER=postgres://bms_app:bms_app_dev@localhost:5432/bms

# ADR 0043 decision 8. The API always connects as one of these three
# non-owner roles, never as an owner — an owner sees rows the tenant policies
# would filter, so there is deliberately no fallback to DATABASE_URL if one is
# missing.
DATABASE_URL_AUTH=postgres://bms_auth:bms_auth_dev@localhost:5432/bms
DATABASE_URL_TENANT=postgres://bms_tenant:bms_tenant_dev@localhost:5432/bms
DATABASE_URL_FLEET=postgres://bms_fleet:bms_fleet_dev@localhost:5432/bms

# Read only by `pnpm db:roles` (step 10; alias of `pnpm --filter @bms/db
# roles`), which creates these roles and sets
# LOGIN + a password on each. No password is committed anywhere, so nothing
# can connect as any of them until this has run once against this database.
# `bms_rollup` is deliberately absent and needs no entry: it owns the four
# continuous aggregates, is reached by SET ROLE rather than connected to, and
# holds LOGIN with **no password** so that only TimescaleDB's background
# workers can use it.
BMS_OWNER_PASSWORD=bms_owner_dev
BMS_AUTH_PASSWORD=bms_auth_dev
BMS_TENANT_PASSWORD=bms_tenant_dev
BMS_FLEET_PASSWORD=bms_fleet_dev

JWT_SECRET=change-me-in-prototype
JWT_TTL=8h
AUTH_MODE=local
# Only under OIDC (F3.78 / ADR 0089 decision 5): the client a token's `azp`
# must name. Unset under OIDC, every token is refused with 401.
# OIDC_CLIENT_ID=bms-web
PORT=4000
LOG_LEVEL=info

# ADR 0063 (F4.24). Optional for the API — unset, `GET /health` reports
# `queue.configured: false` and `enqueue` rejects `QueueUnavailableError`
# rather than the API failing to boot. **Required for the worker process**
# (step 10 below): `apps/api/src/worker.ts` refuses to start without it.
# REDIS_URL=redis://localhost:6379
# WORKER_PORT=4100
# RULE_SWEEP_INTERVAL_MS=60000
# F3.85 (ADR 0099 decision 8): how often the worker's copilot-purge queue
# deletes copilot history untouched for 30 days, the copilot usage counters
# older than 30 days (Amendment 1), and onboarding drafts with no update for
# 30 days, with their encrypted RTU credentials (F4.255, Amendment 2).
# Default 86400000 (one day);
# blank, 0, negative or not a number falls back to the default. Shorten it
# to see a hand-aged conversation go during a local check.
# COPILOT_PURGE_INTERVAL_MS=86400000

# Object storage (`F3.3`, ADR 0066 decisions 3 and 8). All commented, and an
# unset endpoint is a supported state: the API boots, `/health` reads
# `storage: { configured: false }`, and both asset-image routes answer 503.
# Uncomment them to run natively against the compose MinIO
# (`docker compose --profile core up -d minio`). If the endpoint is set, all
# of bucket, access key and secret key must be set too — a half-configured
# store is a boot error, never a silent fallback.
# OBJECT_STORAGE_ENDPOINT=http://127.0.0.1:9000
# OBJECT_STORAGE_BUCKET=bms-asset-images
# OBJECT_STORAGE_ACCESS_KEY=bms_minio_dev
# OBJECT_STORAGE_SECRET_KEY=bms_minio_dev_secret
# OBJECT_STORAGE_REGION=us-east-1
# OBJECT_STORAGE_FORCE_PATH_STYLE=true
# Only the exact string `true` lets the API accept a plain-http endpoint.
# OBJECT_STORAGE_ALLOW_INSECURE=true
# F3.5a (ADR 0071): how many on-demand report files one organization may
# hold before `POST /api/v1/reports/energy/files` answers 409. Optional;
# default 50, floor 1; a non-integer value falls back to the default with
# one warning that names the variable.
# REPORT_ONDEMAND_CAP=50
# F3.5b (ADR 0071 Amendment 2). Optional, each falls back to its default
# with one warning that names the variable on a bad value.
# How often the worker's reports-dispatch queue ticks over
# bms.report_schedules. Default 60000, floor 10000.
# REPORT_DISPATCH_INTERVAL_MS=60000
# How many rendered files a schedule keeps before the render job prunes
# the oldest, row-then-object. Default 24; clamped up to the number of
# report formats (currently 2) if set lower, so a run never prunes its own
# just-written rows.
# REPORT_RETENTION_PER_SCHEDULE=24
# Ceiling, in bytes, on the summed attachment size of one scheduled
# delivery email. Above it the mail is sent without attachments and the
# body names the history instead. Default 10485760 (10 MiB).
# REPORT_EMAIL_MAX_BYTES=10485760
# Base URL a scheduled delivery email links back to (e.g.
# https://bms.example.com). Unset: the email carries a fixed sentence
# ("Open Reports & Analytics in TRINETRA to download the files.") instead
# of a link. Normalised on read: userinfo cleared, trimmed, trailing slash
# removed.
# REPORT_HISTORY_URL=
```

Create `apps/web/.env` (do not commit):

```env
VITE_API_URL=http://localhost:4000
VITE_WS_URL=ws://localhost:4000
VITE_AUTH_MODE=local
```

Create `apps/sim/.env` (do not commit):

```env
DATABASE_URL=postgres://bms_owner:bms_owner_dev@localhost:5432/bms
SIM_RATE_HZ=1
# Use `all` to cover every seeded asset, or a number to cap rows ordered by asset code.
SIM_ASSET_COUNT=all
SIM_METRICS_PORT=9101
```

`.env.example` files (committed) ship sanitised copies.

---

## 10. Install and run

```bash
pnpm install

pnpm --filter @bms/db roles     # ADR 0045: create the five roles, set BYPASSRLS, set passwords
pnpm db:migrate                 # Drizzle migrations + Timescale hypertable creation
pnpm db:seed                    # demo users, assets, locations, scopes, alarms, map markers

# Three terminals (or use a tmux/zellij split)
pnpm --filter api dev    # NestJS on :4000
pnpm --filter web dev    # Vite on :5173
pnpm --filter sim start  # telemetry simulator

# Optional fourth terminal — the BullMQ worker process (F4.24, ADR 0063)
pnpm --filter api worker  # runs dist/worker.js on :WORKER_PORT (default 4100)
```

`pnpm --filter api worker` runs `node dist/worker.js`, not a watcher: it does
not hot-reload. `nest-cli.json` sets `deleteOutDir: true`, so a second
`nest start --watch` process would wipe the `dist/` the first is running from
— build once (`pnpm --filter api build`, or let `pnpm --filter api dev` emit
it) and re-run the `worker` script after each change. Without a local Redis,
`REDIS_URL` is unset, the API still starts with `queue.configured: false`,
and the worker process refuses to start at all (ADR 0063 decision 9) — it is
optional only for the API.

Since `F3.11` (ADR 0064), the worker process also evaluates every enabled,
published rule once per `RULE_SWEEP_INTERVAL_MS` (default 60 s) and raises
through the same `AlarmRaiser` the streaming engine uses. A native run
without the worker process has no scheduled evaluation — only the streaming
engine's on-ingest evaluation runs.

Since `F3.3` (ADR 0066), object storage is optional for a native `pnpm
--filter api dev` run the same way `REDIS_URL` is. Without the six
`OBJECT_STORAGE_*` variables, the API still boots: `GET /health` reports
`storage: { configured: false }`, and all four asset-image routes answer
503 — the two reads (`GET /api/v1/assets/:assetId/images` and
`GET /api/v1/assets/:assetId/images/:imageId/content`, `F3.3`) and the two
writes (`POST /api/v1/assets/:assetId/images` and
`DELETE /api/v1/assets/:assetId/images/:imageId`, `F3.4`). With MinIO
configured but stopped, the list still answers 200 and the other three 503
(measured 2026-09-16, ADR 0066 Amendment 3). Since `F3.5a` (ADR 0071) the
four report-file routes (`POST /api/v1/reports/energy/files`,
`GET /api/v1/reports/files`, `GET /api/v1/reports/files/:id/download`,
`DELETE /api/v1/reports/files/:id`) follow the same rule — 503 without the
variables; with MinIO configured but stopped the list answers 200 and the
save 503 (measured 2026-09-21). `GET /api/v1/reports/energy/export.pdf`
needs no object store: the PDF renders in the API process. To
exercise them natively, run `docker compose --profile core up -d minio` and
uncomment the six variables in `apps/api/.env` above. The worker process
reads none of them — `worker.module.ts` has no `StorageModule` import
(decision 9).

The MQTT discovery integration suite (`F3.24b`, ADR 0103) needs a plain
broker. Run the same container CI runs, then export the URL:

```bash
docker run -d --name mosquitto -p 1883:1883 \
  -v "$PWD/infra/mosquitto/mosquitto.conf:/mosquitto/config/mosquitto.conf:ro" \
  eclipse-mosquitto:2.0
MQTT_TEST_URL=mqtt://127.0.0.1:1883 npx vitest run apps/api/src/onboarding-discovery/discovery-job.integration.test.ts
```

Without `MQTT_TEST_URL` the suite skips and prints that on stderr. Under CI it
refuses to skip.

`pnpm install` also runs `pnpm hooks:install`, which points git at the
committed `.githooks/` directory. See §10a below — if you skip `pnpm install`
and run the services some other way, the commit-time rule checks are not
installed.

**`pnpm --filter @bms/db roles` runs *first*, before `db:migrate`.** It ran
last under ADR 0043, when it only set passwords on roles migration `0039` had
already created. Since ADR 0045 it creates every role the stack needs and sets
`BYPASSRLS`, so the migrations that grant privileges to those roles cannot run
until it has. It connects as `DATABASE_URL_SUPERUSER`, it is idempotent, and
re-running it only resets the passwords from `apps/api/.env`.

The roles it creates, and what each is for:

- **`bms_owner`** — owns both schemas and every table, view and sequence in
  them (not the continuous aggregates; see `bms_rollup` below), and is **not** a
  superuser. `FORCE ROW LEVEL SECURITY` binds a table's owner, so this is the
  role that makes ADR 0043's policies mean anything. `DATABASE_URL` names it,
  and `db:seed`, `apps/sim` and `apps/ingest` connect as it. Because the tenant
  policies bind it, `db:seed` sets `app.current_organization` per organization
  and cannot write across both in one statement.
- **`bms_tenant`**, **`bms_fleet`**, **`bms_auth`** — ADR 0043's row-level
  security split, and the only roles the API connects as. `bms_tenant` sees
  rows in the caller's own organization; `bms_fleet` bypasses row-level
  security for reads that already carry their own scope filter (global-admin
  and multi-organization views); `bms_auth` reads the small, unscoped set of
  tables login and permission checks need before an organization is known.
- **`bms_rollup`** — owns the four continuous aggregates and nothing else,
  because `refresh_continuous_aggregate` requires *ownership* and no `GRANT`
  substitutes for it. It gets `LOGIN` with no password (Timescale background
  workers connect as the job owner) and is granted to the three roles that must
  refresh, `WITH INHERIT FALSE, SET TRUE` — so those rights exist only inside
  an explicit `SET ROLE`, never ambiently.

`bms_app` keeps `SUPERUSER` but is now provisioning-only. It is reached through
`DATABASE_URL_SUPERUSER` by three commands — `db:roles`, `db:migrate` and,
since `E7.1b`, `db:seed` — and by nothing else, never by the API, where a
superuser connection would bypass every tenant policy regardless of `FORCE`.

`db:seed` uses it for the three identity functions only (`ensureAdminUser`,
`seedScopedDemoUsers`, `seedPheOrganizationAdmin`); the tenant-scoped bulk
still runs as the `FORCE`-bound `bms_owner`, so ADR 0045's boundary is
unweakened for every table a tenant owns. Migration `0047` gives `bms.users`
`FORCE ROW LEVEL SECURITY` with a strict `USING`, and every seeded login is
org-less, so `bms_owner` can neither see nor insert one — see
`resolveSeedSuperuserUrl` in `packages/db/src/seed-tenant.ts` for the full
argument. When `DATABASE_URL_SUPERUSER` is unset, that function derives
`bms_app:bms_app_dev` from `DATABASE_URL`; a `bms_app` with a different
password must therefore set the variable, or the seed fails with `42501` on
`bms.users`.

A managed Postgres deployment (not this local setup) cannot run `db:roles` as
written: `CREATE ROLE` needs `CREATEROLE` and `ALTER ROLE ... BYPASSRLS` needs
`SUPERUSER`, and offerings like RDS/Aurora and Cloud SQL grant neither
`BYPASSRLS` nor real superuser to any customer-facing role, DBA-owned or not —
this is not merely gated behind asking a DBA, it is unrunnable there without
first dropping the `BYPASSRLS` line and relying on `FORCE ROW LEVEL SECURITY`
plus ordinary grants instead. ADR 0045 improves the odds without solving it:
the superuser surface is now two commands rather than the whole stack, and
`bms_owner` itself needs no special attribute. But migration `0039` still
replays on a fresh database and still contains the superuser-only line, so a
managed target needs a squashed baseline as well. Nothing in this repo targets
a managed Postgres provider today, so this is a note for future operational
planning, not a solved path.

**Upgrading an existing native install** (already ran an older version of §7
before these roles existed): `bms_app` was created plain `LOGIN`, not
`SUPERUSER`, and `db:roles` will fail on `CREATE ROLE`/`ALTER ROLE ...
BYPASSRLS` until you run, as the `postgres` superuser:

```bash
sudo -u postgres psql -c "ALTER ROLE bms_app SUPERUSER;"
```

Compose and CI are unaffected — the official Postgres/TimescaleDB image
already makes its `POSTGRES_USER` a superuser.

Open `http://localhost:5173` in your Windows browser. Seeded local users:
`admin@bms.local`, `wc-admin@bms.local`, and `wc-hvac-admin@bms.local`
all use password `admin123`. With **api**, **web**, and
**sim** running, the Executive Summary shows live KPI tiles (total kW,
sites online, open alarms, estimated PUE), an area trend of total kW,
and a **Live / Stale** ribbon (stale after ~10 s without telemetry). Stop
the simulator to confirm stale state.

Use the sidebar **Alarms** link for the Alarm Centre: thresholded
telemetry creates rows within seconds; the table updates over
`/ws/alarms` without refresh. Acknowledgements require a reason and are
written to `bms.audit_log`.

Open **Map** (`/map`) for Eskom, SMOC, RSMOC, and CSMOC markers on a dark
basemap. Markers reflect open alarms and telemetry freshness for
operational locations;
stopping the simulator should move those sites toward offline or
degraded within the refetch window.

**Electrical SLD** (`/sld`): single-line diagram with live kW, flow animation, and breaker-based fault colouring; click equipment for a read-only detail drawer.

**CRAC schematic** (`/crac`): four precision cooling units with live air/CHW/fan telemetry and animated loop (stop sim to see stale/offline).

---

## 10a. The git pre-commit hook

`pnpm install` runs `pnpm hooks:install`, which is one line:

```bash
git config core.hooksPath .githooks
```

`core.hooksPath` is per-clone configuration and cannot be committed, which is
why an install step exists at all. It lives in the shared `.git/config`, so one
install also covers every linked worktree. It is a no-op outside a git checkout
— a Docker build context has no `.git`, and the install must not fail there.

**What it checks, on every commit.** Four AGENTS.md rules, over the *staged*
tree:

| Check | Blocks when |
|---|---|
| committed migration edit | a `packages/db/drizzle/*.sql` already in `HEAD` is modified, renamed or deleted |
| dependency ADR gate (§9.4) | a dependency specifier is added and **no** `docs/adr/*.md` is staged in the same commit |
| drizzle journal | a staged `.sql` has no journal entry, a journal entry has no `.sql`, `when` does not strictly increase, a `when` is more than one hour ahead of the wall clock, or a `when` is not a finite number |
| style hygiene (§4.1/§4.5) | an **added** line of a staged `.ts`/`.tsx` carries `console.log`, an `any` type or an emoji — or the file crosses the 1000-line cap |

Style hygiene reads added lines only. Scanning whole files would make every
pre-existing violation in a legacy module block every commit that touches it,
and a gate everybody bypasses is worse than no gate.

**This is a backstop, not a relocation.** The same four rules are already
enforced by the Claude Code hooks in `.claude/settings.json`, and two of those
are `PreToolUse` *deny* — they stop a bad edit before the file is written, which
is strictly better than catching it at commit time. Those hooks stay. This one
exists because they match `Edit|Write|MultiEdit`, so they see nothing when a
file is written by a `Bash` heredoc, by `sed`, or by an external agent running
in its own process. Every one of those paths still reaches `main` through a
commit.

The two entry points share their predicates (`scripts/checks/`) rather than
each carrying a copy, so a rule cannot be weakened on one path while the other
still passes. `tests/pre-commit-gate.test.ts` drives both.

**The override belongs to the person, not to an agent:**

```bash
git commit --no-verify
```

A check that throws prints a warning and is skipped; the other three still run.
A crash degrades the gate visibly rather than disabling it silently.

---

## 11. Optional Docker Compose path

Phase 1 adds Docker Compose for reproducible development and a single-VM
pilot path. Native WSL remains supported and is still the lightest
option on an 8 GB laptop.

Install Docker Engine or Docker Desktop with WSL integration, then from
the repo root:

```bash
# Core app path: Postgres/TimescaleDB, Redis, Keycloak, MinIO (F3.3, ADR
# 0066), migrations/seed, API, the BullMQ worker (F4.24, ADR 0063; :4100),
# and web.
docker compose --profile core up --build

# Optional explicit migration/seed run. Keep `--build`: unlike `up`,
# `docker compose run` reuses the image it finds and never rebuilds it.
docker compose --profile migrate run --build --rm migrate

# Optional live telemetry; this waits for migrations/seed.
docker compose --profile sim up --build sim
docker compose stop sim

# Optional observability stack: Prometheus, Grafana, Loki, and Promtail.
docker compose --profile core --profile sim --profile observability up --build

# Stop Docker services.
docker compose down
```

The `migrate` service runs `pnpm --filter @bms/db roles` **before** `db:migrate`
and `db:seed` on every invocation — the order ADR 0045 decision 6 requires,
since the migrations grant privileges to roles that command creates. All four
password-holding roles can therefore log in by the time `api` starts — the
fifth, `bms_rollup`, holds `LOGIN` with **no** password on purpose, so only
Timescale's background workers reach it — and no separate step is needed here
(compare step 10's native path, where the same command is manual).
`api` and `api-replica` connect using `DATABASE_URL_AUTH`/`_TENANT`/`_FLEET`
per ADR 0043 decision 8; `sim` and `ingest` use the owner `DATABASE_URL`, which
names `bms_owner`. The `migrate` service is the **only** one carrying
`DATABASE_URL_SUPERUSER`, and `tests/adr-0045-owner-and-superuser-url.test.ts`
fails if a second service acquires it.

Open `http://localhost:5173`. Compose uses Keycloak/OIDC by default:
click **Sign in with Keycloak** and use `admin@bms.local` / `admin123`.
The Keycloak admin console is available at `http://localhost:8080` with
`admin` / `admin`. The MinIO console (F3.3, ADR 0066) is available at
`http://127.0.0.1:9001` with `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD`
(dev defaults `bms_minio_dev` / `bms_minio_dev_secret`); the S3 API answers
on `127.0.0.1:9000`, and both bind loopback only. Compose variables are
documented in [`docs/env-inventory.md`](./env-inventory.md).

For observability, open Grafana at `http://localhost:3000` with
`admin` / `admin`, then open the **BMS Pilot Overview** dashboard.
Prometheus is available at `http://localhost:9090`, Loki at
`http://localhost:3100`, and simulator metrics at
`http://localhost:9101/metrics`.

For a demo-like run with API, the worker, web, simulator, and migration/seed ordering:

```bash
docker compose --profile pilot up --build
```

To verify Redis-backed Socket.IO fan-out across two API processes:

```bash
docker compose --profile realtime-smoke up -d --build api api-replica
pnpm --filter web smoke:realtime
```

To run the ML batch scorer (`apps/ml`, ADR 0135), opt in to the `ml` profile.
The image holds PyTorch CPU and the Chronos-2 weights (about 2.8 GB):

```bash
docker compose --profile core --profile ml up -d --build ml
docker compose exec ml python -m bms_ml health
```

It joins an internal network shared with Postgres alone, so it has no internet
access and publishes no port. A developer database holds no real telemetry, so
it scores nothing until a real point has 56 days of `_1h` history;
`docker compose exec ml python -m bms_ml eligibility` shows why. The Python
toolchain, the tests and the throwaway `bms_ml_test` database are in
[`apps/ml/README.md`](../apps/ml/README.md).

### The Modbus simulator (`F1.2`, ADR 0141 decision 20)

The `modbus` profile adds `modbus-sim`, a Modbus TCP demo device
(`apps/sim/src/modbus-sim.js`) that serves every stock device profile
(`packages/shared/src/device-profiles/modbus/`), one unit id each, with
slowly varying, plausible values (voltages near 231 V and 400 V, currents near
40 A, 50 Hz, a power factor near 0.93, energy counters that only grow). It
answers function codes 01–04 only; any other code gets exception 01, and an
unknown unit id exception 02.

| Unit id | Stock profile (`code`, version) | Table, first address |
|---|---|---|
| 1 | `elmeasure-lg-plus-5310`, 1 | holding, 100 |
| 2 | `selec-mfm384-c-ce`, 1 | input, 0 |

Unit `n` serves the `n`-th entry of `STOCK_MODBUS_PROFILES`; a stock profile
added later takes the next unit id. The container's start-up log prints the
table it serves (`docker compose logs modbus-sim`).

It publishes **no port** and has **no database URL**. It sits on its own
internal network, `modbus-sim`, which only `ingest` shares (ADR 0016
Amendment 10 (b)); the ingest host reaches it as `modbus-sim:502`. The cloud
ingest host dials no Modbus host that is not allow-listed (ADR 0141 decision
22), and compose passes `MODBUS_TCP_HOSTS` through empty by default, so first
add this to the repo-root `.env`:

```bash
MODBUS_TCP_HOSTS=modbus-sim
```

Then start it with the ingest host and the stack the walkthrough below needs
(`core` brings `postgres`, `migrate`, `api`, `worker` and `web`; `ingest`
alone does not resolve, because it depends on `migrate`):

```bash
docker compose --profile core --profile ingest --profile modbus up -d --build
docker compose logs modbus-sim        # "unit 1: elmeasure-lg-plus-5310 v1 ..."
```

`--profile pilot --profile modbus` also works, and adds the database
simulator (`sim`).

**Bind a demo RTU.** Import the stock profile into the RTU's organization
(Admin → Device profiles), then bind the RTU to it from its row on the RTUs
page: host `modbus-sim`, port `502`, the unit id from the table above (the
screens are plan PRs 6 and 7). The bind writes the RTU's
`bms.rtu_connection_configs` row with `protocol = 'modbus_tcp'` and
`config = { host, port, pollIntervalMs?, device: { unitId, profile, registers } }`.
The RTU and its organization must have ingest switched on, and the RTU's asset
points must carry the profile's `sourceKey`s (`kw`, `voltage_vrn`, …) as their
`source_data_key`. Within one `INGEST_RELOAD_MS` the host plans the endpoint
`modbus_tcp://modbus-sim:502`, and values arrive in `telemetry.point_values`
at the resolved poll interval:

```bash
docker compose exec ingest wget -qO- http://127.0.0.1:9102/   # the endpoint, no skip reason
docker compose exec postgres psql -U bms_app -d bms -c \
  "select time, asset_id, point_key, value from telemetry.point_values order by time desc limit 10;"
```

A skip reason of `modbus-host-not-allowed` on the health body means
`MODBUS_TCP_HOSTS` was not set when the ingest container started. Without
`--profile modbus` the `modbus-sim` service does not exist and the ingest host
starts as before; an RTU bound to `modbus-sim` then fails to connect and backs
off. When you run without the `modbus` profile, take `modbus-sim` back out of
`MODBUS_TCP_HOSTS` in `.env`, so the allow-list names no host that is not
there.

To run the simulator natively (it needs only `@bms/shared` built; it binds
`127.0.0.1:1502` by default, and nothing in compose can reach it there):

```bash
pnpm --filter sim exec node src/modbus-sim.js
```

`MODBUS_SIM_HOST`, `MODBUS_SIM_PORT` and `MODBUS_SIM_STEP_MS` (how often the
values move, default 1000) are its only settings; a value that is not a number
refuses the start. Values follow wall-clock time, so the energy counters keep
growing across a restart. It accepts at most 8 connections and closes one idle
for 61 minutes (one minute past the longest poll interval).

### The BACnet simulator (`F1.3`, ADR 0143 decision 17)

The `bacnet` profile adds `bacnet-sim`: `bacserv` from bacnet-stack, built from
the pinned tag `bacnet-stack-1.7.0`, as BACnet/IP device instance **1234**, plus
a value driver in the same container (`infra/bacnet-sim/`, its README has the
detail). It is a C build with a download from GitHub, so **CI never builds it**;
the image is built here, locally, the first time you start the profile. The
Dockerfile pins the source by tag and commit hash (`03acade70f45…`, owner ruling
P10 amended 2026-12-03) and stops the build if the fetched tag resolves to any
other commit.

It serves instance 1 of each of the nine object types the adapter reads, with
the stock profile `bacserv-demo` (version 1,
`packages/shared/src/device-profiles/bacnet/bacserv-demo.json`, unverified, a
demo) listing all nine. The driver changes the six writable ones every three
seconds; the three inputs refuse a write and stay static, so the stack shows a
poll-only point beside COV ones. An analog COV increment is 1.0, and each
analog step is 25 or more.

| Source key | Object | Driven |
|---|---|---|
| `analog_value_1` | analog-value 1 | 0, 25, 50, 75, 100, 75, 50, 25, … (%) |
| `analog_output_1` | analog-output 1 | 100 minus the analog value |
| `binary_value_1` | binary-value 1 | 0, 1, 0, 1, … |
| `binary_output_1` | binary-output 1 | the opposite of the binary value |
| `multi_state_value_1` | multi-state-value 1 | 1, 2, 3, 1, … (3 states) |
| `multi_state_output_1` | multi-state-output 1 | 3, 2, 1, 3, … |
| `analog_input_1`, `binary_input_1`, `multi_state_input_1` | input 1 of each type | static |

It publishes **no port**, has **no database URL**, and sits on its own internal
network, `bacnet-sim`, which only `ingest` shares (ADR 0016 Amendment 10 (b), by
the cross-reference of ADR 0143 decision 17); the ingest host reaches it as
`bacnet-sim:47808`. The cloud host reads no BACnet host that is not
allow-listed (decision 10), and compose passes `BACNET_HOSTS` through empty, so
first add this to the repo-root `.env`:

```bash
BACNET_HOSTS=bacnet-sim
```

```bash
docker compose --profile core --profile ingest --profile bacnet up -d --build
docker compose ps bacnet-sim          # running; `logs` is quiet when it is healthy
```

**Bind a demo RTU.** Importing `bacserv-demo` into an organization (Admin →
Device profiles → stock profiles) works now. **The bind step below needs F1.3
PR 9 (the BACnet bind route), which is not on `main` yet**; until it merges
there is no way to bind an RTU to the profile. After PR 9, bind the RTU to it: host `bacnet-sim`,
port `47808`, device instance `1234`. The RTU and its organization must have
ingest switched on, and its asset points must carry the profile's source keys
as `source_data_key`. Within one `INGEST_RELOAD_MS` the host plans the
endpoint; values arrive in `telemetry.point_values` at the poll interval, and a
driven point also between polls (COV). A skip reason of `bacnet-host-not-allowed`
on the health body means `BACNET_HOSTS` was not set when the ingest container
started. Without `--profile bacnet` the service does not exist; take
`bacnet-sim` back out of `BACNET_HOSTS` then.

To watch notification email (`F3.8`, ADR 0041), start the Mailpit catcher in its
own profile:

```bash
docker compose --profile mail up -d
```

Mailpit listens for SMTP on `localhost:1025` and serves the inbox at
`http://localhost:8025`. Point the API at it from **your own** environment —
`SMTP_HOST=localhost`, `SMTP_PORT=1025` — because `docker-compose.yml` sets no
`SMTP_HOST` and a repo invariant (`tests/adr-0041-notification-invariants.test.ts`)
fails the build if one appears there. With no host configured, email channels
record `skipped_unconfigured` deliveries and the rules page shows a readiness
banner; that is the intended behaviour, not a fault.

Since `F3.5b` (ADR 0071 Amendment 2) the compose `worker` service also
carries `api`'s seven `OBJECT_STORAGE_*` variables and depends on `minio`
being healthy, because the scheduled-report render job puts and reads
objects from the worker process, not only from `api`. To watch a scheduled
report reach Mailpit: create a report schedule with `runAtLocal` a few
minutes ahead in a channel of kind `email`, stop the compose worker, then
run

```bash
docker compose stop worker
docker compose run --rm -d -e SMTP_HOST=mailpit -e SMTP_PORT=1025 \
  -e REPORT_DISPATCH_INTERVAL_MS=10000 worker
```

so the one-off worker ticks every 10 s instead of the default 60 s; the
email arrives in the Mailpit inbox with the rendered PDF/XLSX attached, or
with `channel unavailable` / `SMTP_HOST is not set` recorded on the
schedule's `report_files.delivery_status` if the channel or SMTP host is
missing. Restore the compose worker afterward with
`docker compose up -d worker`.

### Which database `pnpm test` uses (F4.5, ADR 0124)

The Vitest run decides once, at start-up, from `BMS_TEST_DB`, `DATABASE_URL` and
whether Docker answers:

| You have | The run uses |
|---|---|
| Docker running, no `DATABASE_URL` | its own TimescaleDB and Redis containers (`testcontainers`), prepared with `db:roles`, `db:migrate` and `db:seed` — about 15 s before the first test (measured 2026-11-11: container start plus a ~7 s template build), stopped at the end |
| `DATABASE_URL` set (for example the compose database) | that server: every database suite gets a run-prefixed copy there (`bms_t<run id>_w<n>`), built from a fresh template and dropped when the run ends; the database `DATABASE_URL` names is not written to. Template builds on one server take turns (an advisory lock), so two runs against it at once are safe |
| neither | nothing: the database suites skip locally (and refuse under `CI`) |
| `BMS_TEST_DB=none` | the harness starts and changes nothing; suites still use `DATABASE_URL` if it is set — for a quick unit-only loop |

A run that selects only projects without database suites (`--project web`,
`--project shared`, `--project db`) starts nothing. `BMS_TEST_DB` also takes
`containers` (always the containers; CI's test step from PR 6 of the plan),
`external` and `shared` — see ADR 0124.

Every database suite runs on its own Vitest worker's database copy and Redis
index; none shares a database with another worker (`NOT_YET_ISOLATED` in
`tests/harness/not-yet-isolated.ts` is empty and must stay so). `BMS_TEST_DB=shared`
restores the old single shared database for a deliberate comparison. The exports in the end-to-end section below set
`DATABASE_URL`, so a `pnpm test` in that same shell runs against the compose
database.

The test containers publish their ports on every interface (the library has no
loopback-only option) and use random passwords per run. On a shared network,
set Docker's daemon default `"ip": "127.0.0.1"` to keep them off it.

### Run the end-to-end suite (F4.7, ADR 0100)

The Playwright suite (`apps/e2e`, five specs on Chromium) starts the API from
source, `vite preview` and the simulator itself, with
`reuseExistingServer: false`. Compose owns `:4000` and `:5173` in OIDC mode, so
stop those containers first, or the run fails with "port in use" instead of
testing the OIDC bundle. Run one heavy job at a time.

```bash
docker compose stop web api sim
# Compose Postgres is on 127.0.0.1:5433, Redis on 127.0.0.1:6379. Dev default
# passwords only (the same as .github/workflows/ci.yml).
export DATABASE_URL="postgres://bms_owner:bms_owner_dev@127.0.0.1:5433/bms"
export DATABASE_URL_SUPERUSER="postgres://bms_app:bms_app_dev@127.0.0.1:5433/bms"
export DATABASE_URL_AUTH="postgres://bms_auth:bms_auth_dev@127.0.0.1:5433/bms"
export DATABASE_URL_TENANT="postgres://bms_tenant:bms_tenant_dev@127.0.0.1:5433/bms"
export DATABASE_URL_FLEET="postgres://bms_fleet:bms_fleet_dev@127.0.0.1:5433/bms"
export REDIS_URL="redis://127.0.0.1:6379"
export AUTH_MODE=local OIDC_ISSUER=
export VITE_AUTH_MODE=local VITE_OIDC_ISSUER= VITE_OIDC_CLIENT_ID=
export E2E_BASE_URL="http://127.0.0.1:5173"
pnpm build                  # the web bundle must be built with this env
pnpm --filter e2e exec playwright install chromium   # first run only
pnpm test:e2e
docker compose up -d web api sim
```

Each local run leaves rows in the compose database (ADR 0100, plan §8
ruling 3): the `E2E-*` location, RTU, asset and point mapping; an archived
rule named `E2E <run id> demand`; and one acknowledged "Asset demand high"
warning on `CR-MAIN-BUS`, which stays active because archiving a rule does
not clear its alarms. A cold start (an empty Postgres volume) removes them.

In CI the suite runs only when a pull request gets the `e2e` label, or by
manual dispatch (`.github/workflows/e2e.yml`).

---

## 12. Cursor IDE on WSL

1. Install Cursor on Windows.
2. Install the **Remote - WSL** extension.
3. From Ubuntu: `cd ~/projects/bms && cursor .`
4. Cursor opens the workspace inside WSL — file ops, terminals, and
  git all run Linux-side.

> **Do not** open the project from `\\wsl$\...` in Windows-mode Cursor.
> Performance and file watchers will suffer.

---

## 13. Common issues


| Symptom                                          | Fix                                                                                                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pg_ctlcluster: Error: Could not bind to socket` | Another Postgres is running on `:5432`. `sudo lsof -i :5432` to find it; either kill it or change `port` in `/etc/postgresql/16/main/postgresql.conf`. |
| `extension "timescaledb" is not available`       | Re-run `sudo timescaledb-tune --quiet --yes` then restart Postgres. Confirm `shared_preload_libraries` includes `timescaledb` in `postgresql.conf`.    |
| `pnpm: command not found` after reopening shell  | `corepack enable` again; ensure `~/.local/bin` and fnm paths are in `$PATH`.                                                                           |
| File watch limit errors from Vite                | `echo fs.inotify.max_user_watches=524288 \| sudo tee -a /etc/sysctl.conf && sudo sysctl -p`.                                                           |
| Slow `pnpm install`                              | Make sure the repo is under `~/projects`, **not** `/mnt/c/...`.                                                                                        |
| Cursor terminal opens PowerShell instead of bash | Open the workspace via "Connect to WSL" — bottom-left status bar should read "WSL: Ubuntu-22.04".                                                      |
| Compose API starts before seeded data exists     | Run `docker compose --profile migrate run --build --rm migrate` once, then restart the `api`, `web`, and `sim` services.                               |
| Seed fails with `42501` on `bms.users`           | Two unrelated causes. See the note under this table.                                                                                                   |

### Seed fails with `42501` on `bms.users`

The whole error is `new row violates row-level security policy for table
"users"`, raised out of `packages/db/src/demo-users-seed.ts`. Two unrelated
things produce it, and the fixes do not overlap.

**Compose — the `migrate` image is stale.** Unlike `up`, `docker compose run`
reuses whatever image it finds and never rebuilds on its own, so an image built
before your last `git pull` runs old migrations and an old seed against a
current database. If that image predates `E7.1b`, its seed still writes the
identity rows as `bms_owner` and hits the policy. Rebuild it:

```bash
docker compose --profile migrate run --build --rm migrate
```

**Native — the derived superuser credential is wrong.** `db:seed` needs a
superuser for its three identity functions (see step 10). When
`DATABASE_URL_SUPERUSER` is unset, `resolveSeedSuperuserUrl` derives
`bms_app:bms_app_dev` from `DATABASE_URL`; a `bms_app` with any other password
fails with the same `42501`. Set the variable explicitly in `apps/api/.env`,
as step 9 shows.

---

## 14. What is intentionally not installed

To keep Phase 1 lean and laptop-friendly:

- No EMQX / Mosquitto

Redis, Keycloak, Prometheus, Grafana, Loki, Promtail and (since `F3.3`, ADR
0066) MinIO are now in scope. The remaining items arrive in later add-on
sprints and phases. Until then, do not install or wire them up, even "just
to try" — they are blocked by `AGENTS.md` §9 rule 7 and require a
Promotion PR to enter the codebase.