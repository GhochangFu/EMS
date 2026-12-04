# ADR 0144 — Automated backup and tested restore (`E8.2`)

## Status

**Accepted — 2026-12-04** (owner, in chat: "Accept, merge on green";
proposed the same day). Questions Q1–Q10
were ruled the same day (owner, in chat, one at a time; see *Rulings*).
Seven went as recommended; Q1 (Redis joins the copy), Q4 (the compose MinIO
for now, AWS S3 later) and Q5 (keep the newest backup only, for now)
changed the draft, and the *Decision* below reads as ruled. Nothing is built until a step-3 plan
is approved. The `E8.2` `GATES` entry in `backlog-status.mjs` is removed
with this acceptance. Lines marked *(drafter)* are drafter
calls the plan may refine.

Backlog row `E8.2` (P1, 3–4, depends on `F3.3` ✅ and `F4.24` ✅). The
`GATES` entry in `backlog-status.mjs` (owner ruling 2026-09-16, `F4.123`)
held the row until this ADR was accepted. Code citations are to `main` at
`3e28f817`.

**Promotes out of AGENTS.md §6** nothing new by name; it is the ADR the
`E8.2` row and the *Backup design* open-question row have waited on since
2026-09-16. A new worker job, a new bucket and a restore drill are §10 scope.
The `chore(agents):` catch-up is owed separately (§9.10).

## Context

Today the product has **no backup and no tested restore**. A lost disk, a
bad migration or an operator error on the demo host loses every organization,
asset, rule, template, alarm history and telemetry value.

### What the `F4.123` ruling (2026-09-16) already settled

1. The backup runs as a **scheduled job on the `F4.24` BullMQ worker**
   (ADR 0063).
2. It ships to an **`F3.3` S3 bucket — a new one**, not `bms-asset-images`
   (ADR 0066).
3. It is encrypted with key material that the **`E8.4` key resolver**
   selects (ADR 0062). No second, unrelated backup key is invented.
4. A compose-level `pg_dump` into a host volume was **rejected**: no off-host
   copy and no path to one.

### Four questions the PR #459 security review handed to this ADR

1. `keyForVersion` (`packages/shared/src/credential-keys.ts`) reads the
   current key version and the one before it; ADR 0062 supports no
   three-key window. Retention that outlives two rotations needs either an
   envelope (a per-backup data key wrapped under the credential key) or a
   retention bound.
2. The ADR 0062 decision-6 rotation walk re-wraps `bms.rtu_connection_configs`
   and `bms.notification_channels` only. A backup object is a new ciphertext
   carrier; `docs/security/encryption-at-rest.md` §3.1 must say who re-wraps it.
3. `resolveCredentialKeys` returns raw key bytes with no purpose. A dump
   already contains `credentials_ciphertext`, so the same key over both
   layers collapses the inner layer. A purpose-scoped subkey (HKDF) is needed.
4. ADR 0062 decision 11: tests never require a key and CI sets none. The
   restore drill must generate its key in-process.

### Facts measured (demo host, read-only, 2026-12-04)

| Fact | Value |
|---|---|
| Database size (`pg_database_size`) | 3 787 MB (data directory 4.2 GB) |
| TimescaleDB / Postgres | 2.29.1 on 16; `pg_dump` 16.14 in the database image |
| Chunks | 213; `telemetry.point_values` compressed to 118 MB |
| Root disk | 6.8 GB, **1.1 GB free (84 % used)**; the host is shared with other projects |
| Object storage | `OBJECT_STORAGE_ENDPOINT` is the compose MinIO (`http://minio:9000`), bucket `bms-asset-images`, on a local volume |
| Keycloak | `start-dev`, realm and users in its **H2** file on the `keycloak-data` volume (`deploy/aws/docker-compose.yml`), not in Postgres |

### Facts from the repository

- The worker and the API share one image (`apps/api/Dockerfile`,
  `node:24.22.1-bookworm-slim`). It has **no `pg_dump`**. Debian bookworm
  ships the Postgres 15 client; a Postgres 16 server needs a 16 client from
  the PGDG apt repository.
- Queues are declared once with `defineQueue` (`apps/api/src/queue/queue-registry.ts`),
  with a deterministic `jobId`, a tenancy (`tenant` or `fleet`) and a retry
  policy. Repeating jobs already exist (`heartbeat.ts`, `rules-sweep.ts`,
  `device-health.ts`).
- The storage client reads **one** bucket from `OBJECT_STORAGE_*`
  (`apps/api/src/storage/storage-config.ts`), through `@aws-sdk/client-s3`
  (already a dependency of `apps/api`).
- A `pg_dump` of a TimescaleDB database restores into a server with the
  **same extension version**, between `timescaledb_pre_restore()` and
  `timescaledb_post_restore()`. Hypertables, compressed chunks and continuous
  aggregates come back with it.

## Options considered — what makes the copy

| | A. Logical dump (`pg_dump -Fc`) from the worker | B. Physical base backup + WAL archive (pgBackRest or WAL-G sidecar) | C. Host or cloud disk snapshot |
|---|---|---|---|
| Matches the `F4.123` ruling | Yes | No (a sidecar, not a worker job) | No (outside the product) |
| Recovery point | The last dump (24 h with a daily run) | Any second (PITR) | The last snapshot |
| New dependency | `postgresql-client-16` in the image (apt, not npm) | A new service and tool, its own config and key | None in code; a cloud account per deployment |
| Disk on the host | None if streamed | A WAL spool | None |
| Restore into another version | Yes (same Timescale version) | Same major and same layout only | Same host type |
| Fits a 1.1 GB-free shared host | Yes, streamed | WAL spool is a risk | Yes |

**Recommended: A.** It is what the owner already ruled, it needs no new
service, and it streams with no local file. B is the follow-up when a client
needs a recovery point under 24 h (a new row, its own ADR). C stays a
deployer option and is named in the runbook, not built.

## Decision (as drafted; each Q below can change it)

1. **One fleet queue `backup-run`** (`tenancy: "fleet"`), a repeating job,
   default daily at 02:30 Asia/Kolkata (Q3). `jobId` is the UTC date
   (`backup-2026-12-05`), so a retry or a second worker cannot make two
   backups of one day. Attempts 3, backoff as the registry default.
2. **The dump.** The worker spawns `pg_dump --format=custom --no-owner
   --no-privileges` as the **owner role** (it must read every row through
   FORCE RLS; the connection string is a new env `BACKUP_DATABASE_URL`, never
   logged) *(drafter)*. `postgresql-client-16` joins the runtime image from
   the PGDG apt repository, pinned to the major (Q2).
3. **Streamed, never on disk.** `pg_dump` stdout → AES-256-GCM cipher → S3
   multipart upload (`@aws-sdk/client-s3` `CreateMultipartUpload` /
   `UploadPart`, parts of 16 MiB). No temporary file on the worker. (The
   destination's own disk still limits the size; on the demo host that is
   the same root disk, decision 7.)
4. **A separate destination.** New env set `BACKUP_STORAGE_ENDPOINT`,
   `_REGION`, `_BUCKET`, `_ACCESS_KEY`, `_SECRET_KEY`, `_FORCE_PATH_STYLE`,
   read by a second instance of the existing storage config parser. Unset
   means the queue is not registered and `/health` says
   `backup: unconfigured` — fail closed, never a silent skip. The bucket must
   not be the asset-image bucket; the worker refuses `BACKUP_STORAGE_BUCKET`
   equal to `OBJECT_STORAGE_BUCKET` on the same endpoint (Q4).
   - **Now (Q4 ruling):** the demo host points `BACKUP_STORAGE_*` at the
     compose MinIO, new bucket `bms-backups`. The owner chose this for disk
     and cost reasons. **This copy is not off-host:** a lost disk or a lost
     host loses the database and its backup together. It protects against a
     bad migration, an operator error and a corrupted database, not against
     a host loss. `/health` reports `backup.offHost: false` when the backup
     endpoint equals `OBJECT_STORAGE_ENDPOINT`, so the state is visible.
   - **Later (production):** an AWS S3 bucket with its own IAM user limited
     to that bucket. It is a change of env values only; no code change.
5. **Encryption — envelope (security Q1, Q3).** Each backup gets a random
   32-byte data key. The data key is wrapped (AES-256-GCM) under a subkey
   `HKDF-SHA256(credentialKey[current], salt = backup id, info = "bms-backup-v1")`.
   The object is `<prefix>/<YYYY>/<MM>/<id>.dump.enc`; a small JSON
   **manifest** `<id>.manifest.json` beside it holds the wrapped data key,
   the credential key version, the IV and tag, the byte count, the SHA-256 of
   the ciphertext, the Timescale and Postgres versions, the migration journal
   head, and per-table row estimates. No plaintext data and no key bytes.
6. **Rotation (security Q2).** The ADR 0062 rotation command gains a fourth
   carrier: it re-wraps every manifest's data key under the new version. The
   dump bytes are not touched. `docs/security/encryption-at-rest.md` §3.1
   names the manifests as a carrier. A manifest the walk cannot re-wrap is
   reported by id, and the rotation does not drop the old key while one
   remains.
7. **Retention (Q5 ruling).** Three env counts, `BACKUP_RETAIN_DAILY`,
   `BACKUP_RETAIN_WEEKLY` (Sunday) and `BACKUP_RETAIN_MONTHLY` (first of the
   month). **The demo host sets 1 / 0 / 0: it keeps the newest verified
   backup only**, because its MinIO shares the root disk (1.1 GB free). The
   production default, with S3, is 7 / 4 / 12. The job deletes an older
   backup only after the new one is uploaded **and verified** (decision 8),
   never before, so for the length of one run two backups exist at once.
   The plan's first task measures the real size of one encrypted dump on
   the demo host (read-only `pg_dump | wc -c`, streamed); if two do not fit
   in the free disk, the plan stops and the owner rules again. An S3
   lifecycle rule is the deployer's second fence in production.
8. **Verify after every backup (Q6).** In the same job, after the upload:
   read the object back as a stream, check the SHA-256 and the GCM tag, and
   pipe the plaintext into `pg_restore --list`. A backup is `verified` only
   when the list parses and names every table in the manifest. No disk used.
9. **The restore drill (Q7, security Q4).**
   - *Automated, in CI:* an integration spec generates a credential key in
     process, seeds a small database, runs the backup into the CI MinIO,
     restores into a fresh database with `timescaledb_pre_restore()` /
     `_post_restore()`, and compares row counts, one hypertable chunk, one
     continuous aggregate and one decrypted RTU credential. It runs in the
     existing integration job (no new CI workflow, Actions minutes are short).
   - *Manual, recorded:* a full restore of the newest real backup onto a
     scratch host once per quarter, with the timings in a dated record. The
     demo host cannot hold a second copy (1.1 GB free).
10. **Restore is a command, never an HTTP route (Q8).** `pnpm --filter @bms/db
    backup:restore -- --id <id> --target <database url>` downloads, decrypts,
    checks, and restores into an **empty** database; it refuses a target that
    has a `bms` schema. A `bms-ctl restore` wrapper on the deploy host calls
    it. No API endpoint starts a restore.
11. **Visibility (Q9).** `/health` gains a `backup` section (last success
    time, last verified id, `unconfigured`); Prometheus gains
    `bms_backup_last_success_timestamp_seconds`, `bms_backup_bytes` and
    `bms_backup_failures_total`; one alert rule fires when the last success
    is older than 26 hours. A failed run writes one `audit_log` row. No admin
    page in v1.
12. **Scope of the copy (Q1 and Q10 rulings).** One backup run copies three
    things, under one backup id:
    - the BMS Postgres database (decisions 2–3);
    - the MinIO objects (asset images, report PDFs), copied to the backup
      bucket under `<prefix>/objects/` (`CopyObject` when the endpoints
      match, a stream otherwise), changed objects only *(drafter)*;
    - **Redis (Q1 ruling)** — see decision 13.

    Keycloak (Q10 ruling): a **prerequisite row** moves Keycloak from H2 to
    a `keycloak` database on the same Postgres server. When it lands, the
    job dumps that database too, as a second encrypted object of the same
    backup id. Until it lands, the backup does not hold users or the realm;
    the runbook exports the realm (`kc.sh export`) before any Keycloak
    upgrade, and a restore before that row re-imports the realm and
    re-invites users.
13. **Redis (Q1 ruling).** No new package: `apps/api` already declares
    `redis` (^5.12.1) directly. The job walks the keyspace with `SCAN`, and writes
    each key's `DUMP` bytes and `PTTL` as one record of a stream, encrypted
    with the same data key as the dump (decision 5), as
    `<id>.redis.enc`. The restore command replays them with `RESTORE` into
    an **empty** Redis only. This copy is not a point-in-time snapshot
    across keys: a queue that moves during the walk can come back with a job
    in two states. That is acceptable because every processor is idempotent
    on its own row (ADR 0063 decision 5), and the drill (decision 9) checks
    one queue's job counts after a restore. `redis-cli --rdb` was not chosen:
    it needs `redis-tools` in the image and the replication privilege
    *(drafter)*.

## Questions for the owner (recommended answer first)

**Q1. What does a backup cover?**
- **A (recommended):** the BMS database and the object store (asset images,
  report PDFs). Keycloak per Q10.
- B: the BMS database only; images and PDFs are re-uploadable.
- C: A plus Redis (queues are transient; adds no value).

**Q2. How does `pg_dump` reach the worker?**
- **A (recommended):** `postgresql-client-16` from the PGDG apt repository in
  the runtime image, pinned to major 16. About 15 MB.
- B: a small `backup` sidecar on the TimescaleDB image that the worker calls
  over a local socket. No image change, but a new service and a new protocol.

**Q3. Schedule and recovery point.**
- **A (recommended):** daily at 02:30 IST; recovery point up to 24 h. The
  time is an env (`BACKUP_CRON`).
- B: every 6 hours (4× the upload; about 1 GB a run today).
- C: A now, plus WAL archiving (PITR) as a follow-up row with its own ADR.

**Q4. Destination on the demo host.**
- **A (recommended):** a new AWS S3 bucket in the same region, with its own
  IAM user limited to that bucket (put, get, list, delete). Off-host by
  construction.
- B: the compose MinIO, new bucket. Not off-host; development only.

**Q5. Retention.**
- **A (recommended):** 7 daily, 4 weekly, 12 monthly (about 23 objects).
- B: 14 daily only.
- C: 30 daily, 12 monthly.

**Q6. Verify each backup?**
- **A (recommended):** yes — checksum, GCM tag and `pg_restore --list`,
  streamed, in the same job.
- B: checksum only.

**Q7. The restore drill.**
- **A (recommended):** the automated CI drill on a small seeded database, and
  a manual full restore on a scratch host each quarter, recorded.
- B: CI drill only.
- C: a weekly automated full restore on a second host (needs a host).

**Q8. How is a restore started?**
- **A (recommended):** a CLI command and a `bms-ctl restore` wrapper; empty
  target database only; no HTTP route.
- B: also an admin page (`admin` only) that restores into a new database.

**Q9. Who sees backup status?**
- **A (recommended):** `/health`, three Prometheus metrics, one alert rule,
  an audit row on failure. No page.
- B: A plus a read-only *Backups* list on the System page for `admin`.

**Q10. Keycloak users and realm (on H2 today).**
- **A (recommended):** a separate prerequisite row moves Keycloak to a
  `keycloak` database on the same Postgres server, and the backup then dumps
  both databases. Until it lands, the runbook exports the realm with
  `kc.sh export` before an upgrade, and a restore re-creates users.
- B: copy the H2 volume (needs Keycloak stopped; not safe while running).
- C: out of scope; the realm is re-imported and users are re-invited.

## Rulings (owner, 2026-12-04)

Asked in chat, one question at a time.

| Q | Ruling | Effect on the draft |
|---|---|---|
| Q1 | **C — the database, the objects and Redis** | Decision 12 lists three parts; decision 13 added (Redis by `SCAN` / `DUMP` / `RESTORE`). |
| Q2 | A — `postgresql-client-16` in the image | As drafted (decision 2). |
| Q3 | A — daily at 02:30 IST | As drafted (decision 1). No PITR row is filed now. |
| Q4 | **B now, A later** — owner: "Right now, Compose MinIO, but later on in an AWS S3 bucket", because of the demo host's free disk and the cost of S3; AWS S3 in production. | Decision 4: same-endpoint backups are allowed, `/health` shows `offHost: false`; the move to S3 is env only. |
| Q5 | **Keep the newest verified backup only, for now** (asked again after Q4, with the 1.1 GB free disk stated) | Decision 7: retention counts are env; demo host 1 / 0 / 0, production default 7 / 4 / 12; the plan measures one dump's size first. |
| Q6 | A — full verify | As drafted (decision 8). |
| Q7 | A — CI drill and a quarterly manual full restore | As drafted (decision 9). |
| Q8 | A — CLI only | As drafted (decision 10). |
| Q9 | A — `/health`, metrics, alert, audit row | As drafted (decision 11). |
| Q10 | A — Keycloak to Postgres first, as a prerequisite row | Decision 12: the row is filed with this ADR's PR; the backup adds the `keycloak` database when it lands. |

## Dependencies

- **No new npm package.** `@aws-sdk/client-s3` and `redis` are already in
  `apps/api`; `node:crypto` gives AES-256-GCM and HKDF.
- **One new OS package** in the runtime image: `postgresql-client-16` from
  the PGDG apt repository (Q2 A). The plan pins the repository key by
  fingerprint.

## Consequences

- The product gets a daily, encrypted copy and a restore path that CI proves
  on every run of the integration job. In production (S3) the copy is
  off-host.
- **On the demo host the copy is on the same disk (Q4, Q5 rulings).** It
  survives a bad migration, an operator error or a corrupted database. It
  does **not** survive a lost disk or a lost host, and only one backup is
  kept. Moving to S3 is an env change.
- The recovery point is up to 24 h. PITR is not planned (Q3 A).
- The ADR 0062 rotation command gains a fourth carrier (the manifests); a
  rotation now needs the backup bucket reachable.
- A backup holds every organization's data in one object. Access to the
  bucket is access to all tenants (encrypted); the IAM policy, not RLS, is
  the boundary.
- The dump streams with no temporary file, but on the demo host the backup
  bucket itself uses the root disk (1.1 GB free); the plan measures the size
  before the first run. The quarterly manual restore needs a scratch host.
- Follow-ups: the Keycloak-on-Postgres prerequisite row (Q10), filed with
  this ADR's PR; the `chore(agents):` catch-up; the `E8.2` `GATES` entry is
  removed with the acceptance; a later env change to AWS S3 (Q4).
