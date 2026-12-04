# ADR 0144 — Automated backup and tested restore (`E8.2`)

## Status

**Proposed — 2026-12-04.** Drafted for the owner's §10 gate. Questions Q1–Q10
below are open; each carries a recommended answer first. Nothing is built
until the ADR is accepted and a step-3 plan is approved. Lines marked
*(drafter)* are drafter calls the plan may refine.

Backlog row `E8.2` (P1, 3–4, depends on `F3.3` ✅ and `F4.24` ✅). The
`GATES` entry in `backlog-status.mjs` (owner ruling 2026-09-16, `F4.123`)
holds the row until this ADR is accepted. Code citations are to `main` at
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
   `UploadPart`, parts of 16 MiB). No temporary file; the host's free disk
   does not limit the backup size.
4. **A separate destination.** New env set `BACKUP_STORAGE_ENDPOINT`,
   `_REGION`, `_BUCKET`, `_ACCESS_KEY`, `_SECRET_KEY`, `_FORCE_PATH_STYLE`,
   read by a second instance of the existing storage config parser. Unset
   means the queue is not registered and `/health` says
   `backup: unconfigured` — fail closed, never a silent skip. The bucket must
   not be the asset-image bucket; the worker refuses a backup endpoint equal
   to `OBJECT_STORAGE_ENDPOINT` unless `BACKUP_ALLOW_SAME_ENDPOINT=true`
   (local development only) (Q4).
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
7. **Retention (Q5).** Grandfather-father-son: 7 daily, 4 weekly (Sunday),
   12 monthly (first of the month). The job deletes expired objects after a
   successful upload only, never before. An S3 lifecycle rule is the
   deployer's second fence, named in the runbook.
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
12. **Scope of the copy (Q1, Q10).** v1 copies the BMS Postgres database.
    Asset images and report PDFs in MinIO are copied to the backup bucket by
    the same job (`CopyObject` when the endpoints match, stream otherwise),
    under `<prefix>/objects/`, changed objects only *(drafter)*. Keycloak is
    Q10.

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

## Dependencies

- **No new npm package.** `@aws-sdk/client-s3` is already in `apps/api`;
  `node:crypto` gives AES-256-GCM and HKDF.
- **One new OS package** in the runtime image: `postgresql-client-16` from
  the PGDG apt repository (Q2 A). The plan pins the repository key by
  fingerprint.

## Consequences

- The product gets a daily, encrypted, off-host copy and a restore path that
  CI proves on every run of the integration job.
- The recovery point is up to 24 h until a PITR row lands (Q3 C).
- The ADR 0062 rotation command gains a fourth carrier (the manifests); a
  rotation now needs the backup bucket reachable.
- A backup holds every organization's data in one object. Access to the
  bucket is access to all tenants (encrypted); the IAM policy, not RLS, is
  the boundary.
- The demo host's 1.1 GB free disk is not touched by the backup (streamed),
  but the quarterly manual restore needs a scratch host.
- Follow-ups (rows filed at closure): Keycloak on Postgres (Q10 A), PITR
  (Q3 C), the `chore(agents):` catch-up, and removal of the `E8.2` `GATES`
  entry when this ADR is accepted.
