# AGENTS.md — TRINETRA Enterprise EMS (Part 2 / Phase 5 Location and Access + Onboarding & PHE Ingest)

> **Status:** ACTIVE — **SOW-driven backlog delivery** (`docs/BACKLOG.md`,
> Wave 0/1), running on the loop in `docs/build-operating-model.md`. Phase 5
> Sprint J/K/L/M/N Location and Access hardening remains open alongside it.
> Merged and in scope: the hierarchical master-data admin, the scoped AI
> onboarding wizard, and the PHE MQTT real-ingestion pilot (ADR 0007–0012);
> the Vitest gate (ADR 0014), asset templates and instantiation
> (ADR 0015), the ingest adapter framework **and its host, now the sole ingest
> entry point** (ADR 0016, §6 complete through commit 4; **Amendment 7**
> makes `bms.rtus.rtu_code` — §3's `deviceKey`, the wire routing key — unique
> **fleet-wide** where it is set, migration `0071`, `F4.60`; deliberately not
> ADR 0043 decision 6/7's `(organization_id, code)` shape, because
> `BINDING_QUERY` reads every organization's RTUs and a per-tenant key would
> leave two tenants on one broker merging each other's telemetry), the
> operations write matrix (ADR 0017), the asset source-axis separation
> (ADR 0018), the template content model (ADR 0019), the audit read API
> (ADR 0021), onboarding credential capture off the chat transcript
> (ADR 0022), the telemetry continuous aggregates (**ADR 0023**), their
> compression and retention policies (**ADR 0024**), the conversion of every
> remaining rollup read onto them (**ADR 0025**), one shared CSV escaping
> rule for both exports (**ADR 0026** and its Amendments 1 and 2), the staleness
> gate in front of every
> derived status and rendered value in the web client (**ADR 0027**) and the
> provenance rule that decides which of those values is a reading at all
> (**ADR 0028**), and the OpenAPI document generated from the Zod schemas that
> validate each request (**ADR 0029**, with amendments for the refinements the
> conversion drops, for the docs being absent rather than guarded, and for
> `.strict()` on mutating bodies — whose Errata 1 records that the emitted
> document never changes, because a plain `z.object` already says
> `additionalProperties: false`), and the
> **response** contracts that are now schemas rather than types, validated at
> the web client's boundary (**ADR 0030**, with amendments for the conversion
> spike, for what building it changed, and for the real drift its validator
> found on its first run), and the separation of a rule's **concern** from its
> plant **domain**, with both vocabularies moved out of code into
> `bms.rule_categories` / `bms.asset_domains` (**ADR 0031** and its Amendment 1,
> `F4.45`; **seven** codes since `E5.2` seeded `mechanical` and `E5.3` seeded
> `facility` at `sort_order 70` through the same `asset-domains-seed.ts` rather
> than a migration, **ADR 0053** and **ADR 0054**), and the alarm **severity** ladder following them into
> `bms.alarm_severities` — carrying its own `rank` and `tone`, so a level the
> client asks for is an `INSERT` rather than a migration (**ADR 0032**,
> `F4.46`), and the alarm **enrichment** schema — root cause, corrective
> actions and a fourth open vocabulary, `bms.alarm_skills`, behind
> `GET`/`PUT /api/v1/alarms/:id/(details|enrichment)` (**ADR 0034**, `E2.1`),
> and a **fifth and sixth** reached through the same ADR 0032 test —
> `bms.asset_roles`, the part a member plays in its group (**ADR 0049**
> decision 5, `F3.37`; **28 codes** since migration `0060`, and editable at
> runtime through `POST`/`PATCH /api/v1/admin/vocabularies/asset-roles` gated to
> the global `admin` — **ADR 0051** decision 5, `F3.40`), and
> `bms.dashboard_sections`, the screen a template
> belongs to (**ADR 0049 Amendment 2** decision 5, `F3.36`); both are **global**
> rather than tenant-scoped, because a role or section code must mean the same
> thing in every organization for the stock catalog to resolve at all —
> and, since **ADR 0051** (`F3.38`, `F3.39`, `F3.42`), so is the **oldest**
> catalog of the three: migration `0057` dropped `bms.point_keys.organization_id`
> and made `code` globally unique, `0057`/`0058` hold both
> `asset_points.point_key` and `template_points.point_key` to it by foreign key,
> onboarding may extend it but never edit it (Amendment 1), `0059` revokes
> `UPDATE`/`DELETE` from `bms_tenant` so the grants say so too (Amendment 4),
> and since `F2.11` (Amendment 6, 2026-09-02) and `F2.12` (Amendment 7,
> 2026-09-03) it holds the **145 electrical class keys** of
> `docs/electrical-derived-taglist-v1.md`, six of them derived codes with
> `bms-calc-v1` formulas — 193 rows on a cold start, seeded from
> `ELECTRICAL_CLASS_POINT_KEYS` with no migration — and
> since `F2.13` (**ADR 0052**, 2026-09-02) an organization receives a class
> template by **importing it from a stock catalog** in `apps/api`, stamped
> `stock_code`/`stock_version` on `bms.asset_templates` by `0061`;
> all six electrical classes ship at v1 (`F2.12`), with alarms that carry a
> meaning and no number (**ADR 0019 Amendment 2**), and since `E5.1`
> (**ADR 0040**, 2026-09-03) the six water-treatment plant classes — STP, ETP,
> cooling tower, WTP, RO, softener — ship the same way, provisional from a
> derived tag list, with every alarm carrying a `philosophy` and the 98-code
> `WATER_CLASS_POINT_KEYS` filed under the `water` domain, and since `E5.2`
> (**ADR 0053**, 2026-09-03) six machine classes — pump set, VFD, air
> compressor, chiller, AHU, boiler — under two domains, `hvac` and the seeded
> `mechanical`, with the 107-code `MECHANICAL_CLASS_POINT_KEYS` /
> `HVAC_CLASS_POINT_KEYS` pair, and since `E5.3` (**ADR 0054**, 2026-09-04)
> nine building classes — lighting zone, fire alarm panel, access door,
> occupancy zone, parking level, indoor-air-quality node, BAS gateway, lift,
> escalator — under three domains, the newly seeded `facility`, `environment`
> (its first stock entry) and `mechanical`, with the 206-code
> `FACILITY_CLASS_POINT_KEYS` (91) / `ENVIRONMENT_CLASS_POINT_KEYS` (13) /
> `VERTICAL_TRANSPORT_CLASS_POINT_KEYS` (102) trio in a **second** vocabulary
> file, `packages/shared/src/facility-point-keys.ts`, because `constants.ts`
> stood at 927 lines against §4.5's 1000-line cap — and `bms.point_keys` at 604 —
> and the calculation formula DSL — a hand-rolled `bms-calc-v1`
> scalar-arithmetic grammar validating `template_points.formula`/
> `.formulaDialect` and `kpis[].expression`/`.dialect`
> (**ADR 0036**, `F2.3`), and the calc execution engine that evaluates it —
> a streaming host on `TelemetryBroadcastHub` and a self-scheduling
> `for (;;)` loop (never `setInterval`), writing derived values through a
> `computed` `asset_points` row created on demand, no audit-log entry per
> decision 10 (**ADR 0037**, `F2.4`) — whose frozen grammar was **reopened for
> cross-asset work on 2026-09-04**, ADR 0036 decision 7 repealed rather than
> narrowed, so a `bms-calc-v2` formula may aggregate over a site, domain or
> asset group *and* name another asset directly, may read a derived point, and
> pays for it with a topological ordering pass and cycle detection at both save
> and evaluation time (**ADR 0055**, `F2.9`, **shipped 2026-09-05** in two PRs;
> `F2.8` **shipped on it on 2026-09-06**: the stock incomer carries `site_kw`,
> `it_kw` and `pue` as `v2` points, the API reads Σ/Σ over the incomers in
> scope or `null`, and the fitted PUE curve is gone from all three copies), the
> **point metadata and the mapping sheet** (**ADR 0056**, `F2.7`, **shipped
> 2026-09-07** in two PRs: five nullable scale, offset, engineering-range and
> quality-policy columns on template points and asset points, the asset
> overriding the template per column and the ingest host applying them in a
> fixed order with an `outOfRange` counter; an Excel mapping sheet per
> location with preview-then-commit that writes the valid rows and skips the
> rest; an all-or-nothing bulk editor of up to 500 points; and the instantiate
> dialog collecting pattern variables, which closed `F4.56`), the **alarm
> lifecycle** (**ADR 0057**, `F3.10`, **shipped 2026-09-07** in two PRs: an
> alarm is active while `cleared_at IS NULL` and acknowledgement is an
> annotation; one sweep on the shared loop auto-clears after a per-rule hold
> and escalates through per-organization, per-severity profiles in four
> tenant tables; the cleared and escalation messages ride the notification
> dedupe key; **Amendment 2**, `F3.48`, **2026-09-08** — a step the hourly
> ceiling refuses now writes no delivery row, so its key survives and the next
> tick retries it, and a rate-limited row no longer blocks an event key),
> the **alarm philosophy surfaces** (**ADR 0059**, `E2.2`,
> **shipped 2026-09-08** in two PRs on one ADR plus a post-merge fix: the
> class philosophy a template alarm carries now reaches the operator on the
> alarm details panel, resolved through `E2.4`'s provenance, and a browsable
> knowledge base at `/alarm-kb` lists it per published asset class — open to
> `viewer`, which is the point, since the same content sits behind a
> master-data gate on the authoring screen), the **root-cause suggestions**
> (**ADR 0136**, `E2.3`, **shipped 2026-11-17** in #1383 and #1385: at most
> three advisory causes per alarm, ranked by fixed rules over rows the
> database already holds, with anomaly scores as a zero-weight context line;
> an operator may fill the enrichment's root cause from one, saved only on
> Submit; no LLM), the **plain-English ML findings** (**ADR 0135
> Amendment 8**, `E1.9`, built 2026-11-17 in #1387, #1390, #1392, #1395,
> #1399 and #1400: a *Findings — advisory* card per organization above the
> `/forecasts` and `/anomalies` tables, which gain an Organization +
> Location filter; fixed fact sentences built on the server, and above them,
> when one passes a guard, one LLM-written paragraph labelled
> *AI summary · advisory* (since `E1.9g`, **Amendment 10**, #1419 and #1421:
> a tinted box with a headline and up to four points split on screen from
> the one stored paragraph, prompt version 2, code-only asset chips, and the
> facts under it as *Computed facts*, two lines then "Show N more"); the
> same card on the control-room organization page (directly above *Asset
> health* since `E1.9g`) and site page and as the sixteenth widget kind,
> `ml_findings` (migration
> `0163`); the paragraph cache is `bms.ml_finding_paragraphs` (migration
> `0162`); a forecast line may say a point is expected to cross its
> alarm-rule limit, and nothing is raised; §6 records who sees the
> paragraph), the **SOW §4.3 five-input health score** (**ADR 0050
> Amendment 5**, `E1.8`, built 2026-11-17 in #1405, #1407 and #1410: every
> asset's health card lists the five inputs with an honest status, and
> beside the unchanged rule score an *advisory* figure lowered by at most
> 0.05 for hours both anomaly detectors mark; a count line under the donut;
> a *Bad actors — advisory* card on the control-room organization and site
> pages; read time only, no migration), the **degradation trends** (**ADR
> 0138**, `E1.5`, built 2026-11-18 in #1429 and #1431: a *Degradation —
> advisory* section on the asset history page, one *Estimated* line on the
> health card, a *Trending toward a limit — advisory* card on the
> control-room organization and site pages and a display-only note beside a
> maintenance schedule, each an "about N–M days" range to a limit
> that already exists, from the last 28 days; read time only, no migration,
> never a learned remaining useful life, which is parked `E1.5d`) — and
> the **template authoring UI** that
> finally gives all of the above a screen — six tabs over one template
> version, both authored-formula surfaces on a lazily loaded CodeMirror 6
> editor with a pure in-browser preview, and a published version that renders
> read-only (**ADR 0038** and its Amendments 1–4, `F2.5`), and the
> **template version lifecycle** that finally lets a published edit reach the
> assets built from the old version — an explicit, previewed and audited
> re-pin of `assets.template_id` that refuses rather than reconciles a
> `measured` removal, re-key or domain change, plus per-asset calc overrides
> resolved as `coalesce(asset_points.<col>, template_points.<col>)` per column
> (**ADR 0039**, amending ADR 0015's identity invariant and ADR 0037
> decision 4, `F2.6`), and the **MQTT fleet** — ADR 0007 decision 4's one-RTU
> limit superseded by five RTUs *measured* publishing readable values, with
> `bms.rtus.ingest_enabled` asserted once by the seed and owned by the operator
> thereafter (**ADR 0007 Amendment 1**, `F1.7`), and the **notification
> service** — one `NotificationTransport` seam with log, email and webhook
> implementations, dispatched inline and fire-and-forget with no queue and no
> Redis, a delivery row written for every attempt *including the ones that send
> nothing* — except the escalation step an hourly ceiling refuses, which since
> `F3.48` writes none so that a later tick can retry it — a refusal recorded **once per channel, organization and dedupe key**
> rather than once per press since `F3.46` (ADR 0041 Amendment 2, migration
> `0065`'s partial index), an egress guard in front of every webhook, and the
> channel admin screens shipping inside the row rather than after it (**ADR 0041**, `F3.8`;
> **`F3.7` shipped on it on 2026-09-06** — both raise paths dispatch a `notify`
> rule, the streaming engine only on a transition, the sweep cross-organization
> as the sweep itself is, and a per-rule channel picker on the rules card,
> ADR 0041 Amendment 1),
> which brings `nodemailer` and a Mailpit `mail` Compose profile in under §9.4
> — and, ruled mid-build once that row found the repository could not render a
> component in a test at all, **component testing for `apps/web`**: jsdom and
> Testing Library, opt-in per file, with the coverage denominator deliberately
> unchanged (**ADR 0042** and its Amendment 1, which pins the Node floor), and
> **multi-tenant row-level security** — `bms.organizations` as the tenant
> boundary, `organization_id` and a `tenant_isolation` policy under `FORCE` on
> every decision-5 table, reads and writes routed through `withTenant`
> (`SET LOCAL app.current_organization` inside a transaction) or a
> named-reason `fleetDb`, and org-scoped notification channels and rule
> identity gated by `canManageNotificationChannel` (**ADR 0043** and its
> Amendments 1–6, `E7.1a`–`E7.1d` and `E7.1g`), with the `bms.audit_log` reader
> organization-scoped for `organization_admin`, which sees `actorEmail` but
> never the acting operator's `oidcSubject` — and a rule execution trace no
> longer naming its evaluator to anyone below `admin` (**ADR 0046** and its
> three amendments, `E7.1e`, `E7.1h` and `E8.6`) — real rather than theatre
> only because of
> two prerequisites landed beside it: an unprovisioned `admin` JWT claim now
> refuses outright instead of resolving unrestricted (**ADR 0044**), and the
> schema owner is no longer a superuser, so `FORCE ROW LEVEL SECURITY` actually
> binds it (**ADR 0045** and its three amendments, `F4.16`/`E7.1a`), and the
> **configurable dashboard vocabulary** — `radial_gauge`, `tank_level`,
> `value_tile`, one generic `chart` and, since **ADR 0048** (`F3.35`), `table`,
> declared as a `z.enum` and a `CHECK`
> rather than a lookup table, over four tenant-scoped tables
> (`bms.dashboards`, `bms.dashboard_widgets`, `bms.dashboard_widget_points`,
> `bms.dashboard_widget_sources`),
> which also opens ADR 0019's `dashboards` section past ordered point keys
> (**ADR 0047**, `F3.1a`). **A widget now binds one of two kinds** — a live
> `bms.asset_points` row, or a **named catalog entry** resolving to one number or
> to rows and declared columns — never both and never neither, because half of
> the client mock's numbers are not telemetry at all (an alarm count, a work-order
> count, a health roll-up). The catalog is a **second closed vocabulary**, closed
> by the same §4.8 test for a sharper reason: a widget type's behaviour is a React
> component and a catalog entry's is a **SQL query**, and no column holds either.
> **All five children are built and the `F3.1` umbrella
> closed** (2026-08-30) — the schema (`F3.1a`), the read/write API (`F3.1b`), the
> four renderers (`F3.1c`), the template *Dashboards* tab (`F3.1e`) and the
> builder surface together with the read-only viewer route beside it (`F3.1d`,
> **ADR 0047** Amendment 4). A dashboard row now has a reader: `/dashboards`
> lists what a viewer may open and `/dashboards/:slug` lays the widgets on the
> grid and binds each to its points over the same telemetry socket the
> control-room pages already use. **No drag or grid library was gated** — the
> canvas runs on Pointer Events, so ADR 0047's one open §9.4 question closed as
> *not needed*.
> **The asset health score is in** (**ADR 0050** with Amendments 1, 2 and 3,
> `E1.3`, 2026-08-30) — a tag's share of samples inside every published threshold
> rule, materialized by a scheduled job into four counter relations, one per ADR
> 0023 level, and read as an asset score, a plant donut and an enterprise donut.
> `bms-calc-v1` is untouched: aggregation resolves outside the formula. Two
> things a reader should know before trusting a number it shows. **An unruled
> tag is excluded, never scored 1.0**, so a low `scoredTags` count is the honest
> answer and not a fault. **That sentence used to end "and on the shipped seed
> data *every* tag is unruled", and it no longer does** (2026-08-31):
> `packages/db/src/ruled-point-catalog-seed.ts` writes a `bms.asset_points` row
> for each of the 239 points a published threshold rule names, and the simulator
> writes to them again — it had written nothing since migration `0047` until
> `F4.73` gave it a tenant context. Measured on merge: 239 counter pairs where
> there had been one. **`F4.69` is closed** — it shipped in PR #237 and was
> recorded closed in #243, alongside `F4.74`. This paragraph still called it open
> until the `F4.72` sweep re-read it; that is a live-claim correction rather than
> a promotion.
> **Amendment 2 (2026-08-31) rules the read, and `F4.72` built it the same day**
> (PR #246): both responses now carry `coveredBuckets` and `expectedBuckets`, on
> the shared `windowFields` block, because `computedAt` is the *newest* instant
> read and so cannot disclose a hole in the middle of a window. Two integers and
> never a ratio, and coverage counts buckets **across the scope, never per tag** —
> one sweep pass writes every ruled tag in a bucket, so a per-tag count reports an
> idle sensor as a roll-up outage. The other half of Amendment 2 is settled the
> other way: **the read is not clamped to the sweep's trailing window**, because
> the counter tables carry no retention and a clamp collapses at `1h` and `1d`.
> **Amendment 3 is the one to read before touching either window.** `F4.72`'s own
> review found that `complete` was structurally unreachable: `alignedWindow` ends
> the sweep at the newest COMPLETE bucket (decision 5), while the read ended at
> `now` and `bucket < to` then admitted the in-flight bucket the writer is
> forbidden to write. `coveredBuckets` could never equal `expectedBuckets` at any
> rung, so the partial-window banner would have been permanently on for every
> healthy deployment. **The read now floors its `to` with `floorToBucket`, which
> lives in `point-aggregate-window.ts` and is the writer's rule too** — do not
> add a second copy, because two copies of a boundary rule is exactly how a
> writer and a reader come to disagree about which bucket is the newest. `levelFor`
> is still chosen from the *unaligned* window, so the retention guard is unchanged
> and this is not a second ladder. One consequence worth knowing: **`windowTo` is
> no longer `now`**, so a consumer comparing it against its own clock sees a lag
> of up to one bucket. And **`health` is the fourth of ADR 0019's five content
> tiers to reopen**; only `optimisation` is still closed.
> **Amendment 5 (`E1.8`, 2026-11-17) adds facts beside the score and changes
> no number in it.** The donut, the bands, the summary score and the
> `assets.health.score` metric stay rule-only, and
> `tests/e1.8-health-inputs-containment.test.ts` holds that nothing under
> `asset-health.controller.ts`, `asset-health.service.ts`, `health-score.ts`,
> the roll-up files or `contracts/health.ts` reaches the new code. The five
> SOW §4.3 inputs show as scored (operational conditions), advisory
> (historical performance), fact only (open corrective work orders),
> *No source yet* (environment, parked `E1.8d`) and *No rated duty set*
> (utilisation, parked `E1.8e`). The advisory figure is the score **as the
> card shows it** minus `min(HEALTH_ANOMALY_CAP, strong hours ÷ scored hours)`
> over 7 days, printed at the same precision as the score; a strong hour is
> one both detectors mark, baseline-only hours count 0 and the cap is 0.05
> until the owner's detector read. No rule score, no advisory figure. The
> plant and enterprise level show a **count** of assets losing points, never
> an average.
> **Section dashboard templates are in** (**ADR 0049** with Amendments 1 and 2,
> `F3.37` 2026-08-30 and `F3.36` 2026-09-01) — a **second** template table,
> `bms.dashboard_templates`, tenant-scoped from migration `0056`, running ADR
> 0039's lifecycle: draft → published → archived, `createDraftFrom`, publish-time
> validation. A template flag on `bms.dashboards` would have reused the builder
> and the duplicate dialog and was declined **for versioning**; putting it inside
> `asset_templates` was declined on a fact rather than a preference — a template
> widget references point *keys*, and a point key resolves against ONE asset's
> points, so a canvas spanning many assets of different types has no single asset
> whose keys resolve. **A widget therefore binds an asset-group ROLE plus a point
> key**, never an asset id: `bms.asset_group_members.role` into the global
> `bms.asset_roles` (`F3.37`, migration `0051`; `F3.40`, migration `0060`), on
> the membership and not on the asset, because the same pump is the raw-water
> pump in one group and a monitored load in another. **That vocabulary is no
> longer release-bound**: `0051`'s 26 codes named a substation train and named
> none of the shapes the estate holds, so `0060` added `meter` and `pump` and
> `F3.40` added the write path that stops the next shape needing a migration at
> all. Retirement is `PATCH { active: false }` and never a `DELETE` — the
> junction's foreign key carries no `ON DELETE` by design. **Seven** defaults ship as a **stock catalog in the repository**,
> imported per organization and never seeded — improving a default must reach
> plants provisioned earlier, and a `NULL`-organization row is the containment
> hole ADR 0043 Amendment 5 closed. **The catalog is keyed by section × plant
> shape, not section alone** (ADR 0051 decision 6, `F3.41` 2026-09-02): two
> entries share the `electrical` section, because a 100 kVA substation and a
> village pumping station are different trains and not different clients. A new
> shape is a catalog entry, never a per-tenant fork. **Instantiation never succeeds silently**
> (Amendment 2): it returns a per-widget report — `bound`, `truncated`, `partial`
> or `unresolved`, with `matchedMembers` and `boundPoints` — and an unresolved
> role is a widget with zero bindings, never a failed import, so a plant with
> five of six sections still gets five. **Two migrations, two different rulings,
> and the pair is the thing to read**: `bms.dashboard_templates` is tenant-scoped,
> while `bms.asset_roles` and `bms.dashboard_sections` are **global** — a stock
> catalog only works if a role code and a section code mean the same thing in
> every organization (Amendment 1 decision 2b, Amendment 2 decision 5).
> `bms.dashboard_sections` is deliberately **not** `bms.asset_domains`: extending
> that vocabulary was the recommendation and the owner declined it, so no
> plant-domain picker moved, at the accepted cost that the two overlap and will
> drift.
> The **ingest timestamp rule** finally settles what `F4.37` deferred and
> `F1.7` measured at a 3 h 37 m fleet spread (**ADR 0061**, `F4.57`, PR #413):
> `telemetry.point_values.time` is the ingest **receive** time for every row,
> and a nullable `device_time` records what the device claimed, **unclamped**,
> so the skew stays measurable instead of corrected away. Not a clamp — that
> answer was declined, because it leaves a lagging device omitted by every
> recency query. Three things follow that a reader should not have to infer.
> `time` is the primary key, the `ON CONFLICT` target *and* the in-batch dedupe
> key, so the dedupe key had to move with it, and an in-batch collapse now names
> the point it discarded rather than counting it anonymously. **ADR 0016
> Amendment 5** extends the rule into the `F1.10` disk buffer — a segment line
> carries a required `rx`, so a replayed sample keeps its original arrival and
> Amendment 4's idempotent-replay guarantee stays true rather than being
> amended away. And rows written before migration `0069` keep the device clock
> in `time` with `device_time IS NULL`; nothing marks that boundary but the
> migration's own timestamp, which is a deliberate ruling over 10 million rows,
> not an oversight. And the **job queue** — `bullmq` on the existing Redis,
> one typed registry in `apps/api/src/queue/` where every queue declares a Zod
> payload schema and a tenancy, a `worker` process that is a **second
> entrypoint of `apps/api`** and starts no loop the API starts, one
> `heartbeat` queue reported on both `GET /health` surfaces, Redis AOF-persisted
> and bound to loopback, a Redis service in CI (**ADR 0063** + Amendments 1–2,
> `F4.24`, 2026-09-11) — which promoted the queue and no consumer of it. **Its
> first consumer is now promoted too**: scheduled rule evaluation as a second
> queue, `rules-sweep`, one repeatable job on the worker evaluating every
> enabled published rule, with `NOTIFY bms_alarms` carrying the `created`
> broadcast so a raise from either process reaches every process's sockets
> (**ADR 0064** + Amendment 1, `F3.11`, 2026-09-11). `F3.12` still does not
> start before Redis is authenticated (ADR 0063 Amendment 2), and the ADR 0041
> dispatch follow-up is still not a row — §6 carries both.
> And **object storage** — the S3 API through `@aws-sdk/client-s3` behind one
> `apps/api/src/storage/` seam, MinIO in compose on loopback ports (pinned on
> `pgsty/minio:RELEASE.2026-08-04T00-00-00Z` since MinIO's own `quay.io`
> repositories started answering 401 — **ADR 0066 Amendment 5**,
> 2026-09-24 — Docker Hub still does not host `minio/minio`), the tenant table
> `bms.asset_images` under FORCE RLS with a policy that checks the parent
> asset, two API-proxied read routes under `canReadAsset`, `storage` on the
> API's `GET /health` and absent on the worker's, and a storage integration
> spec that **refuses to skip in CI** (**ADR 0066** + Amendment 1, `F3.3`,
> 2026-09-15 — the last Wave 0 enabler). It promoted the store and the read
> half; **`F3.4` shipped the write half on 2026-09-16** (ADR 0066 Amendment
> 3): the upload route (the content type sniffed from the bytes and required
> to agree with the declared one, `sha256`/`byte_size` from the buffer, the
> object put first and the row inserted under the asset's own tenant GUC,
> `MAX_ASSET_IMAGES_PER_ASSET = 20` → 409), the delete route (row, commit,
> then the object — an orphan is tolerated and warned, decision 11), audit
> rows for both, an admin Images side panel on `/admin/assets` and a
> read-only gallery on the location dashboard's asset table (since `F3.72`,
> the site's *Assets & RTUs* tab). Presigned URLs,
> multipart, thumbnails, the orphan sweep and KES/TLS in compose stay
> deferred by name (§4 rule 13).
> And **per-asset default dashboards** — the gate ADR 0019 and ADR 0047
> decision 6 both reserved for `F3.2`: `bms.dashboards` gains an `asset_id`
> scope (cascade) and an `asset_template_id` version stamp (no cascade), a
> three-way count-form scope check, two stamp checks and a five-leg tenant
> policy (migration `0073`); a template's `content.dashboards` views
> materialise into dashboard, widget and point rows for each asset, inside
> the asset-instantiation transaction after the rule seed and through a
> chunked, resumable backfill route on the published version; all 27 stock
> classes carry an `overview` view; the dashboards list shows `Asset · <code>`
> and the template page carries the action with its report (**ADR 0067**,
> `F3.2`, 2026-09-17, PR #463 — seven owner rulings, four reviews applied
> before merge). Not a §6 promotion: `F3.2` was a deferred backlog row, and
> ADR 0047 decision 6's boundary stood for `F3.28`, `F3.32`, `F4.41` and the
> dark canvas. *(That sentence read "stands" until 2026-09-24: `F3.28` is
> delivered under ADR 0074 and the dark-canvas gate is resolved — see the ADR
> 0074 paragraph below — while `F4.41` still stands. It also named `F3.32`
> until 2026-10-10: that umbrella closed when its eight children were done
> (ADR 0079, 0081, 0082, 0084, 0086), and its five open items moved to
> `F3.80`–`F3.84`, each behind its own ADR.)*
> And **an operator-facing Assets browser** — a read-only `/asset-browser`
> route under *Operations*, open to every authenticated user within
> `readableAssetIds`: a table of Code · Name · Site · Domain · RTU · Source ·
> Active with client-side filters, and a side panel that shows the asset's
> health and its `F3.2` default dashboards as viewer links. `GET /assets`
> gains six static columns (the `rtus` join carries an organization
> predicate; `telemetrySource` is reported, never derived) and
> `GET /dashboards` gains `assetId`, narrowing within the caller's read scope.
> The route is not `/assets` because Vite emits the bundle there and nginx
> answered 301 → 403 — a defect only the browser layer could see (**ADR 0068**,
> `F3.31`, 2026-09-17, PR #466 — eight rulings, four reviews applied before
> merge). Not a §6 promotion; the sidebar position moves with the §5
> navigation-IA decision.
> And **one character class for the two catalog code columns** — `bms.point_keys.code`
> and `bms.assets.code` match `^[A-Za-z0-9_-]+` anchored at both ends, written
> once as `CATALOG_CODE_PATTERN` in `@bms/shared`, applied at the five Zod write
> sites and enforced by `assets_code_charset_check` /
> `point_keys_code_charset_check` (migration `0070`), so a `bms-calc-v2`
> qualified reference `{CODE.key}` cannot be split at a dot the catalog itself
> put there (**ADR 0065**, `F2.23`, 2026-09-12). It promotes nothing out of §6
> and does not touch the grammar.
> And **the asset-group dashboard scope is authorable** by `admin` and
> `organization_admin` — a third scope kind in `DashboardScopeFields`, fed by
> `GET /admin/asset-groups`, absent from the DOM for every other role
> (**ADR 0047** Amendment 5, `F3.34`, 2026-09-17, PRs #475/#476). **No
> permission moved**: `isMasterDataRole`, `AdminRoute`, `requireMasterDataUser`
> and `canManageDashboard` are unedited; the amendment found the API already
> admits `asset_group_admin` on the group and asset arms and defers that
> role's UI path to `F3.63`. Not a §6 promotion.
> **That UI path is open** (**ADR 0047** Amendment 6, `F3.63`, 2026-09-18,
> PRs #479/#480/#481): `asset_group_admin` reaches the dashboard builder
> through `DashboardAuthorRoute` (on `canAuthorDashboards`, not `AdminRoute`),
> authors the group scope from its own `/auth/me` groups, and binds points
> through `GET /assets/:assetId/points` — a `canReadAsset`-gated read on the
> non-admin `assets` module that returns a five-field picker DTO. The editor
> gains a read-only `asset` arm for ADR 0067 dashboards. **The master-data
> boundary is still closed**: `isMasterDataRole`, `requireMasterDataUser`,
> `canManageAsset`, `canManageDashboard`, `AdminRoute`'s membership and every
> `/admin/*` read gate are unedited. Not a §6 promotion.
> And **the chart legend names the asset**: `dashboardWidgetPointDtoSchema`
> carries `assetCode` (`varchar(64)`, required), read off the `bms.assets` join
> `resolveBoundPoints` already made for its organization predicate — no second
> fetch — and a chart series is always `<assetCode> · <pointKey>` through one
> named `seriesNameFor`, so ECharts, which keys the legend by name, shows five
> breakers' `kw` as five entries (**ADR 0069**, `F3.43`, 2026-09-18, PR #486 —
> four rulings, three reviews and a post-merge sweep applied). The
> section-template instantiate read-back, a second producer of point rows the
> ADR's own sweep missed, now goes through `resolveBoundPoints` too. Not a §6
> promotion; the inspector labels and the picker row are unchanged.
> And **the calc engine reads named parameters** (**ADR 0070**, `E4.1a` ⭐,
> 2026-09-19, PRs #492 and #493 — six gate questions, two ruled against the
> recommendation; ten plan rulings; eight reviews and a post-merge sweep
> applied): `bms-calc-v3`, a strict superset of `v2`, adds the `$key`
> parameter reference, resolved by the scheduled sweep from a new tenant table
> `bms.calc_parameters` (migration `0074`; nearest scope wins — asset, then
> location, then organization; since `F2.10` the asset's own node, then each
> ancestor to the root, ADR 0098 decision 10 — effective-dated, **no default value anywhere**:
> an unset key is a counted `parameter_unset` that writes nothing) against a
> global vocabulary `bms.calc_parameter_keys` seeded with twelve stock keys
> and **no values**, because B14 is still unanswered. `/admin/calc-parameters`
> is the write path, authorised by the row's scope. **And time windows**
> (`E4.1b`, 2026-09-19, PRs #497 and #498 — fourteen plan rulings, two
> against the recommendation; seven reviews and a post-merge sweep applied;
> ADR 0070 Amendment 1): `sum`/`avg`/`min`/`max`/`delta` over one point
> reference and a rolling (`24h`, up to `366d`) or calendar (`today`,
> `this_week`, `this_month`, `this_year`) window, plus `hours(window)`,
> read from the continuous aggregates by a pure segment planner (the
> coarsest aligned level behind its watermark, finer levels for the head and
> the tail) — `sum` is the time integral (`avg × hours`), `delta` is two
> index probes on raw rows; a calendar window is evaluated in the owning
> asset's location's zone, `bms.locations.timezone` (migration `0075`,
> nullable, **no default**, validated against `pg_timezone_names`, seeded
> `Africa/Johannesburg` for the Eskom demo and `Asia/Kolkata` for the PHE
> pilot), and refuses `timezone_unset` where none is set; an empty window
> refuses `window_empty`; **a stalled refresh policy fails closed** under two
> budgets per read (20,000 buckets; 180 minutes of raw rows beyond the `1m`
> watermark) as `windows_unresolved`. **And a sparse window `sum` refuses**
> (`E4.4`, 2026-09-23, PRs #525 and #526 — ADR 0070 Amendments 3 and 4; four
> gate and four plan questions, one ruled against the recommendation; three
> reviews): a `sum` over a window whose covered time is below 90% of the elapsed
> window refuses `window_sparse` rather than extrapolating the observed mean
> across the gap. `avg`, `min`, `max` and `delta` are not coverage-guarded
> (`delta` has its own refusal, `window_decreasing`, below). Coverage is
> counted inside the level statement the read already runs: a `1d` bucket counts
> its day, finer levels count clock hours, and a clock hour that two segments
> share is covered when any part of it holds a sample. `window_empty` keeps
> precedence. **And a window `delta` over a counter that fell refuses**
> (`F4.353`, 2026-11-12, PRs #1279 and #1281 — ADR 0070 Amendment 8, an owner
> ruling): a `delta` whose last sample is below its first refuses
> `window_decreasing` and writes nothing, never a negative number (one bad `0`
> from a PHE `kwh_total` register had written `kwh_today` = −74,067). Equal
> first and last is `0`; one sample is still `window_empty`; it is still two
> index probes. Accepted costs: a real reset refuses, then under-reports until
> the period rolls over; a bad *first* sample is not seen — the ingest
> `eng_min` / `eng_max` band is the cover; a custom `delta` over a point that
> may fall refuses on any fall. **And the content that waited on both** the
> parameter store and the time windows (`E4.1c`, 2026-09-20, PRs #502, #503
> and #504 — twelve plan rulings, three against the recommendation; fourteen reviews and a post-merge sweep applied;
> ADR 0070 Amendment 2): the Rand tariff is gone — `DashboardService` and
> `ReportsService` price energy per asset at the nearest-scope
> `energy_tariff_per_kwh`, the Energy Centre and the report DTOs carry
> `indicativeCost` / `tariffPerKwh` / `currency` (nullable; a scope with no
> tariff or two currencies answers `null`, never `0`), `bms.organizations.currency`
> (migration `0076`, ISO 4217, `NOT NULL`, `ESKOM` `ZAR` / `PHEWB` `INR`) is
> the label and the web formats with `Intl.NumberFormat`; the demo seed enters
> `2.15` for `ESKOM` only; and **forty-nine `bms-calc-v3` sustainability
> points across nineteen stock entries** — energy cost and CO₂ per hour and
> today, savings against a baseline, water today and its cost, DG availability
> and starts, solar performance ratio and specific yield, pump duty and
> availability, lift and escalator availability and cycles, fire-panel
> isolation hours — each bumping its `stockVersion`, emptying twenty-five
> records from the stock catalog's deferral ledger (106/97 → 81/77). What
> stays deferred is what the two extensions did not touch (a key the vocabulary
> lacks, a comparison, an event count, a model). `E4.2`, `E4.3` and `E1.6` are
> unblocked. Not a §6 promotion: the ESG module was never a §6 item, and
> `btree_gist` — the one extension this needed — is provisioned by `roles.ts`
> per §4.4, not by the migration.
> And **the energy report has a third format and a history** (**ADR 0071**,
> `F3.5a`, 2026-09-21, PR #509 — five gate questions, two ruled against the
> recommendation; three plan questions and twelve rulings; four reviews and
> the fix applied): `pdfmake` renders the same `energyTable` rows the CSV and
> XLSX read, with the four Standard-14 Helvetica names behind a fail-closed
> access policy and no font file, so money is `<ISO code> <amount>`, never a
> symbol; `GET /api/v1/reports/energy/export.pdf` beside the two export
> routes; `bms.report_files` (migration `0077`, FORCE RLS in the creating
> migration) is the authority for a saved report — `POST
> /api/v1/reports/energy/files` renders under the caller's asset scope,
> stamps the readers' `location_ids` (`{}` = the whole organization; since
> `F2.10` the caller's direct grants, `grantedLocationIds`, never the
> closure), writes
> the object under `org/<org>/reports/<fileId>` and then the row, and refuses
> with 409 at `REPORT_ONDEMAND_CAP` (default 50) before any storage call; the
> list, the API-proxied download and the delete follow one scope rule
> (`canReadReportFile`). **A §6 promotion**: "Energy reports (PDF)" and
> "persisted report storage" leave that list; roadmap Phase 5 Sprint F is
> complete. **`F3.5b` landed 2026-09-22 (PR #513, ADR 0071 Amendment 2)**:
> `bms.report_schedules` (migration `0078`, FORCE RLS; `formats`, `cadence`,
> `run_at_local`, an IANA `timezone`, `location_ids` (nodes, each expanded
> to its current subtree at render since `F2.10`), a same-organization
> `email` channel, `next_run_at`), the `reports-dispatch` (fleet, repeatable,
> `FOR UPDATE SKIP LOCKED`, enqueue before advance) and `reports-render`
> (tenant, idempotent on `(schedule_id, period_end, format)`) queues on the
> worker, `NotificationMessage.attachments` through `EmailTransport` only, the
> outcome on `report_files.delivery_status`, five `/api/v1/reports/schedules`
> routes, and a Schedules section on the Reports page. The worker now imports
> `StorageModule` and the compose `worker` carries the `OBJECT_STORAGE_*`
> lines. Deferred by name: catch-up of missed periods, a run-now route, the
> orphan sweep (`F4.147`).
> And **the sustainability section is a surface, not a report** (**ADR 0072**,
> `E4.2`, 2026-09-23, PRs #519/#520/#521/#522 — seven gate questions and eight
> plan questions, all ruled as recommended; eight reviews and two post-merge
> sweeps): `sustainability.total` and `sustainability.by_location` are the
> first `METRIC_CATALOG` entries carrying fields on their write schema
> (`{ pointKey, aggregate }`), so `bms.dashboard_widget_sources.params` —
> stored since ADR 0047 and read by nothing — has a reader. Each aggregates
> the latest sample per carrying **active** asset in scope inside a freshness
> bound (3 × a scheduled derived point's interval, a flat 15 minutes for a
> measured one) and answers `coverage { fresh, carrying }`, which the tile
> renders as `n of m assets` and the benchmark table as `n/m`; `currency`
> comes from `MONEY_POINT_KEY_CODES`, an explicit list, because 247 catalog
> codes carry an empty unit and "money" cannot be inferred from one. Migration
> `0079` widened the `dashboard_widget_sources.catalog_key` CHECK that `0054`
> had frozen. Fourteen new point keys and twelve `*_this_month` / `*_this_year`
> stock rows on eight classes; `sustainability-overview` at `stockVersion: 2`
> with eighteen widgets; `GET /dashboards?section=` (a LEFT join, so a
> hand-built dashboard survives the unfiltered list, with the organization
> predicate inside the JOIN because the fleet branch is `BYPASSRLS`); and the
> *Sustainability* sidebar entry with its `/sustainability` entry route.
> **ADR 0072 decision 1 amends ADR 0049**: a section template could instantiate
> only into an asset group (`asset_groups.location_id NOT NULL`), so a
> role-free template now instantiates **organization-wide** with both scope
> columns `NULL`, and a template that binds a role still refuses with a 400.
> Recorded at closure (Amendment 1): a calendar-window `sum` is the mean of the
> observed samples times every hour of the period, so a partial outage reports
> a whole period while the asset still counts as fresh — the twenty-four water
> `sum` rows say *estimated over the whole period* (thirty-four since `E4.3`
> added ten `outlet_kl_*` window rows), and `E4.4` built the guard
> (`window_sparse`, above).
> `water_recycle_pct` and `operational_efficiency_pct` ship with no formula
> while B14 is open. Not a §6 promotion: no §6 line named this surface.
> And **the water tiles sum intake only** (**ADR 0073**, `E4.3`, gated
> 2026-09-23 in #530, closed 2026-09-24 in #538; PRs #531/#534/#536 with
> sweeps #533/#535/#537 — seven gate questions, Q1 and Q6 ruled against the
> recommendation; twelve plan questions, all as recommended; three rulings at
> the PR 2 review and sweep, R1–R3 at PR 3's): v3 double-counted water, one
> inlet per stage of a series plant. Migration `0080` adds the seventh
> vocabulary, the global `bms.water_balance_roles` (`intake`, `discharge`,
> `reuse`, `internal`), and `bms.assets.water_balance_role` (FK, no default,
> `NULL` = out of the balance); an optional `balanceRole` on
> `sustainability.total` / `by_location` narrows the carrying set and its
> coverage. `sustainability-overview` v4 has 19 widgets: `balanceRole:
> "intake"` on its four water bindings and a *Water balance by site* table on
> the new `water.balance` dataset at `this_month` (migration `0081` widened the
> `catalog_key` CHECK to eight keys; `0054` and `0079` stay frozen). Its
> columns are Intake, Reuse, Discharge, Consumed or lost = Intake − Discharge
> (reuse is not added) and Coverage. `consumed` is `null` when any intake or
> discharge asset is stale or does not carry the period's key, and `intake − 0`
> only where no asset is `discharge`; coverage is `fresh/carrying` over intake,
> reuse and discharge; a site is a row only when it owns one of those three.
> `outlet_kl_*` sits on five water classes at v5; the softener stays v4 (its
> totalizer resets). The demo plant is five `WTR-*` assets at CSMOC Gauteng on
> `DEMO-WATER-<CLASS>` mirror templates, held byte-equal to the stock modules
> by a drift test, with `water: "WATER"` in `DOMAIN_RTU_SUFFIX` and four exact
> `verifyHierarchySeed` counts scoped to the demo codes (R1); `stepWater`
> emits for `WTR-` codes only (R2), `assignEskomAssetRtus` wires only `WTR-`
> water assets (R3), and a local sim run needs `SIM_ASSET_COUNT=all`.
> Residuals: `F4.151`, `F4.152`, `F4.153`; Water Recycle % is drafted, not
> shipped, while B14 is open. Not a §6 promotion: no §6 line named this surface.
> And **domain dashboard parity with the client reference layout** (**ADR
> 0074**, `F3.28`, gated 2026-09-24 under #541; three serial slices, #542,
> #543, #545 — ten gate questions ruled as recommended, Q1 answered outside
> its options): the §5 *Reference layout language* gate is resolved — **the
> light canvas stays the default**, and a user light/dark switch is a new row
> with its own ADR (`F3.65`); `F3.28` ships no `dark:` class and no colour-token
> layer of its own. Slice 1 (#542): `composeAlarmMessage`'s fallback becomes
> `<rule name> (<value> <unit>)` (value rounded, unit from `condition.unit`,
> omitted when null; the four special cases are unchanged; "Overload (112%)"
> is **not** produced — the engine does not know the rating); `GET
> /api/v1/alarms` gains `state` (`all` | `active`, default `all`) and a bounded
> `assetIds`, both intersected with the caller's readable assets; a new
> active-alarm-count-by-severity read; and an Active Alarms rail on
> `/cr-overview` replacing `ActiveRulesPanel`. Slice 2 (#543): `GET
> /api/v1/dashboard/kpis` gains a nullable `prior` for `totalKw`, `alarmsOpen`
> and `pueEstimate` at `asOf − 24 h` (`sitesOnline` gets none), and a new
> bounded point-values-at-instant read, both reusing `F3.35`'s `formatDelta` /
> `KpiTile` hint slot on `/` and `/cr-overview`; `totalKw` and its prior stay
> unbounded by design, but **Errata 1** keeps `pueEstimate`'s live 900 s bound
> (`PUE_LATEST_MAX_AGE_SECONDS`) and applies it to the prior too, as
> `(at − 900 s, at]` — the owner's OQ2 ruling. Tiles that count a live state
> (*Rule Warnings*, *SLD Status*) get no delta. Slice 3 (#545): `GET
> /api/v1/assets/role-summary` (declared before `:assetId/points`) reads an
> ADR 0049 role per `code`/`label`/`count`/`worstSeverity`/`worstCount`/
> `offlineCount`, ordered by `sort_order`; a membership counts only when the
> caller can read its group, an inactive asset is excluded, and an asset
> holding two roles is counted under each. Offline means no sample of any
> point in `LIVE_TELEMETRY_MAX_AGE_SECONDS` (25 s,
> `apps/api/src/telemetry/telemetry-freshness.ts`), pinned to the web gate's
> `FRESH_MS` by `tests/f3.28-offline-bound-single-source.test.ts` — the two
> gates can still disagree on one asset, since the strip judges any point and
> the web gate judges each reading. The window is a **plan-time SQL literal**,
> not a bound parameter: measured at 520–1900 ms per call bound, 42–100 ms
> literal, because a bound interval stopped TimescaleDB excluding chunks.
> Slice 3 also shipped the state legend (`alarmSeverities` from `GET
> /api/v1/vocabularies` plus *Normal* and *Offline*, no *Standby*), the
> Diagram/List toggle reusing `BreakerTable` (extracted from `/cr-sld`), four
> Key Parameters gauges (the `F3.1c` renderers, radial only — `/cr-overview`
> has no tank asset), and a static footer ribbon. Not a §6 promotion: `F3.28`
> was a deferred backlog row (ADR 0047 decision 6, ADR 0067). New rows:
> `F3.65` (the user theme switch) and `F4.154` (the "vs yesterday" label on a
> non-24-h `compareToPrevious` tile, found in flight and not fixed here).
> And **System Status and Data Quality indicators** (**ADR 0075**, `F3.30`,
> gated 2026-09-25 under #548 — nine gate questions ruled as recommended;
> built in #552, squash `65cb22ed`; closed in #553): `GET
> /api/v1/system/status` (`apps/api/src/system-status/`, JWT-guarded, open to
> every role, scoped through `readableAssetIds` + `withReadScope`) answers
> three component states — `queue` and `storage` from the existing health
> providers, and `field_data`, inferred as "at least one in-scope asset on a
> `source_type = 'mqtt'` RTU reported" (`not_monitored` when there is none;
> since ADR 0127 decision 21, `F3.16`, the ingest-host heartbeat drives it)
> — one verdict (`operational` unless a component is `degraded`;
> `not_configured` and `not_monitored` never degrade it), and `dataQuality`
> = the reporting share of in-scope assets **with an RTU**. The body carries
> **state only** — no queue depths, bucket names, heartbeat times or error
> text. There is **no `database` component**: every `/api/v1` read resolves
> the caller's scope from the database first, so a failed request *is* the
> database check. The contract is `systemStatusResponseSchema` (ADR 0030).
> **Two windows, on purpose.** The four `kw`-only freshness tests —
> `locationKpis`' and `locationDashboard`'s RTU rows' `fresh_asset_count`,
> `kpis.sites_online` (20 s → 25 s) and the map's comm status — moved to the
> ADR 0074 any-point rule through one shared `LIVE_ASSETS_CTE_SQL` built from
> `LIVE_TELEMETRY_MAX_AGE_SECONDS` (25 s) in `F3.30` (Amendment 2 below moves
> them on again); `total_kw` did not change. The
> status read uses **Amendment 1**'s `REPORTING_WINDOW_SECONDS` (150 s,
> `REPORTING_ASSETS_CTE_SQL`), because the real MQTT devices report every
> 60 s and under 25 s a healthy feed read 4–12 of 20 fresh: it asks "is data
> arriving?", not "is this reading live?". **Since `F4.260` (2026-10-14,
> **Amendment 2**) those four site counts read the 150 s window too**, so a
> site of 60 s devices no longer flickers live and not live each minute, and a
> map pin is green when one asset is fresh — the location card's Live rule.
> The 25 s window now answers only "is this reading live?" (`FRESH_MS`, the
> class strip, the widgets' offline counts, each asset's Live/Stale pill), so a
> site page can count an asset fresh in its tile while its own row reads Stale.
> `tests/f3.28-offline-bound-single-source.test.ts` pins every freshness bound
> to its constant, forbids the status service and the two site-count services
> from reading the live one, and holds `SITE_REPORTING_MS` to the API's. **The
> live rule is drawn the same way everywhere a site appears**: the Control Room
> organization page (`F4.259`: `LiveStatusStrip`, a Live / Not live badge and a
> green or amber left edge on `LocationKpiCard`, live and not-live groups), the
> estate's organization cards and accordion headers (`F4.261`: `LiveCountChips`)
> and the Sites map (`F4.262`: the strip, counted by `mapLiveCounts` from the
> pins it draws, and `MapPinLegend`, built from `MAP_PIN_ROLES` — the one
> status-to-role table `world-map.tsx` reads). Amber, not red, for not live: red
> is for alarms, and an alarm colours a pin before its telemetry does. The web side is a `SystemStatusIndicator` beside
> `StatusBarClock` in `app-shell.tsx`'s footer — the bottom status bar, not
> the sidebar, so it stays clear of the open §5 *Domain-first navigation IA*
> decision — polled every 30 s with a 10 s request timeout and **exactly one
> retry** (`retry: 1`, the app's only per-query override of
> `shouldRetryQuery`), "Data quality N % Good/Fair/Poor" (95 / 80), "—" when
> nothing streams, and a red "Status unavailable" on a failed request, never
> a stale "operational". Not a §6 promotion: `F3.30` was a backlog row from
> the BACKLOG §7 comparison. New row: `F4.158` (a location card's Total kW was
> multiplied by the RTU and alarm joins, found in flight and not fixed here).
> **`F4.158` fixed it the same day** (#555, no ADR by owner ruling):
> `locationKpis` now sums `kw` per location in a `kw_by_location` CTE before
> the joins, under the same `$2` asset scope as the card's counts, so
> `totalKw` and `assetCount` describe one asset set. Its stack check raised
> `F4.159`: the `/` Total kW for a global user still summed `kw` from asset ids
> with no `bms.assets` row. **`F4.159` fixed the whole class on 2026-09-26**
> (#561; the owner widened it from two reads to ten): telemetry has no foreign
> key to `bms.assets`, so every kW and PUE sum now joins `bms.assets` inner in
> the step that sums — the ribbon Total kW and its prior, the `/` trend, the
> Energy Centre, the energy report, `perAssetEnergy` and both PUE reads.
> `perAssetEnergy` turns inner only together with the totals it is priced
> against; ADR 0070 Amendment 5 supersedes the last sentence of Amendment 2
> item 1, the rule that orphan telemetry fails the cost closed. These reads
> now need the fleet pool, and `fleet-read-wiring.spec.ts` pins
> `DashboardService` to it: under FORCE row-level security a tenant or owner
> connection with no GUC sees no asset, so every kW figure reads zero and both
> PUE reads answer `null`. The post-merge follow-up (#564) closed the live
> half: while ticks arrive the `/` Total kW tile shows the socket's batch
> sum, and `TelemetryGateway` now drops readings of an asset id with no row
> before any socket gets them (`apps/api/src/telemetry/existing-asset-ids.ts`
> — a cached id set, reloaded on an unknown id at most every 5 s and every
> 60 s, fail-open while no set has loaded). The alarm engine and calc
> streaming still receive every reading.
> And **a Control Room for each organization** (**ADR 0076**, gated and
> merged 2026-09-25 under #549 — sixteen questions ruled one at a time; rows
> `F3.66`–`F3.70`, `F4.157`). The interim gate **`F4.156`** (#550) hid the
> *Control Room 2D* group until `F3.66` deleted it, and wrapped the seven
> `/cr-*` routes in `ControlRoomRoute` unless the caller could read a `CR-*`
> asset until `F3.70` (#574) made them redirects and deleted the gate
> (`ControlRoomRoute`, `useControlRoomAccess`, `canAccessControlRoomPath`,
> `hasAnyControlRoomAsset`). `F4.156` also clears
> the query cache on any session change (`bindQueryCacheToSession`, wired in
> `main.tsx` through `bindSessionStores` since `F4.244`, which also clears the
> stored copilot session), and makes `setSession` require the OIDC id token. **`F3.67`**
> (#558, squash `2c3fe9c7`) adds `bms.site_control_room_views` (migration
> `0082`; no row = the generated view), `apps/api/src/control-room/` and the
> one resolve read every later row consumes, `GET
> /api/v1/control-room/sites/:locationId/view`, with a fail-safe to
> `generated` plus a notice; only the global `admin` may set or replace a
> `builtin` view (owner rulings OQ1, OQ3). New row: `F4.160` (web specs that
> render `AppShell` reach the real system-status read).
> **`F3.66`** (#565, squash `884bc0ce`; closed in #567; owner rulings OQ1–OQ4)
> is the shell: one **Control Room** sidebar entry in *Operations*, after
> *Alarm Centre*, shown to every scope but `none` (not while the scope is
> still loading), replaces the seven-item *Control Room 2D* group. Three
> levels, `/control-room` (the organization list),
> `/control-room/org/:organizationId` (the site cards and an
> `ActiveAlarmsRail`) and `/control-room/site/:locationId`, each skipped when
> it holds one item (`lib/control-room-levels.ts`, decided only from a
> resolved read) and guarded by `ControlRoomScopeRoute`, which keeps a `none`
> scope out — the API is the access control on every level. The site page
> renders the `F3.67` resolve read by `kind`: `generated` → `F3.68`'s view;
> `builtin` → at first the seven `/cr-*` links of `lib/smoc-pages.ts`,
> filtered by `canAccessControlRoomPath` (since removed), until `F3.70`'s tabs
> (below); `dashboard` → at first a link card to `/dashboards/<slug>`, until
> `F3.69` rendered the dashboard inline (below; a null slug falls back to
> generated); a rejected read → the "not available in your access scope"
> card, never a body. `GET /api/v1/alarms` and `/alarms/summary` take an
> optional `organizationId` so the rail sends one uuid, not every asset id
> against the 200-id cap; it is ANDed onto
> `intersectReadable(readableAssetIds(user), …)` and never replaces it, so an
> organization outside the scope answers empty, not 403. **`F3.68`** (#569,
> squash `e669ba54`, merged; plan owner rulings OQ1–OQ4) is the generated
> view: `bms.point_keys.headline_rank smallint NULL` (migration `0083`, CHECK
> `> 0`; lower first, ties by `point_key`), filled only where `NULL` by
> `seedPointKeyHeadlineRanks` after the last catalog writer (on/off `10`,
> `kw` `20`, `kwh_total` `30`, `pf` `40`, `frequency_hz` `50`) and edited on
> `/admin/point-keys`; `GET /api/v1/control-room/sites/:locationId/generated`
> (`GeneratedSiteViewService`, `FLEET_POOL`, the `F3.67` readable rule and
> its 404) answers one panel per domain, one card per readable asset with
> its registered points in headline order and each point's latest sample
> within a **literal 7-day window** (`GENERATED_LATEST_WINDOW_SQL`; 69.7 s
> unbounded on `RSMOC-WC`; bounded, 31–41 ms to plan and ~13 ms to run —
> Amendment 2's owner ruling);
> `telemetryFreshnessAt` in `telemetry-freshness.ts` is the one JS freshness
> judgement it shares with `DashboardService`. `GeneratedSiteView` shows the
> location KPIs, then four points per card and "All points" inline, live
> over one socket; **a stale value stays, dimmed** (Amendment 1 — this view
> only, ADR 0027 decision 3 holds everywhere else), and migration `0084`
> refuses a tenant-set rank (Amendment 2, see §4.4).
> **`F3.69`** (#572, squash `f433ad25`; closed in #573; owner rulings OQ1,
> OQ2) is the dashboard site view (decision 8): `DashboardLiveCanvas`
> (`components/dashboards/`) is the dashboard viewer's live canvas as one
> component, and `SiteDashboardView` (`components/control-room/`) reuses it
> to render the site's dashboard inline under the site page's breadcrumb,
> header and notice. It reads the dashboard under the viewer's query key with
> the site's organization id and decides from the data: a failed background
> refetch keeps the canvas, and only a read that never answered shows an
> inline alert whose *Try again* refetches the dashboard and invalidates the
> `["control-room", "site-view"]` resolve prefix (OQ2). The fail-safe stays
> in the API; the view never falls back to the generated view itself. One
> *Open in Dashboards* link, no Edit link (OQ1). No route, contract or
> migration. New row: `F4.161` (P3 — `readableOrganizationIds` and
> `scopeForUser` stop their grant walks on different conditions, so one
> mixed-grant reader opens a site but gets a 404 on its dashboard; it fails
> closed). **`F3.70`** (#574, squash `852cc1b1`; closed #575; plan owner rulings
> OQ1–OQ6) is the built-in SMOC view (decision 9): the seven SMOC pages are
> tabs of one route, `/control-room/site/:locationId/:tab?`
> (`overview`, `sld`, `ups`, `battery`, `hvac`, `env`, `it`; no segment =
> `overview`), listed in `SMOC_TABS` in `lib/smoc-pages.ts`. They show only
> for a `builtin` view on the SMOC site, `RSMOC-WC` **in `ESKOM`**
> (`isSmocSite`) — a location code is unique only per organization
> (migration `0016`), so the code alone does not name the site; a `builtin`
> view on any other site renders the generated view. `SmocSiteView`
> (`components/control-room/smoc-site-view.tsx`) draws the strip over
> `allowedSmocTabs(scope)` — the per-area asset-group rule,
> `canAccessControlRoomArea`, keyed per tab — and the chosen tab's content
> under **one** `SchematicTelemetryProvider` for all seven; a tab outside the
> rule keeps the strip and shows "Outside your asset-group scope", with
> neither the content nor the provider mounted. The seven contents
> (`ControlRoom<X>Content`) moved to `components/control-room/smoc/` without
> their `AppShell` wrappers. Once both reads have data, a tab segment on a
> site that does not show the tabs, or an unknown tab, redirects to the bare
> site path. The seven `/cr-*` routes stay as redirects inside
> `ControlRoomScopeRoute`: `SmocLegacyRedirect`
> (`components/smoc-legacy-redirect.tsx`) finds the SMOC site in the caller's
> readable KPI list — the location KPI row gains `code` for it — and sends
> the caller to its tab, or to `/control-room` when the list lacks it or the
> read fails. Access is "can read the site"; the `F4.156` gate is deleted,
> and `tests/f3.70-smoc-site-view.test.ts` replaces
> `tests/f4.156-control-room-route-gate.test.ts`. `pnpm --filter web
> smoke:cr`, red on `main` since `F3.66`, reads the tab layout. ADR 0076's
> rows `F3.66`–`F3.70` are all merged and closed.
> **`F4.157`** (#583, [ADR 0077](docs/adr/0077-location-types-lookup-table.md);
> six gate questions ruled one at a time, owner approved 2026-09-26) makes the
> location type a lookup table (decision 1): `bms.location_types` (`code`,
> `label`, `sort_order`, `active`, `created_at`) is global — no
> `organization_id`, no RLS — created as `bms_owner` so `bms_tenant` inherits
> `SELECT`, and migration `0085` revokes its write the `0059` way. Four seeded
> rows (`smoc_campus`, `rsmoc`, `csmoc`, `pump_station`); the same migration
> moves the six PHEWB locations and their map pins to `pump_station` (decision
> 4), reading as the superuser because it reads a policied table before the FK
> on `bms.locations.type` (decision 3) validates. Every
> `z.enum(["smoc_campus", "rsmoc", "csmoc"])` for a location type widens to a
> bounded string in the new `packages/shared/src/contracts/location-types.ts`
> (`locationTypeCodeSchema`, `locationTypeDtoSchema`), reused by `admin.ts`,
> `auth.ts`, `dashboard.ts` and `onboarding.ts`; `mapSiteDtoSchema.kind` widens
> the same way and gains `kindLabel`. `VocabulariesService` gains the eighth
> open vocabulary — `listLocationTypes` and `assertLocationType` — and the
> admin locations service and the onboarding commit path refuse a code that is
> not an active row. `GET /api/v1/admin/location-types`
> (`LocationTypesAdminController` — its own controller because
> `admin/locations/:id` would swallow the path — `JwtAuthGuard` plus
> `requireMasterDataUser`) feeds the admin locations page's type dropdown,
> replacing the three hardcoded `<option>`s. **The map** (decision 6): a pin
> that joins a location takes `kind` from `bms.locations.type` and `kindLabel`
> from the lookup's label; "carries live health" becomes "joins a location"
> (`canonical_location_id IS NOT NULL`) in both `map.service.ts` and
> `world-map.tsx`, so a PHE pin keeps live health after the move to
> `pump_station` — it now shows "Pump station · PHEWB", never "RSMOC" (ADR
> 0077's own dated correction: the pins never showed "RSMOC" even before this
> row; the popup reads the organization code first). **Onboarding rejects an
> unknown type with no default** (decision 7, gate question 5): an empty or
> unrecognised Excel type cell is a row error naming the valid codes, and the
> rule-based chat asks for the type — offering the active labels as suggested
> replies — rather than guessing `smoc_campus`. Gate question 6 deferred a
> global-admin page to `F4.162`, which **Amendment 1** (#588, seven gate
> questions ruled 2026-09-27) and PR #593 then built: the global `admin` lists
> every type with its fleet-wide location count, creates one (lower
> snake_case code), renames or reorders one (`code` is fixed), and
> deactivates or reactivates one at `/api/v1/admin/vocabularies/location-types`
> (`LocationTypesVocabularyAdminController`) and on `/admin/location-types`,
> which any other role sees as a status line; no hard delete, no migration.
> The admin location row gains `typeLabel`, so the edit form shows a retired
> type as "Label (retired)" and sends `type` only on a change. The onboarding
> draft PATCH refuses an inactive type, and the validator — whose `validate`
> and `inferPhase` now take the active codes — keeps a draft with an inactive
> stored type in the `location` phase, so the rule-based chat asks again
> (the OpenAI branch did not; since `F3.21` the agent's `set_location` tool
> refuses an inactive type, and its prompt lists only the active codes).
> ADR 0077 and its Amendment 1 are merged and closed.
> And **one Control Room section** (**ADR 0087**, merged 2026-09-30 in #660 —
> eleven gate questions ruled one at a time; it amends ADR 0076 gate question
> 8 and decisions 1, 8 and 9, ADR 0079 decision 4 and ADR 0081 decision 10;
> rows `F3.72`–`F3.75`). **`F3.72`** (#663, squash `4d1721e4`; closed in
> #665; plan owner rulings OQ1–OQ9) makes `/`, the Control Room and the
> location dashboard one section, estate → organization → site. The
> *Dashboard* sidebar entry is gone; the **Control Room** entry is current on
> `/` too (`alsoAt` in `layouts/app-shell.tsx`). `/` renders the caller's
> entry level in place and the URL stays `/`: `ControlRoomOrganizationsPage`
> with `entry` shows the estate for a caller with more than one organization,
> else the organization or the site, by the ADR 0076 level skip. `/` is
> deliberately **not** wrapped in `ControlRoomScopeRoute` — that guard sends a
> `none` scope to `/`, so it would loop — and login lands on `/`
> (`lib/landing-route.ts` is deleted). The estate is `DashboardPage`
> ("Control Room · Estate"): the KPI tiles, the organization cards
> (`OrganizationCardGrid`), the location accordion (kept, OQ3; its cards open
> the Control Room site), Asset health, the load trend and the scoped
> dashboards list. The organization level gains Asset health, its load trend
> and its dashboards. The site page gains a strip, **Site view** / **Assets &
> RTUs**: the `assets` tab (`SITE_ASSETS_TAB`, `siteAssetsPath` in
> `lib/smoc-pages.ts`) renders `SiteAssetsView`, the old
> `LocationDashboardPage` body moved verbatim, and
> `/locations/:locationId/dashboard` redirects there
> (`LocationDashboardRedirect`, replace). Three reads narrow without a new
> response shape: `GET /asset-health/summary` and `GET /dashboard/load-trend`
> take an optional `organizationId`, and `GET /dashboards` an optional
> `locationId` (the site's own dashboards and its asset groups'). Each is
> ANDed onto the caller's readable set, so an unreadable id answers empty
> (200) and a malformed one 400; `readableAssetIdsInOrganization` bounds its
> fleet read to the caller's readable ids in SQL.
> `tests/f3.72-control-room-entry.test.ts` keeps the `/` and redirect route
> shapes.
> And **dashboard tabs and the SMOC standard site template** (**ADR 0087**
> decisions 4–7 and **Amendment 1**; row `F3.73`, merged 2026-10-01 in #670,
> #673, #674, #675 and #676; plan `docs/plans/f3.73-smoc-site-template.md`, §12
> for what changed against it). A site now shows a **tabbed dashboard**, and
> a dashboard can have tabs.
> **Tabs** (migration `0094`, `bms.dashboard_tabs`): a tab names one asset
> group (a domain tab) or none (the Overview, stored with `location_id NULL`).
> **The same-site rule is held by two composite foreign keys**, not by the
> service: `(asset_group_id, location_id)` → `asset_groups(id, location_id)`
> and `(dashboard_id, location_id)` → `dashboards(id, location_id)`, so a
> PATCH that moves a dashboard with a group-bound tab to another scope fails
> 23503, which the API answers as 400 (`TAB_LOCATION_MOVE_MESSAGE`). A widget carries
> `tab_id`, NULL on a dashboard with no tabs; `(dashboard_id, tab_id)` pins it
> to a tab of its own dashboard. `bms.dashboard_tabs` is `FORCE` RLS with
> **three legs** (own organization, parent dashboard's organization, the
> bound group's organization); the `dashboard_widgets` policy is not
> re-created. The cap is **40 widgets per tab** (`MAX_DASHBOARD_WIDGETS`, the
> dashboard's one canvas if it has no tabs) and **8 tabs**
> (`MAX_DASHBOARD_TABS`), both in the write path, not a `CHECK`. A `tab_key`
> is a lower-case slug and never `assets` or `trends` (since `F4.302`,
> migration `0119`; `RESERVED_DASHBOARD_TAB_KEYS`): the site page owns those
> sections.
> **A mimic needs a group from the dashboard or from its tab** (`mimicGroupFor`
> in `dashboards.pure.ts`), no longer only an asset-group-scoped dashboard.
> **Templates** (migration `0095`): `dashboard_templates.target` is
> `asset_group` or `site` (CHECK), `asset_groups.domain` is a new nullable
> reference to `asset_domains`, `dashboard_sections` gains the `site` row, and
> `asset_roles` gains `leak-sensor` and `smoke-detector`. **Widgets** (`0096`):
> five site widget types — `active_alarms_rail`, `state_legend`,
> `asset_class_strip`, `module_summary_card`, `critical_systems_list` — so
> `widgetType` has eleven values, bound to no point; they read
> `GET /dashboards/:id/site-widgets?tab=` (`SiteWidgetsService`), one read per
> tab. Its `tabs` list gives each group tab a status: the worst active alarm
> severity of the group's readable active members, their active count and how
> many have no live sample; a group with members none readable answers
> `status: null`, never zero. The same migration adds the catalog keys `assets.list` and `assets.offline.count`.
> **The SMOC standard template** is `SMOC_STANDARD_SITE_TEMPLATE` in
> `@bms/shared/site-templates`, an export deliberately **not** in the
> package index, so it stays out of the web bundle. **`SiteLayoutService`**
> (`apps/api/src/control-room/`) copies a published `target = 'site'`
> template onto one site — group pick, tabs, widgets and the site view row in
> one tenant transaction — through three doors: `POST
> /admin/locations/:id/site-layout`, the `site` arm of `instantiate`
> (`SITE_TEMPLATE_ARM`) and `POST /admin/dashboard-templates/:id/apply-to-sites`.
> It takes an **advisory lock per site**, **never replaces a `builtin` or live
> view** (409), and re-points a *removed* copy (`kind = 'dashboard'`,
> `dashboard_id` NULL) in place. A site with no view row in an organization
> that holds a published site template resolves `generated` with the
> **`no_site_layout`** notice, which offers **Make site layout**
> (`components/control-room/site-layout-wizard.tsx`, a catalog stepper wizard
> since `F3.86`). The seed
> (`packages/db/src/site-layout-seed.ts`) gives a copy to CSMOC Gauteng and
> the six PHE stations; `RSMOC-WC` keeps its `builtin` view. On the web a tab
> strip (`components/dashboards/dashboard-tab-strip.tsx`) shows on
> `/control-room/site/:locationId/:tab?` (`SiteDashboardView`),
> `/dashboards/:slug` and the builder, whose tabs panel is
> `dashboard-tabs-panel.tsx`.
> And **live breaker state on the electrical mimic** (**ADR 0088** with
> **Amendments 1 and 2**; row `F3.74`, merged 2026-10-02 and 2026-10-03 in
> #687, #690, #694, #695 and #697). **Display only: the mimic never operates a
> breaker, and commands stay `F3.12`.** Migration `0097` adds the state map
> `bms.point_key_states` (fleet-wide master data: a numeric value of a point
> key to a label and a closed `tone`; seeded for `breaker_main` and
> `breaker_trip` only, until `F3.80` added `valve_open` and `damper_open` and
> widened the tone set from three to five, below), the five breaker roles
> (`main-breaker`, `ups-input-breaker`, `ups-output-breaker`,
> `load-feeder-breaker`, `mains-feeder-breaker`), the asset fields `rating`
> and `trip_cause`, and the `fan_out` and `is_source` flags on
> `bms.mimic_layout_nodes`. Migration `0099` widens the widget-type CHECK with
> `breaker_table`, so `widgetType` has twelve values (journal idx 98 is empty:
> `F3.78`'s `0098_user_administration.sql` merged later as idx 100). The
> `lv_single_line` preset draws the SMOC topology; a **fan-out node** draws
> every member of its role, one breaker each in asset-code order. A mimic on a
> tab with no group may name one tab of its dashboard (`tabKey`) and draws at
> a `compact` size. The web runs `energiseGraph`
> (`packages/shared/src/mimic-energised.ts`) over the directed pipes and the
> socket overlay: only a switching unit gates the walk (a breaker until
> `F3.80`; the d4 rule below), and a stale or unknown one makes the path after
> it unknown. **The freshness dash stays, and energy is a colour.** **Stock v4
> of "SMOC standard"** adds the electrical tab's `lv_single_line` mimic and
> `breaker_table`, and an Overview mimic that names the electrical tab. By
> Amendment 2 a per-tab upgrade moves the untouched seeded copies from v3 to v4
> (`planOverviewV4Upgrade` and `planElectricalV4Upgrade` in
> `site-layout-seed-upgrade-tabs.ts`, run by `upgradeSeededSiteLayoutCopies`);
> an edited tab keeps its own content. The seed adds the demo dashboard
> `sld-demo-rsmoc-wc` at `RSMOC-WC`, beside its hand-written `builtin` view,
> and the simulator trips `CR-Q9`. Next under ADR 0087: `F3.75` (`RSMOC-WC`
> onto the template after parity).
> And **network mimics** (**ADR 0101**; row `F3.80`, built 2026-10-15 in #860
> `2eee765f`, #861 `ec9189d3` and #862 `1ebdc964`; the ADR in #859). It
> amends ADR 0081 decision 10, ADR 0079 decision 8, ADR 0082 decisions 6 and
> 7 and ADR 0088 decisions 2 and 5: **a network mimic is any drawn layout
> whose switching units gate the walk**, electrical (LV, HT, ring, DG) or flow
> (water, HVAC), so network mimics beyond `lv_single_line` are no longer out.
> Still display only: no breaker or valve command (`F3.12`). Migration `0109`
> adds `bms.mimic_layout_nodes.is_switching` (units only: a second named
> `CHECK`, `mimic_layout_nodes_switching_units_check`, beside 0097's
> `mimic_layout_nodes_flags_units_check`), the **eight position roles**
> `ht-incomer-breaker`, `ht-outgoing-breaker`, `bus-coupler`, `isolator`,
> `dg-breaker`, `isolation-valve`, `control-valve` and `damper`, and the
> **five tones** `closed | open | tripped | flowing | shut` (the `z.enum` in
> `contracts/point-key-states.ts` and `point_key_states_tone_check`, restated
> together). It adds no point keys: `valve_open` and `damper_open` and their
> four state rows (1 OPEN `flowing`, 0 SHUT `shut`) are seed-owned, not
> migrated (owner ruling OQ2 (b)). **The d4 switching rule:** a layout unit
> switches when `is_switching` is true **or** its symbol is in
> `MIMIC_SWITCHING_SYMBOLS`, so a preset still switches by its glyph and an
> old layout needs no data change.
> `deriveBreakerState` ranks `tripped` > `shut` > `open` > `flowing` >
> `closed` (stale still wins, `offline`); `energiseGraph` passes on any member
> `closed` or `flowing`, gives unknown on none or any `unknown`, and blocks
> otherwise. `flowing` takes the closed look and `shut` the open look, and the
> pills read `OPEN` and `SHUT` for flow units. `BREAKER_ROLE_CODES` is ten
> (the five breaker roles and five electrical position roles); valves and
> dampers stay off the breaker table. The editor has the "Switches (gates the
> flow)" toggle, locked on for a breaker symbol, and **warns, never refuses**:
> no source, a switching unit with no role, a switching unit no source
> reaches. The seed (ESKOM only) adds fifteen `ND-` demo assets at RSMOC
> Western Cape (`ND-`, not `NW-`, which is the North West province prefix),
> the HT/LT layout `network-demo-ht-lt` and the flow layout
> `network-demo-flow`, each with a dashboard, and the simulator holds the bus
> coupler and DG breaker open, feeder `ND-LT-A-F2` tripped and one valve shut.
> The held-open demo breakers raise three standing `BREAKER_OPEN` critical
> alarms at RSMOC-WC while the simulator runs; a skip list needs an ADR 0101
> amendment. Still out: free shapes and lines, an API refusal of a bad graph,
> and the tones `earthed` and `racked_out` until a device sends them.
> And **trend and energy views** (**ADR 0108** with Amendments 1–6; rows
> `F4.297`–`F4.305`, merged 2026-10-31 to 2026-11-04 in #967 to #969, #971
> to #973, #975 `800a773a`, #979 `63358d72`, #982 `67b74192`, #985
> `970bf34c` and #986 `6dc2a899`; the ADR in #966, #970, #974, #978, #981
> and #984). Nothing is coded per organization or segment:
> `tests/adr-0108-no-org-or-segment-literals.test.ts` scans every runtime
> module the ADR adds. **`F4.305` makes the `F4.301` trend strip a widget
> type**: migration `0118` widens the widget-type `CHECK` with `trend_strip`,
> so `widgetType` has **thirteen** values (fourteen since `E1.4c`, fifteen since `E1.2d`, sixteen since `E1.9f`, §4.8), and adds the nullable stamp
> `bms.dashboards.stock_version`. The config is `{ tabKey?, defaultRange }`
> (a tab key, never a group uuid). **Stock v5 of "SMOC standard"** puts one
> strip directly under every tab's top tile row; the v5 step
> (`site-layout-seed-upgrade-v5.ts`) adds it to seed-owned copies, edited
> tabs included, finds the cut by geometry, and stamps the copy `5`, so a
> strip an admin deletes stays deleted. v4 is frozen in
> `site-layout-stock-history.ts`. `SiteDashboardView` no longer mounts a
> fixed strip (an admin-made site dashboard gets one with **+ Trend
> strip**); `GeneratedSiteView` keeps its strip under the KPI tiles. A
> sparkline click still opens `/asset-history/:assetId`. **`F4.302` adds the
> site section Trends & Energy** at `/control-room/site/:locationId/trends`
> (not on the wall): an Energy sub-tab on the energy routes and one sub-tab
> per asset domain at the site (`?view=<domain code>`; the code `energy` is
> reserved for the Energy sub-tab). Each domain sub-tab reads `GET
> /control-room/sites/:locationId/segment-views` (`QUERY_SCHEMAS` is **31**):
> a ranking, a series and a two-sided abnormal list, `above` at ratio ≥ 1.5
> and `below` at ratio ≤ 0.5, advisory only; the near-zero floor reads the
> counting windows only. Migration `0119` renames an existing `trends` tab
> to `trends-<8>` and `0120` moves its widgets' `tabKey`. **`F4.304` adds a
> floor area**: migration `0121` adds `bms.locations.floor_area_m2
> numeric(12,2)`, nullable, `CHECK (> 0 AND <> 'NaN')`. The location
> bodies and the onboarding draft take `floorArea: { value, unit: m2 | ft2 =
> m2 } | null` (`floorAreaInputSchema`, `FT2_TO_M2`); the typed value is 1 to
> 100 000 000 and the converted value at least 1 m² (10.77 ft²); the column
> stores m² and the DTO returns `floorAreaM2`. A site uses only its own area,
> never a sum of its children's. `kwhPerM2` is on the site ranking ("Rank by:
> kWh per m²" over the same top 50 by kWh, no-area sites last, never zero)
> and on `energy/view` (the named site's own assets' kWh through
> `perAssetEnergy`, no new statement), for the selected period, not
> annualised. No route is added; `QUERY_SCHEMAS` and the tool registry stay
> 31. **`F4.303` adds the view actions** on asset history, the Energy page,
> the Trends & Energy section and the trend strip. *Link*: the view state
> lives in the URL; a link naming an organization or site the user cannot
> open says so and offers "Use my default filter". *Export*: eight CSV/XLSX
> routes (`energy/view`, `segment-views`, `trend-strip`,
> `assets/:assetId/history`, each `export.csv|.xlsx`) on the read's own query
> schema and guards, then the 50 000-row cap, with the `F4.29` formula guard
> (`QUERY_SCHEMAS` is **32**). *Pin*: `POST /dashboards/:id/widgets/append`
> adds one chart widget at the foot of a tab, a trailing window, never fixed
> dates (excluded from the copilot catalog). *Schedule*: migration `0122`
> adds `bms.report_schedules.params jsonb` (object `CHECK`);
> `reportTemplateIdSchema` is `energy_consumption | trend_points`; a
> `trend_points` schedule's points are checked against the organization, its
> sites and the author's scope, and again on a `PATCH locationIds`; compare
> adds Previous and Change to `energy_consumption`. The `trend_points` PDF
> folds a `1m` read to `1h` rows (plan C25: the measured run was over 10 s);
> its XLSX keeps every bucket, deflated. The tool registry stays 31. **`F4.306`
> adds the trend strip setup wizard** (ADR 0108 Amendment 7, ADR 0078
> Amendment 4; PR 1 #991, #992, PR 2 #1001). A `trend_strip` config may hold
> `segments` (1–30), `points` (`domain:code`, 1–30, each on its segment's
> `F4.300` list, checked on `PUT /dashboards/:id/widgets` and the append trend
> arm) and `colors` (point → `series-1` … `series-8`); without them it is an
> `F4.305` config byte for byte. The strip route takes `segments` and
> `points` (`points` alone is a 400); a stored code that has left the list is
> skipped at read and marked "Not on the site's list" in the builder.
> `POST /dashboards/:id/widgets/append` is a union: the chart arm unchanged,
> a `trend_strip` arm of 1–8 strips that replaces a tab's topmost strip or
> inserts one at the tab's foot (`placeTrendStrip`, shared), all or nothing
> at the widget cap, one audit row. A dashboard **template** may not hold a
> selection (400), the template-mimic rule of ADR 0081 decision 5. The wizard
> (Site → Tabs → Segments → Points → Range → Preview) opens from the builder
> (edits the draft; Save writes) and from the site dashboard view for every
> authoring role, never on the wall; failures are fixed sentences by status.
> No route, no migration; `QUERY_SCHEMAS` and the tool registry are unchanged.
> And **calculated points on an asset with no template** (**ADR 0109**; row
> `F4.311`; PR 1 #993, PR 4 #994, PR 2 #995, PR 5 #996, PR 3 #997, PR 6a
> #998, PR 6b #999; this sweep merges last). An asset with
> `template_id` NULL (the PHE estate) can carry a standalone `computed`
> `asset_points` row with its own formula, read by `CalcDefinitionsService`
> in a second, separate select beside the template query. The routes are the
> override routes, extended: `GET`, `PUT` and `DELETE`
> `/admin/assets/:assetId/calc-points[/:pointKey]` serve the standalone point
> on a template-less asset and the override on a pinned one (the list
> carries `mode`, each item `kind`); a `DELETE` of a standalone point a
> dashboard widget shows answers 409 (on a pinned asset it clears the override
> and keeps the row). `POST /admin/calc-points/batch` writes one point on up to
> 25 template-less assets of one organization, all or nothing. A `PUT` and the
> batch accept `backfillDays` (1–31): migration `0123` adds
> `bms.calc_backfill_runs` (forced RLS, one active run per point), and a
> further BullMQ queue, `calc-backfill` (declared in `queue/calc-backfill.ts`,
> registered in `queue/queues.ts`), runs it on the worker through the leaf
> module `apps/api/src/calc-backfill/`. The asset points page gains
> **Add calculated point** and the asset list a bulk action
> (PR 6a). Copilot, **per ADR 0099 Amendment 11** (PR 3): `calcPoint.set`,
> `calcPoint.createBatch` and `calcPoint.delete`, each a red Confirm card on
> the same routes; `DELETE_ALLOWANCE` widens from two removals to three, the
> third being `calcPoint.delete` on a template-less asset only. Adopting an
> unpinned asset onto a template version (ADR 0109 ruling 1) was deferred to
> `F4.312`, which is built (the `F4.312` paragraph below).
> And **a per-unit point list on a mimic layout** (**ADR 0081 Amendment 1**,
> #1006; row `F4.307`; PR 1 #1011, PR 2 #1013, PR 3 #1016; this sweep merges
> last). A layout unit with a role may list up to `MIMIC_HEADLINE_POINTS` (3)
> point keys, in order, in the new tenant table
> `bms.mimic_layout_node_points` (migration `0124`: forced RLS whose
> `tenant_isolation` checks the own column **and** the parent node in USING
> and WITH CHECK; units only, held by a `(node_id, node_kind)` foreign key to
> the nodes' new `UNIQUE (id, kind)` and a `CHECK`; `point_key` →
> `bms.point_keys(code)`; no GRANT). `pointKeys` rides the layout read and
> write contracts and the copilot's layout write (replace-all, so a body
> without it clears the list); an unknown or retired key is a 400 "Unknown
> point key" that never echoes the code, except a key the stored layout
> already lists. The `mimic-nodes` resolver answers the listed keys per node,
> fan-out members too, in a third arm of its statement 3 (still five
> statements, every table filtered on `organization_id`); a key the asset
> lacks or holds inactive answers its catalog name and `latest: null` ("—"),
> and the unit's freshness still follows its asset's headline points. A
> preset keeps the headline rank. The inspector's **Points** block picks,
> orders and removes the list from the active catalog.
> And **"Preview with site" in the mimic layout editor** (**ADR 0081
> Amendment 2**, #1019; row `F4.308`; PR 1 #1022, PR 2 #1024; this sweep merges
> last). `GET /api/v1/mimic-layouts/:id/preview?assetGroupId=` (strict query)
> answers the `mimic-nodes` shape for the **saved** layout bound to one asset
> group, read-only, with no audit row; `dashboardId` and `widgetId` carry the
> layout id. The check order is: the layout readable, else 404; the group in
> the layout's organization **and** the caller's readable locations, else 404;
> only then `admin` or `organization_admin`, else 403; then the readable-asset
> narrowing. `MimicNodesService` is split (`resolveWidgets`, its pure helpers in
> `mimic-nodes.pure.ts`, every SQL string still in the service), and
> `MimicLayoutsModule` provides its own stateless instance. In the editor, a
> site then an asset group draws the preview with live values (`useSiteLiveReadings`
> gains an optional `enabled`, so no socket opens before a group is chosen);
> edits are locked while it is on, the inspector lists the bound asset, its
> points, state points and open alarms, and "Save to refresh the preview"
> shows while the editor holds unsaved edits.
> And **the live-check fixes** (**ADR 0099 Amendment 14** and **ADR 0109
> Amendment 2**, #1048; row `F4.315`; PR A #1051, PR B #1057, PR C #1059;
> this sweep merges last). The copilot gains the read tool
> `list_asset_templates` (40 read tools): the admin list of each allowed
> organization, a 403 organization skipped, all-403 refused. An adoption
> refusal names its cause when every record is in the caller's scope (already
> pinned, another domain, another organization, one sentence builder shared
> with the route); an unknown or out-of-scope record keeps the general sentence;
> a non-UUID id gets "not a record id" before any read; the refusal's
> organizations join the turn's provenance. Every catalog wizard's Review step
> prints its heading once. "Inputs valid for" defaults to 300 s (streaming) or
> 2 × the interval (scheduled, capped; empty until the interval exists) and
> follows the default until the user picks a value; on **Add calculated point**
> and the bulk wizard the Schedule step refuses an empty age (`WizardShell`
> `stepBlocker`, Next `aria-disabled`); the override wizard is unchanged (an
> empty age inherits). **New key** gains a Domain text field, pre-filled with
> the asset's (bulk: the shared) domain. Suggested formulas on a published or
> archived version stay disabled and say why.
> And **every surface names an asset `<code> · <RTU>`** (**ADR 0111**, #1048;
> row `F4.316`; PR 1 #1050, PR 2 #1053, PR 3a #1052, PR 3b #1054, PR 4a
> #1058, PR 4b #1061, PR 5 #1055, PR 6 #1062, PR 7 #1056, PR 8 #1060; this
> sweep merges last). One pure formatter in `@bms/shared` (`assetLabel`,
> `assetLabelOf`, `assetLabelParts`; separator `" · "`): the RTU's display
> name, else the location's name, else the bare code. **A shared response
> schema that names an asset by code carries `assetRtuName` and
> `assetLocationName`** (required, nullable), filled by LEFT JOINs to
> `bms.rtus` and `bms.locations` with no predicate added;
> `tests/adr-0111-asset-label-schemas.test.ts` fails a new asset-naming schema
> without them unless it is on its permanent exemption list (refusal rows,
> round-trip keys). The `· where` part wraps and is never truncated; search and
> filters still match the code; CSV/XLSX keep the code column and add a label
> column (CSV cells formula-guarded); the copilot's cards and read tools use
> the label.
> And **an organization chooses a site-wide colour profile** (**ADR 0110**,
> #1008, with **ADR 0078 Amendment 5** and ADR 0110 **Amendment 1**; row
> `F4.310`; PR A #1010, PR B #1015, PR C #1020, PR A2 #1043, PR D #1045; this
> sweep merges last). Six closed profiles (`nexus`, the default and today's
> colours, `ocean`, `lagoon`, `indigo`, `graphite`, `high-contrast`) recolour
> every page, dashboard, control room, wall, mimic and chart of an
> organization, never its layout. Migration `0125` adds
> `bms.organizations.colour_profile` (default `nexus`, a CHECK on the six
> names); `PUT /api/v1/admin/organizations/:id/colour-profile` is the only
> writer, for the global `admin` or an `organization_admin` with a direct grant
> (`isOrganizationLevelAdmin`), audited with `{ from, to }`; `GET /auth/me`
> answers `colourProfile` (the home organization's, `nexus` for none). The roles
> become 52: `ok` and `ok-strong` (fixed) take the OK / normal / energised
> state off `accent`, and `accent-on-chrome` (changeable) is the brand colour on
> the chrome. The chooser is the "Colour profile" action on
> `/admin/organizations`; PDF and Excel reports and the emails do not change.
> (Since `F4.341` the profile is one half of an *appearance*, resolved user >
> organization > portal; the paragraph below.)
> And **the portal has selectable design systems** (**ADR 0118** with
> Amendments 1–4; rows `F4.341` #1170–#1198, `F4.346` #1201–#1202, `F4.347`
> #1207, `F4.348` #1206; this sweep merges last). Five closed design systems
> (`nexus-soft`, the default and the look before, `enterprise-flat`,
> `swiss-grid`, `bento-ops`, `control-room-dark`) set design tokens — type,
> spacing, shape, icon line — and pick one of two shells, never a colour role;
> thirteen closed colour profiles (`nexus`, `ocean`, `lagoon`, `indigo`,
> `graphite`, `high-contrast`, `forest`, `sand`, `navy-pop`, `hmi-grey`,
> `moss`, `colour-safe`, `night-shift`) set the changeable roles. Each of the
> two resolves **the user's value, else the home organization's, else the
> portal's**: migration `0134` adds `bms.portal_settings` (one row) and the
> nullable `design_system` / `colour_profile` columns on `bms.organizations`
> and `bms.users`; `0133` and `0137` widen the profile CHECKs to nine and then
> thirteen. Writers: `PUT /api/v1/admin/portal-settings/appearance` (global
> `admin`), `PUT /api/v1/admin/organizations/:id/appearance` (as the
> colour-profile route before it) and `PUT /api/v1/me/appearance` (any
> signed-in user, for themself), each audited; `GET /auth/me` answers
> `appearance` with each value and the level it came from; the unauthenticated
> `GET /api/v1/public/appearance` gives the sign-in page the portal default.
> The old `PUT …/colour-profile` route and the `/auth/me` `colourProfile` field
> stay one release as aliases and go in `F4.342`. Fonts are self-hosted
> (`@fontsource`, ADR 0118 is the §9.4 record). The rules are in §5 *Design
> systems*.
> And **edge store-and-forward** (**ADR 0123** with Amendments 1 and 2, #1223,
> #1245; row `E7.2`, still 🟡; PR 1 #1226, PR 2 #1227, PR 3 #1228, PR 4 #1233,
> PR 5 #1229, PR 6 #1230, PR 7 #1231, then #1241 and #1243; this sweep
> merges last). A
> second entry point, `apps/ingest/src/edge-main.ts` (`pnpm start:edge`),
> buffers on the box and posts to `POST /edge/v1/batches`, which the cloud
> ingest host serves on `INGEST_UPLINK_PORT` — **unset, the receiver is off**
> — behind nginx's `location /edge/` (its `limit_req` is in dry-run until the
> host check in `docs/edge-gateway.md`). Migrations `0141`–`0143` add
> `bms.edge_gateways` (one hashed bearer token per gateway, read-only to
> `bms_tenant`) and `bms.rtus.edge_gateway_id`; the cloud never dials an
> edge-served RTU. Only rows inside `INGEST_NOTIFY_LIVE_WINDOW_MS` are
> notified (ADR 0016 Amendment 9), and the host's aggregate repair pass
> refreshes each gateway's backfilled window. `/admin/edge-gateways` is the
> global `admin`'s. Edge **hardware** stays out (§6).
> And **API rate limits and service-account tokens** (**ADR 0125**, #1222;
> row `F4.17`; PR 1 #1224, PR 2 #1232, PR 3 #1235, PR 4 #1238, PR 5 #1239,
> closed in #1240; this sweep merges last). A two-stage limiter — per client
> IP in Express middleware, per identity at the end of `JwtAuthGuard` — on
> Redis counters (`rl:v1:*`, the third Redis use, §2), in `shadow` mode
> (`RATE_LIMIT_MODE`) until the gates in BACKLOG §5 *AGENTS.md promotion and
> pre-enforce gates for ADR 0125* are met. Migrations `0146`/`0147` add
> `bms.users.kind` and `bms.service_account_tokens`: a service account is a
> `kind = 'service'` user, `viewer` or `operator` only, authenticating with a
> `bms_sat_` token (§4.7).
> And **device health and device alarms** (**ADR 0127** with **Amendments 1
> and 2**; row `F3.16`; plan #1263, PR A #1270 `de236ae5`, PR B #1272
> `97e29f50`, Amendment 1 #1273; this sweep merges last; Amendment 2 is row
> `F3.89`, #1468 `85a35502`, #1469 `3999f775`, #1470 `853e2467`). The ingest host flushes every
> `INGEST_HEALTH_FLUSH_MS` (10 s) on `bms_fleet`: per-RTU last-seen, clock skew
> (`device_time`'s first reader) and hourly drop counts naming the first dropped
> point per counter, kept 30 days, plus a heartbeat on the database clock that
> now drives `field_data`. Migration `0149` adds tenant `bms.rtu_health` and
> `bms.rtu_drop_hours` (`SELECT` only for `bms_tenant`) and platform
> `bms.ingest_hosts` and `bms.ingest_endpoint_drop_hours` (§4.4); `0150` makes
> their hour-bucket CHECKs UTC. `GET /api/v1/admin/device-health` and
> `…/rtus/:id/drops` feed the RTUs page's health columns and drop drawer, and
> `GET /api/v1/system/status` gains `devices { monitored, offline }` for the
> "devices offline" tile. Migration `0151` makes `bms.alarms.asset_id` nullable
> and adds `source` (`rule`, `rtu_comms`, `ingest_host`) and `rtu_id`: the
> worker's `device-health` queue (`DEVICE_HEALTH_INTERVAL_MS`, 30 s) raises a
> per-RTU "Communication lost" (`warning`) and one "Ingest host not reporting"
> (`critical`) per organization through `AlarmRaiser.raiseDevice`, with no
> rule; the lifecycle sweep clears them. **Amendment 1** (owner, 2026-11-12,
> after flapping on AWS): "Communication lost" waits until the RTU is Offline
> **and** silent at least `RTU_COMMS_RAISE_AFTER_SECONDS` (300 s); the display
> states keep the window. **Amendment 2** (owner, 2026-11-20, after ~20
> deploy-restart host alarms a day per organization on AWS): "Ingest host not
> reporting" waits until a serving host has been silent at least
> `INGEST_HOST_RAISE_AFTER_SECONDS` (120 s; a host key with no row raises at
> once), while the per-RTU alarms stay held from the 30 s stale mark; its text
> (`ingestHostMessage`) names the stopped host keys and that organization's own
> RTUs that were Online or Stale at the host's last beat, with their distinct
> site names, 5 of each then "+N more", fixed at raise time and never logged
> (§9.6). No schema change. Simulator, catalog and edge-served RTUs raise no
> per-RTU alarm (the gateway alarm is `F3.88`).
> And **a new organization admin gets its home organization's grant**
> (**ADR 0128**, row `F4.340`, plan and build in #1255 `47fbc2ba`). Creating an
> `organization_admin` or changing a user's role to it writes the home
> organization's `bms.user_organization_access` row in the same transaction,
> with its own `master.user_grant.add` audit row (`reason:
> "home_organization"`); scope still comes only from the grant tables, so
> revoking that grant removes it. Other scoped roles get no grant: the create
> Review step warns, and the users list carries `hasEffectiveGrant` and shows
> **No access**. No migration — runbook §7 lists older organization admins
> with no grant for the owner to fix per host.
> And **an RTU's stored credentials can be replaced** (**ADR 0129**, row
> `F4.333`; PR 1 #1277 `e59a6198`, PR 2 #1284 `7fc0b964`, PR 3 #1286
> `cd360796`, PR 4 #1289 `3b0e5066`; this sweep merges last). Two new write
> paths, both write-only, never echoed, encrypted at the current key version
> (ADR 0012) and audited without the values (§9.6): the onboarding draft
> drawer's **Replace** beside the "Set" pill (the same
> `POST /admin/onboarding/sessions/:id/credentials`, now with an optional
> `rtuCode` that answers 409 if the RTU moved, audited
> `master.onboarding.credentials.set`), and `PUT /admin/rtus/:id/credentials`
> behind the "Replace credentials" dialog on `/admin/rtus` — MQTT only, a full
> replacement of the credential columns and nothing else (host, port and TLS
> stay frozen, ADR 0093), the same-broker siblings in one transaction
> (`GET …/credentials/siblings` lists ids and names only), an edge-served RTU
> 409, one `master.rtu.credentials.replace` row per RTU. **Who:** `admin`, or
> an `organization_admin` in scope — refused, fail-closed, on a broker another
> organization may use (owner "keep"; today that is every TLS broker while the
> PHE pilot RTUs exist). Ingest compares a non-secret `credentialFingerprint`
> (RTU id, key version, IV, ciphertext present) at the reload and replaces the
> endpoint with `reason: credentials-changed`, no restart. One endpoint per
> broker address across organizations is `F4.358`.
> And **a persistent alarm bar on every page** (**ADR 0130**, row `F4.357`;
> plan #1288, PRs #1290–#1293, closed #1294 `51af6a49`). `AppShell` and the
> control room wall mount `AlarmBar` (`components/alarm-bar/`), fixed to the
> bottom of the window: per-severity counts, the newest unacknowledged alarm,
> Acknowledge, Mute and an upward "All alarms" list. Its scope follows the
> route: Estate (`/control-room`) and every non-control-room page → every alarm
> the user can read; `/control-room/org/:organizationId` → that organization;
> `/control-room/site/:locationId` (and its wall) → the location and its
> sub-locations. A new unacknowledged alarm of rank ≥ 20 opens **one** popup
> (Acknowledge per row or all with one reason, Close); rank ≥ 30 blinks at
> 1 s and plays a Web Audio tone every 30 s until acknowledged or muted (a mute
> covers the current alarms only); a sign-in or reload treats every existing
> unacknowledged alarm as unseen. The API gains `locationId` on
> `GET /api/v1/alarms` and `/alarms/summary` (a subtree through
> `expandLocationSubtrees`), `state=unacknowledged` (rank, then newest; no
> cursor) and `minSeverityRank` on the list, and `unacknowledged` per summary
> row; `alarmListItemSchema` gains `severityRank` and `locationName`. No
> migration, no dependency, no new location type ("Estate" is the existing
> `/control-room` page). Verified on AWS 2026-11-13, the tone by the owner.
> And **maintenance windows that suppress alarms** (**ADR 0131**, row
> `F4.359`; plan #1299, PRs #1300–#1306, closed #1307). An admin creates a
> window (reason, start, end at most 7 days later, extendable; targets: assets,
> locations with their subtree, or single rules; an optional work-order or
> schedule link) on `/admin/maintenance-windows` or through
> `/api/v1/maintenance-windows` (`GET`, `POST`, `POST :id/extend|end|cancel`).
> While a window covers an alarm it is **suppressed** (`bms.alarms.suppressed_at`,
> `suppressed_by_window_id`, migration `0152`): listed and kept in the history,
> but with no bar count, popup, tone, notification or escalation. `rtu_comms`
> alarms are covered; `ingest_host` alarms never are. At the end every
> still-active suppressed alarm returns as new (`unsuppressed_at`): the bar
> treats it as unseen, its withheld raise notification is sent, and escalation
> counts from the return. A "Maintenance" badge marks suppressed alarm rows and
> covered assets (the asset panel, `/asset-history`, the generated site card,
> an asset dashboard's header); the bar shows a "Maintenance N" pill. The
> Copilot can propose the four window writes (**ADR 0099 Amendment 19**).
> And **organization, location, asset group and asset filters on the Alarm
> Centre and the Rule Engine** (**ADR 0132** with four build notes, row
> `F4.361`; plan #1310, PRs #1313, #1315, #1318). `GET /api/v1/filter-options`
> lists the organizations, locations (with `parentId` and `organizationId`),
> asset groups (with member `assetIds`) and assets the caller can read; the
> alarm list gains `severity` (list only) and `assetGroupId` (list and
> summary); `GET /rules` takes `organizationId`, `locationId` (subtree),
> `assetGroupId` and `assetId`, filtered on the server. Every parameter only
> narrows. `/alarms` and `/rules` show the shared `ScopeFilterBar` with the
> filter in the URL; `/alarms` also gets Severity and a State dropdown (All /
> Active / Suppressed) in place of "Suppressed only". No migration, no
> dependency.
> And **slab utility tariffs and the monthly energy bill** (**ADR 0134** with
> Amendments 1–2, row `F4.365`, PR #1327). The owner's India tariff workbook
> (Rate Chart: 316 categories, 461 slabs) is imported by
> `pnpm --filter api tariffs:import <file> [--out] [--apply]` into the committed
> snapshot `packages/db/src/tariff-catalog.json`, which `db:seed` upserts into
> the global `bms.tariff_categories` / `bms.tariff_slabs` (migration `0154`).
> `bms.location_tariffs` (migration `0155`) maps a location to a tariff line
> with its billing meter and sanctioned load; `bms.org_tariff_categories` /
> `bms.org_tariff_slabs` hold an organization's effective-dated revisions and
> `custom:` lines. `EnergyBillService` bills a month from the billing meter's
> `kwh_total`/`kvah_total` delta (telescopic slabs, fixed/demand, wheeling;
> kVAh estimated from kWh ÷ `pf` and flagged); `EnergyRateResolver` prices a
> mapped site's cost reads per local month (month-to-date with the fixed charge
> prorated), fails closed and never falls back to `energy_tariff_per_kwh`.
> Routes under `apps/api/src/tariffs/`; screens Admin → Tariffs, the location
> Tariff page and the site Energy view's Monthly bill card. Duty, FPPAS, ToD,
> PF rebates and asset-level mapping are follow-ups (`F4.366`–`F4.372`). No
> dependency.
> And **per-organization energy features and the location card's first
> figure** (**ADR 0133** with Amendment 1 and six build notes, row `F4.364`;
> plan #1325, PRs #1329, #1330, #1331, #1335). Migration `0153` adds
> `bms.organizations.energy_features` (`auto`/`on`/`off`) and
> `card_primary_metric` (`auto`/`kw`/`health`/`critical_alarms`/`none`), both
> `auto`. `resolveLocationEnergy` (`apps/api/src/dashboard/energy-features.ts`)
> decides per location: `auto` shows energy when an active asset has a `kw`
> value in the last 30 days, and the card's `auto` figure is kW then, otherwise
> the ADR 0050 health % of the location's own assets (`—`, never `0`, when
> nothing is scored). A no-energy site's third section reads **Trends** with no
> Energy sub-tab, and its Total load tiles are not drawn. No dependency.
> And **its follow-ups** (**ADR 0133 Amendment 2** with plan-gate rulings Q1–Q7
> and build notes, row `F4.375`; plan #1339, PRs #1341, #1342, #1343, #1345,
> #1347): the estate ribbon's Total load sums only locations whose energy is
> shown, and is not drawn when none is; a widget whose every binding is exactly
> `kw` is not drawn on a no-energy site page or wall (never in the viewer or
> builder); an `organization_admin` changes the two settings for their own
> organization through `PUT /admin/organizations/:id/energy-settings`; the
> freshness fixtures no longer depend on the hour boundary. No migration, no
> dependency.
> And **state labels for switching points, managed in the portal** (**ADR 0088
> Amendment 3**, #1026, and **ADR 0099 Amendment 13**, #1027; row `F4.309`;
> PR 1 #1034, PR 2 #1036, PR 3 #1038; this sweep merges last).
> `GET|POST /api/v1/admin/point-key-states` and `PATCH|DELETE /:id` write
> `bms.point_key_states` for the global `admin` only (reads too), on `fleetDb`
> in one transaction with an organization-less audit row (an edit's payload is
> `{ from, to }`); `bms_tenant` keeps no write grant and no migration was
> needed. The 7 rows of `POINT_KEY_STATE_SEED` (exported from `@bms/db`) are
> seed-owned and read-only: a `PATCH` or `DELETE` of one, or a `POST` of a
> seeded pair, is 409. `GET /vocabularies` carries a required `switchingStates`
> list for every signed-in user, and the state legend draws each distinct label
> and tone once with the mimic's switch glyph. The "State Labels" page sits
> under Reference Data after Point Keys. The copilot gains `pointKeyState.create`
> and `pointKeyState.update` (a new `pointKeyState` target that refuses a seeded
> row at propose; no delete) and the read tool `list_point_key_states`, which
> answers as many rows as fit its budget (`fitFleetListResult`) with
> `truncated`; the propose-tool budget is 94,000.
> And **adopting a template-less asset onto a template version, and a New key
> in the calculated-point pickers** (**ADR 0109 Amendment 1**, accepted
> 2026-11-05; rows `F4.312` and `F4.313`; `F4.312` PR 1 #1017, PR 2 #1023,
> PR 3 #1028; `F4.313` #1014 and its follow-up #1021; this sweep merges last).
> `POST /admin/asset-templates/:id/adoption-preview` and `/:id/adopt` (body
> `{ assetIds }`, 1-25 template-less assets of the version's organization, all
> or nothing; access is migrate's) pin the assets to one **published** version
> of their own organization and the same domain, in one transaction for the
> batch: an asset point whose key the version declares as measured keeps its
> wiring and history (a `computed` row on such a key is refused), a measured
> point the asset lacks is added `unmapped` (an optional one whose source key
> cannot be resolved is skipped), a row the version does not declare stays as
> it is, and a standalone calculated point the version declares as derived
> becomes the asset's override (ruling 8). The version's seeded alarm rules
> and default dashboards are written as `instantiate` writes them; its derived
> points and KPIs reach the asset through the pin; no maintenance plan is
> written (`instantiate` writes none). The plan is re-computed at apply and
> any refusal is a 409 that writes nothing; the reasons are
> `templateAdoptionRefusalReasonSchema` (`packages/shared/src/contracts/
> template-adoption.ts`), among them a standalone point the version does not
> declare, a unit mismatch, an asset already pinned and a derived key held as
> another kind, each naming the asset code (and the key, for a point). No
> migration. **Release back to no template stays out of scope (A7):** adoption
> is one-way; later changes go through migrate. Copilot, **per ADR 0099
> Amendment 12** (PR 2): `assetTemplate.adopt`, a red Confirm card on `adopt`
> (no new `DELETE`). Web (PR 3): **Adopt a template** on a template-less asset
> page and as an asset-list bulk action. **New key** (`F4.313`, web only): the
> key picker of **Add calculated point** and of the bulk wizard offers it to a
> global administrator only; the formula is checked first, then
> `POST /admin/point-keys`, then the point (two writes; a refused point leaves
> the key in the catalog). The picker lists only the asset's domain (plus keys
> with no domain) until **Show all keys**, with a search, and
> `GET /admin/assets/:id`
> carries `domain`; since `F4.315` New key writes the asset's domain (a
> pre-filled text field). The copilot keeps one card per change (`pointKey.create`,
> then `calcPoint.set` or `.createBatch`).
> And **the tool-calling onboarding agent loop** (**ADR 0090** with
> **Amendment 1**; row `F3.21`, merged 2026-10-03 in #705, squash `9ff272e1`;
> the ADR in #702 and the amendment in #703). It amends ADR 0011 decision 1:
> the onboarding chat runs a model over **17 tools** (24 since ADR 0091, 29 since ADR 0095; both below) that edit the session
> draft (`onboarding-agent-tools.ts`, `onboarding-agent-loop.ts`), at most 8
> tool calls, 45 s and 20 history messages per turn. **The model never
> commits:** the user commits with the Commit button (the existing path, no
> proposal needed) or by typing the exact phrase `confirm commit`, which
> commits only the draft that `propose_commit` proposed: `_commitProposal`
> binds it to a SHA-256 of the draft, and
> `OnboardingCommitService.commitProposed` re-checks the hash on the session
> row locked `FOR UPDATE` and refuses a changed draft with
> `PROPOSED_DRAFT_CHANGED`. **Since `F3.86` (2026-10-13) the typed phrase is
> retired:** `confirm commit` is an ordinary message, and a commit happens
> only through the hash-bound `POST /api/v1/admin/onboarding/sessions/:id/commit`
> (`draftHash` required since #833)
> — the drawer's commit wizard (the Commit button) or the copilot's
> `onboarding.commit` Confirm card. Each draft change the agent makes, and since
> `F4.135` each refused draft write (`Not applied: <tool>`), writes an
> `action` message, a fourth `role` in `onboardingChatMessageSchema`. Three
> providers sit behind one port: OpenAI, OpenRouter (the `openai` package at
> its base URL) and Anthropic (`@anthropic-ai/sdk`, imported dynamically).
> `LlmResolver` (`apps/api/src/llm/llm-resolver.ts`; named
> `OnboardingLlmResolver` until `F3.85` moved it, #803) picks one per turn: an organization's own row in
> `bms.organization_llm_settings` (migration `0100`) wins, `off` there means
> the guided mode, and an organization row never uses the platform key; with
> no row, `LLM_PROVIDER` and its key and model in `.env` are the platform
> default. **Since `E1.9c`** (ADR 0135 Amendment 8 decision 4) its
> `resolveForFindings` picks the model for the ML findings paragraph only,
> and reads two optional variables, `ML_FINDINGS_LLM_PROVIDER` and
> `ML_FINDINGS_LLM_MODEL` (§4.3). With no provider the rule-based path
> answers with no notice; on a
> provider error, or an incomplete organization row, it answers with a notice.
> **Since `F4.267` (ADR 0090 Amendment 3, #880)** a setting may also name a
> vision model (`vision_model`, migration `0111`; `LLM_VISION_MODEL` for the
> platform default) on the same provider and key: the resolver uses it only
> for a copilot turn that carries a PNG, JPEG or WebP — a PDF or an `.svg`
> stays on the main model — and the Test button checks both models.
> **Since `F4.135` (ADR 0090 Amendment 4, #908 `8db60811`)** a refused call of
> one of the 17 draft-write tools (`DRAFT_WRITE_TOOLS`) adds a code-written
> `action` line on the agent path — `Not applied: <tool>`, plus ` (field: …)`
> or ` (fields: …)` for a schema refusal, at most ten paths, each walked down
> the tool's own schema so an undeclared segment (a record key) is `*` and the
> line carries no argument value. A guard or tool refusal names the tool
> only; the guided mode and the copilot keep their own lines, and the undo
> checkpoint's label leaves the line out.
> The setting has its own admin page and route group,
> `/api/v1/admin/organizations/:orgId/ai-assistant` (§4.7's sixth gate). Next
> under ADR 0090: `F3.22` is built under ADR 0091, and `F3.23`–`F3.27` (Track E)
> are built under ADR 0092–0095 and ADR 0090 Amendment 2 (both below).
> And **user, access-grant and asset-group administration** (**ADR 0089**, #693
> `91be9e70`; row `F3.78`, merged 2026-10-03 and 2026-10-04 in #696 `7c991951`,
> #704 `e6a391e1`, #711 `100346da` and #712 `311711a1`). It narrows one clause
> of §6: **account administration through the Keycloak Admin REST API** — create,
> edit, deactivate, a temporary password and the realm-role mirror — is
> promoted. MFA (`F4.13`), SSO federation, self-service sign-up and identity
> governance stay out of scope. **Identity:** migration
> `0098_user_administration.sql` (journal idx 100) adds `bms.users.disabled_at`,
> a unique index on `lower(email)` and on `oidc_subject` (the column itself is
> from `0010`, and nothing wrote it before), the `CHECK` that an `admin`, and only an `admin`, has a
> `NULL` organization, a column-level `INSERT` on `bms.users` that leaves out
> `password_hash`, and `FORCE` row-level security on `bms.user_location_access`
> and `bms.user_asset_group_access`. **A token is joined to its row by
> `oidc_subject`, not by email:** `JwtAuthGuard` accepts only tokens whose `azp`
> is `OIDC_CLIENT_ID` (required under OIDC, no default), links the row of a token whose
> `email_verified` claim is true to its subject **once**, and refuses a row with
> `disabled_at` set (401). A trigger refuses a change to a committed subject
> unless `current_user` is a superuser, so a pool role cannot re-point a row. A
> deactivation also sends `NOTIFY bms_user_disabled`, which each API process
> turns into a disconnect of that user's sockets (`SocketRegistry`,
> `UserDisabledListenerService`), and the report dispatch skips a schedule whose
> owner is disabled. **`KeycloakIdentityAdminClient`** (`apps/api/src/identity/`) is a
> confidential service-account client, `bms-api-admin`, with `manage-users` and
> `view-users` only, over global `fetch` with a 10 s timeout on every request;
> its secret comes from each host's `KEYCLOAK_ADMIN_CLIENT_SECRET`, never from
> the realm file, and the `keycloak-provision` Compose job and
> `docs/runbooks/keycloak-user-administration.md` set it. Keycloak keeps its data
> on the `bms-keycloak-data` volume. **Routes:** `UsersAdminController`
> (`/admin/users`: list, create, edit, deactivate, reactivate, temporary
> password) and `/admin/users/:id/grants`, for `admin` and
> `organization_admin` (§4.7's seventh gate). Create writes Keycloak first, with
> the account disabled, then the row, then enables it, and undoes the Keycloak
> user by the id it parsed if the row fails. With Keycloak unconfigured every
> account write (create, edit, deactivate, reactivate, temporary password) is
> 503; in the local auth mode it is 409 and the account screen is read-only.
> Grant writes touch only the database and are served in both cases. `demo-users-seed.ts` leaves a linked user's row and grants alone.
> **Asset groups** gain `POST /admin/asset-groups`, `PATCH
> /admin/asset-groups/:id`, `POST /admin/asset-groups/:id/members` and `DELETE
> /admin/asset-group-members/:id`; the code is fixed after create, and **no route
> deletes a group** (ADR 0089 decision 13). **Web:** *Users & Access* is a
> Master Data area at `/admin/users` (`pages/admin/users-page.tsx`), and
> `/admin/asset-groups` has the editors. Not built, by ruling: a password email,
> a reassign route for a paused schedule, and a group delete.
> And **the onboarding agent onboards asset templates** (**ADR 0091**, #717
> `d7b6bdcf`; row `F3.22`, merged 2026-10-04 in #720 `2735b52b` and #724
> `40384388`). It amends ADR 0090 ruling 7 and decisions 4 and 8 and ADR 0015
> §8, and promotes nothing out of §6. **PR 1** gave template create, publish
> and instantiate transaction-aware cores (`asset-templates-write-core.ts`,
> `-write-guards.ts`, `-instantiate-core.ts`, `-instantiate-guards.ts`):
> `createInTransaction`, `publishInTransaction` and `instantiateInTransaction`
> take the caller's `tx`, and each route is a thin wrapper that opens
> `withTenant` and calls its core, with no change of behavior. **A guard
> change goes into the core**, or the chat and the routes diverge;
> `tests/f3.22-template-cores.test.ts` pins where the guards live. By owner
> ruling the instantiate core keeps two named `fleetDb` reads (the miss probe
> that tells "another organization" 400 from "not found" 404, and the
> estate-wide asset-code read); every other guard reads on `tx`.
> `VocabulariesService.list` and `assertAssetDomain` take an optional
> executor, and the cores pass their `tx`, because a read on the tenant pool
> from inside `withTenant` waits on a second connection of the same pool.
> **PR 2:** the draft gains `templates[]` (an authored entry with measured
> points only and an optional `assetType`, or a stock entry `{ stockCode,
> patterns? }`) and `assets[].template` (`{ code, version?,
> sourceDataKeyVars? }`, an RTU of the same draft only). The agent has **24
> tools**: `list_templates`, `get_template`, `list_stock_templates`,
> `add_template`, `import_stock_template`, `remove_template` and
> `add_template_assets` joined the 17 (`onboarding-template-tools.ts`), and the
> three template writes join `CREDENTIAL_CHECKED_TOOLS`. **A commit creates,
> publishes and instantiates in the one `commitWith` transaction**, by either
> door — the Commit button (no proposal) or the copilot's Confirm card
> (`confirm commit` before `F3.86`)
> (`onboarding-commit-templates.ts`, which writes nothing itself and calls
> the three cores), after `assertCanAuthor` for a draft that holds a template;
> the instantiate bounds (200 assets, 8,000 point rows, 2,500 rule rows,
> 8,000 widget rows) apply to the sum over the commit. `propose_commit` names
> each publish as `will publish <code> v1 (cannot be edited afterwards)` with
> the counts instantiation will create; on the Commit button path no proposal
> exists, and the web preview is what shows the templates. The commit response gains
> `templateIds`, `templatedAssetCount`, `templatedAssetPointCount`,
> `seededRuleCount` and `dashboardCount`. The web preview
> (`lib/onboarding-draft-summary.ts`) lists each template and templated
> asset. By owner ruling the guided mappings branch maps onto the first asset
> with no template. Deferred: template content (alarms, KPIs, dashboards) in
> chat, template assets on a committed RTU or location and gateway-less
> assets, new versions and migrations from chat. Rule-based parity (`F3.27`)
> and retrieval (`F3.26`), first deferred here, are delivered under Track E
> (below).
> And **Track E: the agent declares point keys, maps source tags, reads the
> organization's inventory, checks protocol config, and can undo a step**
> (rows `F3.23`–`F3.27`, all merged 2026-10-07; the ADRs in #754 `3b4f8a7f`:
> **ADR 0092**, **0093**, **0094**, **0095** and **ADR 0090 Amendment 2**;
> closure #761 `a8fe4c98`). Build order: `F3.27`, `F3.25`, `F3.23`, `F3.26`,
> `F3.24a`. It promotes nothing out of §6, and the agent stays inside the
> scoped onboarding wizard. **`F3.27`** (#755 `c658156a`, Amendment 2): after a
> provider error the fallback turn **writes nothing** and answers with the
> unavailable notice and the step prompt; guided prompts name only inputs the
> code parses; **guided writes go through the tool registry** (`guidedWrite`
> over `runTool`), so they have the same caps, schemas, credential refusal and
> action lines as the agent path; `onboarding-guided-coverage.spec.ts` fails
> when a tool in `TOOL_DEFINITIONS` is neither guided-covered nor agent-only,
> so **a new agent tool must be classified there** — and since `F4.135` also
> in `DRAFT_WRITE_TOOLS` or `NON_DRAFT_WRITE_TOOLS` (`onboarding-agent-tools.ts`),
> which `onboarding-agent-loop.spec.ts` holds cover the registry. **`F3.25`** (#756
> `e59140ec`, ADR 0094): migration `0101_onboarding_session_checkpoints` adds
> the nullable `onboarding_sessions.checkpoints` jsonb, a ring of the last 10
> pre-turn draft snapshots under a byte bound; a PATCH or the Excel upload
> clears it. `POST /api/v1/admin/onboarding/sessions/:id/rollback` is bound to
> a checkpoint id and the draft hash and re-checks it under `FOR UPDATE` (409
> and no write on a mismatch); `_secrets` stay; the phrase `undo` works in both
> modes and the model has no undo tool. `confirm <step>` labels work on the
> agent path (no state change). The 25th tool, `suggest_replies`, is
> agent-only; code drops `undo` and a credential-like reply (and, before
> `F3.86`, `confirm commit`).
> **The chat write is not hash-bound across two tabs** (`F4.227`, open): a
> turn that loaded the row before a rollback can still write after it.
> **`F3.23`** (#757 `d487e924`, ADR 0092; closes `F4.119`): **one mapping
> predicate** serves the tools and the validator, so an unresolved point key, a
> duplicate `(assetIndex, pointKey)` or `(assetIndex, sourceDataKey)` and a
> templated asset are refused at tool time and at validation. Tools
> `add_point_keys` (up to 100), `map_points` (up to 200, one asset, all or
> none) and `get_asset_points` take the registry to 28. A unit or domain
> contradiction of a declared key is still refused only at the final confirm
> (`F4.225`). **`F3.26`** (#759 `85c7fba5`, ADR 0095): `find_existing`, a
> tenant-only read tool (`location`, `rtu` or `asset`, 100 rows, exact
> `total`; it never reads `rtu_connection_configs.config` or a credential),
> and `list_point_keys` gains domain and unit filters with in-use keys first;
> the registry is **29 tools**. **`F3.24a`** (#760 `7e1cf1e8`, ADR 0093): **the
> protocol catalog is code** in `@bms/shared/ingest`; no migration ever created
> `bms.protocol_catalog`, so `listCatalog` read empty in every chat, and the
> never-created table is **removed from the Drizzle schema** (ADR 0043
> decision 5 amended). The MQTT config and device schemas moved to shared:
> ingest, `validate_draft`, `add_rtu` and `update_rtu` read one schema, and a
> draft MQTT config with a `rejectUnauthorized` key is refused. A protocol with
> no adapter is accepted as config only, not ingested, and the reply says so.
> **`F3.24b`** (#894 `09836994`, **ADR 0103** and its Amendment 1): **live
> device discovery over MQTT**. The API worker runs a bounded, read-only job
> (`mqtts` and `rejectUnauthorized: true` always, its own client id,
> `<prefix>/#` only, 60 s default, 120 s maximum, never publishes) behind an
> SSRF guard that checks every resolved address, the worker's own subnets and
> both compose files' service names; the result is `_discovery` in the draft.
> A model never starts a connection: the copilot's `propose_discovery` card
> (bound to the RTU's host and port) or the drawer's Discover button does,
> and `get_discovery_results` reads it — the registry is **31 tools**. After
> that read, code limits the turn's writes to the discovered devices, adds
> one RTU per device with the credentials copied by code, and stamps
> `source: "discovery"`. The RTU must have credentials (owner ruling
> 2026-10-19). OPC-UA, SNMP and REST discovery stay with `F1.4` / `F1.5`.
> And **Track B: what a template declares now reaches the asset it pins**
> (rows `F2.24`–`F2.33`, all merged 2026-10-09; the rulings in #778
> `a5de22e5`; closure #786 `6a184d48`). It promotes nothing out of §6.
> **`F2.24`, `F2.30`** (#779 `fc2ab4ff`, ADR 0056 Amendment 3 part C): the
> version delta carries `measuredMetadataChanged[]`, so a bump that moves only
> a metadata default previews it; `migrate` re-runs `validateMergedPointMetadata`
> on each stored override against the **target** version's defaults in
> `buildPlan`, and an inverted pair is `metadata_override_invalid_on_target` —
> 409, and no pin moves. The template-migration DTOs moved to
> `contracts/template-migration.ts` and their derivations to
> `src/types/template-migration.ts` (§4.8). **`F2.26`, `F2.28`** (#780
> `1339bc04`, part B): the export adds a read-only `TEMPLATES` sheet that the
> import ignores, and the `MAPPINGS` header is tolerant — known columns in any
> order; an unknown, blank-between, duplicate or missing one is
> `header_mismatch` (decision 7's exact-header rule is replaced). **`F2.25`,
> `F2.27`, `F2.31`** (#782 `823e3c7d`, part A): the asset-point DTO carries
> `templateDefaults`, and the list shows the effective value with an
> "inherited" marker; the Add/Edit dialog has a location-scoped RTU select and
> sends only the fields that changed. Open: `F4.237` (the dialog cannot clear
> `sensorCode` or `unit`).
> **`F2.29`** (#783 `8d79a28e`, **ADR 0039 Amendment 1**): migration `0102`
> adds `bms.assets.source_data_key_vars` (nullable `jsonb`, a CHECK that it is
> an object), written once at instantiation — the onboarding commit shares the
> insert — without `asset_code`, with no PATCH field and not on the DTO.
> `migrate` resolves a patterned measured addition from the stored variables
> plus `{asset_code}`, set last, and the mapping-sheet pre-fill substitutes the
> same set. An asset built before `0102` stores `NULL` and a richer token is
> still refused for it, with a message that says why; there is no backfill.
> **`F2.32`** (#781 `6b52f5f7`, **ADR 0058 Amendment 3**; seed data only, the
> `ESKOM` organization): the health seed writes one `BASELINE-<DOMAIN>-<ROLE>`
> per seeded class (the asset's `min(role)`, hyphens as `_`) from that class's
> own keys, with the domain baseline's health content, and pins roled assets to
> it, so the rule picker offers a transformer only transformer keys;
> `BASELINE-<DOMAIN>` stays the fallback for an unroled asset, and the PUE
> incomer copies from the `incoming-supply` role template. A database seeded
> earlier re-pins **once** — in the run that inserts the role templates, and
> only from `BASELINE-<DOMAIN>` version 1 — so an operator's later pin stands; a
> warm database keeps its old `BASELINE-ELECTRICAL-INCOMER` version 1. A
> re-pinned asset is on another template code and cannot be migrated back.
> **`F2.33`** (#784 `065531a8`, **ADR 0097** and its **Amendment 1**): a
> template KPI is evaluated — `v1`, `v2` and `v3` — at read time by
> `GET /api/v1/assets/:assetId/kpis` behind `canReadAsset`, shown as a card
> beside the asset health card; nothing is written, cached or scheduled.
> `windowMinutes` (15 by default, 60 at most) is the staleness budget, a `v2`
> aggregate fails closed and reports an `excluded` count, and each item
> carries the value, a closed `state`, `inputAsOf`, `excluded` and
> `memberCount` — never a member's id or code or a per-member list, though a
> qualified-reference or one-member KPI's value is that asset's reading
> (Amendment 1). The scheduler's input assembly moved to
> `calc/calc-input-assembly.ts`, which both hosts call (a named carve-out).
> And **locations form a tree of any depth** (`F2.10`, **ADR 0098** and its
> **Amendment 1**; accepted in #788 `52c52d8e`, built in #789 `fdf92edc`, #790
> `8d720039` and #791 `0d01d646`, closed in #792 `3cee4837`), built without the
> client's site list (`C22a`): the client's nodes are data an administrator
> enters, and no release is needed. It promotes nothing out of §6. Migration
> `0103` adds `bms.locations.parent_id` (`NULL` is a root, and every existing
> row stayed one), the composite same-organization FK `(parent_id,
> organization_id) → (id, organization_id)`, a not-self CHECK and the
> `locations_tree_guard` trigger (§4.4), which refuses a cycle, a depth above
> `LOCATION_TREE_MAX_DEPTH` (8, a root is 1, declared once in `@bms/shared`)
> and a break of the bottom-up rule — no active node under an inactive parent,
> no deactivation over an active child. It also seeds four location types
> (`campus`, `township`, `building`, `plant`). **A location grant covers its
> subtree, for read and for manage** (ADR 0018's descendant rule):
> `scopeFromSource`, `writableLocationIds`/`canManageLocation` and the
> report-file read scope answer from one closure (§4.7), walked only in
> `apps/api/src/auth/location-tree.ts`; the exact-closure tripwire in
> `location-tree.integration.spec.ts` replaced `assertLocationManagementIsFlat`.
> Only an organization-level administrator creates or moves a node (`PATCH
> /admin/locations/:id { parentId }`, audited `master.location.move` with both
> parents); asset and RTU create and reactivate, and an asset `PATCH` that
> changes `locationId`, refuse an inactive node (409 `location_inactive`).
> `/auth/me` and the admin location DTOs carry `parentId`, `null` where the
> caller cannot read the parent. A consumer reads a node as its **current**
> subtree: the health summary's `locationId` filter, the two `sustainability.*`
> entries on a location dashboard (`by_location` gains `groupDepth`, amending
> ADR 0072 decision 2) and a report schedule's `location_ids`, expanded at
> render (amending ADR 0071 decision 7); calc parameters resolve nearest-first
> along the ancestors (amending ADR 0070 decision 2). A map pin is a leaf or a
> node that holds an active asset, and `GET /map/sites?parentLocationId=`
> narrows the pins to a subtree (amending `F3.79` ruling 4); `/map` and the
> Control Room organization map read the one route. The web shows the tree on
> the admin locations page with a move dialog that names the gained
> ancestors' schedules, in `HierarchyFilterBar`, the calc-parameter and
> schedule pickers and the template widget editor's `groupDepth`, and as a parent filter
> on both maps. Unchanged: `@site` and ADR 0055 decision 12, one site control
> room per node, the asset group as the subsystem. Raised: `F4.239` (asset
> parent/child), `F4.240` (a campus control-room view), `F4.241` (no composite
> FK from `bms.assets` to its location's organization), `F4.242`.
> **Amendment 2** (`F4.243`, #926 `b75b74f5`) reverses Drafter choice 7:
> onboarding places the new node under a parent it names by code (below).
> Next: `F4.160` is open (of the three spec files the row names, two remain,
> `dashboard-builder-page` and `dashboard-builder-edit-page`, because `F3.70`
> took the overview spec off `AppShell`); `F4.161` is closed (#578).
> And **a Playwright end-to-end layer** is built (**ADR 0100**, `F4.7`,
> #819 `731ccf31`): `apps/e2e` runs five critical paths against the built
> bundle and the API in local auth, on the `e2e` pull-request label only
> (§4.6).
> And **a site-wide copilot for administrators** is promoted (**ADR 0099**,
> accepted 2026-10-10 in #797 `1de15f33` after twenty owner rulings; rows
> `F3.85`–`F3.87`). **`F3.85`, release 1, is built**: fourteen PRs from #802
> `381bf200` to #815 `32fab953`, 2026-10-10 to 2026-10-12, with
> **ADR 0099 Amendment 1** (two usage counters, the organization's day
> boundary) in #805 `eb85237e`; **Amendment 2** (a draft onboarding session is
> resumed from the dock, and one untouched for 30 days is erased by the purge
> tick; `F4.255`) in #837 `d00ead32`. **`F3.86`, release 2, and `F3.87`, release 3, are built, and so are
> Amendments 4–7 (`F4.245`, `F4.247`, `F4.244`, `F4.249`), the read-tool
> rows `F4.274`–`F4.277`, and release 4 (`F4.278`–`F4.284`, Amendment 8 and
> ADR 0106) (all below).**
> It promotes §6's general copilot item for `admin`, `organization_admin`,
> `location_admin` and `asset_group_admin` only; operators and viewers get none. It answers
> read-only questions within the user's own read scope and proposes admin
> writes from an action catalog in `packages/shared/src/copilot/`; the model
> never writes — the server validates a proposal against the existing Zod
> contract and stores a pending change, and on Confirm the browser sends the
> real REST call with the user's own token (`X-Copilot-Change`, claimed
> atomically by a global interceptor), so every controller check, RLS policy
> and audit write runs unchanged. One API write = one Confirm; no hard delete
> except a grant revoke, a group-member removal or (Amendment 11) a standalone
> calculated point's `calcPoint.delete`; never the global `admin`
> role. Per-user history (30 days, per-user RLS, no `bms_fleet` grant), an
> availability chain (organization switch → role switches → named exceptions;
> a new organization starts off), daily usage limits, and ADR 0090
> Amendment 1's key rule kept for every organization. The onboarding agent
> became a copilot skill in `F3.86` (below). As built: the generic LLM core moved out
> of onboarding to `apps/api/src/llm/` (#803) and onboarding wraps it; the
> module is `apps/api/src/copilot/`; the release-1 write bodies moved to
> `packages/shared/src/contracts/*-writes.ts` (#802, #813; `F3.86` added the seven master-data bodies `location`, `rtu`, `asset`,
> `point-key`, `asset-point`, `site-control-room-view` and `site-layout`, #822;
> `F3.87` added the nine `mimic-layout`, `mimic-symbol-library` and
> `asset-role` bodies, #869;
> `F4.254` moved the instantiate body to
> `contracts/asset-template-instantiate-writes.ts`, #838); the schema is
> migrations `0104` (the availability switches), `0105` (the history and
> pending-change tables) and `0106` (the two daily counters and
> `bms.organizations.timezone`); later columns: `0107`
> (`copilot_conversations.onboarding_session_id`), `0110`
> (`copilot_org_settings.attachments_enabled`) and `0115`
> (`copilot_pending_changes.precondition`, `F4.247`) and `0116` (the
`operational` risk class in `copilot_pending_changes_risk_check`, `F4.284`); the
> history tables bind to `app.current_user`, which `withUser` sets (§4.4). The
> web mounts the dock in `layouts/app-shell.tsx`, and every catalog wizard
> renders `components/wizard/wizard-shell.tsx`. Gates (seven `tests/` files):
> `tests/f3.85-copilot-access-schema.test.ts`,
> `tests/f3.85-copilot-history-schema.test.ts` and
> `tests/f3.85-copilot-usage-schema.test.ts` (the three migrations);
> `tests/f3.85-copilot-interceptor-wiring.test.ts` (the `X-Copilot-Change`
> seam: no global pipe, the global interceptor, the middleware on every route,
> CORS for the header, the `./copilot` subpath);
> `tests/f3.85-audit-via-mark.test.ts` (the `via: "copilot"` audit mark, and
> since `F4.257` a complete ledger: every audit-service file under the
> catalog directories is a `CATALOG_WRITERS` or a `NOT_CATALOG_WRITERS` row,
> each NOT row tied to the excluded route that alone reaches its audit call);
> `tests/f3.85-catalog-coverage.test.ts` (the catalog against the controllers
> it covers); and `tests/f3.85-stepper-coverage.test.ts` (every catalog entry
> is the `entry` of a `WizardShell`).
> **`F3.86`, release 2, is built** (#822–#831, closure #832, 2026-10-12 to
> 2026-10-13), with no ADR amendment. **Onboarding is a copilot skill:**
> "Onboard a site" in the dock, or "Onboard with AI" on the organizations
> page, opens the dock with the skill started
> (`components/copilot/onboarding-skill-panel.tsx`; the draft drawer, commit
> wizard and chips are in `components/onboarding/*`). The
> `/admin/organizations/:orgId/onboarding` page and route, `POST
> /admin/onboarding/sessions/:id/chat` and the typed `confirm commit` are
> retired. **Ruling Q4:** onboarding is now a copilot skill. An organization
> whose copilot switch is off (the default for a new organization, ADR 0099
> ruling 15) has no onboarding until a global administrator turns the switch
> on; every onboarding turn counts against the organization's daily copilot
> limit (decision 11). The seed turns the demo organization on. Master data
> (locations, RTUs, assets, asset points, asset groups and members, point
> keys, users and grants, the two site views) are catalog entries with
> stepper wizards and, since `F4.254` (#838 `8316dadc`, #841 `63cd7450`, #843
> `181c4172`), so are asset templates: `catalog/asset-templates.ts` holds
> `assetTemplate.create`, `.update` and `.publish` (both moved from `kpis.ts`
> in #838), `.draft`, `.archive`, `.importStock` and `.instantiate` (target kind
> `assetTemplateDeploy`, the route's deploy authority, which admits a
> `location_admin` on a site it manages), and, since ADR 0099 Amendment 12
> (`F4.312`), `.adopt` (migrate's authority; red). `migrate`,
> `seeded-rules/reapply`, `default-dashboards` and `migration-preview` stay
> manual for good, each with a permanent reason (`F4.254` ruling 2), and so
> does the asset-point
> `bulk-update` (`MULTI_TARGET`; ruling 3).
> **`F4.255`** (ADR 0099 Amendment 2; #840 `49785d5c`, #839 `3f01ca8c`, #842
> `300578c9`): `GET /api/v1/admin/onboarding/sessions?organizationId=…` lists
> an organization's open drafts. With no `organizationId` it lists an
> `organization_admin`'s home organization, capped at 50
> (`ONBOARDING_DRAFT_LIST_LIMIT`); a global administrator must name one (400). The
> read never selects `draft`, so `_secrets` never leave the query. `POST
> …/copilot/conversations/:id/skills/onboarding` takes an optional
> `sessionId`: a resume binds that draft after the start's checks, unbinds the
> caller's own other conversations from it, and their open `onboarding.commit`
> cards are rejected. `createSession` writes `created_by`. End onboarding keeps
> the draft. The dock shows `OnboardingDraftPicker` (Resume, Start new) while
> the conversation runs no skill. The `copilot-purge` tick deletes each
> `draft` session with no update for 30 days (per organization, in
> `withTenant`), together with its `_secrets` and checkpoints. A committed
> session is never purged, and holds no `_secrets` since `F4.258`.
> **`F3.87`, release 3, is built** (**ADR 0099 Amendment 3**, owner rulings
> Q1–Q8, #865 `e19aedd9`, 2026-10-15; nine PRs #868–#876, 2026-10-15 to
> 2026-10-16, plan `docs/plans/f3.87-admin-copilot-release-3.md` §15 *As
> built*): catalog entries for mimic layouts, symbol libraries, the multipart
> `mimicSymbol.upload` (a two-stage Confirm: the global interceptor claims and
> compares the path, a route-stage interceptor after multer hashes the fields
> and the file's SHA-256) and `assetRole.create` (global admin only; the
> layout `DELETE` and the asset-role `PATCH` stay excluded); a layout is
> drawn by conversation as one whole body on one card with a drawn preview,
> and a stale `version` gives 409; binding cards follow an applied layout.
> **Attachments:** up to 3 files per message (PNG, JPEG, WebP or PDF, or an
> `.svg` as a symbol candidate; magic-byte checked; **10 MB together**, owner
> ruling 2026-10-16, so a turn fits the proxies' `client_max_body_size 10m`)
> go to the turn's own key and model as native content parts (an `.svg` as
> its parser's summary, never a part), on plain conversations bound to one
> organization only, every refusal before the turn is counted, and no image or PDF bytes are
> stored (the message row keeps a placeholder with the SHA-256; an attached
> `.svg` for a symbol upload is the one stored exception, for 15 minutes).
> They need the per-organization switch
> `bms.copilot_org_settings.attachments_enabled` (default off), which the
> global admin or the organization admin writes. **Accepted residual
> (Amendment 3 A7):** the secret scrub and the ADR 0022 credential refusal
> read text, so a secret printed in an image reaches the provider; the attach
> button says so. Text inside a file is data, and a turn with an attachment
> cannot propose an access change, nor an asset or point create its words
> did not ask for. No new npm package. **The propose tool definitions are
> capped at 87,000 characters** (`copilot-propose-budget.spec.ts`; owner
> ruling 2026-10-23, kept for release 5 as ruling P4: each row raises the cap
> to its measured size, rounded up, plus 1,000, with a docblock line per row;
> was 52,000, 84,000 until `F4.289`).
> **Every JSON Schema `pattern` they carry must compile as an ECMA-262 regex
> without the `u` flag** — no `\p{…}` escapes; state the ranges instead —
> because OpenAI refuses the whole tool list otherwise (`F4.265`, #883; gated
> by `apps/api/src/copilot/copilot-tool-definition-patterns.spec.ts`).
> **A turn that carries a PDF and no image** is told the PDF reaches it as
> text only and asks for a drawing as an image (`F4.268`, #885); since `F4.269`
> the dock sends no such turn, and the note stays for a client that still sends
> a PDF.
> **`F4.246`** (#910 `ffdff440`; ADR 0099 §3, owner ruling 2026-10-20, no
> amendment): a change card keeps each value's 160-character summary and
> expands a cut one to the full text, shows each formula of the body in full
> beside its Now value, and `assetTemplate.update` reads its Now column; a
> propose tool refuses a template entry whose target's status the route would
> refuse, with the route's own 409 sentence
> (`apps/api/src/copilot/copilot-template-lifecycle.ts` over
> `packages/shared/src/contracts/template-lifecycle.ts`). **`F4.245`** (**ADR
> 0099 Amendment 4**, #912 `7218b16b`): each turn names its open wizards
> (`wizards: [{ catalogId, params }]`, at most 8); the server resolves each
> record inside the conversation's scope (`copilot-open-wizards.ts`) and names
> it to the model in a user-role block, never the system prompt; `fill_step`
> names its record and is refused unless it equals an open wizard's or the
> last `open_page`'s. The wizard context is never an authorization input, and
> a page-fixed field is never filled. **`F4.247`** (**ADR 0099 Amendment 5**,
> #914 `17afb2b1`; supersedes decision 4.9 for two entries):
> `dashboard.widgets.replace` and `assetTemplate.update` store the target's
> `updated_at` at propose time (`bms.copilot_pending_changes.precondition`,
> migration `0115`), the Confirm sends it as `If-Match`, and the interceptor
> refuses (409) and releases a change whose header is absent or another
> instant. `PUT /dashboards/:id/widgets` and `PATCH /admin/asset-templates/:id`
> answer a stale `If-Match` with 412 from any caller
> (`apps/api/src/common/if-match.ts`); the manual pages send none yet
> (`F4.273`). The read before the proposal stays open (Amendment 5 C5 a).
> **`F4.244`** (**ADR 0099 Amendment 6**, #916 `b223260b`): the dock's session
> — three ids, no text, no token — persists in
> `localStorage["bms-copilot-session"]`, is read only for the same user, and
> is cleared on every session exit by `bindSessionStores`; a 404 on load
> starts afresh, and the conversation detail's
> `awaitingFollowUp { changeId, status, ageMs }` re-arms the 60-second
> follow-up wait after a reload or a route change.
> **`F4.249`** (**ADR 0099 Amendment 7**, #921 `6a45f8a3`): `AnthropicProvider`
> (`apps/api/src/llm/anthropic-provider.ts`) sends `cache_control: { type:
> "ephemeral" }` on the last tool definition and on the first system block,
> which is now one text block per non-blank system message, so the fixed
> prompt and the tools are cached and the scope, wizard and PDF lines are not.
> The `openai` and `openrouter` providers send no new field; the prefix of a
> turn stays byte-stable for their own caching. No decision reads a cache
> counter, and the onboarding agent loop shares the marks.
> **`F4.269`** (**ADR 0105**, #924 `47e8ecd8`; amends ADR 0090 Amendment 3
> ruling 6 for the dock's files): the dock renders a picked PDF's first page
> to a PNG in the browser (`apps/web/src/lib/copilot-pdf-page.ts`) and attaches
> it in place of the PDF, named `<name>-page-1.png`, so the turn carries an
> image for the vision model; the server and its contracts do not change.
> The new web dependency `pdfjs-dist` `5.4.394` is a lazy chunk with its worker
> emitted as an ES `.js` asset, and its wasm, fonts and CMaps are served
> from `/pdfjs/`, copied by `apps/web/scripts/copy-pdfjs-assets.mjs` as the
> `predev` and `prebuild` scripts. A PDF it cannot open is refused at the
> picker; pages 2 and later are not sent.
> **`F4.274`–`F4.277`** (ADR 0099 decision 1, no ADR; #930 `b86393d8`, #931
> `3aef9bfc`): the copilot's read-only answers reach telemetry, energy, alarms,
> the audit log and the system status — 26 read tools in
> `apps/api/src/copilot/tools/` (was 11). Telemetry: `list_asset_points`,
> `get_latest_values`, `get_values_at_instant`, `get_recent_values`,
> `get_point_aggregate` (statistics only, no series). Energy and portfolio:
> `get_dashboard_kpis`, `get_load_trend`, `get_energy_summary`,
> `get_energy_source_mix`, `get_energy_top_consumers`,
> `get_energy_report_preview` (windows `24h`/`7d`/`30d`). Alarms:
> `get_alarm_details` and `get_alarm_kb`, joined to `get_recent_values` by
> `rulePointKey` on `alarmDetailsResponseSchema` (additive). Audit and status:
> `list_audit_log` (never NULL-organization rows; the actor's `oidcSubject`
> stripped for every caller) and `get_system_status`. Every new tool places its
> asset or record inside the conversation's organizations before any service
> call, parses through `parseStoredContract` (so **a new copilot read tool must
> be added to `COPILOT_TOOL_FILES` in `tests/f4.108-service-parses-are-guarded.test.ts`**),
> and bounds its result. The read registry has its own size gate
> (`telemetry-read-tools.spec.ts`; < 13,000 characters at `F4.277`, < 17,000
> in release 4, < 23,000 since `F4.290`). `list_assets` takes a name/code `search`, applied before
> its 25-item cap.
> **Release 4, `F4.278`–`F4.284`** (ADR 0099 Amendment 8 and ADR 0106, #933
> `b325c53f`; built in #934 `5aa5d16b`): the copilot proposes alarm-rule writes
> (each checked before the card by `RuleProposalCheckService`, write-free, with
> a 7-day backtest), notification channels, escalation profiles and rule
> channels (a webhook's secret and URL are `clientOnly`, typed on the card;
> recipients are card-only), report schedules and report files, maintenance
> schedules, the location-type and unit-role vocabularies, telemetry import,
> manual readings and asset images (CSV and XLSX attachments are carry-only:
> never sent to the provider, the pending row stores the name and SHA-256),
> and — ADR 0106 reversing decision 1 for these routes — alarm acknowledge and
> enrichment, the six work-order routes and `maintenanceSchedule.convert`.
> Acknowledge and close carry a **fifth risk class, `operational`** (a red
> "cannot be undone" card). New read tools: `list_rules`,
> `list_notification_channels`, `list_escalation_profiles`,
> `list_report_schedules`, `list_maintenance_schedules`, `list_users`,
> `list_work_orders`, `list_alarm_skills` (34 in all). New targets mirror their
> route's own gate (Amendment 8 D2). The copilot is still for the four admin
> roles only. **A Nest provider added beside the notification controllers
> must resolve through `NotificationsCoreModule`'s exports** — the build and
> every spec were green while the API refused to boot (`574fa2c9`);
> `notifications-module-wiring.spec.ts` now checks those services too.
> `F4.285` (a server-side `assignedTo` check) and `F4.286` (a reply that
> claims a card no tool proposed) closed in #937.
> **Release 5, `F4.288`–`F4.292`** (ADR 0099 Amendment 9, #941 `129f21b6`;
> owner rulings P1–P6): the copilot reads a whole site. New read tools:
> `get_site_point_inventory` (`F4.288`, #955), `get_alarm_stats` and
> `get_point_stats` (`F4.291`, #945, #947, #949, #950) and
> `get_location_summary` (`F4.290` #957, one row per site; the energy reports
> took a site filter in #954) — 38 read tools in all. The
> lists and the energy reads take `locationId`, `list_alarms` takes a severity
> and a time range, and a capped list carries its paging cursor whole
> (`fitListResult`, #949). **`rule.createBatch`** (`F4.289`, #958, #959 and
> #960): one red card proposes up to 25 alarm rules on one organization's
> assets, each row checked first (`RuleProposalCheckService.checkBatch`), and
> Confirm creates and publishes the ticked rows in one transaction
> (`POST /rules/batch`; the unticked rows are the `clientOnly`
> `excludedRows`). The Rule Engine has the same write as its **New batch**
> wizard (ruling P1). The dock resizes, maximizes and docks at the side, and
> lists earlier chats with a paged thread (`F4.292`, #946, #948, #951).
> Open: `F4.296` — a large site's read, or a batch card on a slow model,
> does not finish inside the 45-second turn.
> And **a work order has depth** (**ADR 0122**, rows `E3.1` and `E3.4`, closed
> 2026-11-11; #1225, #1234, #1236, #1237, #1242, #1244, #1246; migrations
> `0140`, `0144`, `0145`, `0148`). *Reference*: every ticket has
> `<PREFIX>-<six digits>` (shown `WO #STP-000123`), written once at create from
> a per-organization counter (`bms.work_order_counters`); the prefix is the
> asset's template `work_order_prefix`, else its domain's, else `GEN`. The uuid
> stays the id in every route. *SLA*: whole minutes snapshotted at create from
> `bms.work_order_sla_policies` (per organization and priority) or the shared
> defaults (30 / 60 / 240 / 1440); the state is computed on read, never
> stored; `slaMinutes` on create is for the four admin roles only. No breach
> notification and no scheduler. *Checklist*: `bms.work_order_tasks`, copied
> at create from an organization's checklist template (a frozen snapshot, at
> most 100 items); a mandatory item still `pending` refuses `resolved` (409).
> *Root cause*: three texts and a coded cause from the global
> `bms.work_order_cause_codes`; a ticket raised from an alarm needs them to
> resolve, and carries the alarm's enrichment as a read-only snapshot taken at
> create (`E3.4`). *Approval*: `resolved` means "waiting for approval";
> `POST /work-orders/:id/close` approves (only from `resolved`), `/reject`
> sends it back to `in_progress`, `/cancel` ends it as the sixth status
> `cancelled` — all three in the new **`approval` write class** (§4.7), which
> an `operator` does not hold. Self-approval is allowed and recorded.
> `PATCH /:id/status` no longer takes `closed`. *Timeline*:
> `bms.work_order_events`, written in the same transaction as each change and
> beside its `bms.audit_log` row, append-only by privilege (`UPDATE` and
> `DELETE` revoked from `bms_tenant` and `bms_fleet`); it stores the actor's
> display name, never an email or subject, and no typed finding. *Web*: the
> board opens a detail drawer at `/work-orders?workOrder=<id>` (stepper,
> checklist, root cause, SLA chip, timeline, approve / reject / cancel) and
> has a *Cancelled* filter; *Work-order settings* under Reference Data has
> *Asset Domains* (global `admin`), *Work Order SLA* and *Checklist Templates*
> (`admin` and `organization_admin`, `isOrganizationLevelAdmin` on the API).
> *Copilot*: `workOrder.setStatus` and `workOrder.close` keep their ids; every
> new route is on the catalog's exclusion list and every new body field is
> `clientOnly`, so the copilot cannot resolve an alarm ticket that has no saved
> root cause; `workOrder.close` is now *approve and close*, on the target
> kind `workOrderApproval`, which asks for the `approval` class. Not built: mobile execution and photos (`E3.2`), a CMMS
> connector (`E3.3`), SLA breach notification or pause, parts and cost. Open:
> the create form has no field for the SLA override.
> EMQX and the **other non-MQTT**
> protocol adapters remain deferred — the framework, the host, the MQTT
> adapter and, since **ADR 0141** (`F1.2`, 🔵; accepted 2026-11-22, built in
> #1485–#1498), the **Modbus TCP read-only poll adapter** with device profiles
> are promoted, and since **ADR 0143** (`F1.3`, 🔵; accepted 2026-12-03, built
> in #1510–#1525) the **BACnet/IP read adapter** with COV; each further protocol
> (SNMP, OPC-UA, REST polling, DCS) still needs its own ADR (§9.4), Modbus RTU
> direct serial stays out of scope (ADR 0141 Q2), and BACnet writes stay out
> (`F3.12`). `F1.2` closes on the bench-device read and `F1.3` on the real-device
> read; neither is done.
> **Product brand:** on screen the product is **Verve** (**ADR 0142**,
> `F4.398`, which replaces the IONSiTE NEXUS name of ADR 0083) — the header,
> login, tab title, report mails, notifications, API docs and the realm
> display name; the logo is the pulse V and the letters "erve" as inline SVG
> (`components/wordmark.tsx`), in fixed brand colours.
> TRINETRA stays the platform's internal name in code identifiers, contracts
> (`x-trinetra-signature`) and repository documents. Any new user-visible
> string says Verve; `tests/f3.33-on-screen-name-gate.test.ts` fails on
> TRINETRA or IONSiTE NEXUS in `apps/web/src`, `apps/web/index.html` or
> `apps/api/src` outside comments. No client is named in the places people
> can see (ADR 0142 Amendment 4). Powered by Euphoria Infotech India Limited.
> **Product line:** Enterprise EMS per
> **ADR 0013** — forked from the Eskom SMOC engagement (earlier branding:
> Eskom SMOC / InfraPulse). Eskom-era internal identifiers, seed demo data,
> and the `ESKOM_SMOC.html` mockups are intentionally retained; the pending
> SOW-driven scope is tracked in `docs/BACKLOG.md`.
> **North star:** see `docs/AGENTS.production.md` for the full production
> rules we will promote from as the system grows.
> **Recent scope changes:** see `docs/adr/` and `git log`. ADRs are the live
> record of what is in scope; where this file conflicts with a newer ADR, the
> **ADR is authoritative** and this file is the thing to fix. Scope moves via
> §10, and edits here move via a `chore(agents):` PR (§9.10) — which is why
> this file lags and the ADRs do not.

This file is the rulebook humans and AI agents must follow **right now**.
The seven-screen prototype is complete. Phase 1 Sprint A added
container foundations and CI. Sprint B added Redis-backed Socket.IO
fan-out. Sprint C added Keycloak/OIDC authentication for the web app and
protected API routes. Sprint D added an optional observability baseline
for local/pilot diagnostics. Phase 2 Sprint 0 selected Path B because no
real device/source information is available yet. Real protocol adapters
and brokers remained out of scope until a later sprint promoted one confirmed
source/protocol (MQTT, ADR 0007; Modbus TCP, ADR 0141; BACnet/IP, ADR 0143). Phase 5 Sprint A added the
work order foundation: schema, seed/demo data, and protected API endpoints
for listing, creating, and transitioning work orders. Phase 5 Sprint B
added the web UI for operators to create, track, reorder, and close work
orders. Phase 5 Sprint C added maintenance schedule templates, recurring
schedules, asset-linked history, and conversion into work orders from a
dedicated Schedule Centre companion screen. Phase 5 Sprint D added the
basic rule engine: simple threshold/time-window rules, execution history,
and enable/disable UI without a complex visual builder. Phase 5 Sprint E
added Energy report previews plus CSV export only. Phase 5 Sprint F report
storage is skipped for now and can be revisited later. Phase 5 Sprint G
added the first 2D IBMS Control Room foundation screens: CR Main Dashboard,
CR Electrical SLD, and CR IT & Rack Load. Phase 5 Sprint H added a guided
IF/THEN visual rule builder for the existing simple
threshold/time-window rule model. The Phase 5 Control Room extension added
the previously deferred UPS Monitoring, Battery Bank, HVAC System,
Environment, and CR Dashboard integration screens before Sprint I.
Phase 5 Sprint I aligned completed pages to the `ESKOM_SMOC.html` shell,
headers, cards, status pills, disabled command affordances, and demo flow
without changing backend contracts. The later Location and Access work
introduced canonical locations, scoped users, location dashboards,
asset-group UI guards, focused simulator settings, telemetry dashboard
indexing, and shell/sidebar refinements. Phase 5 Sprint J/K/L/M/N is now
open for focused Location and Access hardening, demo inventory cleanup,
clean migration/seed verification, Keycloak checks, automated access tests,
and role-walkthrough hardening.

Beyond the Location and Access sprint, three feature streams have since been
merged to `main` and are in scope. The **hierarchical master-data admin**
(ADR 0008–0010) introduced the `Organization → Location → RTU → Asset → Point
Key` catalog with scoped `admin`, `organization_admin`, and `location_admin`
roles and CRUD screens under `/admin/*`. The **scoped AI onboarding wizard**
(ADR 0011) adds an admin-only conversational ingestion flow backed by a
tool-calling model loop (ADR 0090 and its Amendment 1: OpenAI, OpenRouter or
Anthropic) with a deterministic rule-based fallback; since ADR 0091 the agent
also imports, authors (points only) and instantiates asset templates, all
written by the one onboarding commit; since ADR 0092–0095 it also maps source
tags in bulk, reads the organization's inventory, checks protocol config
against a code catalog and can undo a draft step. The **PHE MQTT
real-ingestion pilot** (ADR 0007, 0012) added `apps/ingest`, an MQTT
subscriber for West Bengal PHE pump houses (TLS by default; plain only for an
operator-listed broker host since ADR 0114), plus AES-256-GCM encrypted RTU
connection credentials. **ADR 0007 Amendment 1 (accepted 2026-08-22, `F1.7`)
superseded decision 4's one-RTU limit: live ingest now covers five of the twelve
catalogued RTUs**, measured rather than chosen. These promotions are partial and scoped: EMQX
and non-MQTT protocol adapters other than Modbus TCP and BACnet/IP (ADR 0141, `F1.2`; ADR 0143, `F1.3`) remain out of scope, and a site-wide AI copilot
is promoted for the four administrator roles only (**ADR 0099**, rows
`F3.85`–`F3.87`; `F3.85`, release 1, is built, #802–#815, `F3.86`,
release 2, is built, #822–#832, and `F3.87`, release 3, is built, #868–#876).

---

## 1. Goal

The prototype has completed the seven-screen end-to-end pipeline:

`simulated device → Postgres/Timescale → NestJS API → WebSocket → React UI → user`

The current planning direction is:

1. Keep the simulator as the active source until real access is available.
2. Treat Phase 5 Sprint A work order foundation as complete.
3. Treat Phase 5 Sprint B work order UI as complete.
4. Treat Phase 5 Sprint C Maintenance Schedule Centre as complete.
5. Treat Phase 5 Sprint D basic rule engine as complete.
6. Treat Phase 5 Sprint E Energy report previews and CSV export as
   complete.
7. Skip Phase 5 Sprint F report storage for now; revisit only if persisted
   report files/history are needed.
8. Treat Phase 5 Sprint G Control Room foundation as complete: 2D React
   screens backed by seeded assets, simulator telemetry, and rule-driven
   status where current data exists.
9. Treat Phase 5 Sprint H guided visual rule builder as complete without
   two-way commanding, free-form node graphs, schedulers, or real-ingestion
   rules.
10. Treat the Phase 5 Control Room extension as complete for CR UPS
   Monitoring, Battery Bank, HVAC System, Environment, and CR Dashboard
   integration.
11. Treat Phase 5 Sprint I completed-page UI/UX alignment as complete.
12. Treat Phase 5 Sprint J/K/L/M/N Location and Access hardening as open:
   keep the implemented migrations, scoped API/WebSocket reads, scoped UI
   guards, location dashboard work, simulator focus settings, telemetry
   index, and collapsible shell, and do not call the sprint complete until
   a clean migration/seed run, Keycloak realm verification, automated access
   tests, and page-wise role walkthrough are done.
13. Object storage is **promoted** (ADR 0066, `F3.3`, 2026-09-15): the API
   talks the S3 API through `@aws-sdk/client-s3` behind the one
   `apps/api/src/storage/` seam, MinIO is the compose backend on a loopback
   port, and `bms.asset_images` is the metadata table. The old trigger —
   "until persisted report files are needed" — was wrong on its own terms
   (PDF reports were §6 until ADR 0071, `F3.5a`, 2026-09-21, whose
   `bms.report_files` is the store's **second** producer, under
   `org/<org>/reports/<fileId>` through a second builder in the same
   `object-key.ts` — one prefix, one file); the row that stores a file was
   `F3.4`, closed
   2026-09-16 (ADR 0066 Amendment 3), so the store has its producer: the
   upload sniffs the content type from the bytes and never trusts the
   declared label, and the `F4.145` invariant allows `OBJECT_KEY_PREFIX`
   imports in `*.spec.ts` files only. Never add a
   second S3 client, never accept an object key from a client, and keep the
   deferrals by name: presigned URLs, `lib-storage`/multipart, thumbnails,
   the orphan sweep, KES/SSE and TLS in compose (ADR 0066 decisions 2, 6, 8,
   11, and thumbnails in its Dependencies section). The `http://` refusal
   is the code's; compose defaults `OBJECT_STORAGE_ALLOW_INSECURE` **empty**
   since Amendment 2, so a dev `.env` sets it and a stale one fails the boot
   loudly.
14. Plan Phase 6 as Three.js Control Room only.
15. Keep a general AI copilot out of scope for operators and viewers. For the
   four administrator roles a **site-wide copilot is promoted** (ADR 0099,
   rows `F3.85`–`F3.87`): read-only answers, and admin writes the model only
   proposes and the admin confirms one API write at a time. The **scoped AI
   onboarding wizard** (admin ingestion only, ADR 0011) is merged to `main`
   and in scope; since `F3.86` it is a copilot skill, under the copilot switch
   and the daily limit.
16. Treat the **hierarchical master-data admin** (ADR 0008–0010) as in scope:
   organization, location, RTU and asset CRUD under `/admin/*` over the
   chain Organization → Location tree → Asset — the locations a tree of any
   depth (ADR 0098, `F2.10`), the RTU on its own axis beside the asset
   (ADR 0018) —
   with `admin`, `organization_admin`, and `location_admin` roles. Org-level
   read RBAC and hard deletes remain out of scope (deactivate/reactivate only).
   **The point-key catalog left that chain in ADR 0051 / migration `0057`** and
   is no longer a child of Organization: it is one fleet-wide list. Reads stay
   open to the master-data role set; **every write is global `admin` only** —
   `PointKeysAdminService` gates all four mutations on `isGlobalAdmin` and
   throws *"The point key catalog is fleet-wide master data — only a global
   administrator may change it"*. The one exception is the onboarding commit
   path, which may *create* a code at `organization_admin` under ADR 0051
   Amendment 1, and may never edit one.
17. Treat the **PHE MQTT real-ingestion pilot** (ADR 0007, 0012) as in scope
   via `apps/ingest` for **the five RTUs named in
   `packages/db/src/ingest-enabled-set.ts`** — ADR 0007 Amendment 1 (2026-08-22,
   `F1.7`) superseded the one-RTU limit. **Widening that set is an owner
   decision, not an agent's**: it is a measurement about pump houses, and
   enabling a station that does not publish a readable value takes its assets
   from simulated to dead, because decision 5 makes `apps/sim` skip anything
   marked `telemetrySource='mqtt'`. Re-measure with
   `apps/ingest/scripts/fleet-probe.mjs` before proposing a change. EMQX and
   non-MQTT protocol adapters other than Modbus TCP and BACnet/IP (ADR 0141, ADR 0143) remain deferred; the simulator stays the source
   for all other assets.

The completed prototype screens are:

1. **Login** — simple JWT
2. **Executive Dashboard** — live KPIs + trend chart
3. **Alarm Centre** — live alarms + ack
4. **World Map** — Eskom stations + SMOC campuses on Leaflet
5. **Electrical SLD** — animated single-line diagram with live power flow
6. **CRAC / Cooling** — animated HVAC schematic, supply/return temps,
   chilled-water loop, fan speeds
7. **Energy Centre** — energy KPIs, source mix, peak demand, top
   consumers (charts only, no schematic); the indicative cost is the
   organization's tariff parameter in its own currency since `E4.1c`

Everything else from the mockup or production north star is out of scope
until the corresponding add-on phase begins (see §6).

Rationale for the seven-screen scope is captured in `docs/decisions.md`
entry **D-0001**.

---

## 2. Stack (active)

| Layer        | Technology |
|--------------|------------|
| Frontend     | React 18, TypeScript 5, Vite, Tailwind CSS, TanStack Query, Zustand, React Router, Leaflet, ECharts, and — since `F2.5` (ADR 0038 Amendment 2) — **CodeMirror 6** on the two authored-formula surfaces only. Five declared packages (`codemirror`, `@codemirror/{state,view,autocomplete,lint}`), composed from `minimalSetup` and never `basicSetup`, reached solely through `components/asset-templates/formula-editor-lazy.tsx` so the library ships in its own chunk. Measured: the entry chunk contains no CodeMirror at all, and `@codemirror/search` tree-shakes out of both chunks. `tests/adr-0038-formula-editor.test.ts` holds all of that statically — it is the only module allowed to import `codemirror` or `@codemirror/*`, in any import form. **Whether an asset is live is decided in exactly one place in this client since `F4.37` (2026-08-14): `apps/web/src/lib/schematic-telemetry.ts`.** (Since `F3.28`, 2026-09-24, the API judges liveness too, independently, for `GET /assets/role-summary`'s per-role offline count — pinned to the same `FRESH_MS` value by `tests/f3.28-offline-bound-single-source.test.ts`, but not sharing this code path; see the ADR 0074 status-line paragraph. Since `F3.30`, 2026-09-25, those fleet counts use the same any-point rule; **since `F4.260`, 2026-10-14 (ADR 0075 Amendment 2), whether a *site* is live — the location cards' fresh count, the RTU rows, `/` Sites online and the map pins — is judged on the 150 s reporting window (`REPORTING_ASSETS_CTE_SQL`; the web's `SITE_REPORTING_MS`), the status bar's window of Amendment 1. The 25 s window stays for a reading's own freshness: `FRESH_MS`, the class strip and the widgets' offline counts.** See the status-line paragraph.) `FRESH_MS`, the arrival clamp and `isStale` live there, extracted from the context component so they can be tested at all — the context imports React, TanStack Query and socket.io-client, and `vitest.config.ts` only counts `apps/web/src/lib/**` toward coverage, so anything above it is untestable *and* invisible to the gate. Put new pure logic there, not in the component. **Freshness is computed at render, so it needs something to force one**: the provider's `staleTick` is the only periodic re-render in the app (**since `F3.68` there is a second**, outside the provider: `hooks/use-site-live-readings.ts` runs its own `STALE_TICK_MS` interval for the generated Control Room site view; it only forces the render, reads `Date.now()` at render, and judges through the same `isStale` and `readingTimestampMs`), and a `refetchInterval` is not a substitute — TanStack v5 tracks accessed properties and structurally shares results, so an unchanged response notifies nobody. **Since `F4.38` (2026-08-15, ADR 0027) the gate reaches everything on screen**, not just the SVG schematics: all seven control-room pages derive their tiles through `isStale`, a stale tile renders `—` rather than its last numbers (**one named exception**: ADR 0076 Amendment 1, `F3.68` — the generated Control Room site view keeps a stale point's value, dimmed, per row through the same `isStale`; do not "fix" it to `—`, and do not copy it to another page), `offline` outranks `critical` in every page banner, and aggregates (`ctx.totalKw`, the KPI averages) exclude stale slices and show the count they excluded. Two rules follow for anyone adding to these pages. **Status renderers are `if`/ternary chains whose default is the healthy branch, so a new status member compiles silently and draws as `normal`** — test `offline` first in every chain; the compiler will not find them for you. And **read the clock at render**, taking the re-render from the provider's `staleTick`: a page that starts its own interval or caches the status re-freezes the tiles. `tests/repo-invariants.test.ts` holds both, plus the live-critical count that stops a dead sensor masking a live alarm. **`F4.39` (2026-08-15, ADR 0028) closed the assumption underneath all of this — that the thing on screen is a reading at all.** Every value on a control-room page is now one of: *measured* / *derived* (gated by ADR 0027), or *nameplate* / *configuration* / *simulated*, which render through `StaticValue` / `StaticTspan` (`components/static-value.tsx`) and are visibly marked `NP` / `SET` / `SIM`. The rule that decides which: **a value may be labelled a measurement of X only if it comes from telemetry that measures X** — `kVA` from `kW` and `pf` is fine, "Voltage Y" from Voltage R is not, and 32 cell voltages from one string voltage is not. Markers qualify *values*, not headings, hints or `x / y` denominators, whose form already says they are not readings. Three more traps this drew out: **each value takes the clock of the asset it came from** — `freshValue(own ?? fallback, ownStale)` reads naturally and is wrong, because the `??` resolves before the gate, so use `ownElse`; **absent is not zero** — `(fanSpeedPct ?? 0) > 20` renders a unit that publishes no fan speed as `IDLE`, which for a standby unit is its normal reading, so use `isHvacRunning`, which returns `null`; and a box holding a gated value must be able to **render offline**, or an em-dash inside a confident green outline is the only signal. Checks live in `tests/repo-invariants-provenance.test.ts`. **Since `F4.23` (2026-08-15, ADR 0030) every response this client reads is checked against a schema before any of the above sees it** — see the *API contracts* row and §4.8; a `fetch` in `src/api/` that does not go through `checkResponse` is the gap that row exists to close |
| Backend API  | NestJS (Node 20 LTS, TypeScript) |
| Realtime     | NestJS WebSocket gateway over Socket.IO with Redis adapter when `REDIS_URL` is set. The source is `LISTEN bms_telemetry` on a dedicated `pg` connection (`telemetry-notify.service.ts` → `telemetry-listener.ts`), fanned out through `TelemetryBroadcastHub`. **That listener supervises itself since `F4.34` (2026-08-14)** — error handler, reconnect with the ADR 0016 §5 backoff, and a re-`LISTEN` on every reconnect. Before it, the listener connected once with no `error` handler, and because `pg.Client` is an `EventEmitter` an unhandled `error` event **threw**: with no `uncaughtException` handler in `apps/api` and no `restart:` on the compose service, any dropped connection took the whole API down and left it down. Watch `bms_api_telemetry_listener_connected` on `/metrics` — 0 means realtime is dead while REST still serves. **`NOTIFY` has no replay**, so readings published during an outage never reach the live push; they are still in the hypertable, and clients recover history through `GET /telemetry/points/:pointRef/recent`. **The payload is validated since `F4.36` (2026-08-14)** — `telemetry-reading.schema.ts` checks every reading, drops the invalid ones individually and delivers the rest, because one `null` entry used to throw inside `AlarmThresholdService.collapseLatest` *before any rule ran* and silently suppress alarms for the whole batch. Watch `bms_api_telemetry_readings_dropped_total` beside the gauge: non-zero means something is publishing in a shape the contract does not allow, and `NOTIFY` needs **no table privilege**, so any role that can connect can write to that channel. It counts rejected *readings* — a broken envelope (non-JSON, `readings` not an array) is log-only. The payload is capped at 500 readings because validating is far dearer than the cast it replaced and the 8000-byte `NOTIFY` limit bounds bytes, not entries. **A future-dated `time` still passes validation here, deliberately, and that is not an oversight**: rejecting it server-side would delete real telemetry, and the PHE pilot was measured writing 33 minutes ahead of `now()` (`F4.28`). Verified 2026-08-14 by publishing a reading 33 minutes ahead — accepted and broadcast, `dropped_total` unchanged. **Two fixes landed instead, at the two ends.** `F4.37` (PR #39) clamps on arrival in the web client, so a skewed producer costs at most `FRESH_MS` of delayed offline detection rather than pinning a dead asset `running` forever — and that clamp stays, because it is the only defence for rows written before migration `0069` and for any writer that bypasses the normaliser. **`F4.57` (ADR 0061, PR #413) closed the source**: `resolveSamples` no longer trusts `sample.at` at all — `time` is the ingest receive time for every row and the device's own claim is stored beside it in `device_time`. So ingest stops *producing* future-dated rows; it does not repair the ones already written, and this validator must still accept them |
| Auth         | Keycloak/OIDC for pilot compose; local JWT fallback only for native WSL development. **Since ADR 0089 (`F3.78`) a token is joined to `bms.users` by `oidc_subject`, never by email.** `JwtAuthGuard` requires `azp === OIDC_CLIENT_ID` (unset refuses every token, as an unset `OIDC_ISSUER` does), links a verified-email row to its subject once through `linkIdentity` in `auth/identity-resolver.ts`, and answers 401 for a row with `disabled_at` set. **`bms.users.id` is not the Keycloak id** (seeded rows and `insertUserRow` use a random uuid): join by `oidc_subject`, never `id = sub` under OIDC. The `bms-api-admin` client is not a user: its token carries a different `azp`, so it cannot call the API. User writes need `KeycloakIdentityAdminClient` (`apps/api/src/identity/`); the admin-equivalent client secret is `KEYCLOAK_ADMIN_CLIENT_SECRET`, set per host by the `keycloak-provision` job and never in the repository. See §4.7's seventh gate. **Since ADR 0125 (`F4.17`)** the guard also takes an app-issued `bms_sat_` service-account token, in either `AUTH_MODE`, recognised before any JWT parse — §4.7's eighth gate |
| Observability | Optional Prometheus, Grafana, Loki, Promtail, and OpenTelemetry baseline |
| OLTP DB      | PostgreSQL 16 |
| Database roles | **Six, and which one a process connects as is a security decision, not a configuration detail** (**ADR 0043** decision 8 + Amendment 1, `F4.16`; **ADR 0045** and its Amendments 2–3, `E7.1a`). `bms_owner` owns all three schemas (`bms`, `telemetry` and, since `0157`, `ml`) and every table, view and sequence in them (`0042` moved the four continuous aggregates on to `bms_rollup`, below). It is deliberately **not** a superuser, because `FORCE ROW LEVEL SECURITY` binds a table's owner and **does not bind a superuser** — the `FORCE` clauses were decorative until `E7.1a` demoted the owner, and a superuser here makes every tenant policy in the repo a no-op with nothing failing to say so. `bms_app` survives as a **provisioning identity only**: `CREATE EXTENSION timescaledb`, `CREATE ROLE`, `ALTER ROLE … BYPASSRLS`, and replaying migration `0039:33` on a fresh database. It reaches the API through nothing: its connection string is `DATABASE_URL_SUPERUSER`, and **that variable** appears in exactly one compose service (`migrate`) and one `apps/api/src` file (the integration-test gate, which is not shipped). `tests/adr-0045-owner-and-superuser-url.test.ts` fails if either widens. The API itself never connects as an owner: `bms_tenant` (policy-filtered to `app.current_organization`), `bms_fleet` (`BYPASSRLS`, for reads that already carry their own scope filter) and `bms_auth` (the small unscoped set login needs before an organization is known). **`bms_rollup` owns the four ADR 0023 continuous aggregates and nothing else**, because `refresh_continuous_aggregate` requires *ownership* and no `GRANT` substitutes for it — a `SECURITY DEFINER` wrapper is impossible, TimescaleDB refuses to run it from a function. It holds `LOGIN` with **no password** (Timescale background workers connect as the job owner; without `LOGIN` all four refresh policies die with a `FATAL` that `job_errors` reports only generically). **`bms_owner` needs `LOGIN` for the same reason, and this is easy to miss:** `ALTER … OWNER TO` rewrites `_timescaledb_config.bgw_job.owner`, so ten of the twelve ADR 0024 compression and retention jobs moved off `bms_app` too (measured — ADR 0045 Amendment 3). Provision `bms_owner` without a password and raw compression and the 730-day retention stop, silently, for days. **The one privilege widening in ADR 0045 is its membership, and the clause is the whole boundary:** `GRANT bms_rollup TO bms_owner, bms_tenant, bms_fleet WITH INHERIT FALSE, SET TRUE`. `INHERIT FALSE` is not tidiness — PostgreSQL defaults an omitted `INHERIT` clause to the *member's* `rolinherit`, and a plain `GRANT` measurably let `bms_tenant` `DROP MATERIALIZED VIEW` with no `SET ROLE` at all. Write the clause on any future grant of it. Passwords live in the environment and in no committed file, so **`pnpm --filter @bms/db roles` runs *before* `pnpm db:migrate`** — it creates the roles the migrations then grant to. **Since `0098` (`F3.78`, ADR 0089) `bms.users` is granted by column, and the columns are the containment:** `bms_tenant` and `bms_fleet` hold `INSERT` on seven columns that leave out `password_hash`, no `DELETE`, and no `UPDATE (email, oidc_subject)`; `bms_auth` holds `UPDATE (last_login_at, oidc_subject)` and `SELECT (disabled_at)` and is the role the `LISTEN bms_user_disabled` connection uses. `apps/api/src/database/role-grants.integration.spec.ts` asserts the columns, not only the table. A compromised `bms_fleet` can still create an `admin` or promote a linked row; the user routes are the only code that writes those columns, under §4.7's seventh gate. **`apps/ml` (ADR 0135) connects as `bms_fleet` too** (owner ruling 2026-11-15), through `DATABASE_URL_FLEET` with no fallback to `DATABASE_URL`. Migration `0157` grants `bms_fleet` `USAGE` on schema `ml` and `SELECT, INSERT` on its three tables, never `UPDATE`, `DELETE` or `TRUNCATE`, and `bms_tenant` nothing. Migration `0158` (`E1.4a`, ADR 0135 Amendment 3) then grants `bms_tenant` `USAGE` on `ml` and `SELECT` on `ml.forecasts` and `ml.model_runs` only (schema marker 2), so a single-organization caller reads forecasts under the tenant GUC (a global admin's or multi-organization read takes `withReadScope`'s fleet branch). Migration `0160` (`E1.2b`, Amendment 5 A-d) then adds `SELECT` on `ml.anomaly_scores` for `bms_tenant` (marker 3). `bms_tenant` holds no write privilege anywhere in `ml`. Because the role is wider than a scorer needs, `apps/ml`'s statements may only read their allowlisted inputs and insert into `ml.*`: `apps/ml/tests/sql_guard.py` holds that, and the scorer's preflight refuses a superuser DSN or a role holding `UPDATE`, `DELETE` or `TRUNCATE` on any `ml` table. A dedicated `bms_ml` role is owed, like `bms_ingest`. Tenancy *semantics* (what a tenant is, the `SET LOCAL`-in-a-transaction rule, `withTenant` vs `fleetDb`) are ADR 0043's and live in the *Tenancy* row below — this row is the role inventory only. |
| Tenancy | `bms.organizations` is the tenant (**ADR 0043** decision 1 — one row is one end customer of the platform operator; the operator itself holds the global `admin` role and is not a tenant). `F4.16`'s original five plus the ~14 more tables decision 5 names — **roughly nineteen `bms.*` tables in total** ("FORCE extends to the full set", `E7.1b`) — carry `organization_id` and a `tenant_isolation` policy under `FORCE` (decision 5, extended by `E7.1b`/`E7.1c`); the platform vocabulary tables (`asset_domains`, `rule_categories`, `alarm_severities`, `notification_channel_kinds`, `map_locations`) get neither (`protocol_catalog` was listed here and was never a table: ADR 0093 amends decision 5, and the protocol catalog is code in `@bms/shared/ingest`), and **`telemetry.*` is a stated, permanent exception** (decision 9) — no `organization_id` column, no policy; isolation stays at the application layer through `readableAssetIds`, because a per-row join to `bms.assets` would collide with the ADR 0023/0024 aggregate and retention jobs, and revisiting it needs its own ADR. **The tenant is set with `SET LOCAL`, inside a transaction, once per request** (decision 10): `withTenant(db, organizationId, fn)` (`apps/api/src/database/tenant-context.ts`) opens a Drizzle transaction and issues `select set_config('app.current_organization', $1, true)` as a bind parameter, never a concatenated `SET LOCAL` — `DatabaseModule`'s pool reuses connections across requests, so a plain `SET` would leak one caller's tenant into the next. A read that cannot be wrapped in a transaction may not touch a tenant table. **`withTenant` is the default for a tenant-data table's reads; `fleetDb` needs a named reason at the call site** (Amendment 3) — a genuinely fleet-wide `admin` view under decision 12, or a master-data surface resolving across organizations ("it is how `F4.16` did it" is not a reason). A multi-organization actor on a `withTenant`-classified path falls back to `fleetDb` at run time and trusts the `WHERE` filter instead — ruled **against** the drafting recommendation to refuse, and pinned by a test so a future change to it is a decision, not a drift; today's deployment seeds exactly one such actor. **Amendment 5** role-scopes the `NULL`-organization branch of `0047`'s `WITH CHECK` `TO bms_fleet` on `bms.users`, `bms.audit_log` and `bms.notification_channels` (each has a legitimate fleet-managed `NULL`) and removes the branch outright on `bms.notification_deliveries`, which took `SET NOT NULL` instead — the blanket `bms_tenant` DML grant on `ALL TABLES IN SCHEMA bms` (`0039`) stands unchanged; the disjunct, not the grant, was the hole. **Two grant tables joined the set in `0098`** (`F3.78`): `bms.user_location_access` and `bms.user_asset_group_access` carry no `organization_id`, so their `tenant_isolation` policy follows the parent — the location's or the asset group's organization — as `asset_group_members` does; a grant write therefore runs in `withTenant` of the **target's** organization, not the user's home organization, and any other writer on a `FORCE`-bound role must set `app.current_organization`. See the *Database roles* row above for the `bms_tenant`/`bms_fleet`/`bms_auth` split this row assumes |
| Telemetry DB | TimescaleDB extension on the same Postgres |
| Telemetry aggregates | Four hierarchical continuous aggregates over `telemetry.point_values` — `point_values_1m` ← raw, `_5m` ← `_1m`, `_1h` ← `_5m`, `_1d` ← `_1h` (**ADR 0023**, `F4.1`, migration `0027`). **There is no `avg_value` column at any level and there must never be one**: `avg` does not compose, and building an hourly figure as `avg(avg_value)` over minute buckets was wrong in **151 of 169** buckets on real pilot data because samples per minute range 1–60. Store `sum_value`/`sample_count`/`min_value`/`max_value`; divide at read time. A total-level test does **not** catch the error — summed over the window both forms agree. **`timescaledb.materialized_only = false` is set explicitly on all four**, which on 2.29.1 is the *opposite* of the default: leave it and every live view's right edge silently disappears. Real-time aggregation has been deprecated upstream since 2.13, which is why the compose image is **pinned**. Reads go through `apps/api/src/telemetry/point-aggregates.ts`, never inline SQL — **all seven rollup reads are converted** (**ADR 0025**, `F4.28`): four on the dashboard — `loadTrend` in `dashboard.service.ts`, and `energySummary`, `energySourceMix` and `energyTopConsumers` in `apps/api/src/dashboard/energy-centre.ts` since `F4.159` moved them — and three in `reports.service.ts`. The raw reads in `map.service.ts`, `telemetry.service.ts` and `rules.service.ts` stay on raw **by decision** — they serve individual samples, which is what a hypertable is good at. **Level choice comes from `levelForRange`, never an inline ternary**, and it is keyed on how far *back* a range reaches, never on its duration: a duration-keyed selector sends a 24-hour range dated three years ago to `_1m`, which is dropped at 735 days and reads as **empty**. `end` plays no part — it is routinely in the future, both because `reports.service.ts` sets it to `endDate T23:59:59.999Z` and because the MQTT ingest writes ahead of `now()`. **Two guarantees here are static tests, not behavioural ones, and that is deliberate**: no behavioural test can catch a read reverting to `date_trunc` over raw, because every parity test compares against the raw query it replaced and a revert compares that query with itself (measured: a fully reverted `loadTrend` leaves the suite green); and no test can catch a missing `bucketHours` factor while every converted level makes it `1`. Both live in `tests/repo-invariants.test.ts` and `tests/adr-0025-level-selector.test.ts`. Backfill is `pnpm db:refresh-aggregates`, **not** a migration: `refresh_continuous_aggregate()` cannot run in a transaction and Drizzle's migrator wraps the run in one. **Compression and retention (ADR 0024, `F4.2`, migration `0028`):** raw compresses at 7 d and drops at **730 d**; `_1m`/`_5m` compress at 7 d and drop at **735 d**; `_1h`/`_1d` are **never dropped and not compressed** — after raw's 730 days they are the only record, at hourly resolution. The 735-vs-730 gap is an invariant, not rounding: `retention(aggregate)` must be **strictly greater** than its source's, because dropping an aggregate's old chunks leaves the watermark high, so that range reads as **empty** while raw still holds the rows — and **no refresh rebuilds it**. `pnpm db:refresh-aggregates` is therefore lower-bounded at **each level's own source's** oldest surviving chunk, never at raw's for all four: only `_1m` reads raw, and using raw's floor for the levels above it deletes `_1h`/`_1d` whenever raw's retention runs ahead of `_1m`'s |
| Migrations   | Drizzle ORM for tables; raw SQL for the Timescale hypertable **and its four continuous aggregates** (ADR 0016 predates them; ADR 0023 adds them). Drizzle cannot manage a continuous aggregate: it is `relkind = 'v'`, and declaring one with `.table()` makes `pnpm db:generate` emit `CREATE TABLE` for it. They are declared `.view().existing()` in `packages/db/src/schema/telemetry-schema.ts` so generate leaves them alone — verified by running it. Their **compression and retention policies** are raw SQL too (`0028`, ADR 0024) and *can* live in a migration: the `ALTER … SET (timescaledb.compress …)` and both `add_*_policy()` functions are transaction-safe, verified by `BEGIN`/`ROLLBACK` leaving zero jobs. Use `add_compression_policy`, **not** `add_columnstore_policy` — the newer name is a *procedure* needing `CALL`, which is not what drizzle emits. `0028` also opens with `SET LOCAL lock_timeout` and **resets it before ending**: the compress `ALTER` takes an ACCESS EXCLUSIVE lock on `point_values`, and drizzle wraps **the whole run** in one transaction, so an unreset `SET LOCAL` reaches every later migration in that run |
| Simulator    | Node script in `apps/sim` generating fake meter + sensor values. **It reads `bms.assets` inside a tenant context, once per organization** (`F4.73`, 2026-08-31) — `select set_config('app.current_organization', $1, true)` inside a transaction, a bind parameter, never a concatenated `SET LOCAL`, which is ADR 0043 decision 10's own mechanism rather than a departure from it. **Before that it read with no context**, and since migration `0047` policied the table it matched **zero rows rather than raising**: the process wrote no telemetry at all and reported `No assets in bms.assets — run pnpm db:seed`, the one remedy that could not help. Nothing failed — not `tsc`, not a test, not CI — which is why the gate is `tests/f4.73-simulator-tenant-context.test.ts` and why that gate is **static**: `apps/sim` is not a Vitest project, so the only behavioural proof is running it against a policied database. **Only the read needs a context**; the tick writes `telemetry.point_values`, which ADR 0043 decision 9 makes a permanent policy exception, and `bms.organizations` carries no policy because it is the tenant table. `SIM_ASSET_COUNT` caps **across** organizations — inside the per-tenant query it would silently mean N per tenant. **Since `E4.3` (ADR 0073, #536/#537) it has a water branch**: `stepWater` emits a class's flows only for a `WTR-` asset code, and any other water asset gets none and one warning (owner ruling R2); the seed wires only `WTR-` water assets to `SIM-RTU-<location code>-WATER` (R3). **Since `F4.170` (ADR 0080) that RTU code is bounded**: a code that fits `rtus.code varchar(64)` is unchanged, a longer one is cut by code point and hash-suffixed (`simRtuCode`), so do not rebuild the string by hand — call the helper. The seed resolves an asset's simulator RTU by its `location_id` and that code, and wires only an asset whose `site_name` is its location's name, so an admin asset placed elsewhere keeps its own `rtu_id` and `telemetrySource`. The `telemetrySource <> 'mqtt'` filter is still the only barrier between the simulator and an asset of any other domain. A local run needs `SIM_ASSET_COUNT=all` to reach the five demo assets (compose sets it) |
| Real ingestion | `apps/ingest` MQTT subscriber for the PHE pilot — **TLS (`mqtts://`) by default; plain `mqtt://` only for operator-listed hosts** (**ADR 0114**, `F4.326`): an RTU connects plain only when its stored config has the literal `tls: false` **and** its broker host is on `MQTT_PLAINTEXT_HOSTS` (read by api, worker and ingest; empty by default). An unlisted host is skipped as `plaintext-host-not-allowed`, and discovery and the onboarding validator refuse it; writes `telemetry.point_values` and `pg_notify('bms_telemetry', …)` like the simulator (ADR 0007). **Five RTUs since ADR 0007 Amendment 1** (2026-08-22, `F1.7`) — the set is `packages/db/src/ingest-enabled-set.ts`, measured not chosen, and the seed asserts it **once** then leaves `ingest_enabled` to the operator, stamping `rtus.meta.enabledSetVersion` to record that it did. **Enabling or disabling an RTU needs an ingest restart**: for an MQTT endpoint the reload swaps point mappings only (a poll endpoint is replaced instead, see *Ingest adapters*), and MQTT groups a whole broker into one endpoint, so the "new endpoint" warning cannot fire for a device change — the host logs `endpoint device set changed; restart required to apply` instead. A payload is accepted only on the topic its device is bound to, so a station cannot publish another's `dev_id`. No EMQX. **One entry point since the ADR 0016 §6 strangler migration finished**: `pnpm start` → `node dist/main.js` is the adapter host, and it is what compose and the pilot run. Commit 3 cut the *deployment* over on 2026-08-06; **commit 4 on 2026-08-14 deleted `src/index.js`**, removed the compose `command:` override and the `start:host` script, so there is no longer a legacy path one line away — reverting means reverting the commit. The host needs a build before it runs and does **not** fall back to JavaScript if you skip it; the image compiles before `CMD`. **`pg_notify` is unconditional and `INGEST_NOTIFY` no longer exists** — do not add it back to `docker-compose.yml`, which a repo invariant now fails on: it would do nothing, because the flag is gone from the code. If dashboards are dead while ingest is healthy, the cause is downstream, not a missing compose line; watch `written=` on the health body, since `notify=on` there is a literal and reports intent rather than delivery. **The downstream half was `F4.34` and it is fixed (2026-08-14, PR #33)** — the API's `LISTEN` now reconnects rather than dying, so the check is `bms_api_telemetry_listener_connected` on the API's `/metrics`: ingest `written=` climbing with that gauge at 0 localises the fault to the API side in one step. See [`docs/ingest-host.md`](./docs/ingest-host.md). **Since ADR 0123** (`E7.2`; ADR 0016 Amendment 9) "unconditional" means every row inside `INGEST_NOTIFY_LIVE_WINDOW_MS` (default 5 min, bounded at start-up): an older row — an `F1.10` or edge replay — is written without a notify, and no alarm is evaluated retrospectively. The same host also serves the **edge uplink receiver** (`POST /edge/v1/batches`, `apps/ingest/src/host/uplink-*.ts`), **off unless `INGEST_UPLINK_PORT` is set**; it accepts a sample only for an RTU whose `bms.rtus.edge_gateway_id` is the calling gateway's, its binding plan never dials such an RTU, and while the listener runs it starts the aggregate repair pass (`host/aggregate-repair.ts`, `refreshAggregatesFrom` from `@bms/db`) over each gateway's backfilled window. See [`docs/edge-gateway.md`](./docs/edge-gateway.md). **Since ADR 0127 (`F3.16`) the host also writes device health** (`src/host/device-health.ts` keeps it, `device-health-write.ts` flushes it every `INGEST_HEALTH_FLUSH_MS`, default 10 s, bounded 1–15 s, under this host's `INGEST_HOST_KEY` row): per-RTU last-seen (newest receive time, written or dropped, forward only), clock skew from `device_time`, hourly drop counts with the first dropped `(assetId, pointKey)` or source key per counter, `unknownDevice`/`ambiguousDevice` per host and endpoint, and its own heartbeat in `bms.ingest_hosts` on the database clock — still as `bms_fleet`; the owed `bms_ingest` role would need `SELECT` on `bms.rtus` and writes on those four tables only |
| ML scoring | **ADR 0135** (`E1.1`, `E1.4`, `E1.2`; Amendments 1–5; `E1.2e`, Amendment 7; `E1.9`, Amendment 8; `E1.8`, Amendment 9; `E1.9g`, Amendment 10). **`apps/ml` is built** (plan PRs 1–5, #1344, #1346, #1349, #1350, #1351): a **Python 3.12 batch scorer**, the first non-Node app, at `apps/ml/` (README there). Toolchain `uv` at the version that wrote `apps/ml/uv.lock` (0.8.13, the same as CI); `pytest` and `ruff` are its test and lint tools, run by the path-scoped `ml` CI job. It reads `telemetry.point_values_1h` for **real** points only (the step-0 predicate: asset `meta.telemetrySource = 'mqtt'` or a measured point on an `ingest_enabled` RTU, held equal to `ml-data-readiness.ts` by `tests/e1.1-ml-readiness-single-source.test.ts`), decides readiness **per point** (`readiness.py`, step 0's thresholds), and forecasts **48 h at 1 h buckets from 2,016 h of context, hourly at HH:05**, with **Chronos-2** (`amazon/chronos-2`, Apache-2.0) at a pinned revision whose weights are **baked into the image and checked by sha256** (no download at run time; `HF_HUB_OFFLINE=1`). Gaps reach the model as NaN and are never filled (`tests/test_no_imputation.py`). It writes only `ml.model_runs`, `ml.forecasts` and, since `E1.2a`, `ml.anomaly_scores` (migration `0157`). **Since `E1.2` (Amendment 5; #1370, #1372–#1374)** a second job runs in the same HH:05 cycle as its **own child process after the forecast child** (`run-anomaly`; the parent imports neither `torch`, `sklearn` nor `scipy`, and a failed job is retried alone): it scores the last complete hour of each ready real asset (an asset is all-or-nothing on 28 days, 80 % coverage, fresh within 3 h) with a **median/MAD baseline** (`baseline_mad`, one row per asset-hour from the largest robust z over all its points; hour-of-day slots, hour-of-week once every slot holds 8 samples) and an **Isolation Forest** (`isolation_forest`, `scikit-learn`, `random_state=135`, `n_jobs=1`) on assets with two or more points, **refitted in memory each cycle — no model file is stored**. A score is the share of the last 28 days' hours **strictly below** this hour's statistic (0..1); every scored hour is written, and **"unusual" (≥ 0.99, `ANOMALY_UNUSUAL_SCORE`) is applied at read time**. Targets are class-keyed (`ML_ANOMALY_TARGETS`; the default is 22 `domain/asset_type/point_key` targets over the energy-meter, pump-breaker, chlorine-pump, RTU-health and cold-room classes and, **since `E1.2e`** (Amendment 7; #1384), the water flow-meter class: `treated_water_flow_klh`, baseline only, because a flow meter has one scored point). **No counter that only climbs is a target in either job** (`kwh_total`, `outlet_flow_totalizer_kl`): it has no normal level. `ML_ANOMALY_ENABLED=false` stops the job and keeps forecasts (runbook). The last step of the `ml` CI job is **ruling 5's budget gate** (`tests/integration/measure_cycle.py --runs 1`): it fails above 900 MiB for the anomaly child or 300 s for a whole cycle at 1 vCPU / 1 GiB. **Anomaly scores are advisory**: no alarm, notification, work order, report, export or copilot answer, and no accuracy figure; routing scores into alarms needs its own amendment. **One exception since `E2.3`** (ADR 0136 decision 7, ADR 0135 Amendment 6): the alarm details panel's *Possible causes — advisory* section may show one context line when the alarm's asset scored ≥ `ANOMALY_UNUSUAL_SCORE` in the 6 h before; it has **zero weight** — it creates no candidate cause and raises no strength. **A second since `E1.9`** (Amendment 8): the *Findings — advisory* cards put scores and forecasts into fixed English sentences per organization (`GET /ml/forecasts/summary`, `GET /ml/anomalies/summary`), and one guard-checked, LLM-written paragraph may sit above them (`GET /ml/findings/paragraph`, §4.3; since `E1.9g` shown as the *AI summary · advisory* box, Amendment 10); a forecast line may say a point is expected to cross the limit of a published threshold rule on that point, and it raises nothing — no alarm row, notification or work order. Findings stay out of the copilot chat and its read tools, alarms, notifications, reports and exports, and a mark from the Baseline method alone is called a weak signal in fixed text. **A third since `E1.8`** (Amendment 9, decided in ADR 0050 Amendment 5): an asset's health card may show an *advisory* figure — its rule-based health score minus at most 0.05 for the share of hours **both** detectors mark in 7 days (baseline-only hours count 0 until the owner's detector read) — and a *Bad actors — advisory* card ranks assets by those hours (`GET /asset-health/assets/:assetId/inputs`, `GET /asset-health/bad-actors`, §3). It changes no health-score number, band, donut or metric, and reaches no alarm, notification, work order, report, export or copilot answer. Anomaly scores are drawn as marks on the asset history chart (beside `avg`, windows ≤ 31 days), listed on the *Anomalies* page at `/anomalies`, and drawn by the `anomaly` dashboard widget (`GET /ml/assets/:assetId/anomalies`, `GET /ml/anomalies`, §3). Every statement it runs is a constant in `apps/ml/src/bms_ml/db/sql.py`, and `tests/sql_guard.py` refuses anything but a read of the allowlisted relations or an insert into `ml.*`; `db/gateway.py` is the only `psycopg` importer, and `config.py` the only reader of `os.environ`. `serve` is a light parent (scheduler and `GET /health` on `127.0.0.1` only) that runs each cycle as child processes (`run-once`, then, since `E1.2a`, `run-anomaly --as-of <tick hour>`); the NestJS API stays the browser's only server. **Since `E1.4` (Amendment 3; #1358–#1361)** the API reads forecasts (`GET /ml/points/:pointRef/forecast`, `GET /ml/forecasts`, §3) and three screens draw them, each labelled **advisory**: the asset history chart (a p10–p90 band and a dashed p50 past a "now" line), the *Forecasts* page at `/forecasts`, and the `forecast` dashboard widget. A forecast is marked stale when its run's first bucket is more than 3 whole hours before the current hour. **Since `E1.4e` (Amendment 4; #1365)** the history chart and the widget also draw, for each past hour, the forecast made **1 h ahead** (`GET /ml/points/:pointRef/forecast/past`: the newest succeeded forecast issued before the hour and no more than 3 h before it, else a gap) as a dashed p50 line in a spare series colour no actual line uses (`pastForecastPalette`), beside `avg` on any window, still advisory, and with **no accuracy number** anywhere. **Three colours since `F4.377` and `F4.381`** (ADR 0135, the owner's rulings of 2026-11-16): the actual line, the past forecast and the live forecast each take their own palette — `seriesPalette`, `pastForecastPalette` (`series-2`, `-6`, `-7`, `-8`) and `forecastPalette` (`series-3`, `-4`, `-5`, the live band and p50), which share no role, so the live forecast never takes the actual line's colour. `forecastRoles` (`apps/web/src/lib/forecast-colours.ts`) puts first the past and live roles that keep the first actual, past and live colours each **CIEDE2000 ≥ 20** apart in every profile and theme — `series-2` and `series-3` wherever they hold — picked in code, with no token change (`tests/f4.381-forecast-colours-distinct.test.ts`, `chart-theme.spec.ts` C6). Since #1364 `serve` scores the current hour at once when it starts between HH:05 and HH:55, so a deploy near HH:05 no longer loses that hour. Compose profile `ml` (local `mem_limit 2g`, `cpus 2`; the AWS demo host 1 vCPU, 1 GiB, read-only root, `cap_drop: ALL`), on an `internal: true` network shared with `postgres` alone, no port; on AWS it is off until `bms-ctl ml start`. **§9.4 applies to Python packages**: a dependency enters only through `uv add` / `uv lock` from a shell with ADR 0135 amended in the same commit, which the dependency gate enforces (§9.11). Readiness before modelling: `pnpm --filter @bms/db ml:readiness` (read-only). |
| Degradation trends | **ADR 0138** (`E1.5`). **Read time, real assets only, no table, no migration, no cache, no `apps/ml` change**: `apps/api/src/degradation/` computes, per request, a *time to limit* from two daily indicators — the asset's health score (its limit is the lower edge of the template's `fair` band) and, for each ruled point that is an ML target, the daily mean (its limit is the nearest covered threshold rule ahead, read through `readThresholdRules` and `covers`). Days are **local days** built from the `_1h` buckets, never the UTC `_1d` ones. A trend is reported only when **all** hold: a 28-day window with today excluded, at least 21 days with a value, the current value is the mean of the last 3 days, a Theil–Sen slope, a Mann–Kendall p < 0.05 **and** a 90 % slope interval that excludes 0, and a crossing 1 to 90 days away. The answer is a **range** (`{ min, max \| null }` days), never a single day or date. **Advisory only**: the label *Estimated*, the *Advisory* pill, the fixed disclaimer, no severity colour, no accuracy figure; the maintenance-schedule note is display only and moves no `next_due_at`. It **reaches nothing**: no alarm, notification, work order, report, export, copilot tool, LLM, or schedule change (`tests/e1.5-degradation-containment.test.ts`). The "real asset" test is the one `apps/ml` and the advisories use. A learned RUL is parked `E1.5d`. |
| Master data  | Organization → Location tree → Asset + `/admin/*` CRUD with `admin`/`organization_admin`/`location_admin` roles (ADR 0008–0010); the RTU is not in the chain since ADR 0018 (below). **Locations form a tree of any depth since `F2.10`** (**ADR 0098** and its Amendment 1, migration `0103`): `bms.locations.parent_id` (`NULL` = a root) under a composite same-organization FK, at most `LOCATION_TREE_MAX_DEPTH` (8) levels, and the `locations_tree_guard` trigger behind the service's own pre-checks (§4.4). **Composite foreign keys hold an asset's and an RTU's organization equal to their location's, and a wired asset's RTU at the asset's own node** (**ADR 0102**, migration `0113`, `F4.132`/`F4.137`); the migration refused rather than repaired, the service pre-checks stay the first refusal, and a fixture that needs a now-forbidden row plants it as the superuser with constraints off (`apps/api/src/testing/constraints-off.ts`). An asset or RTU may sit on any node, leaf or interior. A location grant covers the node's subtree for read and manage (§4.7). Only an organization-level administrator creates or moves a node — `PATCH /admin/locations/:id { parentId }`, audited `master.location.move` with both parents. **Since `F4.243` (ADR 0098 Amendment 2) the onboarding commit creates a child** when the draft names `location.parentCode`, audited `master.location.create` with `parentId` in the payload; it refuses with the same `location_parent_not_found`, `location_parent_inactive` and `location_depth_exceeded`. Deactivation is bottom-up. Every tree-write refusal is a `{ message, reason }` body: 400 for `location_parent_not_found`, `location_parent_cycle` and `location_depth_exceeded`, 409 for `location_parent_inactive`, `location_has_active_children` and — on an asset or RTU create or reactivate, or an asset `PATCH` that changes `locationId`, onto an inactive node — `location_inactive`. **Two catalogs are no longer in that chain, and both are `/admin/*` routes that answer to a different gate.** `bms.point_keys` — ADR 0051 decision 2 / migration `0057` made it one fleet-wide list with no `organization_id`, so it is platform vocabulary (§4.4) rather than a child of Organization; since `F2.11` (ADR 0051 Amendment 6) it carries the 139 electrical class keys as well — 187 rows on a cold start then, 653 at `E4.3`'s close (a cold seed on 2026-09-24: electrical 200, mechanical 175, water 109, facility 95, hvac 49, environment 19, it 6) — and **a seed re-run rewrites every row's `name` and `domain` outright** while `PATCH /admin/point-keys/:id` admits both — the revert of an administrator's rename is `F4.76`, an open owner decision. `bms.asset_roles` was never in the chain at all, and since `F3.40` it has `/admin/*` writes of its own: `POST`/`PATCH /api/v1/admin/vocabularies/asset-roles` (ADR 0051 decision 5). For both, reads stay open to the roles above and **every write is global `admin` only** — see §4.7. The single exception is the onboarding commit path, which may *create* a point-key code at `organization_admin` (ADR 0051 Amendment 1) and never edit one — a boundary migration `0059` now enforces in the grants, not only in the service. **`bms.asset_roles` has no such exception and therefore no revoke**: nothing writes it on the tenant pool, which is the trigger §4.4 states. **ADR 0018** separates the axes: an asset must have a `location_id` (`NOT NULL`) and need not have an `rtu_id` (nullable); telemetry provenance binds at `asset_points.source_kind` (`measured`/`manual`/`computed`/`unmapped`), not at the asset. **The ten canonical ESKOM locations and `ESK-DECOMM-01` are seed-owned rows** (**ADR 0080**, `F4.169`/`F4.170`, 2026-09-28): each carries `meta.seedKey`, and every `db:seed` restores a canonical location's slug, code, name, type and coordinates (`ESK-DECOMM-01`'s slug, code and inactive state only), so an admin edit to them is reverted on the next boot — unless two rows claim one identity, which the seed logs and leaves alone. The seed never writes `parent_id`, so an admin's move of a seeded row stands, and since `F2.10` it re-activates a seeded row only when it is a root or its parent is active, so the boot never raises `location_parent_inactive`. **The admin API never writes `seedKey`** — location `POST`/`PATCH` and the onboarding commit strip it from a request, and a `PATCH` keeps the stored key — so do not add a write path for it. `verifyHierarchySeed` checks that the seeded sets are **present**, not exact totals, so an admin-created location, RTU, asset or organization no longer stops `db:seed`; an extra row is invisible to it |
| Asset templates | `bms.asset_templates` + `bms.template_points`, where a row **is** a version and `assets.template_id` pins it (ADR 0015). Published versions are immutable; editing one creates the next draft. `POST /admin/asset-templates/:id/instantiate` builds assets from a published version — target is `rtuId` **xor** `locationId`. Since `F4.254` the body is `instantiateAssetsBodySchema` in `@bms/shared` (`contracts/asset-template-instantiate-writes.ts`), and the route is the copilot entry `assetTemplate.instantiate` (target `assetTemplateDeploy`), with `components/asset-templates/instantiate-wizard.tsx` as its wizard. Since `F2.29` (ADR 0039 Amendment 1) the one `bms.assets` insert stores the request's `sourceDataKeyVars`, without `asset_code`, in `source_data_key_vars` (the onboarding commit reaches the same insert), and nothing writes that column again. A `template_points.kind = 'derived'` point is still re-validated against the active catalog, but **instantiation** never creates an `asset_points` row for it. Since `F2.4` and `F2.6` two other paths do, both writing the same synthesised `computed:<pointKey>` from one shared formatter: `CalcWriteService` on the point's first computed value, and the ADR 0039 override endpoint, which creates the row **eagerly** because waiting for a first value is circular when the override may be the very thing that lets one be produced. **A version is no longer a one-way pin**: `POST /admin/asset-templates/:id/migrate` moves an asset between published versions of the same code, previewed and audited (ADR 0039) — see *Template versions & overrides* below |
| Template content | `asset_templates.content` carries the `E1.7` overlay under **ADR 0019**, tiered by whether a consumer exists on `main`. **Bound** (`alarms`, `maintenance`) import their vocabularies from `rules.schema.ts` / `maintenance.schema.ts` — never restate them. **Since `F4.45` two of them are no longer enums**: `alarms[].category` is a *code* into `bms.rule_categories` (ADR 0031 A1) and, since **ADR 0032**, `alarms[].severity` is a code into `bms.alarm_severities`. The schema bounds their shape only; the check that each names a live value lives in `AssetTemplatesAdminService.assertTemplateAlarmVocabularies`, called on create, update **and publish** — publish was added by ADR 0032 and is not optional, because it used to get the check for free from the enums and a pre-ADR row could otherwise be published carrying an alarm the rule engine cannot run. **That method deliberately does not call `assertRuleCategory`/`assertAlarmSeverity`**: those echo the rejected code back, which is right for a value a caller just typed and wrong over *stored* content, where pre-ADR rows hold arbitrary JSON and the echo becomes a disclosure channel. `operator` is still an enum — but **since ADR 0019 Amendment 2 (`F2.13`, 2026-09-02) `operator` and `thresholdValue` are a paired optional group**: both present or both absent, enforced by `superRefine` in `asset-templates-content.schema.ts`, so a stock alarm can carry a meaning and no number and the Alarms tab renders "value set per site at commissioning" for it. A half pair is refused on create, update and publish, and nothing seeds a number for a pair-absent row (decision 4). The guard was **relocated, not dropped** — a template is an authoring surface, so a category that does not exist is a defect authored now and found whenever template alarms become rules. **`alarms.philosophy.skill` joined the Bound list under ADR 0034** (`E2.1`) — not via the enum-to-code route `category`/`severity` took, since `skill` was plain free text rather than a `z.enum`, but the same destination: a code into `bms.alarm_skills`, checked by a third non-echoing branch of the same `assertTemplateAlarmVocabularies` call. `cause`/`impact`/`action` stay ordinary free text, as they always were. The other three enrichment fields named by `E2.1` — affected assets, energy/water/production impact, ETR — are properties of a *live alarm instance*, not an asset class; a template describes a **class** and cannot carry one instance's affected assets, impact figures or ETR — permanently, not merely until a consumer exists. **Anchored** (`kpis`, `dashboards`) check point-key references — though `dashboards` left the *thin* end of that tier on `F3.1a`, and since `F3.2` (2026-09-17, ADR 0067) it has a consumer on `main`: instantiation materialises every view into `bms.dashboards` rows for the asset; see below. **`kpis` has a consumer on `main` too since `F2.33`** (**ADR 0097**, 2026-10-09): `GET /api/v1/assets/:assetId/kpis` evaluates the pinned version's KPIs at read time — see *Calc engine*. `kpis.expression` is **no longer always opaque**: `dialect` widened from a locked `"unvalidated"` literal to `z.enum(["unvalidated", "bms-calc-v1"])` (**ADR 0036**, `F2.3`), and `"bms-calc-v1"` triggers real parsing — grammar, whitelisted functions, and a `{pointKey}` cross-check against `pointKeys` — through the parser in `packages/shared/src/calc-dsl/` (see the *Calc DSL* row below). Existing `"unvalidated"` rows keep validating as bounded strings, unchanged; nothing forces a re-save. The enum has since grown with the grammar — `KPI_DIALECTS` is `"unvalidated"` plus `CALC_DIALECTS` (`v1`, `v2`, `v3`) — and since `F2.33` a KPI in any of the three is evaluated at read time, while an `"unvalidated"` one is listed with `state: "unvalidated"` and `value: null` and never evaluated. **A dashboard view is no longer ordered point keys only — `F3.1a` opened it** (**ADR 0047**). `TemplateDashboardView` now carries an optional `widgets[]` beside `featured[]`, each widget typed by the closed `widgetType` vocabulary and each carrying its own `pointKeys`. **It is no longer the SAME vocabulary the runtime tables use, and that sentence was true until `F3.35`**: `table` requires exactly one catalog source, a template binds point-key *strings* and has no way to express a `bms.dashboard_widget_sources` row (which is keyed by `widget_id`, and a template widget is not a widget row), so a template `table` would carry no binding of either kind and `F3.2` would instantiate a card that can never render. Excluded by ADR 0048 Amendment 1, and the rule ruled is narrower than "no tables in templates" — **a widget type is template-authorable when it can be fully bound by point keys** — so a sixth type with a required source is excluded with no new ruling. The exclusion is one `Exclude` in `packages/shared/src/asset-template-content.ts` and lifts on its own if templates ever carry a catalog binding; the compile-time type and the runtime list in `apps/web/src/lib/widget-config-form.ts` are held together by a test, because a `Record<WidgetType, {min: number}>` cannot be read at the type level. The two halves are validated the same way, and that is the part worth knowing: `collectContentPointRefs` walks `widgets[].pointKeys` as well as `featured`, so a widget naming a point the template does not declare is refused on create, update **and** publish exactly as a `featured` entry is. A template widget is a **strict discriminated union** — unknown keys are refused, because this is an authoring surface, the opposite direction from the response contract in `packages/shared/src/contracts/` (§4.8). **Reserved** (`optimisation`) is **rejected**, naming its blocking item — though `health` left that tier on `E1.3` (ADR 0050, 2026-08-30), the fourth of ADR 0019's five reopenings; it carries `weights` and ordered band cut-points, and its blocking item `E1.1` was retired by the client rather than delivered. Every referenced point key must be one the template declares — checked on create, update and publish, because `content` and `points` are patched independently and a points patch can orphan content the request never mentioned. `POST :id/draft` is deliberately **exempt**: it byte-copies stored content, and validating it would strand a pre-ADR template behind its own immutable published version. **The alarm half is no longer authoring-only** — `E2.4` (ADR 0058) makes every `content.alarms[]` entry seed one `bms.automation_rules` row per created asset at instantiate, with `source = 'template_alarm'` and four provenance columns, so `assertTemplateAlarmVocabularies` is now re-run at instantiate too: a category or severity retired between publish and instantiate is refused there rather than reaching a live rule. A republish never moves a live rule; drift is reported and re-apply is per rule and explicit. Nothing converts the maintenance half into a running row; that stays authoring-only |
| Calc DSL     | Small hand-rolled scalar-arithmetic grammar, dialect `bms-calc-v1` (**ADR 0036**, `F2.3`) — arithmetic over `{pointKey}` brace references, numeric literals, and a whitelisted function set (`min`/`max`/`abs`/`round`/`clamp`); no assignment, no control flow, no string ops. Lives in `packages/shared/src/calc-dsl/` (tokenizer, recursive-descent parser, AST types, a pure `validateFormula(expression, knownRefs)`) so both the API (write-time validation) and the authoring UI (`F2.5`, shipped) share one grammar rather than each guessing at one. **`F2.5` widened this surface** (ADR 0038 decision 6): `tokenize`, `Token`, `TokenKind` and `CalcTokenizeError` are now exported too, so the editor colours a formula from the same lexer that validates it instead of carrying a second grammar. That makes `TokenKind` a **third frozen contract** in `packages/shared` — adding a token kind is a cross-package change from here on, because the editor's theme reads it — the situation ADR 0019 left open for `kpis[]`. **`eval`/`new Function`/`vm` are never used**, checked by a source scan over the directory rather than a hardcoded file/token list, so a future `evaluator.ts` cannot slip past it. Bounds mirror the existing KPI caps: `expression`/`formula` ≤1000 chars, ≤20 distinct point references, parser recursion depth ≤64, and a numeric literal long enough to overflow to `Infinity` is rejected lexically rather than passing silently. Errors carry the parser's own `code`/`position`, rendered through `formatCalcError` and wired into both the `template_points.formula` and `kpis[].expression` validation messages. `template_points` gained two nullable columns, `formula`/`formula_dialect`, enforced at the Zod layer — `kind: "derived"` requires both, `kind: "measured"` requires neither — not a DB `CHECK`, mirroring the `rtuId`/`locationId` exclusivity precedent in the same schema file. **A derived point's formula may reference measured points only, never another derived point, including itself** — chained/derived-to-derived formulas need dependency ordering and cycle detection, deliberately left to `F2.4` rather than decided here, and **decided at last by ADR 0055 on 2026-09-04** — for a new `bms-calc-v2` dialect, which repeals ADR 0036 decision 7 and accepts the ordering and cycle-detection cost. That does not loosen this sentence: ADR 0055 decision 3 freezes `bms-calc-v1` at today's meaning permanently, so the rule above remains the exact behaviour of every `v1` formula, forever. **`bms-calc-v2` shipped 2026-09-05 (`F2.9`)** and is a strict superset — an added branch behind a dialect check at every production, never an edited `v1` one, which is what makes decision 3 structural rather than a matter of care. Its additions are `@site`/`@domain`/`@group` aggregates, asset-qualified `{CODE.key}` references, `sum`/`avg`, and a cap of 8 distinct cross references beside the unchanged 20 local ones. `TokenKind` gained `scope` and `string`; the AST gained `qref` and `aggregate` as **new kinds**, so every exhaustive consumer must decide rather than silently treating a cross-asset reference as a local one. **`bms-calc-v3` shipped 2026-09-19 (`E4.1a`, ADR 0070)** on the same construction — a strict superset of `v2`, held by a pairwise property test over `(v1,v2)`, `(v1,v3)` and `(v2,v3)` — adding the `$key` parameter reference: a `param` token whose text drops the `$`, a `param` AST kind, `paramRefs` on `ParseResult` (cap 8, `MAX_FORMULA_PARAM_REFS`), and a **fourth** `evaluate()` map so a local point key spelled like a parameter key can never shadow it. `$a-b` lexes as `$a - b`, which is why a key may never contain `-`. **A dialect gate asks for the capability, never the version**: `isCrossAssetDialect` / `isParameterDialect` in `limits.ts`, and `tests/adr-0070-calc-v3-invariants.test.ts` part (b) forbids a literal `=== CALC_DIALECT_V2` outside the three grammar files — fifteen such gates each silently excluded `v3`, two of them from a cycle check. `v3` is `scheduled`-only like `v2`. **`E4.1b` (2026-09-19) added the window half of `v3`** on the same construction: a `window` token (an integer glued to `m`/`h`/`d`, or one of four calendar words reserved under `v3`), `window` and `hours` AST kinds, `windowReads` on `ParseResult` (cap 8, `MAX_FORMULA_WINDOWS`; deduped by `windowKey`, a rolling window normalised to minutes) and a **fifth** `evaluate()` map; `sum`/`avg` are the window form on a comma after the point reference and the `v2` aggregate on a scope, `delta`/`hours` are `v3`-only; a window over a scope aggregate refuses (`window_over_aggregate`) — a windowed site total is two layers. The parser visits the window's point, so it joins `refs`/`crossRefs` and every rule on those lists holds unchanged. `isWindowDialect` is the third capability predicate, and part (b′) of the same test forbids a literal `=== CALC_DIALECT_V3` too. **No evaluator lives here** — nothing computes a value from a parsed expression against live telemetry, including what "the current value of `{X}`" means (latest sample vs. rolling window) and null/stale-input/divide-by-zero handling; see the *Calc engine* row below |
| Calc engine  | Evaluates `bms-calc-v1` formulas against live telemetry and writes the result (**ADR 0037**, `F2.4`). `packages/shared/src/calc-dsl/evaluate.ts` is the pure evaluator — no clock, no I/O — refusing a non-finite result **at the node that produced it**, not only the root (`min({A}*{B}, 5)` refuses at the multiply, not the `min`), and normalising `-0` to `0`. `apps/api/src/calc/` resolves what "the current value of `{X}`" means: **trigger mode is per formula**, `template_points.calc_trigger` is `streaming` or `scheduled` (interval `calc_interval_seconds`, both new nullable columns, migration `0036`), never a property of the engine. **Streaming** mirrors `AlarmEngineService` — `CalcStreamingService.onModuleInit` subscribes `hub.on("readings")`, a 60s-cached definition loader (`CalcDefinitionsService`), one `try`/`catch` per formula so one failure never costs the batch, and every candidate `(assetId, templatePointId)` pair deduped before evaluating — a formula with more than one ref must not double-evaluate when a batch happens to carry fresh readings for more than one of them. **Scheduled** is one self-scheduling `for (;;) { sweep; await sleep(...); }` loop (`CalcSchedulerService`/`runSchedulerLoop`) — **never `setInterval`**, the same shape `apps/ingest`'s `runPollLoop` already uses, so §9.4 is not triggered by adding a scheduling library. `lastRunMs` is keyed on `(assetId, templatePointId)`, **never `templatePointId` alone** — one published template instantiated on several assets shares a `templatePointId`, and keying on the bare id lets the first asset processed each sweep mark every other one as "just ran", starving it silently forever; the stored value is the formula's own **bucketed** tick time (`bucketTimeMs`), not raw wall-clock `now()`, so sweep-cost drift self-corrects rather than compounding. Staleness is per formula too — `max_input_age_seconds`, defaulting to a deliberately loose 300s — and "missing" vs. "stale" stay distinguishable inputs, never conflated. **Every skip is counted, none silent** (`bms_api_calc_skipped_total{reason}`) — an unusable stored definition, a missing/stale input, and a non-finite result are all distinct labelled reasons, alongside `bms_api_calc_values_written_total` and the `bms_api_calc_active_formulas` gauge. Writes go through `CalcWriteService`, **not** `TelemetryWriteService`: no JWT, no `MasterDataAuditService`/`bms.audit_log` row — auditing every machine-generated sample would flood `F4.14`'s read API — computed provenance (`source_kind: 'computed'`, `rtu_id: null`, `source_data_key` synthesised as `computed:` plus the point key, length-checked against the column before the insert since a point key alone can be valid up to 128 chars while the composite cannot, on-demand `asset_points` mapping creation SAVEPOINT-isolated per pair so one pair's DB failure never aborts the batch), and `onConflictDoNothing`-only value writes: a recompute of the same `(time, assetId, pointKey)` is a database no-op, never an overwrite (decision 8's idempotency guarantee). Re-entrancy is closed twice over — the streaming host's own input filter, resolved on `(assetId, pointKey)`, can never match the engine's own output because ADR 0036 decision 7 forbids a derived point referencing another derived point, and a same-instant recompute is a no-op regardless. `tests/adr-0037-calc-engine-invariants.test.ts` statically scans every file under `apps/api/src/calc/` for `setInterval` and for the forbidden audit-path imports, plus wiring checks that `CalcModule` is still in `app.module.ts` and both hosts' `onModuleInit` still call their real entry point — deleting any of those three one-line wiring points fails a test rather than leaving a green, fully-covered suite with an engine that never runs. **Since `F2.6` the definition loader no longer reads `template_points` alone** — see *Template versions & overrides* below. Anything that queries calc configuration must go through `CalcDefinitionsService`; a template-only `SELECT` written here would silently ignore every per-asset override, which is the failure ADR 0039 names as its highest risk. **Still not owned here for `v1`**: no chained/derived-to-derived formulas — and `F2.8`'s wiring, which this row used to list as absent, **shipped on 2026-09-06** on `v2`: the stock incomer's `site_kw`/`it_kw`/`pue` are ordinary scheduled `v2` definitions this engine evaluates, and `apps/api/src/telemetry/pue-ratio.ts` reads their written values (Σ/Σ over the incomers in scope, bounded at 900 s for the latest read, `null` when no fresh pair is in scope) in place of the fitted curve. The *reason* the `v1` refusals stand changed on 2026-09-04 and the distinction matters. It is no longer "deliberately undecided": **ADR 0055 decided it**, repealing ADR 0036 decision 7 rather than narrowing it, so a `bms-calc-v2` formula may aggregate over `@site`/`@domain`/`@group`, may name another asset directly, and may read a derived point — at the cost of a topological ordering pass ahead of the sweep and a cycle detector running at save time *and* every tick, since an aggregate resolves its members at evaluation time and an asset joining a site can make a saved formula cyclic with no formula edit. **All of that shipped on 2026-09-05 (`F2.9`)**, and this row's `v1` description is unchanged because decision 3 freezes `v1` permanently. What `F2.9` added: `calc-graph.ts` is the **one** builder feeding both detectors — the save-time check and the per-tick sweep — held by a source scan asserting exactly one definition of `buildCalcGraph(`/`topologicalOrder(` under `apps/api/src`, because two implementations of decision 8 drifting apart is the failure it exists to stop. `CalcScopeService` resolves membership once per sweep on the fleet role, filtered to the **owning asset's** `location_id` on both reference forms (decision 12) — `assets.code` is globally unique, so a lookup without that filter succeeds across locations *and* across organizations, and the formula reads another tenant's telemetry. Coverage follows decision 11's four rules, and **a `null` `min_coverage_ratio` means fail closed — every declared member must be fresh — never "no limit"**. `v2` is `scheduled`-only (decision 10), which is what keeps the re-entrancy argument above sound: `getInputKeys()` indexes streaming definitions only, so the engine's own write still cannot re-enter. That argument is re-derived in `calc-batch.ts` rather than inherited, because the guard it used to rest on is exactly what decision 7 repealed. Every refusal in both hosts goes through one helper per host, held by a scan asserting `countCalcSkipped(` appears exactly once per file — ten call sites were ten chances for the next reason to be counted but not recorded. **Since `F2.33` (ADR 0097 decision 5) the input assembly is shared with a read host**: `readPairSamples`, `resolveCrossInputs` and the local-input loop moved out of `calc-scheduler.service.ts` into `calc-input-assembly.ts` (`assembleInputs`), which the scheduler and `AssetKpisService` (`apps/api/src/assets/asset-kpis.service.ts`, behind `GET /api/v1/assets/:assetId/kpis`) both call. The same-tick overlay is a parameter (the KPI host passes an empty one), so is the window end (the KPI host floors the request time to the minute), and a refusal is a **returned value**: the scheduler's `refuse` still counts and records every scheduled refusal, while the module and the KPI host call `countCalcSkipped`, `CalcStatusRegistry` and `.record(` **zero** times — `READ_ONLY_CALC_FILES` in `tests/adr-0055-calc-v2-invariants.test.ts`, a separate list because the hosts' exactly-once rule would refuse them. `CalcModule` now also exports `CalcScopeService`, `CalcInputsService` and `CalcWindowsService`, as resolvers only; the two hosts stay private, and `AssetsModule` imports `CalcModule`, never the reverse. A KPI is ADR 0037's read-time display value — never written, cached or scheduled: `windowMinutes` (15 by default, 60 at most) is its staleness budget, a `v2` aggregate fails closed (a `null` coverage ratio) and reports how many declared members it `excluded`, and the route returns counts, never a member's id or code or a per-member list — though by **Amendment 1** a qualified-reference or one-member KPI's value is that asset's reading, and `inputAsOf` can be a member's sample time |
| Template authoring | The screen for everything the three rows above define (**ADR 0038**, `F2.5`). **Exactly eight tabs** over one template version — Details, Points, Calculations, KPIs, Alarms, Dashboards, Maintenance, Health (ADR 0038 Amendments 4, 5 and 7) — because a type cannot stop a ninth being added and a behavioural test would simply agree with whatever it found. **The count is held in three executable places, not one**, and an agent that finds only the first will meet the other two as unexplained red: `tests/adr-0038-template-authoring-ui.test.ts` (the source scan), `apps/web/src/lib/template-tabs.spec.ts` (the count, the id string, a reserved-section list **and** the resolver's fallback list), and `apps/web/src/lib/template-tab-guard.spec.ts` — which holds it **arithmetically**, as a count of ordered tab pairs (`n(n-1)`, so eight tabs give fifty-six). That third file holds the count as arithmetic (`n(n-1)`) rather than as the number of tabs, so a search for the tab count does not find it. This paragraph said "a source scan", singular, until `F3.1e`; the third gate was found by a compliance review, and the singular is corrected here rather than left to be rediscovered. **Since `F4.355` (ADR 0038 Amendment 7, 2026-11-11) the only `content` section with no tab is `optimisation`**, held closed by §6: it would error if authored, so a tab for it would be worse than none. The other two that once had none were tab-less for a different reason that must not be collapsed into that one — `maintenance` and `health` were accepted by the API and simply had no editor, a stored value surviving `mergeTemplateContent` untouched — and each got its tab by amendment: `maintenance` in `F2.19` (Amendment 5 Part B), `health` in `F4.355` (Amendment 7: a band table and per-point weights, with a **Use the standard five bands** button that is a preset an author clicks, not a default — ADR 0050 Amendment 4). **`dashboards` became the sixth tab in `F3.1e`** — `F3.1a` gave it widgets, discharging ADR 0038:124's condition (*"it becomes a tab when `F3.1` gives it widgets"*), and **[ADR 0038](docs/adr/0038-template-authoring-ui.md) Amendment 4** moved the count five → six. **The number still moves only by amendment, never by editing a gate**: an agent that edits one to make a ninth tab pass has defeated the mechanism instead of changing the decision. **A published version renders read-only** — decision 3, and the single failure mode it exists to prevent is an editable formula field on a published template, so both formula surfaces derive `readOnly` from `formulaFieldsAreReadOnly(status)` rather than restating the statuses. **Authoring is role-hidden and scope-refused** (decision 10): the role half is `templateFormsAreEditable(role, versionIsEditable)`, which gates the *forms* and not merely the lifecycle buttons — gating only the buttons shipped a page that looked correct while every field stayed editable for a `location_admin`, who could then author a whole form and lose it to a 403. The organization half is not derivable in the browser and falls through to the API 403, which **renders inline the way decision 10 assumes since `F4.52`** (2026-08-22, PR #136) — before that fix `clearSessionOnAuthFailure` cleared the session on 403 as well as 401, so the refusal logged the user out of a valid session instead of explaining itself. It clears on **401 only** now, and that narrowing is correct only while no 403 in this API is repairable by signing in again; `tests/f4.52-auth-failure-status.test.ts` gates the premise, so read it before letting a guard or an exception filter answer a token problem with a 403. **Every rule lives in `apps/web/src/lib/` with a spec**, never in a `.tsx`: `apps/web`'s Vitest project defaults to `environment: "node"` and the coverage `include` stops at `src/lib/**`. **A component is no longer unreachable** — since `F3.8` (ADR 0042) the project also collects `src/**/*.test.tsx` and a file opts into jsdom with its own docblock; see §3's `web/` entry. It is still invisible to the *coverage* gate, which is what this rule turns on. Logic left in a component is invisible to both gates, which is why nineteen `lib/` modules carry this feature's decisions — `F3.1e` added the nineteenth, `template-dashboard-form.ts`, and put only wiring in its three `.tsx` files |
| Template versions & overrides | How a published version's changes reach assets already built from the old one, and how one asset departs from its version (**ADR 0039**, `F2.6`). **Two mechanisms, deliberately separate.** *Migration* re-pins `assets.template_id` between published versions of the same code — explicit, previewed as a version delta, audited, never follow-the-latest, because a publish must not silently change what a live plant computes. It **refuses** rather than reconciles: a delta that removes or re-keys a `measured` point (that `asset_points` row is physical wiring `apps/ingest` and the rule engine read), a *required* measured addition whose `source_data_key_pattern` uses a token the asset does not store (since `F2.29`, **ADR 0039 Amendment 1**, instantiation writes the request's variables once into `bms.assets.source_data_key_vars`, migration `0102`, and migrate resolves an addition from them plus `{asset_code}`, set last; an asset built before `0102` stores `NULL`, so for it every token beyond `{asset_code}` is still refused — there is no backfill, because its variables exist nowhere to recover — and the message says why, or names the token a stored set lacks), a domain change (`assets_domain_fk` would not catch it — both values are valid codes — and re-pinning alone would make the pin and the asset disagree), and a measured addition onto a point key the asset already has a row for. Since `F2.30` (ADR 0056 Amendment 3 part C) it also refuses a stored metadata override whose merged pair the **target** version's defaults invert (`metadata_override_invalid_on_target`, 409, checked in `buildPlan` before any transaction opens with the asset side's own `validateMergedPointMetadata`, imported and not restated); since `F2.24` the delta lists a changed metadata default (`measuredMetadataChanged`) rather than letting it pass unseen. **No backfill; nothing recomputes history** (ADR 0037, unchanged) — a series whose formula changed midway is an accepted, recorded hazard. *Overrides* are five nullable columns on `bms.asset_points` (migration `0037`) mirroring the same five on `template_points`. **The resolution is `coalesce(asset_points.<col>, template_points.<col>)`, per column, asset-first, over a LEFT JOIN on `(asset_id, point_key)` — and it is the highest-risk line in the feature.** It sits in the hot path of every scheduled and streaming evaluation, and each way of getting it wrong computes a wrong number *silently*: an INNER join drops every derived point with no `asset_points` row, which is the normal state; a reversed coalesce makes every override inert; a whole-row coalesce lets one override blank four inherited values. None of them throws, and every calc unit test constructs its dependencies directly, so reverting the query to a template-only `SELECT` leaves the entire suite green — which is why `tests/adr-0039-resolution-merge.test.ts` scans the source for the join, both halves of its condition, all five per-column coalesces in order, and the two things that must **not** be there. Three columns are deliberately not treated alike: `kind` is **never** coalesced (an asset cannot turn a measured point derived), `active` is **not** filtered (deactivating a telemetry *mapping* must not silently stop a formula), and `source_kind` **is** filtered to `computed` (`AssetPointsAdminService.create` resolves a point key against the catalog alone with no template awareness, so an operator can map a mapping row onto a key the pinned version declares `derived`; such a row is all-NULL today, so omitting the filter happens to give the same answer — by accident, one write away from resolving a formula out of ingest wiring). `null` means **inherit**, which makes one mistake structural rather than careless: an override cannot *clear* an inherited value, so a scheduled template point can never be overridden to streaming, and changing the trigger while leaving the interval alone is a counted skip. Both the API and the browser say that in the same sentence. **An override formula may reference measured points only** — the same rule `assetTemplatePointsBodySchema` applies to a template author, restated here because this endpoint is a second author for the same engine: on a `scheduled` trigger a self-reference compounds every interval until it is non-finite, since the scheduler stamps a fresh wall-clock bucket each tick and `ON CONFLICT DO NOTHING` never dedupes it |
| Point metadata & mapping sheet | Since `F2.7` (**ADR 0056**, 2026-09-07) every measured point may carry **five nullable metadata columns** — `scale_multiplier`, `scale_offset`, `eng_min`, `eng_max`, `quality_policy` — on `bms.template_points` as the class default and on `bms.asset_points` as the per-asset override, resolved `coalesce(asset, template)` per column (ADR 0039's calc-config shape); a resolved `NULL` is today's behaviour (×1, +0, no band, `discard_bad`). **Two layers hold the rules, and they are different rules:** the database holds the *within-row* ones as CHECKs — `eng_min < eng_max`, `scale_multiplier <> 0`, the policy enum (`0063`), and finite values in `0031`'s range form (`0064`, because Postgres sorts `NaN` above every float so `<` and `<>` admit it) — while `apps/api`'s Zod layer holds the *merged pair* (`validateMergedPointMetadata`, naming the inherited bound), which no row CHECK can see — run on every asset-side write and, since `F2.30`, again at template-version migrate against the **target** version's defaults. **The ingest host applies them in one fixed order per target — quality policy, scale, finite, range — and drops with a counter, never a stored quality mark**: `telemetry.point_values` is untouched and ADR 0050's "in safe range" stays threshold-based; the engineering range is an instrument band, not an operating limit. Scaling applies to adapter samples only — `F1.8`/`F1.9` values are engineering values already. `BINDING_QUERY` coalesces the five over a LEFT JOIN to `template_points` (measured: 1.56 → 1.70 ms). **The mapping sheet is one workbook per location** (`GET /admin/asset-points/mapping-sheet.xlsx?locationId=`): existing non-computed rows plus pre-fill suggestions from `source_data_key_pattern` with `{asset_code}` and every variable the asset stores substituted (`F2.29`; `{asset_code}` set last) and other tokens literal, `active` blank meaning "not taken"; `POST …/mapping-sheet/preview` returns creates, field-level updates, unchanged, untouched suggestions and per-cell errors from **one closed list of 24 codes** (`MAPPING_SHEET_ERROR_CODES`, with the web's labels `Record<code, string>` so a new code fails `pnpm build`); `POST …/mapping-sheet/commit` writes the valid rows in one transaction and skips the rest (the owner's ruling, against all-or-nothing), re-keys in three phases so a key swap cannot trip `asset_points_asset_source_key_idx`, and audits each written row through `MasterDataAuditService.writeMany`. Export → import is an **identity**, gated by `assertExportedRowsPlanAsIdentity` and by the integration suite on a fixture location — which is why an empty stored unit reads as `null` (`storedText`) and a retired RTU's code is accepted only where the row already points at it. **Since `F2.26`/`F2.28` (ADR 0056 Amendment 3 part B)** the export writes a second, read-only `TEMPLATES` sheet after `MAPPINGS` (each pinned version's measured points, the pattern literal, the five defaults), which the import never reads because it selects `MAPPINGS` by name; and the `MAPPINGS` header is **tolerant**, replacing decision 7's exact-header rule — known columns in any order, each cell read by its resolved index; an unknown header, a blank one between known ones, a duplicate, or a missing column not listed in `MAPPING_SHEET_OPTIONAL_HEADERS` (empty today) is `header_mismatch` on the file, so a misspelt header still cannot read as a blank column. **The in-app bulk editor is all-or-nothing** (`POST /admin/asset-points/bulk-update`, ≤ 500 ids) and stays outside the copilot catalog for good (`MULTI_TARGET`, `F4.254` ruling 3) — it has no preview to make skipping safe; that asymmetry is deliberate and flippable by amendment. **Every spreadsheet upload runs two guards before it costs anything** (`apps/api/src/admin/spreadsheet-guard.ts`, shared with `F1.9`'s importer): `zipInflationProblem` reads the zip central directory and refuses a declared inflation over 64 MiB or zip64 sizes before `XLSX.read` inflates a byte (a 1.3 MB file reached 2.5 GB RSS without it), and `quoteCell` bounds every echo of sheet text in a response message to 64 characters plus the omitted length (6,000 duplicate rows with 32,767-character cells produced 375 MiB of messages and ~32 s of blocked event loop without it) — apply `quoteCell` at each interpolation site, never in a wrapper, because two messages are built before their wrapper runs. **A third guard bounds a sheet's declared *column* span**, added by `F4.101` (2026-09-07): `sheet_to_json` densifies every cell of the *declared* range on both axes and `sheetRows` bounds rows only, so a workbook declaring `<dimension ref="A1:XFD20102"/>` while holding two real cells cost 329,351,168 cells and **killed the process** — `JavaScript heap out of memory`, from a 2,668-byte upload. `MAX_HEADER_COLUMNS` (64, the owner's ruling) bounds the read to a window counted from the used range's own first column, and a recognised header beyond that window refuses the file **by name** rather than being dropped. **This section claimed until `F4.101` that `mapping-sheet-rows.ts` escapes the problem by addressing cells over a fixed header span instead of densifying. It does not.** Densification was never the only amplifier: that parser's *header scan* walked the declared width, and ran before the row cap, so a 2,465-byte upload declaring 321,272,406 columns killed the process there too — it now scans the twelve columns plus one. **The lesson generalises past spreadsheets: any loop bounded by a number the input declares is unbounded work, whether or not it allocates per cell.** **All three upload routes now carry all three guards** — `F4.102` (2026-09-07) brought the onboarding upload level, where a **3,038-byte** workbook had killed the process, and gave its `FileInterceptor` the `limits` it had never had; multer defaults `fileSize` to `Infinity`, so an absent `limits` object is an unbounded upload. `tests/f4.102-file-interceptor-limits.test.ts` now fails any controller whose upload interceptor omits `limits.fileSize`, and it is the gate on *declaring* the limit only: no test in this repo instantiates a Nest module, so *enforcement* is checked at the API layer or nowhere. **A per-cell bound is not a per-count bound.** `quoteCell` caps what one interpolation costs; the number of interpolations is still whatever the input declares, and after `F4.102` a 1.75 MB upload still returns a 13.16 MB message (`F4.105`). **A read bound is not a semantic limit either.** `SHEET_ROWS_BOUND` bounds what `XLSX.read` materialises and nothing more, so until `F4.103` (2026-09-08) a sheet one row under it parsed to 20,090 assets that reached `bms.onboarding_sessions.draft` and then ~40,000 sequential statements inside one `withTenant` transaction; the sibling importer's `MAX_IMPORT_ROWS` is the limit, the bound is not. The four draft arrays are now capped at 100 RTUs / 500 assets / 500 point keys / 5,000 asset points (`packages/shared/src/contracts/onboarding.ts`, imported by `apps/api` so the two write paths cannot drift), worst case 6,700 statements for those four plain sections. `F3.22` (ADR 0091) added a fifth, `templates[]`, capped at 50 entries of 200 points (or 200 stock patterns) each, with 200 source-key variables per templated asset; the templated part of a commit is bounded by the instantiate limits summed over the commit (200 assets, 8,000 point rows, 2,500 rule rows, 8,000 widget rows). **Count the producers, not the routes.** `F4.103` enumerated three writers of the onboarding draft from the source and there were four: `handleRuleBasedTurn` is the deterministic branch ADR 0011 ships, which answers when no provider resolves — the **default** path, since `.env.example` ships `LLM_PROVIDER=` empty (ADR 0090 Amendment 1) — and it builds its patch in code without ever calling `safeParse`, so the schema `.max()` never saw it. A guard placed on "the routes that write X" is only as good as that enumeration, and a second producer reaching the same store through a different door is invisible to every test that exercises the first. **A repeated `SELECT` in a per-row loop is unbounded work too**: `assertAssetDomain` is an uncached single-row read and ran once per asset before the transaction opened, which the `F4.103` row's own cost figure omitted entirely. **Bound sheet text at the parse boundary, not at the echo**, where a cell has a column that already constrains it: `topic` is refused over 255 because `bms.rtus.mqtt_topic` is `varchar(255)`, and the RTU `protocol` cell is `safeParse`d rather than cast, because Zod's `invalid_enum_value` embeds the **whole** received value while `too_big` and regex messages do not — a cast there returned 65.8 MB from a 231 KB upload. **Count the interpolation sites from the source, never from a green suite.** `F4.102` enumerated four, review found a fifth, post-merge review found a sixth, and twelve revert-and-measure-red results were honest throughout: the hostile fixture pinned the missed field to `""`, so no assertion reached it. A revert-check proves an assertion depends on the code you reverted; it never proves the enumeration is complete. **A sheet is read by its absolute position, never by its offset within the used range** — `sheet_to_json` indexes both axes from `!ref`, so an index taken from its output must have `range.s.r` / `range.s.c` added back before it addresses a cell; `F1.9`'s importer shifted every timestamp by a row, and by a column, until `F4.100` (2026-09-07). Only a plain decimal literal is a number in a cell (`0x10` is `number_invalid`, not 16). **A `{token}` in a source-key pattern has one grammar**, `packages/shared/src/source-key-pattern.ts`, read by the instantiate service, the migrate service, the sheet's pre-fill and the instantiate dialog (`F4.56`, closed here: one input per variable per asset). Since `F2.29` (ADR 0039 Amendment 1, amending plan Q-A) the asset stores its variables, write-once, in `bms.assets.source_data_key_vars`; an asset built before that stores `NULL`, and the sheet stays the correction path for a wrongly resolved tag. **The single-row Add/Edit form reads what the host applies** (ADR 0056 Amendment 3 part A): the asset-point DTO carries `templateDefaults`, the pinned version's five for that key (`null` = nothing to inherit), and the list derives the effective value `coalesce(own, template)` with an "inherited" marker (`F2.25`); the dialog offers the location's RTUs — blank on create inherits the asset's gateway, blank on edit unwires and is sent only when changed, because the update route refuses `rtuId` on a `computed` row (`F2.27`); and it sends a dirty-field diff, so `statedPointMetadata` protects a form save too (`F2.31`). It still cannot clear `sensorCode` or `unit` (`F4.237`, open). The template version delta reports a changed default since `F2.24` (`measuredMetadataChanged`) |
| Ingest adapters | `IngestAdapter` interface frozen by **ADR 0016**: the host owns *supervision and cadence* (poll loop, overlap guard, backoff, jitter, bounded queue, process lifetime); adapters own the protocol connection and parse, implementing `connect` / `disconnect` / `health`. **The host is now built** (§6 commit 2): `apps/ingest/src/host/` supplies the supervisor, bounded queue, binding plan, normaliser and health endpoint, `src/main.ts` is wiring only, and **the §5 backoff table itself moved to `packages/shared/src/ingest.ts` on 2026-08-14 (`F4.34`)** because the API's telemetry listener became its second consumer — the ADR states those numbers precisely "so five agents do not invent five policies", so a second copy would have defeated the point of writing them down; change them in one place and both the ingest supervisor and the API listener follow, and `src/adapters/mqtt.ts` ports the pilot's MQTT connection onto the interface behind `src/adapter/registry.ts` — a port that **deliberately diverges** from the ADR 0007 pilot's parser in three ways, listed in `docs/ingest-host.md`. That happened because `index.js` was frozen while it served the pilot, so a defect found in the shared parse logic could only be fixed on the host side; §6 commit 4 has since deleted it, and the divergence list is kept as the record of what the host does differently from the behaviour that ran in the field — it is what explains the step change in the pilot's data on 2026-08-06. **Since 2026-09-06 the bounded queue has a disk tier under it (`F1.10`, ADR 0016 Amendment 4):** `host/disk-buffer.ts` spills a batch whose database write fails to a JSON-lines segment under `INGEST_BUFFER_DIR` — a named Compose volume, and a host that cannot write there refuses to start — bounded at 1 h by receipt time *and* 256 MiB host-wide, both enforced after every append and on a once-a-minute sweep; the supervisor then stops attempting the database, probes on the same §5 backoff, and replays oldest-first behind live writes, idempotently, when a write succeeds. The health line carries `writePath=`, `buffered=`, `bufferDropped=` and `replayed=` per endpoint and reports `degraded` while any of them says loss; `prom-client` is ruled out: ADR 0127 decision 2 (`F3.16`) has the host write database tables, "no `prom-client`". **Since `F4.58` (2026-09-26, PR #580) an absent reading is no longer silent, at two levels.** The MQTT adapter logs one `readings absent` line per message per affected station — `empty` (a bound key published as null, `""` or non-numeric: the register did not answer) and `missing` (a bound key the payload does not carry: the mapping names a key the device never sends), with the first key of each — through `context.logger`, so ADR 0016's frozen types did not move. The supervisor keeps last-seen per bound point (`SupervisorHealth.devices[].points`, fixed-size from the plan; a disk-buffer replay does not stamp it), and the header gains `dark=<n>` with one `dark rtu=… endpoint=… key=… lastSample=…` line per bound point silent past `INGEST_STALE_AFTER_MS` on an RTU that is not itself stale — capped at 50 then `dark omitted=<k>`, same boot grace as `stale`. **`dark>0` does not degrade the verdict** (owner ruling: a dead register is a field fault repaired in weeks, and a host held `degraded` that long is an alarm nobody reads) — do not "fix" it to match `stale`. The endpoint says *which* point is dark and the log line says *why*; `F3.16` shipped no drop-rate or dark-point alarm (ADR 0127 *Consequences*, limits kept). Every identifier the body prints is percent-encoded outside `A-Za-z0-9._-:/`, because `source_data_key` and `rtu_code` have no charset rule and a stored newline would otherwise forge a line. The buffer survives a *database* outage — when the broker is down nothing reaches the host, and that window is `E7.2`. A host restarted while the database is still down exits before any supervisor (the binding plan needs the database), so the segments wait on the volume for the next start. **MQTT is the push implementation, and it is not new scope** — ADR 0007 promoted it, this moves it onto the frozen interface. **Since ADR 0141 (`F1.2`, 2026-11-22) a second adapter exists: `modbus_tcp`, a read-only poll adapter** (`apps/ingest/src/adapters/modbus-tcp.ts`, `modbus-transport.ts`, `modbus-read-plan.ts`; `node:net`, function codes 01–04, **no protocol library, no new dependency**; no write path, `F3.12` owns that). Registers come from `bms.device_profiles` (organization-scoped, RLS + `FORCE`, **append-only** — `0164` revokes `UPDATE`/`DELETE`, every save is a new version) copied into the device slice at bind time (`packages/shared/src/device-profiles/`, `ingest-modbus.ts`). **`MODBUS_TCP_HOSTS`** (read in `host/config.ts` beside `MQTT_PLAINTEXT_HOSTS`; host names, IP literals or IPv4 CIDR; **empty = the cloud host dials no Modbus endpoint**, skip reason `modbus-host-not-allowed`; the edge ignores it); one poll endpoint serves one organization (a second one is skipped as `endpoint-organization-conflict`). **ADR 0016 Amendment 10 changes the poll half of the host for every poll protocol:** the host resolves the interval (endpoint `pollIntervalMs` → `bms.organizations.default_poll_interval_ms` → the adapter's `defaultPollIntervalMs`; bounds 1 s–1 h, `packages/shared/src/ingest-poll-interval.ts`; the shortest value wins on a shared endpoint); the reload **now also replaces a poll endpoint** on `poll-interval-changed` and `device-config-changed`, so it no longer needs a restart for these; and a poll adapter whose rejected `poll()` leaves `health()` at `disconnected` is restarted by the §5 backoff (a slow device that stays `connected`/`degraded` is not). The compose `modbus-sim` service (profile `modbus`, no published port) sits on an `internal` network `modbus-sim` joined by `ingest` and `modbus-sim` only (Amendment 10 (b)). See `docs/ingest-host.md` *Modbus TCP* and `docs/modbus-device-profiles.md`. **Since ADR 0143 (`F1.3`, 2026-12-03) a third adapter exists: `bacnet`, the first `hybrid` one.** ADR 0016 Amendment 11 adds the third adapter mode `hybrid` (`subscribe(emit)` **and** `poll()` on one adapter; the host owns every timer, so renewals and reads run inside `poll()`, and backoff resets on the first good poll). The adapter (`apps/ingest/src/adapters/bacnet.ts`, `bacnet-transport.ts`, `bacnet-cov.ts`, `bacnet-read-plan.ts`) is **read only** (ReadProperty, ReadPropertyMultiple, SubscribeCOV; no Who-Is, no write, `F3.12`), uses **COV with the poll as the fallback**, and sits on `@bacnet-js/client` 3.3.2 (**pinned exactly**, §9.4 under ADR 0143): only `bacnet-transport.ts` may import it, and the transport binds its own UDP socket on port 0 with **its own peer filter** (the library matches a reply by invoke id alone). **`BACNET_HOSTS`** (`host/config.ts`, beside `MODBUS_TCP_HOSTS` and `MQTT_PLAINTEXT_HOSTS`; **empty = fail closed**, skip reason `bacnet-host-not-allowed`; the edge ignores it). `bms.device_profiles` now holds `modbus_tcp` **and** `bacnet` rows (migration `0165`; `packages/shared/src/ingest-bacnet.ts`). The compose `bacnet-sim` service (profile `bacnet`, `infra/bacnet-sim/`, `bacserv` from a pinned bacnet-stack commit) sits on an `internal` network `bacnet-sim` joined by `ingest` alone. See `docs/ingest-host.md` *BACnet/IP* and `docs/bacnet-device-profiles.md`. OPC-UA, SNMP, REST polling and DCS each still need **their own ADR** under §10 — unconditionally, not only where a protocol library has to be settled under §9.4; see §6. Adapters never read `process.env` (ADR 0016 §4); the host reads it in `host/config.ts`, **plus** the pilot-era `MQTT_*` and `CREDENTIAL_ENCRYPTION_KEY` reads in `rtu-config.js` — **no longer the unmodified pilot file since `E8.4` (2026-09-11): ADR 0062 decision 2 moved its credential *key selection* into `packages/shared/src/credential-keys.ts`, because the ingest carries its own AES-GCM implementation and two copies of a rotation window disagree about which key reads which row in a way two copies of a pinned version never could. The cipher call itself is untouched; `rtu-config.test.js` is deleted and its checks live in a type-checked `rtu-config.spec.ts` (ADR 0016 Amendment 6). `resolveMqttConnection` now also returns `credentialSource`, so a row that exists but yields no readable credential is reported as `"env"` rather than disguised as `"db"` — `source` still means only that a config row existed**. That `MQTT_USERNAME`/`MQTT_PASSWORD` fallback is the *only* working credential path, and ADR 0016 Resolved decision 5 expected it to **survive cutover**. **It did, and the expectation is no longer a prediction:** the pilot has run on that path since 2026-08-06, `bms.rtu_connection_configs` held no rows when the cutover ran, and the decision's own caveat — that the emptiness was measured on a local seeded database and needed confirming against the production pilot — is discharged by that database *being* the pilot's. Treat the emptiness as a **measurement with a date, not a standing fact**: the onboarding wizard writes that table, so re-query before relying on it. **ADR 0016 Amendment 3 (2026-08-14) now records this**, and it re-measured rather than restating: `bms.rtu_connection_configs` still held **0 rows**, so the fallback survives, and `CREDENTIAL_ENCRYPTION_KEY` *is* set — the ADR 0012 path is blocked on **data, not configuration**. Amendment 3 also names the repository owner as §6 commit 4's owner, closing Resolved decision 4. Writing an `rtu_connection_configs` row is still prerequisite work for anyone who wants the ADR 0012 path. Amendment 1 widens the schema fields to `ZodType<T, ZodTypeDef, unknown>` so `.default()`/`.transform()` schemas compile; Amendment 2 adds `@types/pg`. **§6 commits 3 and 4 are both discharged** — the parallel run and the cutover ran against the live PHE feed on 2026-08-06, and commit 4 landed 2026-08-14 (PR #30): `src/index.js` and the `INGEST_NOTIFY` flag are deleted, `pnpm start` is the host, and `pg_notify` is unconditional. That was not tidying up — post-cutover the flag's off-default was the only reachable state in which telemetry lands while every dashboard is dead, with no error and no alarm. **Four of commit 4's five actions landed. The fifth did not, and that is §6 being followed rather than amended**: it conditioned retiring the `MQTT_USERNAME`/`MQTT_PASSWORD` fallback on the pilot RTU having an `rtu_connection_configs` row, and it has none. Reassigned to **`E8.4`**. **ADR 0123 (`E7.2`) adds a second entry point that cannot reach Postgres**: `apps/ingest/src/edge-main.ts` → `dist/edge-main.js`, run by `pnpm start:edge` from the same image, builds the same registry, adapters, supervisor and `F1.10` buffer (edge bounds, `EDGE_BUFFER_*`) with the uplink client as its `writeSamples`, reads its devices from `EDGE_CONFIG_FILE` and never imports `pg`, the normaliser or the bindings — `tests/e7.2-edge-entry-point.test.ts` holds that; `main.ts` stays the one entry point that reaches Postgres |
| AI onboarding | Scoped admin ingestion wizard (ADR 0011). **Since ADR 0090 and its Amendment 1 (`F3.21`)** a model runs a tool-calling loop over the session draft and never commits: the user commits with the Commit button, or confirms a `propose_commit` proposal, which `commitProposed` re-checks under `FOR UPDATE`. **Since `F3.86` (2026-10-13) onboarding is a copilot skill:** the typed `confirm commit`, the `/admin/organizations/:orgId/onboarding` page and `POST /admin/onboarding/sessions/:id/chat` are retired; a commit is the hash-bound `POST …/sessions/:id/commit` from the drawer's commit wizard or the copilot's `onboarding.commit` Confirm card, and the skill runs under the organization's copilot switch (off for a new organization) and daily limit. The provider is OpenAI, OpenRouter or Anthropic. An organization's own setting (`bms.organization_llm_settings`, set on `/admin/organizations/:orgId/ai-assistant`) wins; otherwise `LLM_PROVIDER` with `OPENAI_*`, `OPENROUTER_*` or `ANTHROPIC_*` in `.env` is the platform default, read only by `LlmResolver` (`apps/api/src/llm/llm-resolver.ts`; `OnboardingLlmResolver` until `F3.85`). **A deployment that sets only `OPENAI_API_KEY` now also needs `LLM_PROVIDER=openai`.** With no provider the deterministic rule-based path answers with no notice; on a provider error, or an incomplete organization row, it answers with a notice. **Since ADR 0091 (`F3.22`) the agent onboards asset templates:** it imports a stock template (with `patterns` for its required points) or authors one with measured points only, and places templated assets on an RTU of the same draft; a commit — the Commit button or the copilot's Confirm card (`confirm commit` before `F3.86`) — creates, publishes and instantiates them through the template cores in the one `commitWith` transaction. A publish cannot be undone; a `propose_commit` proposal names every publish, and on the button path the web preview shows the templates. Template content, committed or gateway-less targets and new versions stay out of the onboarding chat: the template editor reaches them; the copilot's `assetTemplate.update` card (`F3.85`) reaches content, and since `F4.254` its `.instantiate` and `.draft` cards reach the targets and new versions. Since `F4.255` an open draft is listed by `GET /admin/onboarding/sessions?organizationId=…` and resumed from the dock through `sessionId` on the skill start. **Since Track E (`F3.23`–`F3.27`, ADR 0092–0095 and ADR 0090 Amendment 2) the agent has 29 tools:** it declares point keys and maps source tags in bulk through one mapping predicate shared with the validator, reads the organization's existing locations, RTUs and assets through the tenant-only `find_existing`, and checks each RTU config against a protocol catalog that is code in `@bms/shared/ingest`; a step can be undone by the phrase `undo` or `POST /admin/onboarding/sessions/:id/rollback` (hash-bound, `onboarding_sessions.checkpoints`, migration `0101`); the guided fallback writes through the same tool registry and, after a provider error, writes nothing. **Since `F3.24b` (ADR 0103) the agent has 31 tools:** `propose_discovery` (a server-made Confirm card) and `get_discovery_results` add live MQTT device discovery, which the API worker runs as the `onboarding-discovery` BullMQ job (`POST /admin/onboarding/sessions/:id/discovery`; start, finish and every refusal audited); discovery for the other protocols stays with `F1.4` / `F1.5`. **Since `F4.243` (ADR 0098 Amendment 2) a draft places its location under an existing one:** the draft field is `parentCode` (absent, `null` for a root, or a code), the workbook's LOCATION sheet has a `parent_code` column, and when the organization has an active location the chat asks until answered; validate gives a field error for a parent that is unknown, inactive or too deep. The `find_existing` location rows gain `parentCode`, one more key in ADR 0095 decision 3's list. **Credentials never transit the chat** (**ADR 0022**, `E8.3`): they arrive through `POST /api/v1/admin/onboarding/sessions/:id/credentials`, and a chat turn that appears to carry one is **refused — not parsed, not stored, not forwarded to the model**. The wizard used to *prompt* for them and parse them out of the turn, which left plaintext in `onboarding_sessions.messages`; migration `0026` purges that column on every existing row (session rows are kept — `audit_log` references them by id; since `F4.255`, ADR 0099 Amendment 2 A2, the `copilot-purge` tick deletes a `draft` session with no update for 30 days, with its `_secrets` and checkpoints, and never a committed one). The detector that spots a credential-bearing turn is a **nudge, not the control** — six review rounds found it simultaneously too narrow and too broad, and its documented misses are asserted as tests. The control is that credentials have a typed home. Do not "improve" that detector without reading ADR 0022's amendments first |
| Secrets      | AES-256-GCM encrypted RTU connection credentials via `CREDENTIAL_ENCRYPTION_KEY`; never returned decrypted by the API (ADR 0012). Writers into that store: the master-data RTU admin, and the onboarding credentials endpoint above (**ADR 0022**), which **fails closed** with 503 when the key is unset rather than reporting a success that stored nothing. In an onboarding draft the blob is keyed by **RTU `code`, never by array position** — the draft's `rtus` array is replaced wholesale by any patch, so a positional key delivered one broker's password into a different broker's connection config. A code claimed by no RTU, or by more than one, drops rather than guesses. **SMTP stays platform-owned in the environment** (**ADR 0043** decision 13, reaffirming ADR 0041 decision 8): `SMTP_HOST`/`PORT`/`USER`/`PASSWORD`/`SECURE`/`FROM` are read once in `notifications.config.ts`, no service body reads `process.env` directly, and none of them appears in any UI. An organization owns presentation and routing only — from-name, reply-to, recipient lists, webhook URL, webhook HMAC secret and the per-channel rate limit, all in `notification_channels.config` and the encrypted secret columns above — never the transport itself. Per-organization SMTP relays stay deferred; the mechanism above (`secret_ciphertext`/`secret_iv`/`secret_key_version` plus `CredentialCryptoService`) is what a future per-org relay password would use, not what runs today. **Since `E8.4` (ADR 0062, 2026-09-11) the key is rotatable, and the two surfaces rotate together** — RTU credentials and channel secrets were always encrypted by one service, so a rotation covering one table would have left the other unrotatable and silently stale. `CREDENTIAL_ENCRYPTION_KEY_PREVIOUS` is accepted for **decryption only** at `CREDENTIAL_ENCRYPTION_KEY_VERSION` minus one; `decrypt` selects a key **by the version stored on the row** and refuses any other rather than trying both, because an AES-GCM tag check would make a guess *succeed* and a rotation that accepts an unknown version can never report that it has finished. Both applications refuse to boot on a dead window — a previous key at version 0, a previous key with no current key, or either key that is not 32 bytes (Amendment 1). `pnpm --filter api rotate-credentials` walks both tables as `bms_fleet`, selected on ciphertext rather than version. **Two carriers it does not walk, both recorded rather than hidden:** an onboarding draft's `_secrets` blob, which commit copies verbatim rather than re-encrypting, and which the runbook at `docs/security/encryption-at-rest.md` §3.1 step 5 handles by draining open drafts before the previous key is unset. Since `F4.255` (ADR 0099 Amendment 2, which amends ADR 0022) an uncommitted draft's ciphertext is erased 30 days after its last write; since `F4.258` the commit strips `draft._secrets` in its own transaction, after copying each blob into `rtu_connection_configs`, and a commit with a blob while the key is unset **fails closed** with 503; migration `0108` stripped the committed rows that existed, keeping only a row whose blob was the only copy of a credential (a `NOTICE` counts them). **A third carrier since `F3.21` (ADR 0090 Amendment 1):** `bms.organization_llm_settings` holds each organization's LLM provider key in `key_ciphertext`/`key_iv`/`key_version`, written by `AiAssistantSettingsService` with the same `CredentialCryptoService`, and the walk does not cover it, although ADR 0090 A3 names ADR 0062 rotation. Once a rotation finishes and the previous key is unset, each stored key stops decrypting: `LlmResolver` reads the row as incomplete, logs a warning on each turn, and the chat answers in the guided mode with the not-set-up notice until an admin enters the key again. This is not yet a backlog row |
| User administration | **ADR 0089** (`F3.78`). `admin` and `organization_admin` create, edit, deactivate and reactivate users, set a temporary password and manage a user's grants (`/admin/users`, `/admin/users/:id/grants`); the account lives in Keycloak and the role and home organization in `bms.users`, and **the database role is the authority** — Keycloak mirrors it. `KeycloakIdentityAdminClient` (`apps/api/src/identity/`, behind the `IdentityAdmin` interface, token `IDENTITY_ADMIN`, stub `NotConfiguredIdentityAdmin`): client `bms-api-admin` with `manage-users` and `view-users` only, global `fetch`, a 10 s timeout on every request, errors mapped to a fixed set of reasons rather than echoed. It is built from `buildIdentityAdminConfig`; an unset `KEYCLOAK_ADMIN_*` variable makes every **account** write (create, edit, deactivate, reactivate, temporary password) 503 and leaves the reads working, and the local auth mode makes them 409; **grant writes touch only the database and are served in both cases**. The realm password policy comes only from the provisioning step (the realm file carries none); brute-force detection is in the realm file too, but only the provisioning step reaches a realm that already exists. A deactivation is `disabled_at`, never a delete: 401 on the next request, the user's sockets closed, report schedules it owns skipped. **No pool role can write `password_hash`** (§2 *Database roles*). Asset groups gain create, edit, add-member and remove-member and **no delete**. MFA is `F4.13`. Runbook: `docs/runbooks/keycloak-user-administration.md`. **Since ADR 0128 (`F4.340`) creating an `organization_admin`, or changing a user's role to it, also writes its home organization's `user_organization_access` row** in the same transaction (`writeHomeOrganizationGrant` in `admin/users/home-organization-grant.ts`, `ON CONFLICT DO NOTHING`), with a second audit row, `master.user_grant.add` with `reason: "home_organization"`; a demotion keeps it. `users.organization_id` is still read for no scope. The other scoped roles get no automatic grant: the create Review step warns, and `GET /admin/users` rows carry `hasEffectiveGrant` (a grant that reaches an active location) for the **No access** pill. Older organization admins without a grant are a runbook §7 listing, not a migration |
| Operations   | Work orders, maintenance schedules, basic rules, Energy CSV reports, completed 2D Control Room foundation screens, completed guided rule builder, and completed Control Room extension. **Since ADR 0076 (`F3.66`–`F3.70`) the Control Room is one sidebar entry**, not the *Control Room 2D* group: `/control-room` → `/control-room/org/:organizationId` → `/control-room/site/:locationId`, a level with one item skipped, every scope but `none`. **Since ADR 0087 (`F3.72`) it is the one dashboard section too**: the *Dashboard* entry is gone, `/` renders the caller's entry level in place (the estate for more than one organization), and the location dashboard is the site's *Assets & RTUs* tab (`/control-room/site/:locationId/assets`; `/locations/:locationId/dashboard` redirects there). A site with no `bms.site_control_room_views` row shows the generated view (`GET /api/v1/control-room/sites/:locationId/generated`), with a *Make site layout* notice (`no_site_layout`) where the organization holds a published site template (`F3.73`); a `dashboard` view renders that dashboard inline (`F3.69`), as a tab strip over its tabs at `/control-room/site/:locationId/:tab?` when it has tabs (`F3.73`); and the SMOC site, `RSMOC-WC` in `ESKOM`, shows the seven SMOC pages for its `builtin` view as tabs at `/control-room/site/:locationId/:tab?` (`F3.70`). The old `/cr-*` routes redirect to those tabs; the `F4.156` route gate is gone, and access is "can read the site" plus the per-area asset-group rule on each tab. Every mutating endpoint across these four domains is gated by the **operations write matrix** (ADR 0017) — see §4.7. On the **read** side, `GET /rules/executions` is the one route here with no role gate of its own — it scopes on `readableAssetIds` alone, so `operator`, `viewer`, `location_admin` and `asset_group_admin` all reach it. Since **ADR 0046 Amendment 3** (`E8.6`) its `trace.evaluatedBy` — the evaluating operator's IdP subject — is removed for every non-`admin` reader, in SQL and keyed on the database role; the writers still record it, because the global admin's view is the forensic record. The Energy CSV export escapes through the shared serialiser, **not** its own rule — see the *CSV exports* row (ADR 0026). **Since ADR 0122 (`E3.1`)** a work order carries a readable reference, an SLA due time, a checklist, a root cause, a timeline (`bms.work_order_events`) and an approval step: `resolved` waits for an approver, `closed` is approved, `cancelled` is a sixth, terminal status. Close, reject and cancel are the `approval` write class (§4.7) |
| Audit read   | `bms.audit_log` becomes readable under **ADR 0021** (`F4.14`): `GET /api/v1/admin/audit` and `/audit/export` (CSV + XLSX), in `apps/api/src/admin/audit/`. **Organization-scoped since ADR 0046** (`E7.1e`), global-admin-only before it. The table gained `organization_id` under ADR 0043 decision 5 (**nullable**, the one stated exception: a platform event belongs to no tenant), and every write call site is required to stamp it, real org or explicit `null`, since `E7.1c`'s `MasterDataAuditService.write` funnel — for a year that column had a writer and no reader, which is the defect `E7.1e` closed. The global `admin` still reads every organization unfiltered; an `organization_admin` reads its own organizations' rows and **never a `NULL`-organization row**, neither pre-`0048` un-attributed history nor a platform event (decision 2 — deliberately blunt, because a date bound that reclassifies the same `NULL` on either side of a migration is a rule nobody can hold in their head at 3 a.m.). `location_admin` and `asset_group_admin` stay refused, and ADR 0021's deferral stands **for them alone**. Both reads stay on `fleetDb` with the ADR 0043 Amendment 3 named reason: the tenant filter is explicit in the `WHERE`, and a GUC-bound `tenantDb` read would add a second, invisible filter that could only ever disagree with it — and cannot express a multi-organization actor at all. Purely additive throughout: no DDL, no trigger, no migration, no new package (`xlsx` was already an api dependency). **The projection is the other half of the gate, and it is no longer verbatim for a tenant** (`E7.1h`, ADR 0046 Amendment 2): `actorEmail` stays — an email answers *"who changed this"* and a tenant is entitled to it for actions on its own data — while the acting operator's `oidcSubject`, which sixteen write sites put at the top level of `payload`, is removed in SQL for every non-`admin` reader. The rest of `payload` **is** still returned verbatim, which keeps every `payload: body` call site a security surface, and one whose audience is now wider than the global admin — see §4.7. **The scoped read has a composite index since `E7.1i`** (migration `0049`): `audit_log_organization_created_idx` on `(organization_id, created_at DESC, id DESC)`, matching the `WHERE` and the `ORDER BY` tie-break, with the original `audit_log_created_idx` kept for the global admin's unscoped read. **Measured, and the measurement is the part worth carrying**: at current volume the planner still prefers the old index plus an incremental sort, and chooses the new one only when incremental sort is disabled. The index is therefore write cost now for a read benefit that arrives with growth — do not cite it as evidence that scoped audit reads are fast today. Export requires a `from`/`to` window of ≤366 days and is capped at 50,000 rows, **refusing rather than truncating**; the cap was measured, not assumed, and is a *row* bound with **no byte bound** — that gap is recorded in ADR 0021, not fixed. Append-only storage and hash-chaining are `F4.15` and stay out of scope (§6) |
| Notifications | **ADR 0041** (`F3.8`): one `NotificationTransport` interface in `apps/api/src/notifications/`, with `log`, `email` (`nodemailer`) and `webhook` implementations. **Dispatch is inline and fire-and-forget — no queue, no Redis** — and `dispatch()` **never rejects**: a failure is a `failed` delivery row, not an exception thrown back into the alarm path that raised it. **A row is written for every attempt, including the ones that send nothing — with three exceptions, all on the event path, and since `F3.54` all three ask one question.** Two are failed reads (plan D3's ledger read, security review H1's rate-limit read); the third is a decision, `F3.48`'s hourly ceiling (2026-09-08, ADR 0057 Amendment 2 and ADR 0041 Amendment 3). At each of them, **a dispatch the sweep will offer again on its own writes nothing** — an escalation step — because the row would spend that event's dedupe key for the life of the ledger and the key must survive for a later tick to retry it. **A refused cleared message keeps its row at all three** (ruling Q-A for the ceiling; `F3.54`, 2026-09-08, ADR 0057 Amendment 4 and ADR 0041 Amendment 4 for the two reads): it is dispatched once from the clear phase and never re-offered, so silence buys no retry and costs the only evidence. The three exits call one **exhaustive** predicate rather than testing the kind inline, so a third, retried event kind is a compile error and not a silent behaviour change. The raise path is unchanged at these three — though its own `F3.46` transition dedupe writes nothing once a refusal for that key is recorded, which is a different case with a different reason. **Since `F3.51` (2026-09-09, ADR 0041 Amendment 5) a raise that wrote one of those three refusal rows is no longer lost for the life of the alarm**: the alarm lifecycle sweep re-offers the same `DispatchInput` on a later tick, the body's age clause aside (`F3.57`; see *Alarm lifecycle* below), so `dispatch()` itself is unchanged but `record()` now reports whether its ledger row landed (`rowLost` on `DispatchOutcome`) — a failed insert leaves neither bound above with anything to count, so the caller, not this service, is what stops the retry. The **six** statuses are `sent`, `failed`, `skipped_unconfigured`, `skipped_deduped`, `skipped_rate_limited` and — since `F3.52` (migration `0068`) — `skipped_stale`, for a due escalation step abandoned more than 60 minutes past its due instant rather than sent late; because *"no notification arrived"* and *"no notification was attempted"* are different answers to an operator and only the ledger can tell them apart. **A status says what happened to an attempt; since `F3.56` (2026-09-10, ADR 0041 Amendment 8) a sixth DTO-only field says what the attempt was FOR.** `NotificationDeliveryDto.event` is `raise`, `escalation`, `cleared`, `test` or `unknown`, **derived** in `listDeliveries`'s `.map()` by `parseDeliveryEvent` (`dedupe-key.ts`, beside the writer) and never stored — decision 9's "the kind lives in the dedupe key, not in a new column" is unchanged, and `tests/adr-0041-notification-invariants.test.ts` deliberately does **not** mirror this enum, because it compares the status set against a database CHECK and the event set has none. The raw key is selected and dropped in that same `.map()`: it carries a rule uuid, an alarm uuid and the **severity code**, and the severity is the incremental exposure, the other two already being DTO fields. Two things about the parse are load-bearing. It **prefix-strips** the row's own rule and alarm rather than counting colons, because `alarm_severities.code` is an open vocabulary with no format CHECK — a colon in a code defeats a segment count, and a code named `cleared` defeats a bare suffix match, since `rule:alarm:cleared` is a *raise* of a `cleared`-severity alarm. And **`no-alarm` in a key does not mean a send test**: `F3.46`'s transition refusal writes that form for a raise with a null `alarm_id`, so only a NULL key is a test — the totality claim rests on enumerating `record()`'s nine call sites, not on any row count. Storm control is two-sided: a transition dedupe (an unchanged plant sends nothing) and an hourly ceiling that counts `sent` **only**, so throttling cannot throttle itself. **A channel's secret never touches `config`** — `config` is returned by the API and appears in logs (§9.6), so the credential lives in three columns holding ADR 0012 ciphertext, IV and key version, made all-or-nothing by a CHECK; the DTO carries `hasSecret: boolean` and never the value. **The kind vocabulary is a lookup table, not an enum** (ADR 0031 A1), so `F3.9`'s `sms` is an `INSERT` — but it is **not yet open end-to-end**: the admin UI hardcodes two `<option>`s and the transport lookup is a `switch`, so a new row still needs code. `notification_deliveries` FKs are `NO ACTION` on purpose — history outlives configuration, and deleting a channel with history returns a **409 telling the operator to disable it instead**, found by clicking the button rather than by the compiler. **Webhook egress is restricted at the transport**: loopback, private, link-local and this-network destinations are refused *before* `fetch`, with `redirect: "manual"` and a 5 s timeout. The IPv4-mapped IPv6 form (`https://[::ffff:7f00:1]/`) reached the Compose network until the security review caught it — the unit tests had asserted the dotted form, which `new URL()` never produces, so they were exercising an unreachable branch. The residual DNS-rebinding window is documented in the file header, not implied. **Since `F3.46` (2026-09-06, ADR 0041 Amendment 2), a refusal is recorded once per channel, organization and dedupe key** — `dispatchToChannel` reads the ledger before writing `skipped_deduped`, not once per press, and migration `0065` carries the first index on `dedupe_key`. Both `/rules/:id/notifications` routes carry **role AND scope** checks per §4.7; the role gate alone admits `location_admin`, which let a scoped admin redirect or silence another site's alarms until review found it. **`F3.7` (2026-09-06, ADR 0041 Amendment 1) added the two production callers of `dispatch`, and they are deliberately asymmetric**: `RulesService.evaluateEnabledRules` dispatches on every attempted raise, so a repeat *Evaluate now* records `skipped_deduped`; `AlarmEngineService` dispatches only on a transition, because it re-observes every open alarm five times a minute. `rules/rule-actions.ts` is the **one** reader of a rule's stored `action` — add a meaning for `review` there or nowhere; today it is inert. The sweep's dispatch is cross-organization as the sweep itself is (ADR 0033 decision 2), by owner ruling. `setRuleChannels` keeps joins to channels outside an org-scoped caller's manage scope (a fleet-global channel is hidden from `list()` but present in the join) and audits `preservedChannelIds`; the rules card's per-rule picker carries those hidden ids through. **No file in this area now sits within 15 lines of §4.5's 1000-line cap**, measured 2026-09-10 after `9a577afe`. `rules.service.ts` left the list at **972**, and it left the way the list asks: `F3.49` moved `assertCompatiblePoint` to `rule-points.ts` in its own commit **before** the feature added a line — 990 → 970, then 972 once the feature and its constructor comment landed — gated by `git diff -w` showing only the signature, `this.fleetDb` → `fleetDb`, and the import and call lines. That is three consecutive rows leaving this list the intended way. **The files nearest the cap are outside this area**, and the first draft of this sentence named the wrong one — which is precisely the "read as permission" failure the warning above describes, committed in the entry that carries the warning. Measured on the merged tree: `stock-catalog/stock-catalog.spec.ts` at **999**, one line under the hook; `asset-templates-content.schema.spec.ts` at 998; `onboarding-chat.service.spec.ts` at 996; `asset-templates.lifecycle.integration.spec.ts` at 995; and only then `asset-templates.seed-rules.integration.spec.ts` at **993**, which `F3.49` moved from 989 after the §4.5 hook refused an append there at 1120, sending its new picker cases to a sibling spec. Extract before adding to any of those five, and **re-measure rather than trusting this list** — it is a snapshot of 2026-09-10, not a fact about the repository. **`channels.service.ts` has left this list, at 964**, and it left the way the list asks: `F3.56` found it at 989, and `readiness()` moved to `readiness.ts` (78 lines) in its own commit **before** the feature added a line, gated by `diff -w` against the base bytes showing only the signature and `this.fleetDb` → `fleetDb`. Two things about that method made it the cheap one to move and are worth reading before picking a different target next time: it was the sole user of the file's module-level `sqlCount` and of its `isNotNull` import, so the move took both out with it, and a four-line delegate kept its exact signature, so not one of its six callers changed. `F3.52` took `notifications.service.ts` to **999** and then extracted twice (`ledger-text.ts`, `dispatch-shapes.ts`), which is the shape this list is asking for: one line under the cap is legal and is not headroom. **`notifications.service.ts` has now left this list too**, at **833**: `F3.53` needed 14 lines in a file that had 18, so it moved the two dedupe-key ledger reads to `ledger-reads.ts` **before** adding them — the order the list is asking for, not a rescue after the fact. Its move gate was weaker than `F3.52`'s and said so: nothing was left at module level in that file, so every candidate was a method, and the claim checked by `diff -w` was *identical apart from indentation, the signature and `this.fleetDb` → `db`* rather than byte-identity. **`alarm-lifecycle.service.ts` left this list earlier**: it reached 991 under `F3.55` and `4a2d00ec` moved its three phase bodies to `alarm-lifecycle-phases.ts`, leaving **503 and 879** — re-measured at `F3.60`, which batched the rule-channel read and added the phase's pre-pass; the figure has now been re-measured at `F3.53`, `F3.57`, `F3.59` and `F3.60` and read 720, then 728, then 772, then 795 mid-branch before settling at 879, so **re-measure it rather than trust it** — this row has never once been read correctly from the page. That move is the shape the rest of this list wants — a pure move, gated by a diff showing only the `export` keywords the extracted entry points needed, not by a green suite. **Re-measure rather than trusting these figures**; the entry said 994 for `rules.service.ts` for some weeks after it had dropped to 990, and a stale number here is worse than none, because it is read as permission. **The ledger has a read rule as well as a write rule now:** which statuses answer an event's dedupe key is decided in `eventDeliveryBlocked`'s SQL `WHERE`, never by filtering the rows it sampled — the read takes three rows with no `ORDER BY`, so an unordered sample filtered in TypeScript can leave both arms false and re-send an event that was already sent (`F3.48` Amendment 2 §3, `F3.50` Amendment 3 §3). The `F3.8` storm-control suite dispatches `raised: false` for **every enabled rule** in the seeded database, so a hand-made `rule_notifications` join left in place during a suite run collects one skip row per run. **`F3.47` (2026-09-09, ADR 0033 Consequences discharged) bounds the sweep `RulesService.evaluateEnabledRules` runs, not the table**: `POST /rules/evaluate` now asks an in-process `EvaluateThrottle` before it sweeps and answers 429 with `Retry-After` when the caller's bucket swept less than `LIFECYCLE_TICK_MS` ago, keyed on `readableOrganizationIds` with an unrestricted admin and a grantless `configuration`-role caller each in their own bucket rather than sharing one. The resulting ceiling is **K + 1 + G full cross-organization sweeps per 30 s per API process** — one per organization, one shared by every global admin, one per grantless principal — because decision 2 still makes each sweep ignore the caller's scope; `AlarmRaiseService`'s streaming-path writes and `POST /rules/preview`'s audit row stay unthrottled, and `F4.17` stays open. **An argument passed at a call site is gated by nothing unless a test observes it**: the controller's one call to `throttleKeysFor` passed the caller's identity, and every route test ran the branch where that argument is discarded, so replacing it with a literal, and later with `user.name` — which `bms.users` does not make unique — both typechecked and left the suite green until a test exercised the branch that reads it |
| Alarm lifecycle | **ADR 0057** (`F3.10`, 2026-09-07): an alarm is **active while `cleared_at IS NULL`**; acknowledgement is an annotation, never a closure (ISA-18.2), and `POST /alarms/:id/ack` never clears. The four derived states are active, acknowledged, cleared-unacknowledged (leaves the active rail, stays listed until acknowledged) and closed. `bms.alarms` carries `cleared_at` and `normal_since`; `bms.automation_rules.clear_hold_seconds` (1–86 400, `NULL` = 120 s) is the hold; `alarms_open_per_rule_uidx` is on `(asset_id, rule_id) WHERE cleared_at IS NULL AND rule_id IS NOT NULL` since `0066` — the rule-alarm dedupe; device alarms use `alarms_open_per_device_uidx` (below) — so an acknowledged alarm whose condition still holds does **not** re-raise and a new row opens only after a clear. **One `AlarmLifecycleService` sweep** — three files since `4a2d00ec`: `apps/api/src/alarms/alarm-lifecycle.ts` pure, `alarm-lifecycle-phases.ts` the three phase bodies, `.service.ts` the shell that holds `runLifecycleSweep`, the `AlarmLifecycleDeps` contract and the Nest wiring — is the third host of `runSweepLoop` (`apps/api/src/scheduling/sweep-loop.ts` — every sleep-loop sweep uses it; never `setInterval`), 30 s tick, in the API process: the clear phase reads the latest sample per open threshold alarm through `batchedLatestPointValues`, a stale sample changes nothing (ADR 0027), a match resets `normal_since`, a non-match past the hold stamps `cleared_at` inside `withTenant`, broadcasts `cleared` after commit and sends the cleared message **only to channels holding a `sent` row for that alarm**; the escalation phase selects active *and unacknowledged* alarms, maps organization and severity to a profile, and sends each step whose `after_minutes` have elapsed since `raised_at` once — idempotency is a ledger read on `notification_deliveries_channel_key_idx`, a `failed` row is retried up to `MAX_EVENT_ATTEMPTS` (3), and **since `F3.48` (2026-09-08) a step the hourly ceiling refused is retried too** — it writes no row at all, so the key survives, it never spends one of the three attempts, and nothing bounds the retry but the ceiling lifting; a `skipped_rate_limited` row written before `F3.48` no longer blocks a key either, which is what released the first mapping's stranded backlog. **Since `F3.50` (2026-09-08, ADR 0057 Amendment 3) a `skipped_unconfigured` row blocks only while it is NEWER than `max(channel.updated_at, PROCESS_STARTED_AT)`** — a step refused because its channel had no URL, no recipients, no readable secret or no transport at all is offered again once an operator reconfigures the channel or the API restarts. That row keeps being written, which is the whole difference from `F3.48`'s ceiling: a ceiling refusal is a self-clearing postponement, an unconfigured channel is a configuration fault an operator must see. The exclusion is `or(status <> 'skipped_unconfigured', attempted_at > watermark)` **inside** the `and`, never hoisted over the whole read — a watermark on the whole read would drop an old `failed` row out of the sample and reset the three-attempt cap on every channel edit. Any PATCH moves the watermark, a rename included (an accepted cost), and a fleet-global channel carries one watermark for every tenant while the ceiling is per-tenant. `sent` and `skipped_deduped` still block for ever. Each step under its own try/catch. **Escalation profiles** are four tenant tables under FORCE RLS — `bms.alarm_escalation_profiles`, `_steps` (`step_no`, `after_minutes`, strictly increasing, at most ten), `_step_channels` (at most 50 per step, organization-paired like `setRuleChannels`, a step with no channel refused), `_defaults` (`organization_id`, `severity` → `profile_id`) — administered by `GET/POST/PATCH/DELETE /admin/escalation-profiles` and `GET/PUT /admin/escalation-defaults` under the channel-admin gate, strict bodies, audited; no seed, nothing escalates until an operator maps a severity, and the first mapping sends the step to every backlogged alarm of that severity at once. Escalation ignores the rule's `action`. The two event kinds ride ADR 0041's dedupe key as `:escalation:<n>` and `:cleared`; no new column. Pages: the alarms page's **Active card counts uncleared alarms, acknowledged ones included** (a recorded divergence from the mockups' "Active (unack)"), Ack with a required reason on any unacknowledged row; the rules card carries *Clear hold (seconds)*; `/admin/escalation-profiles` follows the channels page pattern. Dashboard KPIs, map counts and the metric catalogue count active = not cleared. Out of scope until their rows: a per-rule profile override, a shelve action, the `/cr-overview` Active Alarms rail (`F3.28`, now buildable). **Since `F3.51` (2026-09-09, ADR 0057 Amendment 5) the sweep gains a third phase, `runRaiseRetryPhase`, between the clear phase and the escalation phase**: a still-active unacknowledged alarm's original raise — the same `DispatchInput` and the same dedupe key, except `message`, which since `F3.57` appends the alarm's age once a whole minute has passed (ADR 0041 Amendment 9) — is re-offered to exactly the channels `channelsOwedTheRaise` shows are still owed it, closing the gap where a raise's own refusal row answered `rule:alarm:severity` while the next evaluation's transition dedupe checked the different key `rule:no-alarm:severity` and never retried. The stop condition is `eventDeliveryBlocked`'s whole predicate, not a hand-rolled count; a channel with zero rows under the raise key is not owed at all; an acknowledged alarm is skipped because somebody is already on it (`F3.51` owner ruling 4 — this read "because the retry is the raise text verbatim" until `F3.57` made the body carry the alarm's age, and the skip never rested on that anyway). Both new phases share one bounded in-process `LostLedgerRows` set, keyed per phase, for the triples a failed ledger insert would otherwise re-offer without limit — a restart empties it, which costs one extra send per remembered pair rather than nothing. `loadRaiseAttempts` (`apps/api/src/notifications/raise-attempts.ts`) reads every ledger row under a batch of raise keys in one query, chunked at 500 refs so one tenant's alarm volume cannot disable the phase fleet-wide. **Since `F3.55` (2026-09-09, ADR 0057 Amendment 6) `notifyCleared`'s two reads each `warn` rather than stay silent when they answer empty** — no channel holding a `sent` row for the alarm, or every channel that did being disabled now — and neither writes a `notification_deliveries` row, because the first has no channel to attribute one to and the second would record an attempt never made; neither is a refusal in Amendment 4's sense. **The two warns must stay distinguishable and neither line may ever carry `alarm.message` or a channel id/config (§9.6)** — the first return's warn fires on *every* clear of a rule with no `rule_notifications` join, which is the common seeded and template-built shape (no seed and no template-instantiation write joins one; since `F3.22` those writes live in `asset-templates-instantiate-core.ts`), not only on a raise that left no `sent` row; read the log line on the `sent`-row predicate it states, not as "a message was lost". A per-channel guard testing an `endsWith`/`includes` pair on a comma-joined suffix is measurably weaker than testing `includes` alone against the *same* joined line — measure a guard against the shape a future line will take, not only the shapes the current one takes. **Since `F3.53` (2026-09-10, ADR 0041 Amendment 7) the sweep carries one `ClosedCeilings` per tick**, created in `runLifecycleSweep` and dead when it returns, so a channel the hourly ceiling has already refused inside that tick is not asked again: measured on a deployed build with 42 due alarms over 3 channels, **126 dispatches a tick issued 3 ceiling reads instead of 126**. It remembers the **closed answer only** — a `false` is never cached, so nothing can be sent on the strength of memory — and it is threaded from the sweep rather than held on the service, so `notifyCleared`, `sendTest` and the fire-and-forget `dispatch()` still read the ledger every time; only `dispatchRememberingLostRows`, shared by the two re-offering phases, passes it. **A remembered `true` is not monotone and the docblock refuses to claim it is**: `since` is recomputed per call, so a channel at its limit can drop below it mid-tick, and the postponement is one tick *unless* the alarm is acknowledged or cleared in that window (the raise path) or the step crosses `NOTIFY_STEP_MAX_LATENESS_MINUTES` and is abandoned as `skipped_stale` (the escalation path, because `stepIsTooLate` is checked *after* the ceiling). Both exposures were found by review, the second in the sentence written to correct the first. **(`F3.59`, 2026-09-10, Amendment 9) the raise-retry phase reads a rule's channels only for an alarm that holds evidence, and (**Amendment 10**, `F3.60`, with ADR 0041 Amendment 10) it reads every evidenced rule's channels in ONE batched round trip rather than one per rule — the per-rule memo is gone, a distinct-id `Set` does its collapsing, and a rule whose batch did not return is decided about in no way this tick.** The organization filter Amendment 5 put on `channelsOwedTheRaise`'s `rows` argument is **hoisted above** `loadRuleChannels` and the predicate is handed that very array, so the skip is behaviour-preserving *for the owed set* by construction rather than by argument — stage 1 answers `false` for every channel with zero rows, so an empty group is "not owed" for **any** channel list and the round trip could not change the answer. **Measured on the running stack: 78 channel reads a tick became none** (`pg_stat_all_tables` scan deltas, +234 over three ticks before against 0 over four after, with the ledger and alarm deltas as the controls that the sweep was alive). **Not** behaviour-preserving for the warn stream, and the qualifier is load-bearing: a no-evidence candidate no longer enters the per-alarm `catch`, so a rejecting `loadRuleChannels` warns none where it warned one per candidate. **Two traps for anyone editing this guard.** It filters the **ref's** organization — the rule's, which is what every delivery row is stamped with — and never the alarm's; and **the status exclusions and the unconfigured watermark must stay inside the predicate**, because a row that is `skipped_rate_limited` or staled-out `skipped_unconfigured` is still *evidence* even though it is not *eligible*. Hoisting either exclusion up to the guard drops a row the predicate must see and silently un-fixes the third of Amendment 5's three cases; before `F3.59` nothing in the repository gated that, and R20 in `alarm-lifecycle-raise-retry-evidence-guard.spec.ts` now does, which is why its fixture row carries that status on purpose. **Batching the reads that remain is `F3.60`, not this** — a different defect on the same line, declined here by owner ruling. One bookkeeping gap is named rather than folded in silently: `F3.57`'s substance is in this row already, cited to **ADR 0041** Amendment 9 above, but its **ADR 0057 Amendment 8** label — the raise-retry phase gaining the tick's clock as a required `RaiseRetryPhaseInput.now` — is not written anywhere here. That is a missing citation and not a missing promotion, so §10.1's one-promotion-per-sweep rule is not in play. **Since ADR 0127 (`F3.16`, migration `0151`) an alarm need not have a rule or an asset**: `bms.alarms.source` is `rule`, `rtu_comms` or `ingest_host` (`alarms_source_check`, `alarms_source_shape_check`), `asset_id` is nullable, `rtu_id` names the silent RTU, and device alarms dedupe on `alarms_open_per_device_uidx` (`organization_id, source, COALESCE(rtu_id, organization_id)`, open, non-rule). The worker's `device-health` sweep raises them through `AlarmRaiser.raiseDevice` — "Communication lost" (`warning`) when an RTU is Offline and, since **Amendment 1**, silent at least `RTU_COMMS_RAISE_AFTER_SECONDS` (300 s); "Ingest host not reporting" (`critical`, once per organization with a monitored RTU), which holds the comms alarms while the host is stale — and this sweep clears them (`alarm-lifecycle-device.ts`) after the 120 s hold, an RTU alarm only once the RTU is Online **and** heard since the raise. They escalate by the organization's profile for their severity (`DispatchInput.ruleId` is nullable; the dedupe key carries `system`); enrichment, work orders and the copilot refuse them. **Since ADR 0131 (`F4.359`, migration `0152`) an alarm can be suppressed** by a maintenance window (`bms.maintenance_windows`, `bms.maintenance_window_targets`). The stamps have exactly **two writers** (`tests/f4.359-suppression-gate.test.ts` G1): `AlarmRaiser` decides in the raise transaction, after the insert and before `pg_notify`, from one keyed read of the organization's active windows (`alarms/maintenance-cover.ts`, `maintenance-cover.reads.ts`; no cache), and `AlarmRaiseResult.suppressed` makes `notifyOnRaise` return before the action is read; and the sweep's **first phase** (`alarm-lifecycle-suppression.ts`) reconciles every tick — a covered unstamped active alarm is stamped, a stamped uncovered one is lifted with `unsuppressed_at` — one guarded write per organization and a `suppression` socket event per changed row. The later phases skip a suppressed alarm (no cleared message, no raise retry, no escalation); at the return, a rule channel with **no** ledger row under the raise key is owed the withheld raise (`channelsOwedTheRaise`'s `withheld`), and escalation counts from `escalationStart = unsuppressedAt ?? raisedAt`. Every dispatch site under `alarms/` and `rules/` is on a named list that says how it treats a suppressed alarm (G2). The KPI ribbons, map, mimic colours, the site-widget severity summary and health scores still count a suppressed alarm (a non-goal); **since `F4.360` (owner ruling 2026-11-14, ADR 0131 build notes) a site dashboard group tab's status does not** — `tabStatuses` (`dashboard-builder/site-widgets.service.ts`) counts, and takes the worst severity from, alarms with `suppressed_at IS NULL`, so the tab marker, the Module summary card and the Critical systems list follow the alarm bar, while the tab's rail still lists the alarm, badged |
| Alarm philosophy surfaces | **ADR 0059** (`E2.2`, 2026-09-08): the four `content.alarms[].philosophy` fields reach two readers. `GET /api/v1/alarms/:id/details` returns a nullable `classPhilosophy`, resolved by **exact provenance only** — `automation_rules.source_template_id` plus `source_alarm_code`, two columns not three, since a row in `asset_templates` **is** a version — and **no `point_key` fallback**, because one point key carries several alarms. `GET /api/v1/alarm-kb` lists the **current published version per organization-and-code** and is readable by anyone who can see alarms, `viewer` included (ruling Q0b): deliberately **not** `isMasterDataRole`, which is what keeps the operator out of the authoring screen. Both reads run on `bms_fleet` (BYPASSRLS), so **each carries a hand-written organization predicate** and a mutation-checked test; delete either and its test reddens. Both are **reads** — nothing prefills the instance enrichment from **class** text and there is no copy control for it (ruling Q1), because ADR 0034's class-versus-instance line survives in the schema only if it survives on the panel. **Since `E2.3`** (ADR 0136 Q6) an operator may fill the enrichment's root cause from a root-cause suggestion R1–R4 with **Use as root cause**; the class cause (R5) has no button, so Q1 still holds for class text. |
| Configurable dashboards | **ADR 0047** (`F3.1`), and **all five children are on `main` since 2026-08-30**. Three tenant-scoped tables — `bms.dashboards`, `bms.dashboard_widgets`, `bms.dashboard_widget_points` — created by migration `0050` with `organization_id NOT NULL`, a `tenant_isolation` policy and `FORCE ROW LEVEL SECURITY` from the first migration, per ADR 0043/0045. **The third table is the point of the design**: a widget binds live `bms.asset_points` rows through a real foreign key rather than through keys in a `jsonb` blob, which is what ADR 0019 had to hand-build an orphan check for. **Each policy checks its org-bearing parents, not only its own `organization_id` column** — Postgres runs a referential-integrity check with row security **off**, so a foreign key never consults the parent's policy, and a correctly-stamped row could otherwise bind another tenant's point (proved on the running stack during `F3.1a`'s review, and closed the way `bms.asset_group_members` in migration `0047` §3c already did it). **`widgetType` is a closed `z.enum` + `CHECK`, deliberately the opposite of ADR 0031/0032** — see §4.8, which carries the reasoning. The vocabulary and the per-type `config` discriminated union live in `packages/shared/src/contracts/dashboard-builder.ts`; the drizzle declarations in `packages/db/src/schema/dashboard-schema.ts` (its own file because `bms-schema.ts` was near the §4.5 line limit). **All three tables now have a writer and a reader**: `F3.1b` owns the API in `apps/api/src/dashboard-builder/`, `F3.1c` the four renderers, and `F3.1d` the builder surface plus the read-only viewer route beside it (Amendment 4). This sentence read *"nothing reads or writes these three tables yet"* until 2026-08-30; the `F3.1b`/`F3.1c` sweep did not correct it, which is worth recording, because a §2 row that lags by two rows reads as current rather than as stale. **Two rules `F3.1d` established that a later change must not lose.** (1) **`update()` authorizes the *stored* scope before the destination scope, and both run ahead of the "both scope columns set" 400.** Reverse the two authorizations and a `location_admin` re-homes an organization-wide dashboard under its own site and then deletes it, because `remove()` reads the scope the PATCH just wrote; move either behind the 400 and that 400 becomes a cross-tenant existence oracle. (2) **The 12-column canvas is `DASHBOARD_GRID` in `packages/shared`, never restated in TypeScript.** Seven TypeScript modules import it and migration `0050`'s `dashboard_widgets_grid_bounds_check` is the only legitimate restatement, because SQL has no imports; `tests/f3.1d-grid-bounds-single-source.test.ts` scans `packages/shared/src`, `apps/api/src` and `apps/web/src` and fails **any** line that pairs a grid-axis token with a bare `11`, `12` or `24`. The count that rule guards was undercounted **three times** before the scan existed — three sites in the brief, a fourth in the plan, a fifth and sixth in the build, a seventh on the scan's first run — so treat a new grid literal as a defect, not a convenience. **`F3.1e` is done** (2026-08-29), and it touched the *template* side rather than these tables: it added the sixth authoring tab (ADR 0038 Amendment 4) and tightened the template widget arms so **each takes `WIDGET_POINT_CARDINALITY[type]` instead of one shared cap** ([ADR 0047](docs/adr/0047-configurable-dashboards.md) Amendment 3) — a gauge, tank and tile bind exactly one point, a chart up to `MAX_WIDGET_POINTS`. **Read the numbers from `@bms/shared`; never restate one.** The `MAX_WIDGET_POINT_KEYS` alias is deleted, so `noUnusedLocals` fails a re-introduction. Amendment 3 also records that **no stored content needed migrating** and why, and keeps that finding falsifiable: a widget failing a tightened arm **in stored `asset_templates.content`** returns the ruling to the owner rather than licensing a wider bound. **`F3.35` closed 2026-08-31 under [ADR 0048](docs/adr/0048-dashboard-metric-catalog-and-table-widget.md)** and added the fourth table, the fifth widget type and a second binding kind. `bms.dashboard_widget_sources` holds a widget's **catalog** bindings; `bms.dashboard_widget_points` is untouched, because **a catalog key is a foreign key to nothing** — the catalog is code — and a fourth table says so rather than making `point_id` nullable, which would leave a `NULL` meaning either "a catalog binding" or "a bug". A widget binds **exactly one kind**, enforced on the write path as a cross-field rule between the two arrays, never by a per-type count. **Two records decide which pairing is legal and both are read by the builder AND the API**: `WIDGET_SOURCE_CARDINALITY` counts and `WIDGET_SOURCE_SHAPES` types, and the count alone was not enough — a `value_tile` accepts one source, which a *dataset* satisfies exactly as well as a *metric*, so `alarms.active` passed every bound onto a tile and rendered blank with nothing thrown. **Migration `0055` widened `dashboard_widgets_widget_type_check` with `DROP` plus `ADD`, not an `IF NOT EXISTS` guard**: the constraint already existed carrying `0050`'s four values, so an existence check finds it and skips the widening while reporting success. Its journal `when` is hand-stamped above `0054`'s, which itself runs ahead of the wall clock — a real-clock stamp sorts before it and is silently skipped wherever `0054` is applied. **No npm dependency**: ADR 0048's one open §9.4 gate, a grid library, closed as *not needed* — a six-row card with a column picker is a `<table>`, the way `F3.1d`'s canvas turned out to be Pointer Events. **`F3.2` closed 2026-09-17 under [ADR 0067](docs/adr/0067-per-asset-default-dashboards.md)** (PR #463) and gave `bms.dashboards` a **fourth scope and a second stamp**: `asset_id` (cascade — a default dashboard is *about* one asset) and `asset_template_id` (the asset-template version row, no cascade, mirroring `template_id`), migration `0073`; `dashboards_scope_check` is now a **count** of the three scope columns `<= 1`, two stamp checks keep a stamp on one template and on an asset, and `tenant_isolation` was re-created with **five** parent legs in both halves — the `0056` lesson again. Every site that enumerated two scope axes now counts three: the two bodies, `DashboardsService.update`'s merged-row guard, and `canManageDashboard`, whose asset arm reads the asset row once and proves its organization and its location's organization explicitly (a `location_admin` manages through the asset's location, an `asset_group_admin` through membership). **Only instantiation writes the stamp**: the bodies refuse `assetTemplateId`, and a PATCH that moves or clears `assetId` drops it, because provenance does not survive a move. `AssetDashboardsInstantiateService` materialises every view of the pinned version inside the asset-instantiation transaction after the rule seed (ADR 0058 decision 9's position), and `POST /admin/asset-templates/:id/default-dashboards` backfills pinned assets in **chunked, resumable** transactions, skipping the ones already stamped. Widgets copy their own grid and config; keys resolve against the asset's own active points with an explicit organization predicate; a hole is a reported `partial`, never a refusal; a repeated key binds once. Views are written in code-point order of their name — `content` is `jsonb`, so record order is not a property the store has. All 27 stock classes carry an `overview` view, gated at build time. Three residuals are recorded in the row: the skip set keys on the stamp, so a dashboard whose asset scope was cleared and restored by PATCH collides on its slug at the next backfill; `asset-templates-instantiate.service.ts` sat at 996 of 1000 lines (`F3.22` PR 1 moved its body into `asset-templates-instantiate-core.ts` and `-instantiate-guards.ts`, and the service is now a thin wrapper); and every stock entry ships `sourceDataKeyPattern: null`, so a stock template needs patterns on its draft before it instantiates. **ADR 0067 Amendment 1 (2026-09-17, the post-merge sweep, PR #465)** closed the first residual and a false gate: on the backfill a slug collision is a **per-asset outcome** (`skipped_slug_conflict`, one savepoint per asset inside the chunk transaction, nothing else in the chunk affected) rather than a stop, and a stock tile binds only a **required** measured, non-manual point — thirteen optional featured keys and four optional chart series left nine views, and the build-time gate now asserts `required`. **`F3.31` closed 2026-09-17 under [ADR 0068](docs/adr/0068-operator-assets-browser.md)** (PR #466) and gave the asset scope its operator path: `GET /dashboards?assetId=` narrows within `readableOrganizationIds` (an out-of-scope id answers `[]`, never 403), and the `/asset-browser` panel lists an asset's default dashboards as `/dashboards/<slug>?organizationId=` links — the same query the dashboards page puts on its own links, because one slug can live in two organizations on the fleet pool **`F3.43` closed 2026-09-18 under [ADR 0069](docs/adr/0069-chart-legend-asset-label.md)** (PR #486): the point binding DTO carries `assetCode` from the join `resolveBoundPoints` already makes, and every chart series is named `<assetCode> · <pointKey>`; the instantiate read-back is the DTO's second producer and resolves through the same function **`E4.2` closed 2026-09-23 under [ADR 0072](docs/adr/0072-sustainability-and-benchmarking-dashboards.md)** (PRs #519, #521; sweeps #520, #522): a catalog entry may now carry fields on its write schema, and `dashboard_widget_sources.params` — written since ADR 0047, read by nothing — is what `sustainability.total` and `sustainability.by_location` resolve against (`{ pointKey, aggregate }`, migration `0079` for the `catalog_key` CHECK `0054` had frozen). Both answer `coverage { fresh, carrying }` beside the value, so a tile says how many assets it actually read; the picker hides any entry declaring `params`, so it can never offer a binding the API refuses, and the binding write checks every `pointKey` against the active catalog. `GET /dashboards?section=` filters by the instantiating template's section through a **LEFT** join — an inner one would drop every hand-built dashboard (`template_id IS NULL`) from the unfiltered list — with `dashboard_templates.organization_id = dashboards.organization_id` inside the JOIN, which is the only container on the `bms_fleet` branch. A **role-free** section template instantiates organization-wide (`location_id`, `asset_group_id` and `asset_id` all `NULL`, ADR 0072 decision 1 amending ADR 0049 decision 4); one that binds a role still needs a group, and the organization-admin arm of `canManageDashboard` is what a `location_admin` fails. **`E4.3` closed 2026-09-24 under [ADR 0073](docs/adr/0073-water-balance-and-wastewater-recovery.md)** (PRs #531, #534, #536; sweeps #533, #535, #537): both `sustainability.*` entries take an optional `balanceRole` that narrows the carrying set and its coverage to assets whose `bms.assets.water_balance_role` equals it, and `water.balance` is the eighth catalog key (migration `0081`, the `0079` pattern), a dataset over `{ period }` with one row per site owning an `intake`, `reuse` or `discharge` asset — an `internal` asset alone makes no row, so this is **not** the `by_location` row rule. The binding write's `pointKey` check above is narrower since #533: `PUT /dashboards/:id/widgets` checks a submitted `pointKey` or `balanceRole` against live rows only when the dashboard's stored sources do not already carry it, inside the widget transaction, because the builder re-sends stored params and one retired value blocked every later save; template publish stays strict. A role-less `kl_*` total still sums every stage: the presentation description, the write schema's `.describe()` and the template `WidgetEditor` say so, and the builder's `WidgetInspector` does not; a role-less `outlet_kl_*` total sums reuse, discharge and internal outlets with no note anywhere — both gaps are `F4.152`. **Since `F2.10`** (ADR 0098 decision 7 and Amendment 1 A6, #790) the two `sustainability.*` entries — `SUBTREE_SCOPED_KEYS`, and no other entry — resolve a location-scoped dashboard over the node's current subtree, and `by_location` takes an optional `groupDepth` (1 = the root, at most `LOCATION_TREE_MAX_DEPTH`) that folds its rows into the ancestor at that depth, never above the dashboard's own node and falling back to the highest ancestor the reader can read (`dashboard-builder/sustainability-grouping.ts`); unset, it is one row per node (amends ADR 0072 decision 2) |
| Section dashboard templates | **ADR 0049** with Amendments 1 and 2 (`F3.37` 2026-08-30, `F3.36` 2026-09-01). A **second** template table, `bms.dashboard_templates`, tenant-scoped from migration `0056` and running ADR 0039's lifecycle whole — draft → published → archived, `createDraftFrom`, publish-time re-validation of the *stored* object. It is a second table rather than an `is_template` flag on `bms.dashboards` **for versioning**: a published template and the dashboards copied from it would otherwise drift with no record of which version a copy came from. It is not inside `asset_templates` for a reason that is a fact rather than a preference — a template widget references point **keys**, and a point key resolves against ONE asset's points, so a canvas spanning many assets of different types has no single asset whose keys resolve. **A widget binds an asset-group ROLE plus a point key** (decision 4), never an asset id, resolved at instantiation against the target group's members (a `target = 'site'` template instead copies onto a whole site, one tab for each template tab whose group is at the site — **ADR 0087 Amendment 1**, `F3.73`) through `bms.asset_group_members.role` → the global `bms.asset_roles`. The role lives on the **membership** and not on the asset: the same pump is the raw-water pump in the water group and a monitored load in the electrical one. **Two version stamps, two columns, two reasons**: `version` is the row's own tenant-local lifecycle version, `stock_version` is which release of the repository catalog an imported row came from — collapsing them loses the distinction the moment an organization edits an imported default. **Seven** defaults ship as a **stock catalog in `apps/api`**, a typechecked TS module rather than JSON because the reader is the API and it runs from `dist/` in a container; it is **imported** per organization, never seeded, so improving a default reaches plants provisioned earlier. **`F3.41` (2026-09-02) made the catalog keyed by section × plant shape rather than by section alone** — ADR 0051 decision 6 — so `electrical-overview` and `electrical-metered-pumping` both carry `section: "electrical"`: a substation train and a metered pumping station are different plant, not different clients, and a new shape is a catalog entry rather than the per-tenant import copy (decision 7 keeps that as an escape hatch for a genuinely unique site). **Nothing asserts one entry per section and nothing should.** The catalog is **two files** since the same row — `stock-catalog-electrical.ts` holds the electrical entries and the shared canvas literals, `stock-catalog.ts` the other five and the file-level reasoning — because it crossed §4.5's 1000-line cap; `tests/f3.38-stock-catalog-vocabulary.test.ts` scans the catalog as **text**, so a third file must be added to its `STOCK_RELS` or that half's bindings are checked against no vocabulary at all. **Instantiation never succeeds silently** (Amendment 2 decision 1): it returns a per-widget report — `bound`, `truncated`, `partial`, `unresolved` — with `matchedMembers` and `boundPoints`, and the detail page lists exactly the widgets that came up short. An unresolved role is a widget with zero bindings, **never a failed import** (decision 6): refusing would give a plant with five of six sections nothing at all. An over-match into a one-point widget binds the first member by `assets.code`, which is a total order because `code` is `NOT NULL UNIQUE`. **The section column is closed by the global `bms.dashboard_sections`, deliberately not by `bms.asset_domains`** — extending that vocabulary was the recommendation and the owner declined it, so no plant-domain picker moved; the accepted cost is that the two overlap and will drift, and a future row that needs them reconciled must do so explicitly. **Migration `0056` also re-creates the `bms.dashboards` `tenant_isolation` policy** with a `template_id` parent leg in both halves — `0050` proved on the running stack that a foreign key never consults the parent's policy, so a stamp column without a leg re-opens that hole one column over |
| Stock asset templates | **ADR 0052** (`F2.13`, 2026-09-02). `bms.asset_templates` carries `stock_code` / `stock_version` (migration `0061`, both-or-neither by `asset_templates_stock_stamp_check`), the same two-stamp discipline the row above records and for the same reason. The catalog is a typechecked TS module under `apps/api/src/admin/asset-templates/stock-catalog/`, **one index per pack** — `electrical.ts` re-exports one module per class plus `point-fields.ts` (the tier spreads and the `derived()` helper) since `F2.12`, and `water.ts` re-exports six plant modules since `E5.1` (2026-09-03 — STP, ETP, cooling tower, WTP, RO, softener: 103 points over the 98-code `WATER_CLASS_POINT_KEYS`, 8 derived points with `bms-calc-v1` formulas, 40 pair-absent alarms every one carrying a populated `philosophy`, 23 provisional maintenance plans, no KPIs; `bms.point_keys` at 291), and `mechanical.ts` re-exports six machine modules since `E5.2` (2026-09-03 — pump set, VFD, air compressor, chiller, AHU, boiler, two of them `hvac-*.ts` under the mechanical index because the code prefix says the domain: 141 points over the 107-code `MECHANICAL_CLASS_POINT_KEYS` / `HVAC_CLASS_POINT_KEYS` pair, 13 derived points with `bms-calc-v1` formulas, 52 pair-absent alarms every one carrying a populated `philosophy`, 24 provisional maintenance plans, no KPIs; `bms.point_keys` at 398, `bms.asset_domains` at six with the `mechanical` row seeded by `asset-domains-seed.ts` — the first domain since `0029` — and the seed verifier's count derived from that module's own list; eighteen entries in the catalog), and `facility.ts` re-exports **nine** building modules since `E5.3` (2026-09-04, two pull requests on one ADR — lighting zone, fire panel, access door, occupancy zone, parking level, IAQ node, BAS gateway, lift, escalator, in the tag list's document order and **not** prefix order, so `environment-iaq-node.ts`, `mechanical-lift.ts` and `mechanical-escalator.ts` sit under the facility index because the code prefix says the domain and the index says the pack: 235 points over the 206-code `FACILITY_CLASS_POINT_KEYS` / `ENVIRONMENT_CLASS_POINT_KEYS` / `VERTICAL_TRANSPORT_CLASS_POINT_KEYS` trio, 9 derived points with `bms-calc-v1` formulas over 8 promoted codes, 78 pair-absent alarms every one carrying a populated `philosophy` and 16 of them deliberately carrying no `skill`, 33 provisional maintenance plans of which 10 are `safetyCritical`, no KPIs; `bms.point_keys` at 604, `bms.asset_domains` at **seven** with the `facility` row seeded by `asset-domains-seed.ts` at `sort_order 70` — the second domain the seed adds, and the array's own length is what the boot gate counts; twenty-seven entries in the catalog) — aggregated by `stock-catalog.ts` and provided through `STOCK_ASSET_TEMPLATE_CATALOG_TOKEN`; an entry is a create body minus `organizationId` plus its own `stockVersion`, parsed at build time under both `createAssetTemplateBodySchema` and its listed DTO **with key-set equality in both directions** — the DTO is a non-strict `z.object`, so a count check alone lets `list()` silently strip a field the import writes. **Import is `create` with a stamp, never a second insert path** (decision 5): `POST /admin/asset-templates/stock/:code/import` runs every authoring guard a typed draft runs, lands a stamped **draft** at `max(version) + 1`, audits `master.asset_template.import`, and inherits the one-open-draft rule — a re-import with a draft open is a 409, not a new version. `createDraftFrom` copies the stamp forward. **The content comes from the catalog and never from a peer organization's row**; the property test mutates a peer's row of the same code and asserts the import still yields the catalog's (the dashboard side's is `F4.77`'s). A new pack module must join `STOCK_ASSET_RELS` in `tests/f2.13-asset-stock-catalog-vocabulary.test.ts` with the bounds moved to the new actuals (measured on `main` at `E4.3`'s close: floors 900 / 595 / 605 and 33 `STOCK_ASSET_RELS` entries; `tests/f3.38` and `tests/f3.39` hold the vocabulary floor at 605 with it, `f3.39`'s array count at 14 and its `UNIT_BY_KEY` floor at 651), or that half's keys are checked against no vocabulary at all; and since `E5.1` every entry's `description` must cite the source document its pack declares in `stock-catalog.spec.ts` — **and since `E5.3` the map is two, not one**: `sourceDocOf` is `ENTRY_SOURCE_DOC[code] ?? PACK_SOURCE_DOC[packOf(code)]`, a per-entry override read first over the per-prefix default, because `mechanical-lift` and `mechanical-escalator` ship in the facility pack under a prefix that already maps to the `E5.2` document. **Do not "fix" that by re-prefixing the two codes** — the prefix is the domain, and the domain is what the picker, the seed and the vocabulary all key on. An entry with neither an override nor a declared pack fails the build rather than skipping the citation — the directory cross-check fails the build for an unlisted module, and the scanner covers both `pointKey:` and `pointKeys: [...]`. A new `*.spec.ts` beside the catalog needs its own name-sibling `*.test.ts`, or `tests/repo-invariants` goes red while the catalog suite stays green. Listing needs a master-data role, importing needs author rights on the target organization, and both stock controllers' source scans prove the guard call from the handler text — **anchored to a line start** (`apps/api/src/testing/source-scan.ts`), because a class docblock that quotes the decorators in the right order once satisfied a bare `indexOf` and the `F3.36` route-order check passed either way. **Six entries ship, all v1** (`electrical-feeder` from `F2.13`; transformer, DG set, UPS, solar PV and APFC from `F2.12`, 2026-09-03): 172 points from the derived tag list, 64 alarms with a meaning and no number, 5 KPIs and 21 maintenance plans, the plans and KPIs the tag list does not spell out marked PROVISIONAL by ruling; six derived codes promoted with formulas — the one the tag list never named under **ADR 0051 Amendment 7** — and 30 deferred with a reason each, never placeholdered (Amendment 6 decision 8). A `manual`-tier point has no source pattern and gets no asset point at instantiation — `F1.16`. **An entry can be read before it is imported** (`F2.14`, 2026-09-03): a View link per entry on the stock card opens `/admin/asset-templates/stock/:code`, which renders the entry through the authoring tabs with `editable={false}` — six of them at `F2.14`, **seven since `F2.19` (2026-09-04)** added Maintenance under ADR 0038 Amendment 5 Part B, which is what finally made the 101 authored maintenance plans readable without the API. The page does not narrow the tabs' prop — every tab mutates by `template.id` and two gate their formula editors on `template.status` — it adapts the entry in `apps/web/src/lib/stock-template-view.ts`: `status: "published"` so `formulaFieldsAreReadOnly` holds (a `draft` would leave the formula editors writable behind a disabled page), id `stock:<code>` so it is a sentinel `idParamSchema` refuses **and** a per-entry reseed key (the tabs reseed on `[template.id, template.status]`; one id for the catalog showed entry A's points under entry B's header). The route is declared **before** `/:templateId/versions` — both paths rank the same under React Router v7, so order decides — and `tests/f2.14-stock-viewer-reachable.test.ts` holds the registration, the order and the card link, anchored on the JSX `to={` so a comment cannot keep it green — **and a fourth thing since `F4.92` (2026-09-04)**: the stock tab's own entry in `ASSET_TEMPLATES_PAGE_TABS`, because `F2.21` put the card on a tab and the card link therefore renders only while that tab is selected, which left the link assertion proving the link EXISTS rather than that a person can reach it. That entry is searched **inside the array literal**, sliced between the declaration and its close, not file-wide: the module's own docblock already writes an `id:` line in prose, so a file-wide scan would stay green on a deleted entry that a later note happened to name. One link in the chain is still held behaviourally rather than statically, and is named in the file rather than papered over — the page derives its strip from `visibleAssetTemplatesPageTabs`, and hardcoding that prop would empty the strip with every case in that file green. The catalog is never editable from the screen (decision 1); the dashboard-template card's twin is `F3.44`, a row and not a build |
| CSV exports  | **Both** CSV downloads escape through one module, `apps/api/src/serialise/csv.ts` (**ADR 0026** and its **Amendment 1**; `F4.29`, `F4.31`, `F4.50`): the audit export (ADR 0021) and the Energy Consumption report. Before it they disagreed — the audit one neutralised spreadsheet formula leaders and the reports one only quoted, so an asset `code` beginning `=` was delivered as a **live formula**. `csvTextCell` prefixes an apostrophe when a value starts with `=` `+` `-` `@` TAB or CR, **then** tests the quote trigger `/["\n\r,\t;\|]/` — that order is load-bearing, since the guarded form of a CR-led value still contains a CR and must be quoted or the record splits. **TAB, `;` and `\|` joined the trigger in Amendment 1 (`F4.50`)**, and the reason is not RFC 4180 — it is that Excel 2013 was measured evaluating `=1+1` out of an unquoted cell in **four** consumers that do not read the file as comma-delimited: two clipboard pastes, a comma+TAB file open, and a `;`-list-separator locale double-click. All six are formula-*initiating* characters, **not** "characters a spreadsheet strips as whitespace": `\r` must stay in the leader list *and* the trigger, and deleting it from either reopens a hole every test would still pass. **Numeric cells are exempt and take `csvNumberCell`**, because the guard neutralises cells whose Excel formula reading differs from their literal text and for a number it does not (`=-5` is `-5`) — guarding one would import the client's figures as text and break their arithmetic. The split is enforced by the two functions' **parameter types**, never by a regex that re-parses output, and escaped cells carry a branded `CsvField` so a raw string in a row is a **compile error**. The audit call site is still blanket because all nine of its columns are string-shaped: the two exports are **consistent, not identical**. `toSheetRows` (XLSX) is correctly unguarded — SheetJS writes `t="str"`, ECMA-376's *cached formula result* type, and the safety is the **absence of any `<f>` element**, not the cell type. **`energySheetRows` joins it** since Amendment 2, unguarded for the same measured reason, with one difference that is load-bearing: it keeps numeric cells as `number` rather than returning `string[][]`, because every numeric column in that report is one the client computes on and text would set `t="str"` and break their arithmetic — the same harm decision 2 forbids the apostrophe guard from causing, arriving by a different route. **Whether a leading U+0020/U+00A0/U+FEFF is stripped-then-evaluated is no longer an open question, and the answer was yes.** `F4.31` ran it: **Google Sheets evaluated a cell led by a single U+0020 space**, shipped in both exports since `73a9fd2`. `csvTextCell` therefore tests the value **with leading whitespace stripped** as well as raw — the class, not the one character that was measured. **Know what the quoting does and does not buy.** Excel honours the `"` text qualifier only when the quote **opens a field**, so the deciding variable is whether the **comma** is still among the consumer's delimiters. Where it is, the cell arrives intact and the vector is closed. Where it is not, two separators in one cell put the closing quote on a later fragment and the formula evaluates anyway — **both guards are positional, and a re-split moves the position**, so the apostrophe fails the same way. `F4.51` **answered that residual by changing format, not by escaping** (Amendment 2): `GET /api/v1/reports/energy/export.xlsx` ships beside the CSV, both rendered from one table so they cannot drift, and the CSV bytes are unchanged. **The CSV residual itself is still open and must not be written up as closed** — for a consumer whose delimiters exclude the comma, two separators in one cell still evaluate, and nothing in `csv.ts` can repair it, because the apostrophe protects the first fragment only. Rejecting the separators at the **write** path was considered and rejected as **impossible to complete**: the exported columns take input at 13+ Zod validation points across five modules, and the audit export's `actor_email` comes from `users.email`, whose one API write path since `F3.78` is `createUserBodySchema` (`POST /admin/users`) — a Zod `.email()` form check with no separator rule of its own — beside the demo-users seed. Anyone reopening that idea must answer `users.email` first: the form check is not a statement that `;`, `|` or TAB are refused. The standing instruction is unchanged, and two separate measurements have now proved it right: **do not add — or remove — characters on reasoning alone.** Measure it with `pnpm csv:formula-probe`, and read the control that matches your delimiter, because the wrong control cannot fire and a vacuous run looks exactly like a clean one |
| API contracts | **Every API *response* type is `z.infer` of a schema in `packages/shared/src/contracts/`, never written twice** (**ADR 0030**, `F4.23`). The contract was never missing — `packages/shared` already exported 100 types imported at 148 sites — what was missing was a **runtime**: every export was a `type`, and `apps/web` imported `zod` zero times, so no response was checked anywhere. 88 schemas now cover them, and `apps/web` calls `checkResponse(schema, payload, endpoint)` (`src/api/validate.ts`) on 33 direct reads plus all 42 `adminFetch` calls, whose `schema` parameter is **required** so the compiler finds every site. **It validates and does not transform** — Zod strips unknown keys, so returning `result.data` would silently delete a field the server has newly added; `checkResponse` returns the original payload either way. **Failure direction is asymmetric on purpose**: throw in dev/test, log-and-pass in production, because a blank Control Room during an incident is worse than one drifted field — the same asymmetry ADR 0029 Amendment 2 applied to `API_DOCS_ENABLED`. Issues are logged as **`path` and `code` only** (§9.6): a Zod issue embeds the *received value*, so logging `message` publishes server data to a shared operations console. **Three findings worth carrying:** `@bms/shared/contracts` **does not typecheck from `apps/api`**, which compiles `moduleResolution: "node"` (node10) and ignores the `exports` map while Node's *runtime* resolution honours it — the dangerous half — so `index.ts` re-exports the schemas and the subpath is an `apps/web` convenience only; a **required `unknown` property is not expressible in Zod** (`z.unknown()` yields an *optional* key, and `z.any()`/`z.custom<unknown>()` behave identically), which is why `AuditLogEntryDto.payload` is the one contract this migration changed; and the validator **found real drift on its first run against the deployment** — `GET /rules` had never conformed, 48 of 89 rows carrying an undeclared `category`, fixed in `F4.43`. That is the argument for the 89 routes the spike did not measure. **`RuleListItem` gained `assetDomain` in `F4.45`** (ADR 0031), read from `bms.assets.domain` on the join that already served `assetCode`/`siteName` — a rule's plant domain is the *asset's* fact and is never stored on the rule. **Three contract fields are deliberately no longer enums**: `category`, `assetDomain` and `severity` are `z.string()` codes, because ADR 0031 Amendment 1 moved the first two vocabularies into `bms.rule_categories` / `bms.asset_domains` and **ADR 0032** moved the third into `bms.alarm_severities`, so a domain pack ships a sector — or the client's `B9` answer ships a severity level — with an `INSERT`. The cost is stated rather than hidden — this validator can no longer report an unknown category the way it reported `electrical`; that check moved to two foreign keys, where it is absolute rather than advisory, and to `VocabulariesService` at each write boundary so an unknown code stays a **400** rather than becoming a 500. See §4.8 |
| Containers   | Dockerfiles and Docker Compose profiles for API, web, simulator, **ingest** and DB |
| CI/CD        | GitHub Actions: install, build/typecheck, `typecheck:tests`, **the `apps/ingest` image build**, migration validation, **`db:seed` against a fresh schema**, **`db:refresh-aggregates`** (ADR 0023 — a no-op on a fresh database, since `db:seed` writes zero telemetry rows; it runs so the backfill path cannot rot unexercised), and `test:coverage` (ADR 0014). The Postgres service image is **pinned** to the same tag as `docker-compose.yml`, because the aggregate suite asserts behaviour measured on TimescaleDB 2.29.1. The image build is there because no workflow built one, so `apps/ingest/Dockerfile` sat broken on `main` while CI stayed green — it is the only ingest image gated, being the only one that installs before COPYing sources. **The job also starts Keycloak** (`F3.78`): the identity integration spec runs against a real container, `keycloak` resolves through a hosts entry the step writes, and `keycloak-gate.ts` refuses a *silent* skip under CI (an unset URL) but honours a declared `KEYCLOAK_INTEGRATION=skip`. **`ml` job (ADR 0135)**: `scripts/checks/ci-scope.mjs` prints a second verdict, `ml=true|false`, true for `apps/ml/`, `packages/db/`, `package.json`, `pnpm-lock.yaml`, `.dockerignore`, `ci.yml` and the script itself, and on every doubt; the job builds a `bms_ml_test` database with roles, migrate and seed, runs `uv sync --frozen`, `ruff check`, `ruff format --check` and `pytest` with the integration URLs set, then builds the `runtime` and `model-test` image stages and runs the model tests with `docker run --network none`, and last (since `E1.2a`) **ruling 5's budget gate**, `tests.integration.measure_cycle --image bms-ml:ci --network host --runs 1`. The AWS deploy builds `ems-ml` for arm64; a failed `ems-ml` build never blocks the other images |
| Testing      | Vitest, one project per app + a repo-wide `repo` project; coverage gate on a ratcheting baseline (ADR 0014). See §4.6. **`apps/ml` alone uses `pytest`** (ADR 0135), with `ruff` for lint and format, from `apps/ml/` via `uv run`; it is not a Vitest project and the coverage gate does not see it |
| Cache / pub-sub / jobs | Redis 7 for Socket.IO adapter fan-out (ADR 0002), **the BullMQ job queue** (ADR 0063, `F4.24`) **and the rate-limit counters** (ADR 0125, `F4.17`: fixed-window `rl:v1:<stage>:<bucket>:<subject>:<window>` keys, each with a TTL, plus the shared `F3.47` evaluate-now window `rl:v1:evaluate:*`, over the existing `redis@^5` client in `apps/api/src/rate-limit/`; with Redis down or `REDIS_URL` unset the limiter fails open to per-process memory, and `/health`'s `rateLimit.store` reads `degraded` for a Redis failure and `memory` for no `REDIS_URL`) — AOF-persisted, `noeviction`, host port on loopback only. Caching stays out of scope: a counter with a TTL is not cached data. The one approved cache is a Postgres table, not Redis: `bms.ml_finding_paragraphs` (ADR 0135 Amendment 8 decision 7, migration `0162`), one stored outcome of the findings paragraph per `(organization, kind, facts hash)` (§4.4, §9.7). **Since ADR 0127 (`F3.16`) `ALL_QUEUES` holds an eighth queue, `device-health`** (`apps/api/src/queue/device-health.ts`, fleet tenancy, empty strict payload): one repeatable job every `DEVICE_HEALTH_INTERVAL_MS` (default 30 s, bounds 10 000–3 600 000 ms; outside them the worker refuses to start) runs `DeviceHealthSweepService`, which raises the device alarms and prunes the hour buckets past 30 days. |
| Object storage | S3 API through `@aws-sdk/client-s3` (ADR 0066, `F3.3`), MinIO in compose (`pgsty/minio:RELEASE.2026-08-04T00-00-00Z`, pinned — moved off `quay.io/minio/minio` on 2026-09-24, ADR 0066 Amendment 5, after MinIO's own `quay.io` repositories started answering 401; host ports on loopback only; `core`/`pilot`/`phe`/`realtime-smoke`), one bucket, keys `org/<org>/assets/<asset>/<image>` built server-side only. `bms.asset_images` (migration `0072`, FORCE RLS, policy checks the parent asset) is the authority: an object without a row is never served. Reads are **API-proxied** under the JWT guard and `canReadAsset`; `GET /health` carries `storage` on the API and not on the worker. Unset `OBJECT_STORAGE_ENDPOINT` = unconfigured (routes answer 503), half-configured = boot refusal, `http://` refused without `OBJECT_STORAGE_ALLOW_INSECURE=true`. SSE/TLS are deployer requirements (decision 8). See §4 rule 13 for the deferrals. |
| Reports | Three formats of one report from one row source (`energyTable`, ADR 0026 Amendment 2 for the XLSX beside the CSV; **ADR 0071**, `F3.5a`, for the PDF): `pdfmake@0.3.11`, a singleton (`setFonts`/`createPdf`, not the `PdfPrinter` class the ADR first named), the four Standard-14 Helvetica names behind a local-access policy that allows exactly those and a URL policy that denies every URL — no font file, no VFS, and ANSI only, so money is `<ISO code> <amount>` and a non-WinAnsi asset name renders the fallback glyph. `bms.report_files` (migration `0077`, FORCE RLS, own-column policy, no GRANT — `0041`’s default privileges) is the authority for a saved report: `location_ids uuid[]` is the readers’ scope snapshot (`{}` = whole organization; since `F2.10` the save stamps the caller's direct grants, `grantedLocationIds`, never their closure), `object_key` is unique and never echoed, `delivery_status` is written by the render job (`none` → `sent`, `skipped_unconfigured` or `failed`; `delivery_error` carries counts and `err.name`, never an address). The save (`POST /api/v1/reports/energy/files`) takes an optional `organizationId` (required for the global admin and a multi-organization admin), refuses a calendar-invalid date at the parse, pre-checks the cap on the fleet handle, renders under `readableAssetIdsInOrganization`, puts the object, then inserts the row under the tenant GUC behind `pg_advisory_xact_lock` with the authoritative count; a failed row discards the object only after a fleet re-read proves the row absent. Readers: `AccessControlService.canReadReportFile` — global admin, an organization admin of the row’s organization, or a location admin whose grants' subtree closure (since `F2.10`) holds every id in `location_ids` (empty needs organization rights) — `auth/report-file-read-scope.ts`, which the schedule list shares; `asset_group_admin` is 403 with the master-data sentence before any read. The download is API-proxied with five headers set before `pipeline`; the delete is row-then-object. `GET /reports/files` answers a 200-shape with MinIO stopped and 503 when storage is unconfigured; `export.pdf` needs no store. The three export routes keep the silent date roll (recorded, ADR 0071 Amendment 1 item 7). **`F3.5b` (ADR 0071 Amendment 2, PR #513):** `bms.report_schedules` (migration `0078`, FORCE RLS, own-column policy; `report_files.schedule_id` with the partial unique `(schedule_id, period_end, format)`) is the authority for a schedule; `reports/report-period.ts` computes the next run and the previous complete unit in the schedule’s zone over `Intl.DateTimeFormat` (weekly runs Monday, monthly day 1; a DST gap shifts forward, a fold takes the earlier occurrence; the timezone rule is slash + constructs + segment-casing, because ICU canonicalises `Asia/Kolkata` to `Asia/Calcutta`); the `reports-dispatch` queue (fleet, repeatable every `REPORT_DISPATCH_INTERVAL_MS`, claims due rows `FOR UPDATE SKIP LOCKED` with `LIMIT 200`, enqueues one `reports-render` job per row with id `<scheduleId>_<periodEnd>` — a colon is refused — then advances `next_run_at`; a poison row is warned by id and left due) and the `reports-render` queue (tenant; the schedule and its assets read under RLS, each stored node expanded to its current subtree on that `tx` since `F2.10` (never `fleetDb`; ADR 0071 decision 7 amended), one row and object per format, a format whose unique row exists is skipped, prune to `REPORT_RETENTION_PER_SCHEDULE` clamped to the format count, then — after the commit, through `runProcessor`’s continuation — the pruned objects go and the email is sent with the files read back from the store under `REPORT_EMAIL_MAX_BYTES`). `ReportsCoreModule` is loop-free (it provides `CalcParametersService`, never imports `CalcModule`) and is imported by both `ReportsModule` and `WorkerModule`; the worker imports `StorageModule`. Routes `GET` and `POST /api/v1/reports/schedules`, `GET`, `PATCH` and `DELETE /api/v1/reports/schedules/:id`: manage rights over every named location (the closure since `F2.10`; `[]` needs organization rights), `canManageNotificationChannel` on `channel_id` and the channel must be `email` of the same organization, `MAX_REPORT_SCHEDULES_PER_ORGANIZATION` (50) under an advisory lock, a PATCH to `cadence`/`runAtLocal`/`timezone` or a re-enable recomputes `next_run_at` from now, DELETE removes the files row-then-object first (the FK is NO ACTION). Audit payloads carry ids and enums, never the name; the filename is built from two dates and a format only. |
| Local dev    | WSL2 Ubuntu 22.04; native Postgres remains supported, Docker Compose is optional |

No new dependencies may be added without an ADR in `docs/adr/`.

---

## 3. Repository Layout

```
bms/
├── AGENTS.md                  ← this file (active)
├── CLAUDE.md                  ← pointer to this file for AI agents
├── README.md
├── ESKOM_SMOC.html            ← UX reference (do not edit)
├── TRINETRA.html              ← UX reference, pre-ADR 0083 branding (do not edit)
├── package.json               ← pnpm workspace root
├── pnpm-workspace.yaml
├── vitest.config.ts           ← root test config + coverage ratchet (ADR 0014)
├── docker-compose.yml         ← Phase 1 local/pilot compose entrypoint
├── .github/
│   └── workflows/             ← GitHub Actions CI
├── .claude/
│   ├── agents/                ← review subagents (security, migration, compliance)
│   ├── hooks/                 ← tool-time guards on Edit/Write/MultiEdit (§9.11)
│   └── skills/                ← repo workflows (new-adr, backlog-cycle, verify)
├── .githooks/                 ← commit-time backstop for the same rules (§9.11);
│                                installed by `pnpm hooks:install`, which
│                                postinstall runs — core.hooksPath is per-clone
│                                configuration and cannot be committed
├── scripts/
│   └── checks/                ← the predicates BOTH hook entry points import.
│                                Not under .claude/: a non-Claude caller uses
│                                them, and a second copy could be weakened on
│                                one path while the other still passed (§9.11)
├── tests/                     ← repo-wide invariants; see the §4.6 carve-out
│                                repo-invariants.test.ts is the general file;
│                                repo-invariants-provenance.test.ts holds
│                                ADR 0028's (F4.39). They are split because the
│                                pair exceeds the §4.5 1000-line cap, so put a
│                                new value-honesty check in the second and
│                                anything else in the first — but the first is
│                                now 911 lines, so the NEXT check that does not
│                                belong to an existing ADR file needs a third
│                                file, not another append (F4.40). A check that
│                                does belong to one goes there instead:
│                                adr-0024-retention-bounds.test.ts took F4.40's
│                                compressed-delete rule for that reason, and
│                                F4.23 opened adr-0030-contract-derivation.test.ts
│                                rather than appending. F4.43's checks are in
│                                rule-vocabulary.test.ts — named for the SUBJECT,
│                                not an ADR, because it belongs to no ADR of its
│                                own (ADR 0030 Amendment 3 records it). Both
│                                conventions are live: adr-00NN-*.test.ts where a
│                                file tracks one ADR, a subject name where it
│                                does not. A new file here must ALSO be added to
│                                tsconfig.typecheck-tests.json — see §4.6
├── exports/                   ← PHE MQTT reference + point-mapping CSVs (ADR 0007/0011)
├── infra/
│   ├── keycloak/              ← Phase 1 Sprint C realm export
│   └── observability/         ← Phase 1 Sprint D Prometheus/Grafana/Loki config
├── apps/
│   ├── web/                   ← React SPA (incl. /admin master-data + onboarding wizard)
│   │                            src/lib/ is the ONLY part of this app any test
│   │                            or the coverage gate can see: the Vitest project
│   │                            runs environment:"node" over src/**/*.test.ts
│   │                            AND src/**/*.test.tsx, and vitest.config.ts
│   │                            includes apps/web/src/lib/** and nothing above.
│   │                            A component is NO LONGER unreachable — ADR 0042
│   │                            decision 2 makes jsdom opt-in per file, with a
│   │                            // @vitest-environment jsdom docblock on the
│   │                            .test.tsx wrapper. Shipped by F3.8 (ADR 0041 +
│   │                            0042, 2026-08-23); F3.1c and F3.1d are later
│   │                            users, not its origin. A component stays outside
│   │                            the coverage denominator either way, so the rule
│   │                            below is unchanged.
│   │                            Put pure logic there and keep components to
│   │                            wiring. ADR 0038 (F2.5) is the worked example:
│   │                            nineteen lib/ modules behind six tab .tsx files.
│   │                            F4.254: components/asset-templates/
│   │                            create-template-wizard.tsx,
│   │                            import-stock-wizard.tsx and
│   │                            lifecycle-wizards.tsx (publish, moved from
│   │                            the page, archive and the new draft;
│   │                            Review-only) are the asset-template catalog
│   │                            wizards, and instantiate-wizard.tsx took the
│   │                            instantiate dialog out of
│   │                            pages/admin/asset-template-detail-page.tsx
│   │                            (934 → 700 lines).
│   │                            src/components/asset-templates/formula-editor.tsx
│   │                            is the only module allowed to import CodeMirror
│   │                            — reach it through formula-editor-lazy.tsx.
│   │                            src/pages/admin/location-types-page.tsx
│   │                            (F4.162, ADR 0077 Amendment 1) is the
│   │                            global-admin page over api/admin/
│   │                            location-types.ts; any other role gets a
│   │                            status line and no query.
│   │                            src/pages/admin/ai-assistant-page.tsx (F3.21,
│   │                            ADR 0090 Amendment 1) sets one organization's
│   │                            provider, model and key over api/admin/
│   │                            ai-assistant.ts, behind canManageAiAssistant;
│   │                            the key is write-only and shows its last four
│   │                            characters.
│   │                            src/pages/admin/users-page.tsx (F3.78, ADR
│   │                            0089) is the Users & Access area at
│   │                            /admin/users over api/admin/users.ts, behind
│   │                            canManageUsers in lib/admin-access.ts. Its
│   │                            temporary-password input is uncontrolled
│   │                            (§4.2). asset-groups-page.tsx carries the
│   │                            group and member editors.
│   │                            src/components/work-orders/ (E3.1, ADR 0122)
│   │                            holds the ticket's detail drawer
│   │                            (work-order-detail-drawer.tsx, opened by
│   │                            ?workOrder=<id> on /work-orders) and its
│   │                            parts: stepper, checklist, root-cause form,
│   │                            SLA chip, timeline, alarm snapshot, and the
│   │                            approve, reject and cancel forms.
│   │                            src/components/alarm-root-cause-section.tsx
│   │                            (ADR 0136, E2.3) is the Possible causes —
│   │                            advisory section; only alarm-details-panel.tsx
│   │                            draws it, and its text helpers live in
│   │                            lib/root-cause-suggestions.ts. The enrichment
│   │                            wizard's rootCauseFill prop fills root cause
│   │                            only, asks in an inline alertdialog before it
│   │                            replaces text, and saves nothing until Submit.
│   │                            src/components/ml/ml-findings-card.tsx (E1.9,
│   │                            ADR 0135 Amendment 8) is MlFindingsCard, the
│   │                            Findings — advisory card (one per organization)
│   │                            over hooks/use-ml-findings.ts and
│   │                            lib/ml-findings.ts (resolveSegments,
│   │                            safeAssetHref, compactLines, the paragraph poll:
│   │                            every 4 s while pending, at most 6 times; since
│   │                            E1.9g splitSentences and summaryOf, the on-screen
│   │                            split of the AI summary box). The box draws the
│   │                            bot mark from components/bot-icon.tsx (moved
│   │                            from the copilot dock, which re-exports it).
│   │                            /forecasts and /anomalies draw it above their
│   │                            tables; the control-room organization page
│   │                            (directly above Asset health, E1.9g) and the
│   │                            site page body draw it compact, never the wall
│   │                            (?wall=1).
│   │                            components/dashboards/ml-findings-widget-
│   │                            live.tsx and ml-findings-inspector-fields.tsx
│   │                            are the ml_findings widget (E1.9f); the live
│   │                            canvas's wall prop drops that kind on the wall.
│   │                            src/components/asset-health/ (E1.8b, E1.8c, ADR
│   │                            0050 Amendment 5): asset-health-card.tsx takes
│   │                            an optional inputs prop (the five SOW §4.3 rows
│   │                            and, after the score, the advisory line with an
│   │                            info pill), fed by asset-detail-panel.tsx
│   │                            through useAssetHealthInputs;
│   │                            health-summary-section.tsx draws the count line
│   │                            under the donut through useHealthBadActors (only
│   │                            when N >= 1). health-bad-actors-card.tsx is the
│   │                            Bad actors — advisory card (Anomaly history and
│   │                            Lowest health score tabs, WAI-ARIA tabs) on the
│   │                            control-room organization page (after Asset
│   │                            health, keyed by organization) and the site view
│   │                            body (with showCount), never the wall.
│   │                            lib/asset-health-view.ts holds healthInputRows,
│   │                            advisoryLine and anomalyCountLine.
│   │                            src/components/degradation/ (E1.5b, ADR 0138):
│   │                            asset-degradation-section.tsx is the
│   │                            Degradation — advisory section on the asset
│   │                            history page; degradation-trend-card.tsx is the
│   │                            Trending toward a limit — advisory card on the
│   │                            control-room organization page and the site view
│   │                            body, never the wall. It draws nothing when the
│   │                            answer is empty, pending or failed.
│   │                            api/degradation.ts, lib/degradation.ts and
│   │                            hooks/use-degradation.ts feed them; the health
│   │                            card (asset-health-card.tsx, fed by
│   │                            asset-detail-panel.tsx) takes one trend line,
│   │                            and maintenance-schedules-panel.tsx one
│   │                            display-only note.
│   │                            src/pages/admin/work-order-settings-routes.tsx
│   │                            nests the three Work-order settings pages
│   │                            (asset-domains-page.tsx,
│   │                            work-order-sla-policies-page.tsx,
│   │                            work-order-checklist-templates-page.tsx) under
│   │                            /admin/work-order-settings/*, behind
│   │                            canManageAssetDomains and
│   │                            canManageWorkOrderSettings in
│   │                            lib/admin-access.ts.
│   │                            src/pages/admin/extra-admin-routes.tsx holds
│   │                            the admin routes that no longer fit in app.tsx
│   │                            (§4.5).
│   │                            It also mounts /admin/service-accounts (F4.17,
│   │                            behind canManageServiceAccounts).
│   │                            src/pages/extra-routes.tsx (E1.4b) is its
│   │                            non-admin twin (§4.5): it holds /forecasts
│   │                            (forecasts-route.tsx → forecasts-page.tsx) and,
│   │                            since E1.2c, /anomalies (anomalies-route.tsx →
│   │                            anomalies-page.tsx).
│   │                            legacy-asset-history-redirect.tsx is the old
│   │                            /assets/:assetId/history redirect's element;
│   │                            its route line stays in app.tsx.
│   │                            src/pages/admin/edge-gateways-page.tsx is
│   │                            /admin/edge-gateways (E7.2, global admin).
│   │                            F3.16 (ADR 0127): rtus-page.tsx shows device
│   │                            health from components/admin/ (rtu-health-
│   │                            cells.tsx, device-health-tiles.tsx, ingest-
│   │                            host-banner.tsx, rtu-drop-history-drawer.tsx,
│   │                            unregistered-devices-section.tsx) over
│   │                            api/device-health.ts; dashboard-page.tsx
│   │                            carries the devices-offline tile.
│   │                            src/pages/control-room/ is the ADR 0076 shell
│   │                            (F3.66): organizations-page, organization-page
│   │                            and site-page — the three /control-room levels,
│   │                            each behind ControlRoomScopeRoute in
│   │                            components/control-room-scope-route.tsx. Their
│   │                            pure logic: lib/control-room-levels.ts (the
│   │                            level skip, the crumbs), lib/smoc-pages.ts (the
│   │                            SMOC_TABS table, isSmocSite and the tab
│   │                            helpers), lib/site-view-notice.ts;
│   │                            api/control-room.ts is the F3.67 resolve read.
│   │                            The generated body (F3.68) is GeneratedSiteView
│   │                            and GeneratedSiteAssetCard under
│   │                            components/control-room/, over
│   │                            api/generated-site-view.ts,
│   │                            hooks/use-site-live-readings.ts and
│   │                            lib/generated-site-view.ts. The dashboard body
│   │                            (F3.69) is components/control-room/
│   │                            site-dashboard-view.tsx over components/
│   │                            dashboards/dashboard-live-canvas.tsx, which the
│   │                            dashboard viewer shares. The SMOC body (F3.70)
│   │                            is components/control-room/smoc-site-view.tsx,
│   │                            hosting the seven tab contents in
│   │                            components/control-room/smoc/ (overview, sld,
│   │                            ups, battery, hvac, env, it). The seven /cr-*
│   │                            routes are redirects through
│   │                            components/smoc-legacy-redirect.tsx.
│   │                            ADR 0087 (F3.72): / renders
│   │                            organizations-page with `entry`, outside
│   │                            ControlRoomScopeRoute; its estate is
│   │                            pages/dashboard-page.tsx. The site page's
│   │                            Assets & RTUs tab is components/control-room/
│   │                            site-assets-view.tsx, the old location
│   │                            dashboard body; components/location-
│   │                            dashboard-redirect.tsx serves the old address.
│   │                            organization-card-grid, organization-load-
│   │                            trend and scoped-dashboards-list sit beside it.
│   │                            ADR 0087 (F3.73): components/dashboards/
│   │                            dashboard-tab-strip.tsx and dashboard-tabs-
│   │                            panel.tsx (builder); components/control-room/
│   │                            site-dashboard-view.tsx owns the :tab decision
│   │                            and site-layout-wizard.tsx the notice
│   │                            action (F3.86; was make-site-layout-button.tsx); the five site widgets are
│   │                            components/widgets/*-widget.tsx over
│   │                            site-widget-parts.tsx.
│   │                            F2.33 (ADR 0097): components/assets/asset-kpis-
│   │                            card.tsx sits beside the asset health card,
│   │                            over api/asset-kpis.ts, hooks/use-asset-kpis.ts
│   │                            and lib/asset-kpis-view.ts.
│   │                            F2.10 (ADR 0098): lib/location-tree.ts holds
│   │                            the pure tree helpers (the depth-first picker
│   │                            options, subtree, ancestors, interior nodes)
│   │                            every tree picker reads; components/admin/
│   │                            location-move-dialog.tsx asks before a move,
│   │                            and components/map-subtree-filter.tsx is the
│   │                            parent filter both maps share.
│   │                            F3.85 (ADR 0099): components/copilot/ is the
│   │                            dock (copilot-dock.tsx, 985 lines, mounted in
│   │                            layouts/app-shell.tsx) and its Confirm card,
│   │                            over api/copilot.ts, copilot-confirm.ts and
│   │                            copilot-current.ts, with lib/copilot-diff.ts,
│   │                            copilot-body-hash.ts and
│   │                            copilot-invalidations.ts. F4.255:
│   │                            onboarding-draft-picker.tsx lists the
│   │                            organization's open drafts (Resume, Start new)
│   │                            over api/admin/onboarding.ts's
│   │                            fetchOnboardingDrafts.
│   │                            components/wizard/wizard-shell.tsx is the one
│   │                            stepper every catalog wizard renders, over
│   │                            lib/wizard-steps.ts; change-card.tsx is the
│   │                            card both the Confirm card and a wizard's
│   │                            Review step show.
│   │                            F4.245: WizardShell takes a required params
│   │                            prop and registers { catalogId, params } in
│   │                            stores/wizard-store.ts, which hands a fill
│   │                            only to its own key; lib/dashboard-builder-
│   │                            fill.ts and dashboard-edit-path.ts carry
│   │                            layout and slug fills to the dashboard pages;
│   │                            lib/copilot-attachments.ts moved out of the
│   │                            dock. F4.247: api/copilot-confirm.ts sends
│   │                            If-Match. F4.244: copilot/use-conversation-
│   │                            thread.ts holds the thread read and the
│   │                            follow-up wait; stores/copilot-store.ts
│   │                            persists the session (bms-copilot-session),
│   │                            which lib/query-cache-session.ts's
│   │                            bindSessionStores clears. F4.269 (ADR
│   │                            0105): lib/copilot-pdf-page.ts renders a
│   │                            picked PDF's page 1 to a PNG (pdfjs-dist,
│   │                            lazy), and scripts/copy-pdfjs-assets.mjs
│   │                            copies its assets into public/pdfjs/.
│   ├── api/                   ← NestJS REST + WebSocket (incl. src/admin, src/security)
│   │                            src/admin/asset-templates/ holds ADR 0015's
│   │                            lifecycle + instantiation services, and
│   │                            ADR 0019's content contract. Since F3.22
│   │                            (ADR 0091) create, publish and instantiate
│   │                            run in transaction-aware cores
│   │                            (asset-templates-write-core.ts,
│   │                            -write-guards.ts, -instantiate-core.ts,
│   │                            -instantiate-guards.ts); the services are
│   │                            thin withTenant wrappers, and a guard change
│   │                            goes into the core
│   │                            (tests/f3.22-template-cores.test.ts).
│   │                            src/vocabularies/ serves EIGHT open
│   │                            vocabularies — rule concerns and plant
│   │                            domains (ADR 0031 A1), alarm severities
│   │                            (ADR 0032), alarm skills (ADR 0034), asset
│   │                            roles and dashboard sections (ADR 0049),
│   │                            water balance roles (ADR 0073), and location
│   │                            types (ADR 0077, F4.157) — and enforces all
│   │                            but dashboard sections (seven assert*). Its
│   │                            service is not a convenience:
│   │                            with the value set in a table rather than a
│   │                            z.enum, it is the only thing keeping an unknown
│   │                            code a 400 instead of a 500 from a foreign key.
│   │                            validateRuleDraft calls it, covering rule
│   │                            create, update, preview and publish.
│   │                            duplicateRule does NOT — it inlines its own
│   │                            insert copying current.category AND (since
│   │                            ADR 0032) current.severity, which the FK still
│   │                            accepts because the source row is valid, but
│   │                            which does NOT re-check `active`, so
│   │                            duplicating a rule whose category or severity
│   │                            was since retired propagates the retired code.
│   │                            The mirror of that gap: a rule already holding
│   │                            a retired severity becomes UNEDITABLE, because
│   │                            updateRule funnels through the same assertion
│   │                            even on an edit that never touches severity.
│   │                            Since F3.22, list() and assertAssetDomain()
│   │                            take an optional executor and the template
│   │                            cores pass their tx: a pool read from inside
│   │                            withTenant waits on a second connection of
│   │                            the same tenant pool. The other assert*
│   │                            still read on the pool.
│   │                            src/admin/vocabularies/location-types.* is
│   │                            the global-admin write path for location
│   │                            types (ADR 0077 Amendment 1, F4.162), beside
│   │                            asset-roles.*: create, label and order,
│   │                            deactivate and reactivate — no code change,
│   │                            no delete. src/admin/onboarding/
│   │                            onboarding-chat-summaries.ts holds the chat's
│   │                            MQTT template and assets-by-RTU summary,
│   │                            moved out of onboarding-chat.service.ts for
│   │                            §4.5 (F4.162).
│   │                            src/admin/vocabularies/asset-domains.* (E3.1,
│   │                            ADR 0122) is the global-admin read and the one
│   │                            write on an asset domain: its work-order
│   │                            prefix. src/admin/work-order-sla-policies/ and
│   │                            src/admin/work-order-checklist-templates/ are
│   │                            the organization-level admin routes behind
│   │                            isOrganizationLevelAdmin. src/work-orders/ is
│   │                            split by concern: work-orders.service.ts
│   │                            (list, create, status, reorder),
│   │                            work-order-approval.service.ts (approve,
│   │                            reject, cancel — the approval class),
│   │                            work-order-tasks.service.ts and
│   │                            work-order-findings.service.ts (checklist and
│   │                            root cause), work-order-transitions.ts (the
│   │                            pure rules for which move is allowed),
│   │                            work-order-events.ts (the one writer of
│   │                            bms.work_order_events) and
│   │                            work-order-projection.ts (the list item and
│   │                            its computed SLA state).
│   │                            The ADR 0090 agent (F3.21) is in the same
│   │                            folder: onboarding-agent-loop.ts,
│   │                            onboarding-agent-tools.ts (29 tools: 17 at
│   │                            F3.21, 24 at F3.22, 25 at F3.25, 28 at
│   │                            F3.23, 29 at F3.26; the seven template
│   │                            tools are in onboarding-template-tools.ts
│   │                            and the three mapping tools in
│   │                            onboarding-mapping-tools.ts) and
│   │                            onboarding-commit-proposal.ts; the LLM port,
│   │                            its adapters, factory and resolver moved to
│   │                            src/llm/ in F3.85 (below). ADR 0091
│   │                            (F3.22) adds onboarding-template-refs.ts
│   │                            (the pure template read seam),
│   │                            onboarding-template-catalog.service.ts (the
│   │                            organization's versions and the stock
│   │                            catalog, on fleetDb with its own
│   │                            organization filter),
│   │                            onboarding-commit-templates.ts (the
│   │                            commit's template part, through the cores)
│   │                            and onboarding-tool-outcome.ts.
│   │                            src/admin/ai-assistant/ is the
│   │                            per-organization setting (§4.7's sixth gate).
│   │                            src/admin/users/ (F3.78, ADR 0089) is the
│   │                            seventh gate: users.service.ts,
│   │                            user-grants.service.ts and the pure
│   │                            user-management-rules.ts. src/identity/ is
│   │                            KeycloakIdentityAdminClient, its config and the
│   │                            provisioning CLI (provision/); src/auth/
│   │                            identity-resolver.ts is the one token-to-row
│   │                            lookup, and socket-registry.ts with
│   │                            user-disabled-listener.service.ts closes a
│   │                            deactivated user's sockets.
│   │                            F4.17 (ADR 0125): src/service-accounts/ is the
│   │                            eighth gate (service-accounts-admin.*) plus
│   │                            the bms_sat_ token path — codec, verifier,
│   │                            the bms_service_token_revoked listener and
│   │                            socket close, and the read_only interceptor;
│   │                            src/rate-limit/ is the two-stage limiter
│   │                            (client-ip-limit.middleware.ts before the
│   │                            router, RateLimiterService from
│   │                            JwtAuthGuard, @RateLimitClass('heavy')).
│   │                            E7.2 (ADR 0123): src/admin/edge-gateways/ is
│   │                            the gateway admin (global admin only).
│   │                            F3.16 (ADR 0127): src/device-health/ holds
│   │                            device-state.ts (the one Online / Stale /
│   │                            Offline rule), device-alarm-rule.ts, the
│   │                            admin/device-health reads and the worker's
│   │                            device-health-sweep.service.ts;
│   │                            src/alarms/alarm-scope.ts is the one scope
│   │                            rule for device alarms and
│   │                            alarm-lifecycle-device.ts clears them.
│   │                            F4.340 (ADR 0128): src/admin/users/home-
│   │                            organization-grant.ts writes the home grant.
│   │                            F2.10 (ADR 0098): src/auth/location-tree.ts
│   │                            holds the only recursive CTEs over
│   │                            bms.locations (§4.4); src/auth/report-file-
│   │                            read-scope.ts is the report-file read scope,
│   │                            moved out of access-control.service.ts for
│   │                            §4.5; src/admin/locations/locations-tree-
│   │                            guards.ts (the pre-checks, the per-org lock,
│   │                            the trigger's refusal mapped to the same 4xx)
│   │                            and assert-location-active.ts (the asset and
│   │                            RTU location_inactive check);
│   │                            src/dashboard-builder/sustainability-
│   │                            grouping.ts is by_location's groupDepth.
│   │                            src/llm/ is the generic LLM core (F3.85, #803),
│   │                            moved out of src/admin/onboarding/ so the
│   │                            copilot and the onboarding agent share it:
│   │                            llm-port.ts and two adapters, openai-provider.ts
│   │                            (it also serves OpenRouter) and
│   │                            anthropic-provider.ts; llm-factory.ts,
│   │                            llm-resolver.ts (the only reader of the LLM
│   │                            variables in .env), agent-loop.ts,
│   │                            tool-registry.ts and credential-detect.ts.
│   │                            onboarding-agent-loop.ts wraps agent-loop.ts;
│   │                            onboarding-credential-detect.ts re-exports
│   │                            looksLikeCredential.
│   │                            src/copilot/ is the ADR 0099 module (F3.85):
│   │                            availability and access settings, the
│   │                            X-Copilot-Change interceptor (APP_INTERCEPTOR)
│   │                            and context middleware, the pending changes,
│   │                            conversations, usage limits, the 30-day purge (history,
│   │                            usage counters and, since F4.255, onboarding
│   │                            drafts untouched for 30 days),
│   │                            the turn service and the read tools in tools/;
│   │                            copilot-open-wizards.ts (F4.245) checks a
│   │                            turn's open wizards and a fill's record,
│   │                            copilot-template-lifecycle.ts (F4.246) refuses
│   │                            a non-draft target at propose, and
│   │                            copilot-awaiting-follow-up.ts (F4.244) composes
│   │                            the detail's awaitingFollowUp.
│   │                            src/common/if-match.ts (F4.247) parses If-Match
│   │                            and answers the two list writes' 412.
│   │                            src/common/guarded-point-ref.ts (E1.4a, ADR
│   │                            0135 Amendment 3) is the shared point-ref
│   │                            guard: decodeGuardedPointRef (the telemetry
│   │                            routes) and decodeBoundedPointRef, the same
│   │                            guard plus the 128-character point_key bound
│   │                            (src/ml/).
│   │                            src/ml/ (E1.4a, E1.4e, E1.2b) serves five GET
│   │                            routes under JwtAuthGuard: /ml/points/:pointRef/
│   │                            forecast, /ml/points/:pointRef/forecast/past
│   │                            (from/to, ml.schema.ts's .strict()
│   │                            pastForecastQuerySchema), /ml/forecasts,
│   │                            /ml/assets/:assetId/anomalies (from/to, at most
│   │                            31 days; assertAssetIdParam 400 first) and
│   │                            /ml/anomalies (since, clamped to the last 7 days,
│   │                            score >= 0.99 after newest-run-wins, 500 rows +
│   │                            truncated). ml-anomalies.reads.ts holds every
│   │                            statement that reads ml.anomaly_scores and keeps
│   │                            the list lateral's OFFSET 0 (a text gate holds it).
│   │                            The point and asset routes check
│   │                            canReadAsset (403) before any read, the list
│   │                            reads readableAssetIds; then every read runs
│   │                            through withReadScope, with the asset filter on
│   │                            both branches; only a global admin (a null
│   │                            scope) reads fleet-wide without one, as ADR 0043
│   │                            decision 2 allows. ml-forecasts.reads.ts takes
│   │                            only the tx it is handed, never a pool, and holds
│   │                            the 1-h-ahead selection for the past route;
│   │                            ml-forecasts.pure.ts holds the stale and current-
│   │                            hour rules and the past-window clip
│   │                            (pastForecastWindowOf). Read-only: nothing in the
│   │                            API writes ml.*.
│   │                            src/ml/ml-findings.* (E1.9a, ADR 0135
│   │                            Amendment 8) serves GET /ml/forecasts/summary
│   │                            and GET /ml/anomalies/summary from its own
│   │                            controller (ml.controller.ts keeps its five
│   │                            routes): the .strict() query (400), then
│   │                            AssetFilterScopeService.narrow over
│   │                            readableAssetIds (it narrows, never widens; a
│   │                            key outside scope answers cards: [], not 403),
│   │                            then one withReadScope. .reads.ts holds the
│   │                            statements; .forecast-facts.ts,
│   │                            .anomaly-facts.ts, .crossings.ts (the
│   │                            alarm-rule limit lines, through rule-
│   │                            evaluation.ts's compare) and .format.ts build
│   │                            the sentences, pure. Facts only, no LLM.
│   │                            GET /ml/forecasts and /ml/anomalies take
│   │                            organizationId and locationId the same way.
│   │                            src/ml-findings/ (E1.9c) is the paragraph,
│   │                            GET /ml/findings/paragraph (@Controller("ml"),
│   │                            JwtAuthGuard, no role check, its own
│   │                            ml-findings-paragraph.module.ts):
│   │                            findings-pseudonymise.ts (names become [A1],
│   │                            [R1], [T1]), findings-units.ts (the unit
│   │                            allow-list; any other unit means no call),
│   │                            findings-paragraph.guard.ts, findings-
│   │                            prompt.ts, findings-paragraph.store.ts (the
│   │                            only file that names the table) and
│   │                            findings-paragraph.service.ts (beside the
│   │                            module file, the only importer of ../llm and
│   │                            ../copilot). Nothing in
│   │                            the copilot or the queue imports it, and
│   │                            nothing under src/ml/ imports the LLM
│   │                            (tests/e1.9-ml-findings-containment.test.ts).
│   │                            src/asset-health/health-inputs.* (E1.8a, ADR
│   │                            0050 Amendment 5) serves GET
│   │                            /asset-health/assets/:assetId/inputs (UUID
│   │                            lower-cased, then canReadAsset) and GET
│   │                            /asset-health/bad-actors (the .strict() query,
│   │                            then the same narrowing as GET
│   │                            /asset-health/summary) from its own controller;
│   │                            asset-health.controller.ts keeps its two routes.
│   │                            .reads.ts composes currentAnomalyScoresCte and
│   │                            never names ml.anomaly_scores; .pure.ts ranks
│   │                            and builds the five-input status;
│   │                            AssetHealthService.scoresInScope is the one new
│   │                            public method on the E1.3 service. No LLM, no
│   │                            table.
│   │                            src/degradation/ (E1.5a, ADR 0138) serves GET
│   │                            /api/v1/degradation (rate class heavy;
│   │                            organizationId and locationId query; at most
│   │                            200 assets, the lowest current health score
│   │                            first, "Showing 200 of N") and GET
│   │                            /api/v1/assets/:assetId/degradation
│   │                            (assertAssetIdParam, then canReadAsset). The
│   │                            pure files are trend-math, degradation-window,
│   │                            -trend, -health, -drift, -rank and -lines;
│   │                            degradation.reads, .service, .controller and
│   │                            .module do the I/O. No LLM, no table, no cache.
│   │                            src/database/user-context.ts is withUser
│   │                            (§4.4), which the history and usage services
│   │                            and the purge use.
│   │                            src/alarm-kb/ (ADR 0059, E2.2) is a read over
│   │                            template content for an OPERATIONS audience, so
│   │                            it answers to neither src/alarms/ nor
│   │                            src/admin/asset-templates/. It is its own module
│   │                            for the reason ADR 0034 gave AlarmDetailsService
│   │                            its own file: the admin service authorizes as
│   │                            master data, and this one must not
│   │                            src/alarms/alarm-root-cause.* (ADR 0136, E2.3)
│   │                            serves GET /alarms/:id/root-cause-suggestions
│   │                            from its own controller: the gate is
│   │                            AlarmDetailsService.get (the same 404 as
│   │                            /details), then one withTenant on bms_tenant
│   │                            with a hand-written organization_id on every
│   │                            bms alias. .reads.ts holds every statement
│   │                            (window + row cap each; related alarms scoped
│   │                            to readableAssetIds before the cap; R4 keeps
│   │                            OFFSET 0), .pure.ts the ranking, whose input
│   │                            type has no anomaly member (zero weight).
│   │                            Nothing is exported to the copilot;
│   │                            tests/e2.3-root-cause-containment.test.ts
│   │                            holds the order, predicates and boundary.
│   │                            src/testing/ is test-only helpers (ADR 0025) —
│   │                            the one src/ directory excluded from
│   │                            tsconfig.build.json, so it is NOT runtime code.
│   │                            A runtime import of it fails
│   │                            tests/repo-invariants.test.ts (the tsconfig
│   │                            exclusion alone does not stop one: tsc
│   │                            re-admits an excluded-but-imported file)
│   │                            src/serialise/ is the ONE CSV escaping rule
│   │                            both exports share (ADR 0026) — a hand-rolled
│   │                            escaper anywhere else under src/, or a CSV
│   │                            producer outside apps/api/src, fails
│   │                            tests/repo-invariants.test.ts
│   │                            src/openapi/ generates the API document from
│   │                            the Zod schemas (ADR 0029) — openapi-registry.ts
│   │                            is the ONE place a route is joined to its
│   │                            schema, and there is deliberately no controller
│   │                            there: Amendment 2 deleted the guarded endpoint
│   │                            rather than leave a second, unreachable way to
│   │                            publish the route inventory
│   │                            src/calc/ is the ADR 0037 calc execution
│   │                            engine (F2.4) — five services (definitions,
│   │                            inputs, write, streaming, scheduled), no
│   │                            controller, wired via CalcModule with no
│   │                            HTTP surface of its own. See §2 *Calc engine*.
│   │                            calc-input-assembly.ts (F2.33, ADR 0097) is
│   │                            the input assembly the scheduler and the KPI
│   │                            read host share; CalcModule exports the scope,
│   │                            inputs and windows resolvers for it.
│   │                            src/assets/asset-kpis.service.ts is that host,
│   │                            behind GET assets/:assetId/kpis; AssetsModule
│   │                            imports CalcModule, never the reverse
│   │                            src/tariffs/ is ADR 0134 (F4.365): the bill
│   │                            core (EnergyBillService, month windows,
│   │                            register probes), the provider-only
│   │                            TariffRatesModule (EnergyRateResolver, which
│   │                            DashboardModule and ReportsCoreModule import
│   │                            in place of CalcModule's parameter read), the
│   │                            tariff routes, and the tariffs:import CLI
│   │                            (import-xlsx.ts over rate-chart.ts)
│   │                            src/queue/ is the ADR 0063 BullMQ registry
│   │                            (F4.24): defineQueue with a Zod payload
│   │                            schema, enqueue guards, tenancy-bound
│   │                            processors, the heartbeat, the health reader.
│   │                            src/storage/ is the ADR 0066 object-storage
│   │                            seam (F3.3): the config reader, the ONE
│   │                            object-key.ts (buildObjectKey for images,
│   │                            buildReportObjectKey for reports since F3.5a
│   │                            — two builders, one prefix, one file), the
│   │                            S3Ops seam over @aws-sdk/client-s3,
│   │                            ensureBucket at boot, the storage health
│   │                            reader. Imported by AppModule only — never
│   │                            by worker.module.ts.
│   │                            src/reports/ carries the energy report in
│   │                            three formats (energy-pdf.ts since F3.5a,
│   │                            ADR 0071) and the report-files service,
│   │                            controller and schemas — the saved-report
│   │                            history. See §2 *Reports*.
│   │                            src/control-room/ is the ADR 0076 Control
│   │                            Room seam (F3.67): SiteControlRoomViewService
│   │                            (the site view setting and its audited write),
│   │                            the pure fail-safe resolver, and GET
│   │                            control-room/sites/:locationId/view — the read
│   │                            F3.66 and F3.68–F3.70 consume. The admin GET/
│   │                            PUT lives on LocationsAdminController. Since
│   │                            F3.68 it also holds GeneratedSiteViewService
│   │                            and its controller, GET control-room/sites/
│   │                            :locationId/generated, whose latest-value
│   │                            window is the literal GENERATED_LATEST_WINDOW_SQL
│   │                            (7 days; tests/f3.68-generated-site-view.test.ts
│   │                            T10 pins the literal and its one use).
│   │                            F3.73 adds site-layout.service.ts (the site-
│   │                            layout copy action) beside them; the
│   │                            site-widgets read is in src/dashboard-builder/
│   │                            (site-widgets.service.ts); the SMOC standard
│   │                            template is packages/shared/src/site-templates/
│   │                            smoc-standard.ts, the seed copies
│   │                            packages/db/src/site-layout-seed.ts.
│   │                            src/worker.ts is the SECOND ENTRYPOINT of this
│   │                            package (dist/worker.js, compose service
│   │                            `worker`, :4100) — a second root that starts
│   │                            no loop the API starts, fenced by
│   │                            tests/f4.24-worker-imports-no-api-loop.test.ts
│   ├── e2e/                   ← Playwright end-to-end suite (ADR 0100, F4.7):
│   │                            specs/*.e2e.ts, playwright.config.ts starts the
│   │                            API, vite preview and the sim itself; never a
│   │                            Vitest project (§4.6)
│   ├── sim/                   ← telemetry simulator (Node script)
│   ├── ml/                    ← Python 3.12 batch scorer (ADR 0135, E1.1): reads
│   │                            _1h for real points, Chronos-2 forecasts into
│   │                            ml.forecasts and, since E1.2a, anomaly scores
│   │                            into ml.anomaly_scores (the run-anomaly child:
│   │                            anomaly_scorer.py, anomaly_baseline.py,
│   │                            anomaly_forest.py = the only scikit-learn
│   │                            importer; tests/integration/measure_cycle.py =
│   │                            the ruling-5 CI gate); connects as bms_fleet;
│   │                            never DDL.
│   │                            pyproject.toml + uv.lock (uv only, never hand-edited),
│   │                            src/bms_ml/ (db/sql.py = every statement,
│   │                            db/gateway.py = the only psycopg importer,
│   │                            config.py = the only os.environ reader),
│   │                            tests/ (pytest; sql_guard.py), Dockerfile (weights
│   │                            baked at a pinned revision), README.md
│   └── ingest/                ← PHE MQTT subscriber (ADR 0007), five RTUs.
│                                TLS by default; plain only for hosts on
│                                MQTT_PLAINTEXT_HOSTS (ADR 0114).
│                                ONE entry point since §6 commit 4 (2026-08-14):
│                                src/host/ + src/adapters/ + src/main.ts →
│                                dist/main.js, run by `pnpm start`. src/index.js
│                                was the frozen legacy path and is deleted;
│                                src/rtu-config.js stays — ADR 0012 seam.
│                                Since E7.2 (ADR 0123) main.ts is the ONE
│                                entry point that reaches Postgres; the
│                                SECOND, src/edge-main.ts → dist/edge-main.js
│                                (`pnpm start:edge`), is the edge runtime and
│                                imports no pg (tests/e7.2-edge-entry-point
│                                .test.ts). main.ts also serves the uplink
│                                receiver (src/host/uplink-*.ts, off unless
│                                INGEST_UPLINK_PORT is set) and runs the
│                                aggregate repair pass (src/host/aggregate-
│                                repair.ts) and, since F3.16 (ADR 0127), the
│                                device-health writer (src/host/device-
│                                health.ts, device-health-write.ts).
│                                deploy/edge/ holds the box's
│                                compose file and an example EDGE_CONFIG_FILE;
│                                deploy/aws/nginx.conf routes /edge/ to the
│                                receiver over the `edge-uplink` network
│                                Since F1.2 (ADR 0141) src/adapters/ also holds
│                                modbus-tcp.ts (read-only poll, node:net); the
│                                compose `modbus-sim` service (profile `modbus`,
│                                apps/sim/src/modbus-sim.js) shares an internal
│                                network with `ingest` only (ADR 0016 Am. 10 (b))
│                                Since F1.3 (ADR 0143) it also holds bacnet.ts,
│                                bacnet-transport.ts, bacnet-cov.ts and
│                                bacnet-read-plan.ts (hybrid mode, COV plus
│                                poll); the compose `bacnet-sim` service
│                                (profile `bacnet`, infra/bacnet-sim/) shares
│                                an internal network with `ingest` only
├── packages/
│   ├── shared/                ← cross-cutting TS types & constants, plus the ONE
│   │                            runtime policy both apps share: the ADR 0016 §5
│   │                            reconnect backoff in src/ingest.ts, used by the
│   │                            ingest supervisor AND the API telemetry listener.
│   │                            NOT in the coverage denominator — vitest.config.ts
│   │                            includes apps/* only, so moving covered code here
│   │                            silently removes it from the numerator.
│   │                            src/contracts/ holds the RESPONSE schemas
│   │                            (ADR 0030) and src/constants.ts the point-key
│   │                            catalogues that index.ts grew too large to hold.
│   │                            src/contracts/dashboard-builder.ts holds the
│   │                            ADR 0047 widget vocabulary and the per-type
│   │                            config union (F3.1a); src/asset-template-content.ts
│   │                            carries the template-side widget shape, which is
│   │                            STRICT where the contract is tolerant (§4.8).
│   │                            src/contracts/ml-findings.ts (E1.9a) is the
│   │                            findings summary and paragraph responses plus
│   │                            the two link builders (forecastFindingHref,
│   │                            anomalyFindingHref); contracts/ml-findings-
│   │                            widget.ts (E1.9f) is the ml_findings widget's
│   │                            config (§4.8).
│   │                            src/contracts/generated-site-view.ts is the
│   │                            ADR 0076 generated read (F3.68, with
│   │                            HEADLINE_POINT_COUNT = 4); F3.68 moved
│   │                            adminPointKeyDtoSchema to contracts/point-keys.ts
│   │                            to keep admin.ts under the §4.5 cap; F2.24
│   │                            (ADR 0056 Amendment 3) moved the template-
│   │                            migration DTOs out to contracts/template-
│   │                            migration.ts for the same reason (admin.ts was
│   │                            744 lines then); F4.150 moved the asset-
│   │                            template DTOs to contracts/asset-templates.ts
│   │                            (admin.ts 765 → 352 lines). contracts/
│   │                            location-types.ts also holds F4.162's
│   │                            adminLocationTypeDtoSchema.
│   │                            src/types/ holds z.infer derivations moved out
│   │                            of index.ts for the §4.5 cap (F2.24): one file
│   │                            per subject, each re-exported by an
│   │                            `export type * from "./types/<name>";` line in
│   │                            index.ts — tests/adr-0030-contract-derivation
│   │                            requires that line and scans each file (§4.8).
│   │                            contracts/asset-kpis.ts and types/asset-kpis.ts
│   │                            are the F2.33 KPI read (ADR 0097).
│   │                            src/location-tree.ts declares
│   │                            LOCATION_TREE_MAX_DEPTH once (F2.10, ADR
│   │                            0098; its own file because constants.ts is at
│   │                            the §4.5 cap) — migration 0103's literal is
│   │                            pinned to it; types/locations.ts derives the
│   │                            tree-write refusal types.
│   │                            src/calc-dsl/ holds the bms-calc-v1 tokenizer,
│   │                            recursive-descent parser, AST types and
│   │                            validateFormula() (ADR 0036), plus since ADR 0037
│   │                            (F2.4) the pure evaluate() function apps/api/src/calc/
│   │                            calls — see §2 Calc DSL and Calc engine rows.
│   │                            ADR 0038 (F2.5) widened its index.ts to export
│   │                            tokenize/Token/TokenKind/CalcTokenizeError so the
│   │                            editor highlights from the same lexer that
│   │                            validates. TokenKind is now a FROZEN contract:
│   │                            adding a kind is a cross-package change.
│   │                            The package is no longer type-only: it depends
│   │                            on zod, and the ./contracts export entry in its
│   │                            manifest is what makes the subpath resolve at
│   │                            all under pnpm. Import it as @bms/shared/contracts
│   │                            from apps/web ONLY — apps/api compiles
│   │                            moduleResolution:"node" (node10), which ignores
│   │                            the exports map, so there the subpath fails tsc
│   │                            while WORKING at runtime; index.ts re-exports
│   │                            everything for that reason, as ./ingest already
│   │                            documents. REQUEST schemas stay in apps/api
│   │                            (ADR 0030 decision 3) — moving them would break
│   │                            ADR 0029's registry and its guard — except the
│   │                            write bodies in contracts/*-writes.ts: F3.78's
│   │                            asset-group-writes.ts, the release-1 copilot
│   │                            bodies F3.85 moved (#802, #813; ADR 0099
│   │                            decision 2), F3.86's seven master-data bodies
│   │                            (#822: location, rtu, asset, point-key,
│   │                            asset-point, site-control-room-view,
│   │                            site-layout), and F4.254's
│   │                            asset-template-instantiate-writes.ts (#838),
│   │                            which tests/adr-0029-openapi-contract.test.ts
│   │                            scans in a second walk; and F4.247's
│   │                            contracts/if-match.ts, the If-Match header
│   │                            schema the two list-write routes and the
│   │                            Confirm interceptor parse (ADR 0099
│   │                            Amendment 5), which is not a *-writes.ts body.
│   │                            src/copilot/ is the ADR 0099 action catalog
│   │                            (catalog/), canonical-json.ts and, since
│   │                            F4.244, outcome-line.ts (isCopilotOutcomeLine,
│   │                            read by the dock's wait and the API), exported as
│   │                            @bms/shared/copilot: an exports entry plus a
│   │                            typesVersions entry, as for ./site-templates,
│   │                            so the subpath also resolves under apps/api's
│   │                            node10 resolution (apps/api/src/copilot/
│   │                            imports it). contracts/copilot.ts and
│   │                            types/copilot.ts are its DTOs.
│   │                            src/stack-safe-json.ts (299 lines) is F4.115's
│   │                            stack-safe JSON walker, moved from apps/api/
│   │                            src/admin/ by F3.85 (#813) so the asset-
│   │                            template content schema in contracts/asset-
│   │                            template-content-writes.ts keeps its depth
│   │                            guard; apps/api/src/admin/stack-safe-json.ts
│   │                            is a 20-line re-export, and tests/f4.115-
│   │                            iterative-draft-walkers.test.ts holds that no
│   │                            second copy lives there. Moving it here also
│   │                            took it out of the coverage denominator (above)
│   └── db/                    ← Drizzle schema, migrations, seeds (incl. phe-catalog.json).
│                                src/schema/ splits the drizzle declarations:
│                                bms-schema.ts, telemetry-schema.ts, and since
│                                F3.1a dashboard-schema.ts (ADR 0047), which is
│                                its own file because bms-schema.ts was NEAR
│                                the §4.5 line limit (975 of 1000) — not because
│                                the tables are a separate concern.
│                                ml-schema.ts (E1.4a, ADR 0135 Amendment 3) is a
│                                READ-ONLY mirror of the hand-written ml schema
│                                (0157; 0158 and 0160 only grant): the SQL is the source
│                                of truth, and
│                                drizzle-kit generate is never run for an ml
│                                migration. It is the first schema file to declare
│                                check(), on purpose; drizzle.config.ts's
│                                schemaFilter names ml.
│                                ml-findings-schema.ts (E1.9c) is
│                                bms.ml_finding_paragraphs, a bms table the
│                                API writes (migration 0162); its CHECKs live
│                                in the SQL only, pinned by name in
│                                tests/e1.9c-ml-finding-paragraphs-schema
│                                .test.ts.
└── docs/
    ├── adr/                   ← Phase 1+ architecture decisions (the live scope record)
    ├── archive/               ← superseded planning docs, kept for provenance
    ├── scripts/               ← docx/report build helpers (not app code)
    ├── security/              ← encryption-at-rest boundary and security notes
    ├── AGENTS.production.md   ← future-state rulebook (reference)
    ├── BACKLOG.md             ← the single managed pending-feature backlog
    ├── build-operating-model.md ← how we build: the per-feature loop and gates
    ├── decisions.md           ← lightweight ADR log for prototype
    ├── env-inventory.md       ← committed environment variable inventory
    ├── observability-runbook.md ← Sprint D local/pilot health checks
    ├── phase-2-ingestion-readiness.md ← Sprint 0 source readiness workbook
    ├── roadmap.md             ← phase plan (prototype + add-ons)
    ├── windows-vm-docker-deploy.md ← Windows VM + Docker Desktop pilot
    └── local-setup.md         ← WSL + Postgres setup steps
```

Do not add top-level folders without updating this section.

---

## 4. Code Rules (lightweight)

### 4.1 TypeScript
- `strict: true`. No `any`. Use `unknown` and narrow.
- Exported functions get a one-line JSDoc.

### 4.2 React
- Functional components only. **One *exported* component per file** — a file's
  public surface is one component, and anything else in it is private to that
  file.

  This sentence used to read "one component per file, with one standing
  exception granted by ADR 0028". **That was measurably false and was corrected
  on 2026-09-05**: 21 files under `apps/web/src` hold more than one component,
  and `control-room-overview-page.tsx` holds 17 (a 2026-09-05 count; `F3.70`
  moved that file to `components/control-room/smoc/overview.tsx` and removed
  its page wrapper). A rule the codebase breaks
  twenty-one times is not a rule, and leaving it written that way teaches every
  reader to discount the section.

  What the code actually does, and what to keep doing: a page or feature
  component owns its file, and the small presentational pieces only it uses live
  beside it rather than in `components/`. Extract one when a **second** file
  needs it, or when it grows its own state or tests. Two cases where keeping
  them together is the point rather than a concession:
  `apps/web/src/components/static-value.tsx` holds `StaticValue` and
  `StaticTspan` — the HTML and SVG renderings of one concept, which always
  change together, so splitting them would put two halves of one decision in
  different files (ADR 0028); and a status pill defined next to the single table
  that renders it, which is why `asset-points-page.tsx` holds `CalcRuntimePill`
  (`F2.9`).
- Data fetching via TanStack Query hooks in `apps/web/src/api/`.
  **One exception: the alarm bar's feed** (ADR 0130 decision 16, `F4.357` plan
  Q3). `installAlarmBarFeed` (`lib/alarm-bar-feed.ts`, installed once in
  `main.tsx`) holds the scoped unacknowledged list and summary in
  `stores/alarm-bar-store.ts` and calls the `api/alarms.ts` functions directly
  (they keep `checkResponse`), because the list, "seen", the mute and the
  tone's cadence must outlive `AppShell`, which every page remounts. Its
  browser effects (socket, timers, audio) go through `lib/alarm-bar-ports.ts`;
  without an installed feed `AlarmBar` renders nothing and starts nothing, so
  the specs that render the shell stay inert. Do not copy this pattern for a
  page's own data — a page still reads through a TanStack Query hook (the bar's
  "All alarms" panel does).
- UI state via Zustand stores. No Redux.
- Styling via Tailwind utilities. Inline `style` only for dynamic values.
- **A password input is uncontrolled** (`F3.78`, `users-page.tsx`): no `value`
  prop, read through a ref on submit. React 18 mirrors a controlled input's
  value into the `value` attribute, so the secret would sit in the markup. Do
  not "tidy" it into state, and do not log or store what the ref returns.
- **`HierarchyFilterBar` syncs the route by default** (`syncRoutes = true`: a
  selection at every level navigates — organization to
  `/admin/organizations/:id/locations`, location to `…/rtus`, RTU to
  `…/assets`, asset to `/admin/assets/:id/points`). A page that only
  filters its own list passes `syncRoutes={false}`, as `asset-groups-page`,
  `asset-points-page`, the `asset-templates/instantiate-wizard` component and `manual-readings-page`
  do; without it a filter change navigates away from the page.
- **Operator list pages filter with `ScopeFilterBar`, not `HierarchyFilterBar`**
  (**ADR 0132**, `F4.361`). `HierarchyFilterBar` reads the admin organization
  and location lists, which need a master-data user and list **writable**
  organizations, so it is for admin pages only. `ScopeFilterBar`
  (`components/scope-filter-bar.tsx`) is fed by `GET /filter-options` through
  `useScopeFilter` (`hooks/use-scope-filter.ts`), which keeps the filter in the
  URL: a user's change pushes a history entry, an id the options do not list is
  dropped with a replace, and one organization is shown locked and never sent.
  A list read waits for the options only when the URL names a scope; check
  `isPending`, not `isLoading`, or a waiting list reads as empty.
  **`ScopeFilterBar` takes an optional `pickers` prop** (`E1.9b`, ADR 0135
  Amendment 8 decision 8). The default is all four keys, so `/alarms` and
  `/rules` are unchanged. `/forecasts` and `/anomalies` pass
  `ML_PAGE_FILTER_KEYS` (Organization and Location), and their reads send only
  those keys (`scopeParams(filter, ML_PAGE_FILTER_KEYS)` in `api/ml.ts`). A page
  sends only the keys it shows: the two list routes' `.strict()` queries take
  only `organizationId` and `locationId` and answer 400 to any other key.
  **`fetchRules()` takes no argument** — the control-room tabs and the
  maintenance-window wizard pass it as a bare `queryFn`, and TanStack would pass
  its context object; a filtered read is
  `fetchRuleList(filter)`.
- **A site's energy UI follows the site summary's `energyShown`** (**ADR 0133**
  Amendment 1, `F4.364`). The site page reads it once and passes it down:
  `SiteSectionStrip` labels the third entry **Trends** (same `/trends` path) and
  `SiteTrendsView` drops the Energy sub-tab when it is `false`; an explicit
  `?view=energy` there shows `site-energy-off-note`. `GeneratedSiteView` and
  `SiteAssetsView` take it as a required prop and draw "Total load" only when it
  is `true` — never from their own location read, which is pending on first
  paint and made the tile flash on a no-energy site (AWS, 2026-11-15).
- **kW-only widgets and the estate ribbon follow `energyShown` too** (**ADR
  0133** Amendment 2, `F4.375`). `lib/energy-widgets.ts` is the one predicate: a
  widget (or organization strip tile) is kW-only when its bound point keys —
  points' `pointKey`, sources' string `params.pointKey` — are **not empty** and
  every one is exactly `kw`; `it_kw`, `kwh_today`, a mixed binding and an
  unbound widget stay drawn. `DashboardLiveCanvas` takes `energyShown` (default
  `true`) and drops them inside its tab-slice memo, before the telemetry hook
  (their point refs and asset windows go unread; a catalog source still rides
  the dashboard's one catalog read, which the server resolves whole), closing
  the gap only inside a uniform tile row (`visibleTiles`, never onto
  another tile); `SiteDashboardView` requires it, and the site page passes the
  summary's value on the body and the wall. The Dashboards viewer and the
  builder pass nothing, so an author can still find the widget. The organization
  page reads `anyEnergyShown(sites)` for its strip and its load card. The estate
  Total load tile shows the server's `totalKw` (4 s poll), not a socket sum; it
  and the Campus load card are not drawn when the KPI read says
  `energyShown: false`, and read `—` when shown with no value.
- **The AI-written findings paragraph fails closed, and silently**
  (`E1.9d`, ADR 0135 Amendment 8 decisions 5 and 14). `MlFindingsCard` draws
  the *AI summary · advisory* box only for a paragraph card whose `state` is
  `ok`, that has segments and that parses under
  `mlFindingsParagraphCardSchema`. `none`, `pending`, a failed read and a
  missing entry draw **nothing** — no banner, no spinner, no error text — and
  the facts never wait for the paragraph read. An asset in the paragraph is
  put back from **that paragraph card's own `assets`** (built on the server from
  the facts the paragraph was written from), never from the summary card and
  never from model text, and it is a link only when `safeAssetHref` accepts its
  `href` (exactly `/asset-history/<uuid>` with an optional query); otherwise it
  is plain text. `paragraph={false}` (the widget's `paragraph: false`) makes no
  paragraph request at all.
- **The AI summary box is split on screen, and the facts fold only under it**
  (`E1.9g`, ADR 0135 Amendment 10). The stored paragraph stays one paragraph;
  `splitSentences` (`lib/ml-findings.ts`) cuts after `.`, `!` or `?` only when
  a space and then an ASCII capital, a `[` or an asset part follow, never
  scans an asset part, and drops only the spaces at a cut. `summaryOf` gives a
  headline and at most 4 points (`ML_SUMMARY_MAX_POINTS`; 2 on the compact
  card); when no shown sentence holds the word "weak" and a hidden one does,
  that sentence takes the last point slot (OQ-1). An asset draws its **`code`**
  as a chip with the full `label` as its `title`; the web never parses
  `label`. With the box, the facts sit under an `<h3>` *Computed facts*, the
  first two lines, then "Show N more" (local state, not kept across a
  remount; focus moves to the first line it showed). With **no** box, every
  line shows with no heading and no button. The box uses the info tokens only;
  the chip uses `surface-pressed-sm` (the `F3.71` surface ratchet refuses a
  spelled-out `border-line` + `bg-surface`).

### 4.3 NestJS
- Module-per-domain: `auth`, `assets`, `alarms`, `telemetry`, `audit`.
- Controllers thin → services do work → repositories touch the DB.
- **A read on a tenant table defaults to `withTenant`; a `fleetDb` read needs a
  named reason recorded at the call site** (ADR 0043 Amendment 3). Inject both
  `TENANT_DRIZZLE` and `FLEET_DRIZZLE` deliberately rather than reaching for
  `fleetDb` by habit, the way the first master-data reads were wired — the
  reason must say what makes a single tenant GUC insufficient for that
  specific read (a genuinely fleet-wide `admin` view, a master-data surface
  resolving across organizations), and "it is how an earlier item did it" is
  not one. A multi-organization actor still falls back to `fleetDb` at run
  time on a `withTenant`-classified path; that fallback lives in
  `AccessControlService`, not in the service you are writing.
- Validate every DTO with Zod. Never trust input.
- **"Input" is not only HTTP, and that reading is what `F4.36` cost us.** The
  rule above was applied to every controller body and to none of the inputs that
  do not look like a DTO. The `bms_telemetry` `NOTIFY` payload was `JSON.parse`d
  and cast straight to `TelemetryReading[]`, and it reaches browsers over
  Socket.IO — so an unvalidated non-HTTP input had a shorter path to a client
  than any endpoint. It also stopped alarm evaluation: one `null` reading threw
  inside `AlarmThresholdService.collapseLatest`, which runs before any rule, and
  the throw is caught as a *warning*, so a single bad entry silently suppressed
  alarms for every good reading beside it. **The privilege boundary is the part
  worth remembering** — `NOTIFY` requires no table privilege at all, so a role
  with bare `CONNECT` and zero read access can publish to that channel. When
  validating a non-HTTP input, two things follow that a DTO does not need: bound
  the work (validation is dearer than a cast, and a size limit on the *payload*
  may not bound the number of *items*), and log rejections by **field path
  only** — a rejected payload is data of unknown provenance, so echoing it turns
  a validation failure into a log-injection surface.
- **Every CSV response goes through `src/serialise/csv.ts`** (ADR 0026). Never
  hand-roll cell escaping, even for "just two columns" — the repo had two exports
  with two rules and one of them omitted the formula guard, which is how an asset
  code beginning `=` reached a client's spreadsheet as a live formula. Text takes
  `csvTextCell`, **numbers take `csvNumberCell` and are deliberately unguarded**:
  Excel's formula reading of a numeric literal is the number itself, and prefixing
  an apostrophe would import the client's figures as text. Do not decide the split
  with a regex over the produced string — the two functions' parameter types decide
  it, and a raw string in a row is a compile error because `CsvField` is branded.
- **Build the rows where they can be tested without a `Pool`.** `energyCsv` had its
  rows inline in the service and was therefore never executed by a test at all,
  even after `F4.28` gave the rest of that file coverage. Serialisation lives in a
  pure `*.serialise.ts` beside the service — `admin/audit/audit.serialise.ts` and
  `reports/reports.serialise.ts` are the two models.
- **The API description is generated from the Zod schemas, never written
  alongside them** (ADR 0029). `@nestjs/swagger`'s decorators do not work here
  and it is worth knowing why before reaching for them: they derive schemas from
  TypeScript metadata on DTO classes, this codebase has none — `class-validator`
  and `class-transformer` are absent and 13 controllers declare
  `@Body() body: unknown` — so the generated document would describe every
  payload as an untyped object while looking complete. A new route is joined to
  its schema in `src/openapi/openapi-registry.ts`, keyed by Nest's
  `operationId`, and its schema must live in a `*.schema.ts`: one declared inside
  a controller is invisible to the registry and its payload silently vanishes
  from the document.
- **Follow every `.refine`/`.superRefine` with a `.describe()`, in that order**
  (ADR 0029 Amendment 1). `zod-to-json-schema` emits **nothing** for a
  refinement — no marker, no warning — so the document is strictly *more
  permissive* than the validator wherever one is unexplained, and a caller who
  trusts it receives a `400` the document says is impossible. Measured: 63
  schemas convert with zero failures while 11 refinement sites vanish. The
  message cannot be recovered from the schema (`.refine` captures it in a
  closure; `_def.message` is `null`), which is why the prose is authored rather
  than extracted. Order matters and fails silently:
  `z.string().describe("x").refine(…)` yields **no** description, because
  `.refine` wraps the described schema in a new `ZodEffects`.
  `tests/adr-0029-openapi-contract.test.ts` fails the build on both.
- **`.strict()` on a request body is a per-schema judgement, and the first
  question is how many producers share the schema object** (ADR 0029
  Amendment 3, `E7.1f`). Without it an unknown key is dropped and the write
  answers `200`, which every caller that is not `apps/web` reads as "accepted"
  — that is a contract defect even where containment is sound, and it is how
  `PATCH {"name":"x","organizationId":"<other-tenant>"}` reported a tenancy
  move that never happened. So decide it per node and **record the decision**:
  `apps/api/src/openapi/strict-body-ledger.spec.ts` walks every object
  reachable from the registry and fails the build on one that carries none, or
  on a permissive one with no reason given. A blanket sweep is explicitly not
  the rule.
  **The judgement is not "is an unknown key a caller error?" — that assumes
  there is one caller.** `E7.1f` made the onboarding draft strict and broke two
  things, because those same schema objects also validate the **stored** draft
  (it carries `_secrets` once a credential is set, so `readyToCommit` could
  never become true again and the ADR 0022 pilot deadlocked) and the **model's**
  `draftPatch` (read as `.data ?? {}`, so one invented key discarded the
  operator's whole turn while the assistant still reported success). Count the
  producers first; strictness is only right where every one of them is a caller.

  **The same count governs every other constraint on the schema, not only
  strictness: a bound on a schema binds only the producers that parse it**
  (`F4.104`, 2026-09-08). The onboarding draft schema bounded 23 of its 24
  string fields, and a review of the schema alone would have called the surface
  covered. Two of its four producers never parse it — the workbook upload runs
  `parseUpload` → `toDraftPatch` → `mergeDraft` → the update with nothing in
  between, and the rule-based chat branch builds its patch in code — so every
  one of those 23 bounds was inert on the two paths that mattered. Eleven cells
  reached `bms.onboarding_sessions.draft` at 32,767 characters each, and a
  166 KB workbook that satisfied every guard then in the tree produced a 72 MB
  stored draft. **Read a `.max()` as a claim about the parse, never about the
  column**, and bound each unparsed producer where it writes. Where a value is
  *derived* rather than supplied, bound the finished string and not its parts,
  and check what the cut can collide with: a truncation onto a unique column
  turns a per-field validation error into an uncaught constraint violation.
  Neither failure was visible to `pnpm test` — `_secrets` needs
  `CREDENTIAL_ENCRYPTION_KEY`, which CI does not set.
  Two traps: `.strict()` must precede `.refine()`, because a `ZodEffects` has
  no `.strict()`; and `.catchall()` leaves `_def.unknownKeys` reading
  `"strict"` while the object **accepts** unknown keys, so never conclude
  strictness from that field alone. What does **not** change is the emitted
  document — Errata 1 measured 73 `additionalProperties: false` and 0 `true`
  either way, so nothing about `.strict()` is visible there and no fixture is
  ever regenerated for it.
- **Where the OpenAPI docs are served they are unauthenticated, so they are
  absent by default** (ADR 0029 Amendment 2). There is no guarded state and
  attempting one is wasted work: Swagger UI does not send an `Authorization`
  header when it fetches the spec, so a guarded document renders as "No
  operations defined in spec!" and nothing in the page can recover it.
  `API_DOCS_ENABLED` gates the whole route — unset means on everywhere except
  `NODE_ENV=production`, and the API image sets `NODE_ENV=production`, so the
  compose stack serves nothing until a developer opts in through their own
  `.env`. Turning it on publishes the complete route inventory, including the
  §4.7 operations matrix and the ADR 0012 credential endpoints, to anyone who
  can reach the port. **Do not describe an enabled instance as protected.**
- **An LLM call with no tools sends none, and the ML findings paragraph has
  fixed rules** (`E1.9c`, ADR 0135 Amendment 8 decisions 4–7; plan R-d, R-p,
  owner rulings Q2–Q4).
  - `LlmProvider.complete` with `tools: []` sends **no `tools` and no
    `tool_choice`** in both adapters; a call with tools is as before. An
    optional `maxOutputTokens` caps one call's reply (Anthropic `max_tokens`,
    OpenAI `max_completion_tokens`, OpenRouter `max_tokens`); absent, each
    adapter sends what it sent before. Only the findings paragraph passes it
    (4,000).
  - **`LlmResolver` is the only reader of `ML_FINDINGS_LLM_PROVIDER`
    (`openai | openrouter | anthropic`) and `ML_FINDINGS_LLM_MODEL`**, both
    optional and in `.env.example` and the `api` service of both compose
    files; the key is that provider's existing variable, so there is no new
    secret. `resolveForFindings` decides in this order: an organization's own
    `organization_llm_settings` row wins (its key and model, or no paragraph,
    and never the platform key); else the findings variables, where a set but
    incomplete pair (no model, or no key for that provider) means **no
    paragraph** and one boot warning naming the variable — **never the
    copilot's model**; else the platform default (`LLM_PROVIDER`). The
    paragraph service calls `resolveForFindings`, never
    `resolveForOrganization`; the copilot and the onboarding agent are
    unchanged. The organization's copilot switch must also be on.
  - **The prompt is version 2 since `E1.9g`** (Amendment 10 decision 3): one
    line after the one-paragraph rule asks for a count sentence, then two to
    four short points; the other ten lines are unchanged. The version is in
    the cache key's text, so a version change re-asks every card once.
    `findings-prompt.spec.ts` pins the ten version-1 lines and the SHA-256 of
    `FINDINGS_SYSTEM_PROMPT`: **change the prompt, the version and that hash
    together, in one commit.** The guard is unchanged; the stored text is
    still one paragraph.
  - The paragraph route never waits for the provider: a miss starts at most
    one call per key (at most 4 in flight per process) and answers `pending`;
    the call has a 15 s limit; at most 200 attempts per organization per UTC
    day (the sum of `attempts`); a `failed` row is tried again after 30
    minutes, a `rejected` row never. Only pseudonymised text leaves the host
    (`[A1]`, `[R1]`, `[T1]`); a point key that fails its pattern or a unit not
    in `findings-units.ts` makes the card not sendable, so no call is made.
  - **Fixed reasons.** `rejected`: the guard's `FINDINGS_REJECT_REASONS`
    (`empty`, `line_break`, `control_character`, `unknown_character`,
    `too_long`, `url`, `markdown`, `unknown_placeholder`, `spelled_number`,
    `number_not_in_facts`, `missing_weak`, `a2_not_first`, `tone`) and
    `tool_calls`. `failed`: `timeout`, `provider_auth` (401, 403),
    `provider_quota` (402, 429) and `provider_error` (anything else), taken
    from the HTTP status only, never the error message. **The outcome log line
    holds the organization id, the kind and the reason only** — never the
    facts, the prompt, the reply or a provider's error text (§9.6;
    `tests/e1.9-ml-findings-containment.test.ts` scans the service's logger
    calls).
- **A fact that may fail quietly reads in its own transaction, and the
  bad-actors route narrows as the health summary does** (`E1.8a`, ADR 0050
  Amendment 5 decision 9; plan R-d, R-g). `HealthInputsService` reads the
  anomaly hours and the maintenance fact in **two** `withReadScope` calls,
  each in its own `try`: one failed statement aborts its whole transaction,
  so one transaction would take the other fact down with it. A failure gives
  `null` for that fact and one `warn` line with a fixed message and the
  error's class name only (§9.6). `GET /asset-health/bad-actors` narrows with
  `readableAssetIds` / `readableAssetIdsInOrganization` and the summary's own
  location filter, **not** `AssetFilterScopeService.narrow`, so its
  `scoredAssetCount` is the donut's; an organization or location outside the
  caller's scope answers the empty card, never 403.
- **The degradation module reads in two places** (`E1.5a`, ADR 0138 decision
  2). The candidates, the threshold rules and the maintenance schedules are
  read through `withReadScope` and narrowed by `readableAssetIds`, so a
  location- or asset-group-scoped user sees only their assets. The counters
  (`telemetry.point_in_range_1h`) and the hourly aggregates are read on the
  fleet pool with **the candidate ids only**, every value bound. A route never
  sends the pool an id the caller did not pass the read for.

### 4.4 SQL (Postgres / TimescaleDB)
- Schema-qualified (`bms.assets`, `telemetry.point_values`).
- Snake_case columns. `TIMESTAMPTZ` everywhere.
- Parameterised queries only.
- **A tenant-scoped read runs inside a transaction, never on a bare
  connection** (ADR 0043 decision 10). `SET LOCAL app.current_organization` is
  discarded at `COMMIT`/`ROLLBACK`, and `DatabaseModule`'s pool reuses
  connections across requests, so a read outside `withTenant`'s transaction
  either sees no tenant at all (the policy refuses everything) or, on a plain
  `SET`, leaks the previous caller's tenant to the next one on the same
  connection. If a read path cannot be wrapped in a transaction, it is not
  permitted to touch a tenant table.
- **A per-user copilot table is read and written inside `withUser`**
  (`apps/api/src/database/user-context.ts`, `F3.85`; ADR 0099 decision 8
  amends ADR 0043 decision 10). It is `withTenant`'s sibling: one transaction
  that sets a second setting, `app.current_user`, transaction-local for the
  same reason, and always through `set_config` with a bind parameter, never
  `SET` (`current_user` is a reserved word, so `SET LOCAL app.current_user`
  does not parse). `opts.organizationId` also sets `app.current_organization`
  in the same transaction, for the organization usage counter. Migrations
  `0105` and `0106` bind `bms.copilot_conversations`, `copilot_messages`,
  `copilot_pending_changes` and `copilot_usage` to it with a strict
  `user_isolation` policy under `FORCE`; with the setting unset they match
  nothing.
- Migrations are forward-only. Never edit a merged migration. Stamp a journal
  entry's `when` with `Date.now()` and never hand-pin it ahead of the clock: a
  future stamp makes the next generated migration sort below it and skip,
  silently, on every database that already ran the future entry. `db:migrate`
  re-syncs an existing database's applied stamps to the journal by file hash
  before it migrates, and warns about rows it cannot match (F4.94).
- **No new `bms.*` table ships without `organization_id` and a
  `tenant_isolation` policy under `FORCE`** (ADR 0043 decision 5), unless it is
  platform vocabulary with no tenant data (`asset_domains`, `rule_categories`,
  `alarm_severities`, `alarm_skills`, and — since ADR 0049 — `asset_roles` and
  `dashboard_sections`, and — since **ADR 0051** decision 2, `F3.39` —
  `point_keys`, and — since **ADR 0073**, `E4.3` — `water_balance_roles`,
  which only its migration writes — no admin route, and — since **ADR 0077**
  decision 1, `F4.157` — `location_types`, revoked to `SELECT` only for
  `bms_tenant` (migration `0085`, the `0059` pattern) and read through
  `GET /api/v1/admin/location-types`, and — since ADR 0077 **Amendment 1**,
  `F4.162` — written only by the global `admin` through
  `/api/v1/admin/vocabularies/location-types` on the fleet pool, with an
  org-less audit row, and — since **ADR 0122** decision 9, `E3.1` —
  `work_order_cause_codes`, revoked to `SELECT` only for `bms_tenant`
  (migration `0148`), which only its migration writes — no admin route; and
  the one write on `asset_domains`, its `work_order_prefix`, is the global
  `admin`'s through `/api/v1/admin/vocabularies/asset-domains/:code` on the
  fleet pool, with an org-less audit row) or the
  stated `telemetry.*` exception (decision 9), or — since **ADR 0099**
  decision 8, `F3.85` — one of the four per-user copilot tables above, which
  carry `user_isolation` and no `tenant_isolation` policy
  (`bms.copilot_org_usage` follows the rule), or — since **ADR 0127**
  decision 7, `F3.16` — `bms.ingest_hosts` and
  `bms.ingest_endpoint_drop_hours`, ingest-host state with no tenant data and
  no `organization_id`, written only by the ingest host on `bms_fleet` and
  revoked from `bms_tenant` entirely (migration `0149`). That migration's two
  tenant tables, `bms.rtu_health` and `bms.rtu_drop_hours`, follow the rule:
  a composite key to `bms.rtus (id, organization_id)` (`ON DELETE CASCADE`),
  `SELECT` only for `bms_tenant` (the `0142` pattern), and an
  `organization_id` the writer derives in SQL from `bms.rtus`, never supplies.
  Since **ADR 0134** (`F4.365`) the global tariff catalog
  `bms.tariff_categories` / `bms.tariff_slabs` is platform vocabulary too:
  `SELECT` only for `bms_tenant` (migration `0154`, the `0085` proof), written
  by `db:seed` as `bms_owner` and by `tariffs:import --apply` as `bms_fleet`,
  never by a route, and deliberately unaudited (the committed JSON's git
  history is the record). An organization's own versions live in the tenant
  tables `bms.org_tariff_categories` / `bms.org_tariff_slabs` (a composite FK
  `(category_id, organization_id)` ties a slab to its own organization's
  version), and `bms.location_tariffs`' policy checks **both** the location and
  the billing-meter asset leg (migration `0155`), because RI checks run with
  row security off.
  **The ruling is not only about a NEW table.** `bms.point_keys` was tenant
  data for the whole of its life until migration `0057` dropped its
  `organization_id`, its unique index, its policy and its FORCE flag together —
  so an existing table can be re-ruled into platform vocabulary, and the same
  §10 gate applies.
- **A new tenant table writes no `GRANT`; `0041`'s default privileges carry
  it** (migration `0094` is the model; ruled for `F3.21` in ADR 0090 A3's
  correction). Those defaults reach `bms_fleet` as well, and `bms_fleet`
  bypasses RLS, so it can read, insert, update and delete every
  organization's row of `bms.organization_llm_settings` (`arwd`, measured by
  the `F3.21` migration review). Encryption, not the grant, keeps that
  table's key column private: `bms_fleet` cannot decrypt it without the
  credential key. The copilot tables depart from this on purpose (ADR 0099
  decision 8): migrations `0105` and `0106` `REVOKE ALL` from `bms_fleet` on
  the five copilot history and usage tables: its `BYPASSRLS` would defeat the
  per-user policy, and it has no use for the organization counter.
- **Never `tx.insert(users)`** (`F3.78`, migration `0098`). drizzle-orm 0.38
  names every column in an `INSERT` and sends `default` for an omitted one, so
  the statement names `password_hash`, which no pool role may insert. Under
  `apps/api/src`, where every writer is a pool role, the one writer is
  `insertUserRow` in `apps/api/src/admin/users/users.service.ts`: raw `sql`, the
  seven granted columns, an explicit `RETURNING` list.
  `tests/f3.78-no-drizzle-insert-on-users.test.ts` scans that tree and holds it.
  The seeds in `packages/db/src/demo-users-seed.ts` run as the owner, write
  `password_hash`, and are outside the scan.
- **Under `FORCE`, an `UPDATE` whose GUC no longer matches the row updates zero
  rows and raises nothing.** Every `bms.users` `UPDATE` on the user-administration
  path (`updateUserRow` in `users.service.ts`) therefore ends in `RETURNING id`
  and throws on an empty result (no audit row, no `NOTIFY`). Two writers do not:
  `auth.service.ts` (`last_login_at`) and the seeds, and `linkIdentity` treats
  zero rows as a fallback, not an error.
  A write on a row whose old or new role is `admin` runs on `bms_fleet`,
  because `0048`'s `NULL`-organization branch is `TO bms_fleet` only.
- **A committed `bms.users.oidc_subject` never changes through a pool role.**
  The `0098` trigger refuses it unless `current_user` — not `session_user`, so
  a superuser session that runs `SET ROLE bms_auth` is still bound — is a
  superuser. A re-link is a runbook operation run as the superuser.
- **Walk `bms.locations` only through `apps/api/src/auth/location-tree.ts`**
  (`F2.10`, ADR 0098 *Security* 2–3). Each recursive CTE there joins its steps
  with `UNION`, never `UNION ALL`; carries the organization predicate on the
  anchor **and** on the recursive term; and stops at `LOCATION_TREE_MAX_DEPTH`.
  The predicate on every step matters because the scope walks run on
  `fleetDb`, which bypasses RLS: without it the composite FK is the only
  guard. Each function runs on the executor its caller passes.
  `tests/f2.10-recursive-cte-invariants.test.ts` pins five such statements, all
  in that file, and checks each shape; a sixth anywhere under `apps/api/src`
  fails it. Embed `ancestorChainsCte` rather than write a new walk.
- **A tree write on `bms.locations` runs under `READ COMMITTED`, one row per
  statement** (migration `0103`, ADR 0098 Drafter choice 3 and Amendment 1).
  The `locations_tree_guard` trigger fires on `INSERT` or an `UPDATE OF
  parent_id, active, organization_id`; it is `SECURITY INVOKER` with a pinned
  `search_path` (the migration asserts both, as `0084` does), takes the
  `locations_tree:<organization_id>` advisory lock — the service takes the same
  lock first, so the two locks are always taken in one order — and raises under
  any other isolation level, except on a root `INSERT`, which exits before
  the check (A2). It refuses with SQLSTATE `23514`, `CONSTRAINT =
  'locations_tree_guard'` and the reason code as the message, which
  `treeGuardRefusal` maps to the pre-check's 4xx. A parent the caller cannot
  read is not a raise — the trigger returns `NEW` and the composite FK refuses
  with `23503` — so neither path becomes an existence oracle (A1, A3). A
  `BEFORE ROW` trigger sees earlier rows of one statement in no fixed order, so
  a multi-row write may be refused although its end state is valid.
- **A platform-vocabulary table has no policy, so its GRANTS are its only
  containment — and they must be narrowed the moment it grows a tenant-pool
  writer.** `0041:112` grants `SELECT, INSERT, UPDATE, DELETE` on every `bms`
  table to `bms_tenant` by default privilege. That is harmless while nothing
  writes the table on that connection, and it is the entire control once
  something does. `bms.point_keys` is the first: `OnboardingCommitService`
  inserts inside `withTenant`, which **ADR 0051 Amendment 1** authorises, and
  migration `0059` (**Amendment 4**) revokes `UPDATE` and `DELETE` so the
  database draws the line the ADR draws. **A new column re-opens the kept
  `INSERT`:** `F3.68`'s fleet-wide display rank `headline_rank` was writable by
  that tenant insert, so migration `0084` (**ADR 0076 Amendment 2**) adds a
  `BEFORE INSERT` trigger, `bms.point_keys_refuse_tenant_headline_rank()`,
  raising `42501` when `current_user` is `bms_tenant` and the rank is not
  null. **A trigger, not a column grant** (owner ruling): Drizzle names every
  column, unset ones as `DEFAULT`, and Postgres checks the privilege of every
  named column, so a grant that left the column out would refuse the whole
  onboarding insert — and would need re-granting for every later column. Its
  known limit: it names one role, so a future login role that inherits
  `bms_tenant` passes it and needs a follow-up migration. The other six still hold all four
  verbs, deliberately, because none of them has such a writer. Adding one is
  what makes a matching revoke owed.
  **`bms.asset_roles` grew a writer in `F3.40` and still owes no revoke** —
  which is the rule working, not an exception to it. `AssetRolesAdminService`
  writes on `FLEET_DRIZZLE`, so `bms_tenant` never reaches the table and its
  `0041:112` grant stays as latent as it was before that service existed. **The
  trigger is the POOL, not the existence of a write path**, and the service
  header says so where the next author will read it.
  **Nothing machine-checks this.** `0059` was written by hand because a review
  asked for it, and a future row that adds a tenant-pool writer and forgets the
  revoke fails no gate. An invariant over the seven tables is owed and unfiled.
  **"Platform vocabulary" is a ruling each time, not a shape you may recognise**:
  ADR 0049's own Consequences said both of its tables were tenant-scoped, and
  Amendment 1 exists because that was false for `asset_roles` and a review
  predicted an implementer would follow the sentence as written. A junction
  table inherits through its parent and takes a policy that follows the
  parent's column — no policy joins another table to discover the tenant.
- **Since ADR 0045 a migration declares which role it runs as, and the default
  is `bms_owner`.** The migrator always *connects* as `bms_app` — a fresh
  database replays the whole chain and `0039:33` needs `SUPERUSER` — so the
  choice is made per file, not per connection.
  - **Default: take the role.** A file that creates or alters objects
    `bms_owner` owns opens with `SET ROLE bms_owner` and closes with
    `RESET ROLE`. `0041` is the model.
  - **Exception: say so in the header.** Some statements cannot be run by
    `bms_owner` at all — a cross-role `ALTER … OWNER TO`, a role-membership
    `GRANT` (needs `ADMIN OPTION` or `SUPERUSER`), a `GRANT` on objects another
    role owns. Those files run as `bms_app` with **no** `SET ROLE`, and each one
    states the reason in its header. `0042`–`0045` are the shipped examples;
    do not "fix" them by adding a `SET ROLE`, which fails with
    `permission denied`.
  - **Never widen the provisioning surface.** If a file needs `CREATE ROLE`,
    `ALTER ROLE … BYPASSRLS` or `CREATE EXTENSION`, it does not belong in a
    migration — it belongs in `packages/db/src/roles.ts`, which runs before
    `db:migrate` as the provisioning identity.
  **Only the `RESET ROLE` half is gated**
  (`tests/adr-0045-owner-and-superuser-url.test.ts` asserts the conditional: a
  file ≥ `0041` that issues `SET ROLE` must also issue `RESET ROLE`). Nothing
  machine-checks which branch you picked, so the header sentence is the record.
  **`RESET ROLE` is the half that bites**: a forgotten one leaks past `COMMIT`
  into the session, so drizzle's own journal `INSERT` and every later file in
  the same run execute as `bms_owner`, which holds no grant on the `drizzle`
  schema. Measured, not predicted.
- **`CREATE INDEX CONCURRENTLY` cannot be used in a migration here, and the
  reason is structural rather than stylistic.** `packages/db/src/migrate.ts`
  calls drizzle's `migrate`, which wraps the whole run in one transaction
  (`pg-core/dialect.js`: `await session.transaction(...)`) — verified in the
  pinned `drizzle-orm@0.38.4` rather than assumed — and Postgres refuses
  `CONCURRENTLY` inside a transaction block. So an index migration takes a plain
  `CREATE INDEX ... IF NOT EXISTS` and holds a write lock for its duration.
  `0049` (`E7.1i`) is the model and
  `tests/e7.1i-audit-log-index.test.ts` asserts the absence. On a large table
  that lock is a real deployment consideration; the answer is to schedule the
  migration, not to reach for `CONCURRENTLY` and discover it at deploy time.
- **Objects created by a new owner need their own default privileges.**
  `ALTER DEFAULT PRIVILEGES` applies only to objects created by the role it
  names, so `0039`'s four `FOR ROLE bms_app` statements stopped covering
  anything once `bms_owner` began creating tables; `0041` mirrors all four
  (TABLES *and* SEQUENCES, both schemas). A new grantee role, or a third schema,
  needs the mirror too — the failure is a new table reaching **no pool role at
  all**, which surfaces one endpoint at a time rather than as a migration error.
- Telemetry table is a Timescale hypertable; `chunk_time_interval = 1 day`.
- **The retention ladder (ADR 0024, migration `0028`)** — raw `point_values`
  compresses at **7 d**, drops at **730 d**; `_1m`/`_5m` compress at 7 d, drop at
  **735 d**; `_1h`/`_1d` are **never dropped and never compressed**. Do not
  "tidy" 735 to 730: an aggregate must outlive its source **strictly**, or the two
  independent policy schedules can leave raw holding a period its aggregate does
  not — which reads as **empty**, not as an error, and which no refresh repairs.
- **A raw `telemetry.point_values` read carries a time bound the planner can use
  before it runs, and is listed in `tests/f4.390-point-values-readers.test.ts`**
  (`F4.390`; corrected by `F4.393`). The table gains a chunk a day and keeps 730
  days, so a read the planner cannot bound plans every chunk and gets slower daily
  — faster than the chunk count (`F4.393`: 14, 65, 173 ms warm at 134, 365, 730
  chunks). **Planned away before execution** (measured, `F4.393` plan §2):
  `time > now() - interval 'N unit'` with **one** interval literal;
  `time <op> $n::timestamptz`, a `timestamptz` parameter compared directly to
  `time` (node-postgres's unnamed statement is planned with the value); and
  `time > $n::timestamptz - interval 'N seconds'`. **Not planned away** — every
  chunk is planned, then dropped only at executor startup or per loop: `now()`
  minus anything but one interval literal (`n * interval '1 minute'`,
  `make_interval(…)`, `($n || ' seconds')::interval`) — the calc input reads
  planned for **629 ms warm and 7,705 ms cold for a 53 ms read** that way, 314 ms
  cold with a literal; a bound that names a lateral column (`p.from_t`), unless an
  outer envelope built from the same values sits beside it (`F4.393` PR 2); and an
  upper bound alone. Build a literal from the module's own closed constant
  (`INPUT_READ_BOUND_INTERVAL_SQL`, `GENERATED_LATEST_WINDOW_SQL`,
  `PUE_LATEST_WINDOW_SQL`) or from a value validated before any SQL text exists
  (`planLatestPoints`' day literals, `rollupEnvelopeSql`), never from request
  input; in a drizzle `sql` template that means `sql.raw(…)`, since a bare `${…}`
  is a bind parameter. The worst case was the Assets tab's unbounded
  `DISTINCT ON`: 1,425,482 rows from all 134 chunks, 100,759 ms, to keep 33. **Two
  gates hold this.** The inventory test counts every raw reader per file and pins
  each bound's text, so a new reader fails until it is added with its bound
  stated. `apps/api/src/telemetry/point-values-plan-shape.integration.spec.ts`
  runs `EXPLAIN` on statements as the code issues them and asserts the chunks in
  the plan and 0 excluded at startup — the property itself, which a text pin
  cannot see (`F4.390` had counted `15 * interval '1 minute'` as a literal). The
  readers still listed without such a bound are open rows (`F4.391`, `F4.392`,
  `F4.394`, `F4.397`) or were measured and left under a bar (`F4.393` R3) — a
  record of what is left, not a precedent for adding another.
- **Read telemetry rollups through `apps/api/src/telemetry/point-aggregates.ts`,
  not with your own `date_trunc`/`time_bucket` SQL** (ADR 0023). The mean is
  `sum(sum_value) / sum(sample_count)` — **never** an average of averages, which
  was wrong in 151 of 169 buckets on real data and which a total-level test does
  not catch. Never add an `avg_value` column to an aggregate.
- **Pick the level with `levelForRange`, never an inline ternary, and never from
  the window's duration alone** (ADR 0025). Retention is about how far *back* a
  range reaches: a duration-keyed selector routes a 24-hour range dated three
  years ago to `_1m`, which drops at 735 days and then reads as **empty**, not as
  an error. The range's `end` is not an input — it is routinely in the *future*,
  because `reports.service.ts` sets it to `endDate T23:59:59.999Z` and because the
  ingest writes ahead of `now()`.
- **Use `bucketHours()` for every kWh figure, including where the factor is 1, and
  for *every* energy term in a query rather than just the total.** Two reports
  queries treated `SUM(kw)` as kWh directly — right only because the buckets were
  hours, and written down nowhere. No test can catch either mistake while the
  level makes the factor `1`, so both are asserted statically in
  `tests/adr-0025-level-selector.test.ts`.
- **When a guarantee cannot be expressed as a behavioural test, write a static one
  — and say which it is.** ADR 0025 has two: a rollup read reverting to
  `date_trunc` over raw is invisible to every parity test, because those compare
  against the raw query being replaced and a revert compares it with itself
  (measured — a fully reverted `loadTrend` left the suite green); and a dropped
  `bucketHours` factor is invisible while the factor is 1. `tests/` is where these
  live, beside the ADR 0017 write-gate check. **ADR 0026 adds a third, and a
  cheaper mechanism worth reaching for first:** a second copy of the CSV escaping
  rule is caught statically, because a new export with its own escaping passes its
  own tests perfectly — but the guarantee that an *unescaped* cell cannot enter a
  row is a **branded type**, so it is a compile error rather than any kind of test.
  When a type can carry the invariant, prefer it; a static test is the fallback,
  not the goal.
  **ADR 0016 §6 commit 4 adds a fourth, and it is the clearest case of why the
  mechanism has to be static:** nothing fails when a *second* ingest entry point
  merely appears — a resurrected `src/index.js` beside `main.ts` reads as an
  addition, not a regression, and every existing test still passes. Same for a
  reintroduced `INGEST_NOTIFY`. Both are pinned in `tests/repo-invariants.test.ts`.
  A test that is *invariant under the change it guards* is the recurring trap here
  — `F4.1` shipped one, `F4.28` shipped two more, and `F4.29` shipped a third, each
  caught in review. Assume your new guard has this defect and **mutate the code to
  prove it fails**; six of the seven instances looked convincing until someone did.
  **And mutate against the shapes you did not write, not only the one you did**:
  `F1.1`'s invariant matched `env.INGEST_NOTIFY`, which looks tight and is weak —
  `env["INGEST_NOTIFY"]`, `const { INGEST_NOTIFY } = env`, a `getEnv("…")` helper
  and compose's list form `- KEY=value` all walked through it, and the compliance
  review found all four. Strip comments and match the name.
  **`F4.34` adds a fifth instance with a different mechanism, and it is the one
  to watch for next**: the guard was not weak, it was **unreachable**. A new
  reconnect stability window keyed off `connectedAt`, using `0` for "never
  connected" — and the injected test clock legitimately read `0`, so the two
  aliased, the reset never fired, and the mutation deleting the window
  *survived*. A sentinel that collides with a legal value silently kills the code
  it guards, and no assertion about behaviour can see it because the behaviour
  never runs. The same round also had a test that asserted on Node's
  `MaxListenersExceededWarning` to prove an abort-listener leak; that warning is
  never emitted for an `AbortSignal`, so the test passed either way. **Assert on a
  count you can read** (`getEventListeners(signal, "abort").length`), never on a
  diagnostic you hope the runtime emits.
  **`F4.37` adds a sixth instance, and its mechanism is neither weakness nor a
  sentinel collision: the guard was correct and simply never ran again.**
  Staleness is computed during render, so it is only re-evaluated when something
  re-renders — and the only thing that reliably did was an incoming reading. The
  guard exists to detect readings *stopping*, so in exactly the case it was
  written for, nothing re-invoked it and every tile froze on its last verdict.
  The clamp underneath it was fully unit-tested and would have shipped doing
  nothing. **Ask what re-invokes a guard, not only whether it is right** — a
  guard whose trigger is the signal it watches for the absence of can never
  fire. This class does not appear in a unit test, because the test calls the
  function itself; here it took a static invariant to hold the wiring, and both
  deletions that disable it (removing the timer, dropping it from the context
  memo) left 53 of 54 test files passing.
  **`F4.38` adds a seventh, and it is the one to watch whenever you write a
  static invariant**: the guard was defeated by an **unrelated legitimate call to
  the same function in the same file**. The invariant asserted that each
  control-room page calls `isStale(` — searching the whole file. Two pages call
  it a second time for an unrelated header value, so deleting the *status guard*
  outright, restoring the very defect the item fixed, left every test green.
  Reproduced before fixing: the same deletion on a page with one call was caught;
  on a page with two it was not. **Scope a static check to the construct it is
  about** — the function body, the dependency array, that specific call — never
  to "does this token appear anywhere in the file". A file-wide search is
  satisfied by a decoy, and the decoy is usually code you wrote yourself for a
  good reason. The same round produced two more invariant defects deserving the
  same suspicion: one regex **failed on clean code**, so its "kill" was spurious;
  another passed on clean code and still let the mutation through, because it
  matched a different call site. **Run every new invariant against the unmutated
  tree first** — a check that fails on clean code proves nothing when it fails on
  mutated code.

  **`F4.39` adds an eighth, and it is about how you *choose* mutations rather
  than how you write the check.** Its invariants were mutation-tested and passed
  — against the shapes their author had just written. Two review rounds then
  killed **nine** more, three of which mattered: restoring the two literal
  battery voltages, *verbatim the defect the item existed to fix*, passed
  everything; gutting both marker components so they rendered `{children}` left
  every call site correctly wrapped, the unit spec green, and **no marker
  visible anywhere in the application**; and hoisting an offset one line up
  (`const voltageY = q1.voltage + 0.7`) moved it outside the construct the scan
  reads. **Mutate against the shapes you did not write** — the original defect
  restored verbatim, the guard rendering nothing, the expression hoisted out of
  the construct. And note the second of those is the `F4.37` class arriving from
  a new direction: every check asserted that *call sites use* the guard and none
  asserted the guard *does* anything, so write the check that the thing you are
  enforcing with is itself alive.

  **`F4.23`/`F4.43` add the other end of this, and it is the one that makes you
  delete work you are proud of.** The bullet above says to prefer a type over a
  static test. Prefer **construction** over both: `F4.43` built its read
  vocabulary as `[...authorableRuleCategorySchema.options, "electrical"]`, so
  "the read vocabulary contains the write vocabulary" was true by the way it was
  written and there was nothing left to check. **The corollary is that the guard
  you would have written must then be deleted, not kept** — a tautology that was
  meaningful when it was written is the hardest dead guard to notice later,
  because its history argues for it. Two instances in two items: `F4.23` proved
  the schema migration with **81** assertions of strict type identity between
  each schema and the type it replaced, then deleted all 81 — after the switch
  they compare `z.infer<typeof S>` with itself; and `F4.43` did not write the
  containment test at all, for the same reason one line later. Neither deletion
  loses a guarantee. What survives is the part that is *not* structural, which
  for `F4.43` is "nobody restates a vocabulary" — a **source scan**, deliberately,
  because comparing the two enums' values passes just as happily when someone
  re-inlines the literal and keeps it in sync today.

  **`F4.45` is what this rule looks like when it comes due, and it is worth
  reading before you argue for keeping something.** `F4.44` had built a lock so
  the rule builder could show a category no operator may author; it was correct,
  load-bearing, and the only thing protecting 48 rules while the vocabulary
  question was open. ADR 0031 then made a non-authorable category *structurally
  impossible*, so the lock could never fire again — and it was **deleted**, along
  with its module. Two things made that happen rather than drift: the lock's own
  spec carried an assertion saying *if these two vocabularies are ever equal,
  this module should be deleted rather than left passing*, and it **fired**; and
  the ADR named the exact symbols to remove in its Consequences. **Write the
  tripwire that tells the next person your guard is dead**, because by then its
  history will argue for it and the code will still be green.

  The same item is also the cautionary half. A guard is only as good as its
  ability to match its own subject: `F4.45`'s first attempt at a
  "nobody re-inlines the enum" scan searched for `assetDomainSchema`, a symbol
  that **has never existed in this repo** and is not even a substring of the
  live `assetDomainCodeSchema` — so a real revert would have walked through it
  reporting success. If you write a source scan, add a case that proves the
  pattern still matches a violation, or you have written a comment.

  The same item produced a corollary worth its own sentence: **fixing the
  instance is not fixing the class.** Two findings from one review round were
  each "the same defect one call site over" from a fix made in the round before
  — a helper applied to a detail card but not the summary table beside it, a
  threshold extracted and adopted on one page while the page that named the
  concept kept both its copies. Both fixes then survived mutation themselves
  until a check was added for the class. When a review hands you an instance,
  grep for its shape before calling it closed.
- **A `DELETE` from `telemetry.point_values` does not remove the aggregate rows,
  and no scheduled policy repairs it.** Follow any such delete with
  `refresh_continuous_aggregate` over the deleted range for all four levels,
  finest first. Migrations `0014` and `0021` are precedents that predate the
  aggregates; the next one of that shape must do this. `F4.1`'s own test suite
  violated this rule and orphaned aggregate rows on every run — fixed in `F4.2`.
  **Copy what those two migrations do about aggregates, not how they write the
  delete** (`F4.40`) — see the next bullet, which they would now fail.
- **A `DELETE` from `telemetry.point_values` must filter `asset_id` or
  `point_key` with a *constant*, and must not reach the table through a
  subquery, CTE or join.** Migration `0028` segments the table by those two
  columns, so a constant filter on either is evaluated against compressed
  batches without opening them. Anything the planner cannot fold to a constant
  makes TimescaleDB decompress **every** batch to evaluate the predicate, and
  past `max_tuples_decompressed_per_dml_transaction` (100000) that is a hard
  error, not a slow query. Measured in `F4.40` on a dev database with 4 of 15
  chunks compressed: **186706 tuples decompressed while matching zero rows** —
  the cost is set by what the statement must *examine*, not by what it deletes,
  which is why no amount of scoping the target helps. Resolve ids in a prior
  statement and filter on them directly. A time bound also avoids it and is the
  weaker fix: it holds only while no compressed chunk falls inside the bound,
  which silently couples the caller to this file's 7-day threshold.
  `tests/adr-0024-retention-bounds.test.ts` holds this for `.ts`. It cannot hold
  it for `.sql`: `0014` and `0021` both use `DELETE ... USING <temp table>`,
  they were correct when written, and they are merged and forward-only — so the
  rule for the next migration lives here and nowhere else.
- **But that rule is conditional, and ADR 0024 is what made it so: refresh only
  where raw still holds the range.** Since retention exists, a refresh over a
  range raw has *dropped* is the opposite of a repair — it recomputes from an
  empty source and **deletes** the rows, and where that range is older than raw's
  730 days those `_1h`/`_1d` rows are the only surviving record of the period.
  Measured: 34,596 aggregate rows to 7,068. Nothing rebuilds them. So: raw still
  covers the range → refresh it; raw no longer does → the aggregate **is** the
  archive, leave it alone.
- **And there is a third case, which ADR 0025 added: nothing was ever
  materialised, so there is nothing to repair and a refresh would be the harmful
  act.** `F4.28`'s suite dates its fixture **ahead of `now()`**, and no refresh
  policy or script in this repo passes an upper bound later than `now()` — every
  policy stops at `now() - end_offset`. So its rows never enter an aggregate, and
  its `DELETE` cannot orphan anything. Refreshing over that range instead would
  push a watermark into the future and degrade the database permanently, which is
  the failure ADR 0023 warned about. **This exemption is only available if you
  prove it**, not if you assume it: that suite asserts the fixture is visible only
  through the live branch, asserts every policy's `end_offset` is strictly
  positive, and asserts after the delete that all four views hold **zero** rows for
  its assets. Without those three, follow the rule above.
- **Never refresh a level over a range its own source cannot supply**, and note
  that only `_1m`'s source is raw — `_5m` reads `_1m`, `_1h` reads `_5m`, `_1d`
  reads `_1h`. `pnpm db:refresh-aggregates` derives a per-level floor for exactly
  this reason. A single floor taken from raw and applied to all four is correct
  only for `_1m` and silently destroys `_1h`/`_1d` whenever raw's retention runs
  ahead of `_1m`'s. Since `F4.71` the CLI also **skips** a level whose window
  `[floor, server now()]` holds no complete bucket (`inscribedWindowIsEmpty`) —
  Timescale refuses such a window with `22023` — and never widens `from` to make
  one fit; that is the archive-deleting direction the floor exists to prevent.

- **The `ml` schema is the only schema a migration created** (`0157`, ADR 0135). It runs `CREATE SCHEMA IF NOT EXISTS ml AUTHORIZATION bms_owner` as the migrator, ahead of the `SET ROLE bms_owner` bracket, because `bms_owner` holds no `CREATE` on the database and `roles.ts` may not grow a schema. **0041's default privileges do not reach `ml`**: a new `ml` table reaches no pool role unless its migration grants it, and the grants are deliberate (`bms_fleet` `SELECT, INSERT`; `bms_tenant` `USAGE` and `SELECT` on `ml.forecasts` and `ml.model_runs` since `0158`, `E1.4a`, and on `ml.anomaly_scores` since `0160`, `E1.2b`; marker 3). **The schema carries a version marker**, `COMMENT ON SCHEMA ml IS 'bms-ml-schema-version=N'`: a later migration that changes `ml.*` re-issues it with the next integer, and `apps/ml` refuses to start below the version it expects (forward-only, additive changes keep an older scorer valid). Whole-hour checks there use `date_trunc('hour', x, 'UTC')`, never the two-argument form (the `0150` lesson). `drizzle.config.ts`'s `schemaFilter` names `ml` since `E1.4a` added the read-only TypeScript mirror (§3); `tests/e1.4a-ml-read-grant.test.ts` holds it.
- **`bms.ml_finding_paragraphs` is a `bms` table with fewer grants than 0041's defaults** (`0162`, `E1.9c`, ADR 0135 Amendment 8 decision 7). It is in `bms`, not `ml`, because the API writes it and `bms_tenant` writes nowhere in `ml`. `bms_tenant` holds `SELECT`, `INSERT` and `DELETE` and **no `UPDATE`** (`INSERT … ON CONFLICT DO NOTHING`; a retry of a `failed` row deletes it and inserts a new one); `bms_fleet` holds `SELECT` only; `bms_auth` holds nothing. `organization_id NOT NULL`, RLS `ENABLE` and `FORCE`, and the strict `tenant_isolation` policy (the GUC alone in `USING` and `WITH CHECK`, no `IS NULL`, no `OR`); the migration's `DO $$` block fails it if a `REVOKE` is dropped. **Every read and write runs in `withTenant` of the card's organization**, a global admin's too, and only `findings-paragraph.store.ts` names the table. The key is `(organization_id, kind, facts_hash)`, and keying by the facts is the security property: a location-scoped reader's facts differ from an organization admin's, so neither is served a paragraph written from the other's assets. Text is stored in placeholder form only; each write deletes that organization's rows older than 14 days in the same transaction. Nothing touches schema `ml`; its marker stays 3.
- **A read outside `apps/api/src/ml/` reaches the anomaly scores only through `currentAnomalyScoresCte`** (`E1.8a`). `apps/api/src/asset-health/health-inputs.reads.ts` imports it from `ml/ml-anomalies.reads.ts` and reads its `current_scores` rows, so the newest succeeded run wins an hour in one place and `tests/e1.4a-ml-read-containment.test.ts` ("only `ml-anomalies.*` names `anomaly_scores`") stays true without an edit. The threshold and the detector names are bound parameters, never literals.

### 4.5 Style hygiene
- File names: `kebab-case` for files, `PascalCase` for React components.
- No abbreviated domain words (`asset`, not `as`; `alarm`, not `alm`).
- Max **1000 lines per file** in the current phase.
- No `console.log` in committed code; use the shared logger (Pino).
- No emoji in code or commits unless explicitly requested.
- **These four are machine-checked twice** — as a Claude tool guard and again at
  commit time (§9.11). Both read **added lines only**, never the whole file, so
  a pre-existing violation in a legacy module never blocks a commit that merely
  touches it. The 1000-line cap is the exception and is read whole-file: a file
  only crosses it because of the edit in hand.
- `apps/web/src/app.tsx` sits at the cap. A new admin route whose element
  lives in its own file goes in `apps/web/src/pages/admin/extra-admin-routes.tsx`
  (`EXTRA_ADMIN_ROUTES`, rendered once inside `app.tsx`'s `<Routes>`), not in
  `app.tsx`. The work-order settings pages sit inside `AdminRoute` in
  `work-order-settings-routes.tsx`
  (`tests/e3.1-work-order-admin-reachable.test.ts`).
  A new **non-admin** route whose element lives in its own file goes in
  `apps/web/src/pages/extra-routes.tsx` (`EXTRA_ROUTES`, `E1.4b`), rendered the
  same way. `/forecasts` is its first route
  (`tests/e1.4b-forecasts-reachable.test.ts`), and no path in it may start
  with `/assets/`, nginx's static prefix (`F4.130`).

- **Python in `apps/ml` follows Python conventions, not §4.1/§4.5's** (ADR 0135 Amendment 2, R17): modules are `snake_case` because Python imports require it, and `ruff` (`apps/ml/pyproject.toml`) is its lint and format gate. The kebab-case and banned-construct rules here are TypeScript rules; the style hooks match `.ts`/`.tsx` only.

### 4.6 Testing (ADR 0014)

> **`apps/ml` is outside this section's Vitest conventions** (ADR 0135 Amendment 2, R17). Its tests are `apps/ml/tests/test_*.py` under `pytest`, assertions inline; the `.spec.ts`/`.test.ts` split is a Vitest wrapper convention and does not translate. Its integration tests (`apps/ml/tests/integration/`) skip locally without the integration URLs and **fail under CI** without them, and refuse any database but `bms_ml_test`. Model tests are marked `model`: skipped without baked weights, required with `ML_REQUIRE_MODEL=1` (the image's `model-test` stage). The repo-side contract tests stay in `tests/` (`e1.1-ml-schema`, `e1.1-ml-compose`, `e1.1-ml-image`, `e1.1-ml-readiness-single-source`).
- **Runner: Vitest.** `pnpm test` runs everything; `pnpm test:coverage` is what
  CI enforces. Never add a second runner without an ADR (§9.4).
- **The one second runner: Playwright, for end-to-end tests only (ADR 0100).**
  Specs live in `apps/e2e/specs/` and are named `*.e2e.ts` — never `*.spec.ts`,
  which is Vitest's. `pnpm test:e2e` runs them; `pnpm test` and
  `test:coverage` never do, and `apps/e2e` never joins the Vitest `projects`
  list (`tests/f4.7-e2e-invariants.test.ts`). The suite tests the built web
  bundle (`vite preview` on `127.0.0.1:5173`, the only CORS origin) against the
  API in local auth, and refuses a non-local base URL.
  - **Add the `e2e` label** to a PR that touches a covered path: the login,
    the site view's live values, alarms, the master-data admin pages, users
    and grants, or location scope. The label starts
    `.github/workflows/e2e.yml` once (about 4 billed minutes); the PR body
    records the result. A PR without the label runs nothing extra.
  - **What a green run replaces, and what it does not.** It stands for the
    browser checks of *logic* at step 6 on the paths it covers. It never runs
    the Docker images, so it does **not** replace reading what is actually
    served — that check stays at step 6 (`.claude/skills/verify/SKILL.md`
    §4.1).
  - A new spec needs a mutation that reddens it before it lands; a spec that
    cannot fail is not a gate.
- **Assertions live in `*.spec.ts`; `*.test.ts` is the wrapper that runs them.**
  A `.spec` without its sibling `.test` is dead code — `tests/repo-invariants.test.ts`
  fails the build if you add one. Do not delete the spec to make it pass.
- **Carve-out: the split applies to `apps/**` and `packages/**` only.** Files in
  the top-level `tests/` directory are repo-wide invariants and hold their
  assertions **inline**, with no `.spec` sibling. Giving `repo-invariants.test.ts`
  a `.spec` partner would mean the file enforcing the convention is the one file
  that cannot follow it. Do not "fix" these into the split.
- **Integration suites gate on `DATABASE_URL`, and the gate is asymmetric.** An
  unset `DATABASE_URL` skips locally but **throws under `CI`** — a green CI run
  that silently skipped the database tests asserts nothing. A *set* one is a
  claim that a database exists, so a failed connection fails everywhere rather
  than skipping. Coverage thresholds assume these suites ran.
- **Since ADR 0124 (`F4.5`) the run brings its own database.** `globalSetup`
  picks one mode, in this order: `BMS_TEST_DB=containers` (what CI sets)
  starts one TimescaleDB and one Redis container, and refuses without Docker
  even locally; `BMS_TEST_DB=external` or a set `DATABASE_URL` uses that
  server; otherwise a Docker that answers starts the containers; otherwise
  the run skips locally and **refuses under `CI`**, so the asymmetry above
  holds. It builds one seeded template per run (about 7 s, serialised per
  server by an advisory lock), and **every database suite runs on its own
  worker's copy** of it (about 0.12 s), with Redis on database index
  `VITEST_POOL_ID`. `NOT_YET_ISOLATED` (`tests/harness/not-yet-isolated.ts`,
  held by `tests/f4.5-isolation-ratchet.test.ts`) must stay empty: a suite never goes back onto a shared database.
  `BMS_TEST_DB=shared` is the one opt-back, and the only way `F4.65` can still
  happen; `BMS_TEST_DB=none` starts nothing. `maxWorkers` stays 2 because of
  `F4.356` (a disk-timing test), not the database.
- **CI's database is created per run, so it has no history — and the asymmetry
  runs the other way too** (`F4.40`). Everything that accrues over a database's
  life is absent there by construction: compressed chunks, retention having
  fired, watermarks, and every lifetime counter in
  `timescaledb_information.job_stats`. A suite can therefore be **permanently
  green in CI and structurally red on every real database**, which is worse than
  the reverse, because the pipeline reports success while the people who run the
  suite learn to ignore it. Two instances, both found on `main` with CI green:
  a fixture cleanup that failed on any database older than the 7-day compression
  threshold — every developer's, after the first week — and an assertion that
  `job_stats.total_failures = 0`, a cumulative counter that never resets, so one
  transient failure reddened the suite for the life of that database (measured:
  1 failure against 432 successes, `last_run_status = Success`, the aggregate
  current). **Never assert on a lifetime counter**; assert the thing that
  describes now, which for a policy is `last_run_status`. And when a check can
  only ever fail outside CI, say so where it is written — that is a static
  invariant's job, not a suite's. Held in `tests/repo-invariants.test.ts`.
- **An integration fixture RTU carries a configured interval** unless the
  unknown-cadence path is the subject (**ADR 0075** Amendment 3; `F4.375`). The
  aggregates the `learned` CTE reads are real-time, so an *uncommitted* fixture
  sample stamped before the current hour began reaches the last completed hour
  whenever it lies above the `_1m` watermark — always on a fresh CI database —
  and one such sample teaches an interval-less RTU `3600 / 1` s, a 900 s window:
  every "not live" expectation on that RTU then fails when a run crosses the
  hour. Configured wins over learned, so `FIXTURE_RTU_INTERVAL_SECONDS`
  (`dashboard-freshness.integration.spec.ts`) pins the 25 s floor. A case that
  stages history on purpose first checks its sample reached the aggregate and
  skips, with that reason, when it did not.
- New behaviour ships with its test in the same PR. Bug fixes ship with the
  test that would have caught the bug.
- **Coverage is a ratchet, not a target.** Thresholds in `vitest.config.ts` sit
  just below the current measurement; raise them as coverage rises. Never lower
  a threshold to make a build pass, and never use `thresholds.autoUpdate` —
  that converts the gate into a rubber stamp. `docs/AGENTS.production.md` §10's
  80% lines / 70% branches remain the destination, not the current rule.
- A check that CI does not execute is not a gate. When you add a test suite,
  script, or invariant, wire it into `.github/workflows/ci.yml` in the same
  change — this repo has shipped orphaned specs and orphaned migrations before.
- **A new file in `tests/` must be added by hand to the `files` array of
  `tsconfig.typecheck-tests.json`.** `pnpm typecheck:tests` still runs it
  (`tsc -p tsconfig.typecheck-tests.json`). The list names each file explicitly
  rather than globbing, because `tests/` has no `tsconfig.json` of its own. It
  left the root script in `F3.74` (#695): the inline list had reached 8,189
  characters and the Windows cmd.exe limit is 8,191, so the script failed there.
  `tests/repo-invariants.test.ts` gates the array. So a new invariant file is
  type-checked by nothing until it is listed, and `pnpm test` passing tells you
  only that it *ran* — vitest strips types with esbuild and never checks them.
  `F4.23` and `F4.43` each added a file and each had to edit the list.
- **You cannot instantiate a Nest module in a test here, and it is not worth
  discovering that twice** (`F4.20`). Vitest transforms TypeScript with esbuild,
  which does **not** emit `design:paramtypes`, so Nest's constructor injection
  resolves every dependency to `undefined`: building `AppModule` dies in
  `TelemetryGateway.afterInit` with `this.hub` undefined, and no websocket
  adapter fixes it because the cause is missing metadata. That is why every
  integration suite here constructs services directly — `new
  DashboardService(pool)` — and it is a constraint rather than a style. Changing
  it means an swc transform, which is a §9.4 dependency ADR. Until then, a
  guarantee that needs the running application is either a static check over the
  source or a documented manual verification — **and if it is manual, say so in
  the test that stands in for it**, so the substitute is never mistaken for the
  gate.
- **A widened return type is invisible to two of this repo's three gates, and
  only `pnpm typecheck:tests` sees it.** `F3.51` widened `dispatch()`'s return
  to `DispatchOutcome[]` and left `rules/rule-actions.spec.ts` declaring the
  old `DeliveryResult[]` (`TS2322`) — CI was red while `pnpm build` (which
  excludes `*.spec.ts` via `tsconfig.build.json`), `pnpm test` (which strips
  types with esbuild) and `pnpm typecheck` (which never opens a spec file) were
  all green. Run `pnpm typecheck:tests` before believing a signature change is
  safe; its `apps/api` `tsc -p tsconfig.json --noEmit` leg is the one gate that
  compiles a spec against the real types, and running that leg alone is a
  complete enumeration of what a signature change broke.
- **A static check is not a substitute for reading what is served.** `F4.20`
  shipped a green suite, `pnpm typecheck`, `pnpm typecheck:tests` and a static
  invariant, and the served document still (a) published every route
  unauthenticated through `swagger-ui-init.js`, (b) dropped every cross-field
  rule from its query schemas, and (c) could not be read at all from the UI it
  shipped with. All three were found by fetching the document from the running
  container. §4.6's deployment rule is not a formality for UI work.
- **What jsdom cannot compute is held by a static gate, and the served page is
  still owed** (`F4.378`, `F4.380`). jsdom computes no layout and does not
  compile `pattern` the way Chrome does, so two top-level gates hold the rule:
  `tests/f4.378-copilot-launcher-clearance.test.ts` (`ShellMain`'s page content
  ends with `.copilot-launcher-clearance`, and the copilot launcher is placed and
  sized only by `--copilot-launcher-offset` / `--copilot-launcher-size`, so the
  last action on a page scrolls clear of the button) and
  `tests/f4.380-input-pattern-v-flag.test.ts` (every `<input pattern>` compiles
  as `^(?:pattern)$` with the `v` flag). Each row still owes its check on the
  served page, as the bullet above says.

**Green tests are not a deployment. Verify every item against the running
Docker stack before calling it done** — the database, the API and the browser,
whichever of the three the change touches. State the result in the closure
record, and name the layers that were **N/A** rather than omitting them, so a
reader can tell "not applicable" from "not checked".

This is not ceremony. Every item that has done it found something the suite
could not:

- `F4.28` — the running API container was still serving *compiled* code from
  before the change. Proved stale by grepping `dist/` for the old query, then
  rebuilt. A passing suite says nothing about what is deployed.
- `F4.34` — the pre-fix crash was reproduced against a live Postgres by
  terminating the connection server-side, which is what established it was an
  API-wide outage rather than a stale-dashboard defect.
- `F4.36` — publishing one malformed payload showed the real damage was
  **alarm suppression**, not a cosmetic cast. That reframed the item and settled
  its open design question on evidence.
- `F4.38` — the deployed page rendered four leak sensors as `DRY` and four smoke
  sensors as `NORMAL` after three hours of silence. It also exposed a bug no test
  could reach (one tile read "4 sensors · 8 stale") and raised `F4.39`.

**Prove the artifact is not stale before you read anything from it.** A rebuilt
image and a reloaded page are different things:

- Containers serve the image they were started with. `docker compose build` does
  not restart anything — `up -d <service>` does. Confirm the new code is really
  in there (grep the compiled output, or check the served bundle hash).
- **The browser caches the bundle, and a cached read looks exactly like a failed
  fix.** In `F4.38` the first page read after a correct rebuild showed the
  pre-fix output; a hard reload showed the fix working. Had that been taken at
  face value it would have sent someone debugging code that was already right.
  Hard-reload, and confirm the served asset hash changed.

**Check both directions.** That the defect is gone is half of it; the other half
is that the fix does not fire when it should not. `F4.38` stopped the simulator
to watch tiles go stale, *and* ran it to confirm live assets still render
normally — a staleness gate that marks healthy plant offline is its own defect.

**A mutation proves an assertion only if it reddens *that* assertion. Run it and
read which one failed — never that one did.** Grouping and order decide whether a
mutation ever reaches its target, and a suite that goes red is not evidence the
check you care about is alive.

- `F4.105` planned eight mutations and **two of them proved nothing as written**.
  Setting the item cap to `2` was meant to show the shipped template gains an
  "and N more" tail; it reddened an earlier assertion in the same `it()` and
  never reached it. Reverting a preview bound to its old literal was meant to
  show the constant had moved; the case that would have shown it ran second.
  Both were found by running them, not by reasoning about them.
- In the same row, one exported assertion was a single `it()` with **six
  sections**, so any mutation killed it at section 1 and sections 5 and 6 — a
  purity check and a size ceiling — could not be reached by anything. Split an
  assertion per claim, or the later claims are decoration.
- And a comment there stated *"reordering the RTUs would mis-attribute every
  asset, and nothing else here would notice."* Reversing them left that whole
  function green; the guard was in a different file. **A claim about which test
  guards a thing is as easy to get wrong as a claim about a measurement, and
  nothing checks either** — so verify it the same way, by breaking the code and
  reading the failure.

This is the third instance in a fortnight: `F3.48`'s absence assertions that pass
when the action never happens, `F3.50`'s shared fixture that hides a whole
mutation class, and `F4.105`'s two mutations landing on the wrong assertion.

**A correction is a claim too, and it is the one you are least likely to check.**
`F4.106` rewrote four docblocks whose premise it had *measured* false — they
called Nest's multer 413 "a framework error page" when `transformException`
maps `LIMIT_FILE_SIZE` to `PayloadTooLargeException`, so the body is the
ordinary envelope. One of the replacements then asserted that every *other*
status "passes its body text through unchanged (it is one of this app's own
messages)", which is false in exactly the same way: that controller's
`BadRequestException("Import file is required")` also reaches the wire as an
envelope, and the function returns the JSON verbatim. The measurement that
exposes the first claim does not transfer to the sentence written in its place,
but it feels as though it does — so a rewritten comment needs the same run the
original one failed. In the same row a report claimed `apps/web`'s `.spec.ts`
files are "type-checked by nothing"; a deliberate `TS2322` in one of them is
reported, because `exclude` drops a file from the *root* set while its wrapper
pulls it back into the program. That is four rows running — `F4.103` to
`F4.106` — in which every false statement a review caught was in prose rather
than in code.

**A row's statement of what it is _not_ is a claim, and nothing checks it.** A
backlog row that classifies itself — "a cost question rather than an
availability one", "cosmetic", "pre-existing" — has usually been read more
carefully than that sentence was written, and the sentence is what decides how
the row is scheduled and how hard it is verified. `F4.107` said it was "a cost
and disclosure question rather than an availability one". Re-measuring found a
12 KB `PATCH` that stored an onboarding session which then answered 500 on
every read *and* on the `PATCH` that would repair it, with no route back through
the API — the availability defect the row denied having, split out as `F4.115`
and shipped first. Measure the classification the same way you measure the
defect: it costs one probe, and it is the claim that decides whether anyone
looks.

**`assert` throws, so only the *first* failing assertion in a function ever
reddens.** A mutation table that says two or more redden together has not been
run — it has been reasoned about, which is the thing §4.6 exists to forbid. In
`F4.107` four such sentences shipped into the branch at once: "all four redden",
"both redden", "reddens exactly three", "marker and byte asserts redden". Every
one was false, and each named a real distinction its author was reaching for, so
the fix was to name the single assertion each mutation reaches rather than to
restructure the spec. The same arithmetic is why a function carrying several
claims is worth splitting: `F4.107` also shipped one exported assertion with
five claims and fourteen `assert` calls behind a single `it()`, where blocks
three to five could not execute once block one failed. State which assertion
reddens, then run the mutation and read the name it prints.

**A gate can observe something other than the thing it claims to gate, and from
the outside it looks identical.** `F4.108` shipped two, and both were found by
running a mutation rather than by reading one:

- **A source scan matched its own subject's prose.** A rule in
  `tests/f4.52-auth-failure-status.test.ts` tested `/@Catch\(ZodError\)/`
  against the whole file, and the filter's docblock contains that literal text
  in a heading. Changing the decorator to `@Catch()` left the `it()` green — in
  the one file that grants the application's first global filter its allowance,
  and where `@Catch()` would have made the filter call `exception.flatten()` on
  an `UnauthorizedException`. A regex over source must be anchored to the
  construct, not to a string that also occurs in prose about it.
- **A test observed a different module instance than production.** `zod`
  resolves to two instances under Vitest and one under the CommonJS resolution
  the API actually runs, because `packages/shared` serves `dist/index.js` for
  both conditions. So `err instanceof ZodError` is false under a Vitest static
  import and true in the container — and **none** of the 71 `instanceof
  ZodError` catches in `apps/api/src` is observed under its real resolution by
  any unit test. Reach the schema through `createRequire` when the identity of
  the class is the thing under test.

Both are the same failure in different clothes: the gate ran, it was green, and
it was not looking at the subject. Neither is visible to a reviewer reading the
assertion, nor to the author who wrote it. What finds them is applying the
mutation the docblock names and checking that **that** assertion goes red.

**The repair for a dead assertion can itself be dead, for a different reason
than the first — so re-run the mutation after fixing it, not before.** `F4.109`
shipped an integration case whose echo check sat below a body equality against a
fixed string. `expect` throws, so review correctly called it unreachable, and
the obvious repair was to move it above. Measured after the move, it *still* did
not fire: **Postgres omits the offending value from a unique violation whenever
RLS is enabled on the relation** — `BuildIndexValueDescription` returns NULL —
so `err.detail` never reaches the service at all. Probed on the same INSERT and
the same server, as `bms_owner`, which is what the API connects as and which
`FORCE ROW LEVEL SECURITY` binds, `detail` is `undefined`; as `bms_fleet`, which
holds `BYPASSRLS`, the same insert yields the full key. `bms.point_keys` is the
one exception among the six tables an onboarding commit writes, its RLS dropped
by migration `0057`.

Two general points, and the second is the one that generalises furthest:

- **Ordering is only one way an assertion can be unable to fail.** The other is
  that its input does not exist on the path under test. No amount of reordering
  reaches that, and a docblock explaining the ordering fix would have been a
  second false sentence written to replace the first.
- **Where a rule is held is a claim about where its input exists.** The §4.3
  no-echo rule cannot be held at the integration layer for an RLS-protected
  table, because there is nothing there to echo; it belongs in the unit spec,
  where a synthetic error can carry a `detail` the production path withholds. A
  sentinel that is *stronger* than production is correct there and worth saying
  so, or a later reader will "fix" it.

The rule this leaves: after repairing a gate, apply the mutation again and read
the name it prints. A repair is a claim like any other.

### 4.7 Authorization (ADR 0009/0010 master data · ADR 0017 operations)

Eight role gates exist and they are **not** interchangeable — this section
already documented four before `E7.1c` added the fifth, `F3.21` added a sixth,
`F3.78` a seventh and `F4.17` an eighth, and the opening line fell behind that
count twice. All
eight resolve the role from **`bms.users`, never from the JWT claim** — a token outlives a
demotion by up to `JWT_TTL`, and in OIDC mode `roleFromClaims` falls back to
`viewer` when realm roles are missing, so reading the claim fails *open* on
demotion and *closed* on a claimless admin token.

**Master data** (`/admin/*`) — scope predicates on `AccessControlService`:
`writableOrganizationIds` / `writableLocationIds` return `null` for the
unrestricted global admin, and an **empty array is a real user with no grants**
who must see nothing. Never treat the two as equivalent.

**A location grant means its subtree since `F2.10`** (ADR 0098 decision 4,
ADR 0018's descendant rule). For a `location_admin`, `writableLocationIds` is
the closure of the direct `user_location_access` rows — the granted nodes and
every descendant, inactive ones included — and `canManageLocation`,
`readableLocationIds`, `scopeFromSource` and the report-file read scope answer
from the same closure. Four readers stay on the **direct** rows on purpose:
`grantedLocationIds` (the report-file stamp); `readScopeSourceYields`, which
asks only whether a grant source reaches one active node — a granted node is
in its own closure, and decision 5's invariant keeps that answer equal; the
user-administration grant list and revoke, which must never show the closure
as grants; and every "which organizations" lookup. The tripwire is
`apps/api/src/auth/location-tree.integration.spec.ts`: the exact closure on a
fixture tree, a refused sibling subtree, a refused cross-organization edge,
the per-step predicate with the FK switched off, the read side matching the
write side, and a re-check after a move. **Creating or moving a location is
an organization-level act**: the move is gated on `isOrganizationLevelAdmin`
— the global `admin`, or an `organization_admin` with a direct
`user_organization_access` row for the node's organization — and never on
`canManageOrganization` or `writableOrganizationIds`, which answer `true` for a
`location_admin` in every organization where they hold one node; create
refuses a `location_admin` by role. This is a master-data predicate, not an
eighth gate.

**ONE read surface deliberately sits outside the master-data gate.**
`GET /api/v1/alarm-kb` (**ADR 0059** ruling Q0b, `E2.2`) serves organization-scoped
template content — the authored alarm philosophy — to **anyone who can see
alarms, `viewer` included**. It uses `JwtAuthGuard` plus
`readableOrganizationIds` and deliberately **no** `isMasterDataRole` and **no**
`assertOperationsWriteRole`. That is not an oversight and it is not a widening
that slipped through: a `viewer` already reads these same four fields on the
alarm details panel, so gating the KB would refuse in one place what the product
hands out in another — and the whole reason the row exists is that the operator
and the technician cannot open the template authoring screen. **The absence of
the gate is load-bearing**, so `tests/e2.2-alarm-kb-route-gate.test.ts` holds it
as an absence on both sides: the controller's missing role check, and the
`/alarm-kb` route in `app.tsx` carrying no `AdminRoute`. Adding either breaks no
other assertion while silently closing the surface, and it fails **open as an
empty list** rather than as a denial — the same shape `E7.1d` records for the
notification screens. `readableOrganizationIds` is the *only* control here, and
it runs on `bms_fleet` (BYPASSRLS), so `null` — and only `null` — may mean every
tenant.

**TWO global vocabularies are carved out of that gate and use no scope
predicate at all** — `bms.point_keys` (**ADR 0051** decisions 2 and 3, `F3.39`)
and, since `F3.40`, `bms.asset_roles` (**ADR 0051** decision 5). Neither is a
gate of its own: it is the master-data gate answering a different question. A scope
predicate asks *which organizations may this user write*, and a global
vocabulary belongs to none of them, so both services gate every mutation on
**`isGlobalAdmin`** instead. `PointKeysAdminService` gates all four of its
mutations that way, and `AssetRolesAdminService` both of its two —
`POST`/`PATCH /api/v1/admin/vocabularies/asset-roles`.

**Expect a third, and gate it the same way.** The carve-out is not a property of
these two tables; it follows from a table having no `organization_id`, which is
§4.4's platform-vocabulary class. `bms.point_keys` was tenant data until
migration `0057` and `bms.asset_roles` was global from `0051`, so the two
arrived from opposite directions at the same rule. The test is the column, not
the history.

**The third arrived with `F4.309`: `bms.point_key_states`** (**ADR 0088
Amendment 3**). `PointKeyStatesAdminService` gates every mutation on
`isGlobalAdmin`, as above. It differs on reads: its admin list is global
`admin` only too (owner ruling, `F4.309` plan Q1), because every signed-in user
already reads the rows through `GET /api/v1/vocabularies` `switchingStates`, so
no master-data read is needed to keep a value reachable.

**READS ARE A DIFFERENT QUESTION FROM WRITES, and both tables split them the
same way.** `requireMasterDataUser` guards the reads; only the writes reach
`isGlobalAdmin`. `AssetRolesAdminService.list` is deliberately a
master-data-role read even though its siblings are `admin`-only, because
`GET /api/v1/vocabularies` serves **active codes only** — without an admin read
that shows retired ones, `PATCH { active: false }` would be one-way and no
picker could ever offer the code again. Which codes exist reveals nothing about
any tenant's estate.
`canManagePointKey` still exists on `AccessControlService` and **no longer
governs point keys** — it is kept deliberately as the documentation template for
two live methods and says so in its own comment; do not delete it, and do not
call it from the point-key service. Reads stay open to the master-data role set,
so the split is real: `canReadPointKeyCatalog` and `canWritePointKeys` in
`apps/web/src/lib/admin-access.ts` are the front-end half of the same rule.

**The one write that is not global `admin`** is the onboarding commit path,
which may *create* a code at `organization_admin` under **ADR 0051 Amendment
1** — extend, never edit. Since **Amendment 4** the database enforces that half
too: migration `0059` revokes `UPDATE` and `DELETE` on `bms.point_keys` from
`bms_tenant`, leaving `INSERT` and `SELECT`. A tenant-pool `UPDATE` would
otherwise retire a code for the whole fleet, and only a global admin could undo
it. Since **ADR 0076 Amendment 2** (`F3.68`, migration `0084`) that `INSERT`
may not carry a `headline_rank` either — a trigger refuses it with `42501`
(§4.4) — and the rank is a global-`admin` write on `/admin/point-keys` like
every other catalog field.

**Operations write matrix** (ADR 0017) — mutating endpoints across rules,
alarms, work orders and maintenance carry
`assertOperationsWriteRole(jwt, class)` at the top of the handler, **before**
the scope check, so a role rejection never depends on scope resolution. The
class literals are exactly `OperationsWriteClass` in
`apps/api/src/auth/operations-write.ts`:

| Class | What it means | `operator` | `viewer` |
|---|---|:-:|:-:|
| `configuration` | changes what the system *will* do, indefinitely — rule authoring, schedule definition, `rules/evaluate`, `rules/preview` | ❌ | ❌ |
| `operational` | records what *did* happen — alarm ack, work-order lifecycle, converting a due schedule | ✅ | ❌ |
| `approval` | accepts, sends back or ends a work order — `POST /work-orders/:id/close`, `/reject`, `/cancel` (**ADR 0122** decision 6, `E3.1`) | ❌ | ❌ |

The four admin roles hold all three classes. The first two regressed nobody;
**`approval` did, on purpose**: an `operator` could close a work order before
ADR 0122 and cannot now — the person who did the work is not, by that alone,
the person who accepts it. An approval-class write also refuses (403) a caller
with no `bms.users` row, because it stamps who approved or cancelled.
`PATCH /work-orders/:id/status` does not accept `closed` or `cancelled`, and
`PATCH /work-orders/reorder` refuses a move into `resolved`, so no
`operational` route reaches a status the `approval` class owns. The SLA-policy
and checklist-template admin routes are `configuration` **and**
`isOrganizationLevelAdmin` — not `canManageOrganization`, which also answers
yes for a `location_admin` holding one node of that organization.
`rules/preview` is `configuration` despite looking read-only — it inserts a
`rule_preview` row into `bms.audit_log` on every call. **The gate is additive:
callers must pass this AND the existing scope check.**

**Maintenance windows** (**ADR 0131** decision 13, `F4.359` ruling Q5) are
`configuration` writes: `assertOperationsWriteRole(user, "configuration")`
first — it refuses `operator` and `viewer` and admits the four admin roles,
`asset_group_admin` included — then the read scope, in
`apps/api/src/maintenance-windows/maintenance-window-scope.ts`. Every target of
a create must be readable; extend, end and cancel need **every** target of the
window readable (one unreadable target and the write is the same 404 as a
missing window). **A location target needs a location- or
organization-sourced grant that holds the node** (`subtreeLocationIds`), so the
whole subtree is readable; an asset-group admin names member assets and rules
only, because its `readableLocationIds` is its group's location, not a
subtree it reads. A missing and an unreadable target answer one 400 text. The
list shows a window to a caller who reads one of its targets, and drops the
targets and links it cannot read. The Copilot's window entries call this same
check (one authority).

**List filters only narrow** (**ADR 0132**, `F4.361`). The alarm list's
`assetGroupId` and the four `GET /rules` parameters go through
`AssetFilterScopeService.narrow` (`apps/api/src/filter-options/`), which
returns `readableAssetIds` untouched for an empty filter and otherwise a
subset of it — never a replacement, and never `null` once a key is set. An
organization, location, group or asset outside the caller's scope answers an
empty list, not 403, checked before any read (ADR 0130 P2). **An asset-group
scope reads only its granted groups**; every other scope reads the groups at
its readable locations (`readable-asset-groups.ts`, build notes 1 and 4), so a
group admin never reads a sibling group at its own site. `GET /filter-options`
is open to any signed-in user, takes no input and lists only that read scope
(active rows; a hidden parent's id masked to `null`; a group's `assetIds`
limited to listed assets). The picker and the lists use the same rule, so an
option is always a filter the list accepts.

**Organization energy settings** (**ADR 0133** decision 6, Amendment 2 ruling 3
and plan-gate ruling Q6; `F4.364`, `F4.375`). `energyFeatures` and
`cardPrimaryMetric` are written only by
`PUT /admin/organizations/:id/energy-settings`, both keys required — the
appearance gate: `requireMasterDataUser`, then `isOrganizationLevelAdmin`, so
the global admin for any organization and an `organization_admin` for one they
hold a direct grant on, a 403 before any read (an unknown id is a 404 only for
the global admin). The row is read `FOR UPDATE` and written with its audit row,
`master.organization.energy_settings.update` with the organization's id and a
`{ from, to }` payload, in one `withTenant` transaction; unchanged values write
nothing. `PATCH /admin/organizations/:id` refuses both keys (a 400) and still
audits its remaining fields as `master.organization.update` with
`organization_id` NULL; the create body does not take them, and
`PUT :id/appearance` does not touch them. On the web the settings live in an
**Energy settings** row action beside **Appearance**
(`canEditOrganizationEnergySettings`); the Edit dialog has no energy select. The resolved
`energyShown` and `healthScore` on the location summary are scope-relative:
they are computed under the caller's readable-asset scope, like `totalKw`.

**Tariff gates** (**ADR 0134**, `F4.365`). The catalog reads
(`GET /tariffs/categories`, `GET /tariffs/lines/versions?key=`) are open to any
signed-in user; an organization's own lines are added only for an
organization in `readableOrganizationIds` (403 otherwise). Location mappings
(`/admin/locations/:locationId/tariffs`) take `requireMasterDataUser`, then
`canManageLocation`; the billing meter must sit in the location's subtree and
organization. Organization versions (`/admin/tariffs/versions`) take
`requireMasterDataUser`, then `isOrganizationLevelAdmin` — never
`canManageOrganization`, which admits a `location_admin`; a version already in
force is read-only (409), and every write is audited with its reason. The bill
(`GET /locations/:locationId/energy-bill`) needs the location in
`readableLocationIds` **and** the mapping's billing meter in
`readableAssetIds`, with one 404 for either failure; the cost tiles' slab rate
is visible to anyone who reads the site's assets (Amendment 2 records that
trade-off). The web mirrors the gates with `canManageOrgTariffs` and
`canManageLocationTariffs` (`lib/admin-access.ts`).

**Device alarms** (**ADR 0127** decision 14, `F3.16`) keep the read-scope
model, with one rule for who sees an alarm stated once in
`apps/api/src/alarms/alarm-scope.ts` (SQL for the list, summary, details,
acknowledge, dashboard ribbon and control-room tiles; an in-memory form for the
socket, cached at the handshake): a `rule` alarm by its asset as before; an
`rtu_comms` alarm when the caller's `readableAssetIds` hold an asset served by
that RTU; an `ingest_host` alarm when they hold an asset served by a
**monitored** RTU of that organization. Acknowledging keeps
`assertOperationsWriteRole(jwt, "operational")` plus that rule, so — **as
ruled** — a user with one asset on a monitored RTU may acknowledge the
organization's host alarm and stop its escalation. Asset-keyed readers (map,
stats, location summary, work orders, site widgets) exclude device alarms by
their inner join. RTU health itself (`/admin/device-health`) keeps the RTUs
page's gate — `requireMasterDataUser`, inside `writableLocationIds` — and the
`unknownDevice`/`ambiguousDevice` drops on that page are the global `admin`'s
only, because a device key can belong to any customer.

Instantiating an asset template is the one place the two systems meet: it needs
template *readability* plus `canManageLocation` on the target, so a location
admin may deploy a published org template without being able to author one
(ADR 0015 §7 as amended). Do not require `canManageTemplate` there — it means
"may author" and is false for exactly that role. **One caller differs**
(ADR 0091 decision 5, `F3.22`): the onboarding commit instantiates onto a
location and RTU that the same transaction wrote, which `canManageLocation`
cannot see, so it passes `locationAccess: "organization"` and the core's
`canManageOrganization` check on the template's organization is the check;
the route keeps `"location"`. A draft that holds a template entry also needs
`assertCanAuthor` before the commit transaction opens, so a `location_admin`
never authors a template through the chat.

**Audit read** (ADR 0021, `F4.14`; widened by **ADR 0046**, `E7.1e`) — a
**third** gate, reusing neither of the two above. `bms.audit_log` gained
`organization_id` under ADR 0043 (nullable — decision 5's platform-event
exception) and, since `E7.1e`, that column finally has a reader:
`AuditAdminService.resolveReadScope` runs **three** checks in order.

1. A matching **`bms.users` row must exist** — the provisioned-account probe.
2. `requireMasterDataUser`, which refuses `asset_group_admin`.
3. The role must be `admin` or `organization_admin`. Only then is
   `writableOrganizationIds` consulted, and **only for the scope**: `null`
   reads every organization, an array becomes
   `inArray(auditLog.organizationId, ids)`.

**Check 3 is keyed on the role resolved from `bms.users`, never on the shape of
the scope array**, and ADR 0046 Amendment 1 exists because decision 3's original
wording said otherwise. `writableOrganizationIds` resolves a `location_admin`
through `locationDerivedOrganizationIds` — its **whole organization**, not its
granted locations — so a gate keyed on "a non-empty array means a scoped read"
admits the role decision 4 refuses and hands it every audit row its organization
owns. That is this section's own read-gate-wider-than-write-gate lesson, on a
more sensitive endpoint. Nor is it keyed on `jwt.role`: a token outlives a
demotion by up to `JWT_TTL`.

**`organization_id IS NULL` is never in a scoped reader's result set** (decision
2) — not pre-`0048` un-attributed history, not a genuine platform event.
`inArray` never matches `NULL`, so the ruling costs no clause, which is exactly
why the integration suite asserts it directly rather than leaving it to fall out
of an implementation detail. `location_admin` and `asset_group_admin` stay
refused (decision 4): their scope is *sub*-organizational, an audit row carries
an organization and nothing finer, so returning their organization's rows would
silently widen them to `organization_admin`.

**A scoped reader sees `actorEmail` but never the acting operator's
`oidcSubject`** — ADR 0046 Amendment 2, the same projection rule as Amendment 6
below. `E7.1e` moved no column; it moved the audience, and sixteen write sites
across six services put `oidcSubject` at the top level of the audit `payload`,
which ADR 0021 returns verbatim. **`E7.1h` shipped it** (PR #191, `a62e707`);
the writers keep recording it, because the global admin's view is the forensic
record and narrowing them would destroy evidence to solve a disclosure a
projection solves.

Two implementation choices are recorded here rather than only in the ADR, the
same way `E7.1g`'s are, because both are invisible from the endpoint's output
and a later refactor would undo them without failing anything:

- **Redacted in SQL, never in the `.map()`.** `payload - 'oidcSubject'` runs in
  `selectRows`. A JS-side scrub returns identical bytes, so the response cannot
  tell you which one you have — what it loses is that the value never leaves
  Postgres for a tenant, and a row that crosses the wire can reach a query log
  or an error dump. Guarded by
  `tests/e7.1h-audit-subject-redaction-guard.test.ts`, which is **static and
  says so** (§4.4).
- **Keyed on the DB role, never on `scope === null`.** Inside the set of
  principals that reach the projection, `admin` resolves to a null scope and
  `organization_admin` to an array, so the two keyings select the same callers
  *today* and no fixture can separate them. The rule is a claim about the next
  change: a future role resolving to a null scope would silently stop a
  scope-keyed redaction.

**The `-` operator removes a top-level key only, and that is a claim about the
writers, not the reader.** `tests/e7.1h-audit-subject-writer-shape.test.ts`
(`E8.6`'s sibling, PR #192) holds it: a seventeenth write site nesting
`oidcSubject` one level deeper would defeat the scrub in silence — no test
failing, no type breaking, and the reader's own guard blind to it, because that
guard inspects `audit.service.ts` while the writers live in six other services.
A site that genuinely needs nesting is an owner decision, because the fix is a
recursive scrub and that is an ADR 0046 amendment.

**The first check is not redundant — ADR 0021 Amendment 1 exists because it was
missing**, and `E7.1e` widened what it protects. Before ADR 0044, `resolveDbUser` deliberately fell back to the JWT
claim when no row matched, so in OIDC mode (what compose and the pilot run) an
*unprovisioned* Keycloak principal holding realm role `admin` resolved to
`role: "admin"` and a `null`, unrestricted scope. Every other `/admin/*`
endpoint constrains that with a second scope check; on audit read the `null`
**is** the whole control. Without the provisioning check the endpoint served
the entire log — every organisation, every verbatim `payload`, every actor
email — to anyone the IdP called an admin, and deleting a user's row would
have **escalated** them rather than revoked them. Reproduced against a real
database before the fix. **ADR 0044 (2026-08-24) closed the `admin` branch
specifically**: `resolveDbUser` now refuses an unprovisioned `admin` claim
outright (`ForbiddenException`), so this endpoint's own control gap is gone.
Every other role's claim-fallback is unchanged, on purpose —
`organization_admin`/`location_admin`/`operator`/`viewer`/`asset_group_admin`
all already fail closed via a grant-table lookup keyed by user id, never the
unrestricted `null` sentinel. If you add an endpoint whose only control is an
unrestricted scope for a non-`admin` role, check that role's fallback
behaviour before trusting it.

**`E7.1e` made that check load-bearing again, and its own review proved the
test for it was vacuous.** ADR 0044 closed the `admin` branch, so once
`organization_admin` became a reader the probe is the *only* thing refusing an
unprovisioned principal claiming that role — without it, such a caller resolves
to an empty scope and receives `200 {"items":[],"total":0}` instead of a 403,
losing the refusal contract in silence. The suite had asserted both
unprovisioned cases against a shared `/provisioned account/i` substring, which
also matches ADR 0044's *different* message, so deleting the probe outright left
it green. **When two gates can refuse the same caller, assert the exact wording
of the one you mean to test** — a substring that matches both proves neither.

**Onboarding** (ADR 0022, `E8.3`) — a **fourth** gate. Every onboarding entry
point requires role `admin` or `organization_admin` **plus**
`canManageOrganization` on the session's organisation. **Since `F4.256` (#836 `95d22d47`) there
are two shapes, by who names the organization.** A by-id read goes through
`OnboardingService.loadSession`. It runs `assertOnboardingRole` **before** the
read, so its 403 does not depend on whether the id exists. It then checks
`canManageOrganization` on the row's organization, and a session out of scope is
the **same 404** as a missing one (`Onboarding session not found`, the `F4.64`
rule). Because it sits there rather than on individual handlers, it covers
`getSession`, `chat` (the skill turn), `patchDraft`, `uploadExcel`, `rollback`,
`validate` **and** `setCredentials` together.
`OnboardingCommitService.commitWith` keeps the same order on its own read: role,
read, scope 404, and only then the "already committed" 400. Where the caller
names the organization — `createSession` and the draft list `GET
/admin/onboarding/sessions` (`F4.255`) — `assertOnboardingAccess` answers out of
scope with 403. The placement in `loadSession` is the fix, not an implementation
detail: the read gate was once `canManageOrganization` alone while the write
gate also required the role, so a `location_admin` could read a session they
could never create — and `uploadExcel`, sitting on the weaker gate, let them
write credentials by workbook. **Do not re-narrow this to `getSession`.** If you
add an onboarding handler, route it through `loadSession`; a handler that reads
the session any other way is outside the gate.

**Notification channels** (ADR 0043 decision 7 + Amendment 5, `E7.1c`) — a
**fifth** gate. `AccessControlService.canManageNotificationChannel(jwt,
organizationId)` mirrors `canManagePointKey`: `admin` is unconditionally
`true`, **including for a `null` organizationId** — a fleet-managed global
channel is the platform operator's to manage; `organization_admin` delegates to
`canManageOrganization` and is **`false` for a `null` organizationId**,
because a global channel belongs to no tenant, not to the caller's own
organization; every other role is `false`. A role outside the master-data set
never reaches the `false` branch at all — `resolveDbUser` → `assertMasterDataRole`
runs first and **throws**.

**The read and write gates must admit the same roles, and this is the
reusable lesson `E7.1c`'s review left behind.** `ChannelsService.list()` and
`.listDeliveries()` originally filtered on the *wider* `writableOrganizationIds`
— which resolves for `location_admin` too — while the corresponding writes
(`update`, `remove`, and `loadById`, which gates `testChannel`) gated on
`canManageNotificationChannel`, which does not. A `location_admin` could
therefore list a channel and read its `config`, and only discover on the next
request that `loadById` refused it with a 403 — the read leaked past a gate
the write already enforced. Fixed by matching the read to the write: `list`
and `listDeliveries` now return nothing for any role that is not `admin` or
`organization_admin`, before `writableOrganizationIds` is even resolved.
**The general rule, for the next gate that gets replaced rather than added:**
enumerate every role the old predicate admits and every role the new one
admits, and diff the two sets — do not assume a wider read gate is merely
more permissive in ways that do not matter.

**A row in a tenant's scope can still join to a fleet-managed parent, and the
projection is a second gate** (ADR 0043 Amendment 6, `E7.1g`, PR #185).
`listDeliveries` filtered on `notification_deliveries.organization_id` and
never tested the joined channel's *own* organization. Decision 7 keeps a
fleet-managed global **shareable**, so `setRuleChannels` may wire one onto a
tenant's rule and `record()` then stamps the **rule's** organization — the
delivery is legitimately the tenant's while the channel is fleet business.
An `organization_admin` was therefore reading a fleet channel's code beside
whatever `webhook-guard.ts` had written into `error`, a resolved internal
hostname included. **The ruling is redact the detail, keep the code:** for a
non-`admin` caller `error` is blanked when the joined
`notification_channels.organization_id IS NULL`, `channelCode` is returned
intact, and a global admin's view is unchanged. Withholding both was
considered and **rejected** — ADR 0041 decision 10 needs a failed delivery to
stay identifiable, and a row the operator cannot name collapses "no
notification arrived" back into "no notification was attempted". The
redaction is keyed on the caller's **role**, not on `writableOrganizationIds
=== null`, because `list()` deliberately treats unrestricted scope as
equivalent to `admin` while the amendment says non-`admin`; it is done in SQL
so the detail never leaves Postgres for a tenant. **The general rule:** when a
scoped read joins a table that has a legitimate `NULL`-organization row, the
`WHERE` clause is not the whole gate — the `SELECT` list is the other half.
This does not settle redaction generally; only `error` on a `NULL`-org
channel is ruled. **There are now three instances of this rule — read them
together.** Each fired on a different trigger, which is why none of them
generalises on its own:

- **ADR 0043 Amendment 6** (`E7.1g`) — a *column* carried fleet detail into a
  tenant's view. `error` on a `NULL`-org channel is redacted; `channelCode` is
  not.
- **ADR 0046 Amendment 2** (`E7.1h`) — the *audience* widened under a projection
  nobody re-read. A scoped audit reader keeps `actorEmail` and loses the acting
  operator's `oidcSubject`.
- **ADR 0046 Amendment 3** (`E8.6`) — the *same value, found in a second table*
  after the first was ruled. `rule_executions.trace.evaluatedBy` is removed for
  any non-`admin` reader of `GET /rules/executions`, an endpoint with **no role
  gate at all**, so its audience is wider than the audit log's.

What generalises is the question, not any of the three answers: **when a scoped
read's audience or join changes, the `SELECT` list is reviewed with the
`WHERE`** — and when a value is ruled disclosing in one table, grep for it in
the others before closing the item. Amendment 3 exists because `E7.1h`'s review
did exactly that.

**Amendment 3 removes without replacing, and that asymmetry is deliberate.** The
audit log keeps `actorEmail` because a ledger that cannot answer *"who changed
this"* fails at its purpose; a trace answers *what the rule saw*, so a scoped
reader gets no evaluator at all. Do not "fix" the inconsistency by adding the
email here — `F3.6` chose the subject *instead of* the address precisely to keep
plaintext emails away from scoped readers, and this endpoint's audience includes
`operator` and `viewer`. That would be a new ruling, not a tidy-up.

**AI assistant setting** (ADR 0090 Amendment 1, `F3.21`) — a **sixth** gate.
The four routes under `/api/v1/admin/organizations/:orgId/ai-assistant`
(`GET`, `PUT`, `DELETE` and `POST test`) require role `admin` or
`organization_admin` **first**, then `canManageOrganization` on `:orgId`; both
checks live in `AiAssistantSettingsService.gate`. **The role check is the fix,
not a duplicate:** `canManageOrganization` alone admits a `location_admin` of
that organization, who could then set the key the organization pays for
(the `F3.21` security review, H1). The front-end half is
`canManageAiAssistant` in `apps/web/src/lib/admin-access.ts`, narrower than
`isMasterDataAdmin`. The audit actions `master.organization.ai_assistant.update`
and `master.organization.ai_assistant.delete` record `provider`, `model` and
`keyChanged`, never the key.

**User and grant administration** (ADR 0089, `F3.78`) — a **seventh** gate.
`UsersAdminController` (`/api/v1/admin/users`) and the grants routes
(`/admin/users/:id/grants`) admit `admin` and `organization_admin` and nothing
else (403), and **the role is the database row's, never `jwt.role`**
(`UsersService.requireManager`). The rules:
- **`canManageTarget` fails closed** (`user-management-rules.ts`): an
  `organization_admin` manages a target only when the target's **whole reach**
  — home organization, `user_organization_access` organizations, and the
  organizations of its location and asset-group grants — is inside its own
  `writableOrganizationIds`. A `NULL` list or a `NULL` home organization is
  `false`, never "everything". **Every action on an `admin` target is
  `admin`-only**, and no caller changes its own role or deactivates itself.
- **An out-of-scope target is a 404 with the missing-id body** (`User not
  found`), not a 403, so a refusal does not name a user the caller cannot see
  (the `F4.64` rule). `UserGrantsService` reuses `requireManageableTarget` for
  the same body. The duplicate-email 409 on create is the accepted oracle.
- **A grant outside the user's home organization is `admin`-only.** A grant
  write runs in `withTenant` of the grant target's organization (§2 *Tenancy*).
- **The executor depends on the write** (§4.4): an admin-touching write on
  `bms_fleet`, any other in `withTenant` of the target's home organization. The
  demotion or deactivation of an `admin` takes `SELECT … FOR UPDATE` on the
  active `admin` rows, so two admins cannot demote each other and leave none.
- **Create goes to Keycloak first, disabled, and undoes by the id it parsed**
  from the `Location` header, never by a lookup on username or email. No route
  accepts an `oidc_subject` from a request body.
- **Every state-changing write emits one audit row in its own transaction**
  (`master.user.*`, `master.user_grant.*`, `master.asset_group*`), and no
  payload holds a password. Re-measured 2026-10-04: the user payloads name
  fields (for example `role`, `organizationId`, `changed`, `fromRole`,
  `toRole`, `alreadyDisabled`, `clearedDisabledAt`, `sessionsEnded`,
  `outcome`), never the request body — `createUserBodySchema` and
  `temporaryPasswordBodySchema` carry a secret, so the standing obligation
  below applies to them.
  **ADR 0128** (`F4.340`) amends "one" for two routes only: a create of an
  `organization_admin`, or a `PATCH` that changes the role to it, also writes
  the home organization's `user_organization_access` row and a second row,
  `master.user_grant.add` with `reason: "home_organization"`, in the same
  transaction. The caller's existing home-organization check bounds it, so it
  widens no one; scope still comes only from the grant rows, never from
  `users.organization_id`.
- The asset-group writes keep the **existing** gate: `requireMasterDataUser`,
  then `canManageLocation` on the group's location, resolved on `fleetDb` first
  for `update`, `addMember` and `removeMember`.
The front-end half is `canManageUsers` in `apps/web/src/lib/admin-access.ts`,
its own predicate on purpose.

**Service accounts** (ADR 0125, `F4.17`) — an **eighth** gate, and a second
kind of principal. `bms.users.kind` is `human` or `service` (migration
`0146`); `users_service_account_check` (as tightened by `0147`) holds a
service row to no password hash, no OIDC subject, a synthetic
`svc-<uuid>@service-account.invalid` email, a home organization and role
**`viewer` or `operator` only**, so a token never reaches `bms_fleet` or a
configuration write. The rules:
- **No human-only query returns one.** Every users query that means "a
  person" — user administration, local login, the OIDC subject link, a
  work-order assignee, a copilot override target — filters
  `eq(users.kind, "human")`; `tests/f4.17-service-accounts-schema.test.ts`
  pins each site and its
  count (`HUMAN_ONLY_SITES`). A new such query adds the filter and its site
  there.
- **Authentication.** `JwtAuthGuard` recognises a `bms_sat_<id>_<secret>`
  bearer before any JWT parse, verifies it against
  `bms.service_account_tokens` (only `SHA-256(secret)` stored; `bms_tenant`
  cannot `SELECT` the hash) on the `bms_auth` pool, and continues down the
  ordinary path, so the ADR 0017 matrix and every scope helper apply
  unchanged. Every refusal is one 401 `token_invalid`; a `read_only` token
  gets 403 `token_read_only` on any non-`GET` from a global interceptor. The
  Socket.IO handshake accepts the same token. Revocation is final and is
  announced on `bms_service_token_revoked`, which drops the verify cache and
  closes the token's sockets.
- **Management.** `/api/v1/admin/service-accounts` (`GET`/`POST`,
  `GET`/`PATCH /:id`, `POST /:id/tokens`, `POST /:id/tokens/:tokenId/revoke`,
  `POST /:id/grants`, `DELETE /:id/grants/:kind/:grantId`) admits the
  database row's `admin` (any organization) or `organization_admin` (its
  writable organizations) and nothing else, a service account included
  (`ServiceAccountsAdminService.requireManager`, which also refuses a service
  account as the caller); an out-of-scope account is a 404. At most two live tokens per account, at most 365 days; each lifecycle
  write audits `service_account.*` or `service_token.*` with no secret or
  hash. The front-end half is `canManageServiceAccounts` in
  `apps/web/src/lib/admin-access.ts`, its own predicate on the
  `canManageUsers` rule.
- **Rate limits apply to both kinds.** Stage 2 keys a token request on
  `token:<id>`, so one leaked token cannot drain its siblings. The limiter
  ships in `RATE_LIMIT_MODE=shadow` (counts, never refuses); the gates before
  `enforce` are BACKLOG §5 *AGENTS.md promotion and pre-enforce gates for ADR
  0125*.

**Standing obligation (ADR 0021 decision 6).** `audit_log.payload` stores the
verbatim request body at **twelve** call sites — assets, asset-points,
locations, organizations, point-keys and RTUs, create and update each — and the
read API returns it verbatim **apart from one key**: `E7.1h` removes the acting
operator's `oidcSubject` for a non-`admin` reader (ADR 0046 Amendment 2, above).
That is an identity redaction and it narrows nothing else, so this obligation is
unchanged in force — a secret added to an audited body is still returned in
full. None of those Zod schemas admitted a credential,
password, secret or token field when checked on 2026-08-09. **Adding a
secret-bearing field to any audited request body, or to a schema behind one,
creates an audit-read exposure**, so re-run that check whenever one changes.
The obligation is on the call sites, not on one writer: there are 15
`insert(auditLog)` sites in total and 14 do not go through
`MasterDataAuditService`.

**`E7.1e` widened who this exposes to, and re-ran the check.** The reader is no
longer global-admin-only (ADR 0046), so a `payload` written against a tenant's
organization is now readable by that tenant's `organization_admin`. Re-measured
2026-08-28 across **all ~40** audit write sites, up from the twelve above:
**no site passes a secret today.** Every site added since 2026-08-09 passes
named fields rather than a body, `channels.service.ts` refuses explicitly and
records `hasSecret` instead of the secret, onboarding audits ids only, and RTU
credentials go to `rtu_connection_configs.credentials_ciphertext` under ADR 0012.

**One shape survives that check and a field-name check cannot clear it**:
`createRtuBodySchema.meta` is `z.record(z.unknown())`, an unbounded value space
recorded verbatim — tracked as `E8.5`, on the precedent that
`onboarding-redaction.ts` already scrubs `meta` "like `config`". When you re-run
this obligation, enumerate the *value spaces* as well as the field names; a
`z.record(z.unknown())` behind an audited body is a standing hole no name list
closes.

### 4.8 Shared API contracts (ADR 0030)

A response type and its schema are **one declaration**. `packages/shared/src/`
holds the type as `z.infer<typeof …Schema>`; the schema lives in
`contracts/`. Writing both by hand is how they drift, and the drift is
invisible because the hand-written type is what the compiler believes.
`tests/adr-0030-contract-derivation.test.ts` fails the build on a hand-written
response type in `index.ts` **or in any file under `src/types/`**. That
directory exists because `index.ts` reached the §4.5 cap (999 lines, one
under it, measured by `F2.24`; 970 at `6a184d48`): **a new block of
derivations goes in `packages/shared/src/types/<subject>.ts`**, as
`z.infer<typeof …Schema>` lines importing the schemas from `../contracts/`,
and `index.ts` gains one `export type * from "./types/<subject>";` line. The
test requires that line for every file in the directory — a file without it
is a set of types that has left the package — and fails when
`template-migration.ts` is missing from the walk or a file declares no
`export type X = …`, so a broken walk cannot pass as a clean one.

**A required field on an embedded schema is a fixture sweep.** `checkResponse`
(`apps/web/src/api/validate.ts`) throws in dev and test, so every web fixture
of the schema must carry a new required field or its specs fail; production
logs and passes, so a web bundle newer than its API reads the field as
`undefined`. `alarmListItemSchema` gained `severityRank` and `locationName`
(**ADR 0130**, `F4.357` PR 1) and is embedded by reference in the socket event,
`envelopes.ts` and `site-widgets.ts`; the five API producers share one
projection (`alarm-list-item.ts`, `alarmListItemColumns`), so a new column
goes there, never into one producer. Since **ADR 0131** (`F4.359` PR 3) it also carries `suppressed`,
`maintenanceWindowId` and `unsuppressedAt` (a returned alarm keeps its window
id, and a row can carry `unsuppressedAt` while suppressed again — read
`suppressed` first); `alarmSummaryResponseSchema` gains `suppressed`, and
`alarmSocketEventSchema` a fourth member, `{ type: "suppression", alarm }`.
The window contracts live in `contracts/maintenance-windows.ts`, which
exports its own `z.infer` types (`src/index.ts` is at the cap). Ship the API
before (or with) the web. `contracts/filter-options.ts` (**ADR 0132**,
`F4.361`) follows the same pattern: five plain `z.object`s and its own types.
`contracts/tariffs.ts` (**ADR 0134**, `F4.365`) does too, beside the zod-free
`tariffs/compute-bill.ts` (`computeBill`, `billedUnits`); `energyCentreSummarySchema`
and `energyViewPeriodSchema` gained a required `tariffVerify`.
`contracts/energy-features.ts` (**ADR 0133**, `F4.364`) holds the two
vocabularies (`energyFeaturesSchema`, `cardPrimaryMetricSchema`, and
`resolvedCardPrimaryMetricSchema`, which never carries `auto`) with their own
types. The location summary in `contracts/dashboard.ts` gained required
`energyShown`, `primaryMetric` (resolved) and `healthScore` (`0..1` or `null`,
set only for a `health` card), and its `totalKw` became nullable — `null` when
energy is not shown or no asset has a `kw` value, never a fake `0`.
`adminOrganizationDtoSchema` gained `energyFeatures` and `cardPrimaryMetric` as
stored (`auto` included). Since **Amendment 2** (`F4.375`) the same file holds
`setOrganizationEnergySettingsBodySchema` (both keys, `.strict()`) and its type,
and `dashboardKpisSchema` (`GET /dashboard/kpis`) carries a required
`energyShown` and a nullable `totalKw` — `null` when no location in scope shows
energy, and when a shown one has no `kw` value. Its producer,
`DashboardService.kpis()`, returns `DashboardKpis`; the sum comes from
`readEstateEnergy`, which uses the cards' own rule (`isEnergyShown`) and
population (active locations), so the ribbon equals the cards' sum for every
location that holds an in-scope asset, before the cards' 2-decimal rounding.

`contracts/ml-forecasts.ts` (**ADR 0135** Amendment 3, `E1.4a`) follows the same
pattern: plain `z.object`s and their own `z.infer` types, and **none is
`.strict()`**, because they are responses and an older web bundle must still parse
a newer API's keys. Only the model name, model version and issue time of a run
reach the wire (S3): `error_text`, `config_hash` and `rows_written` have no field.
The list row names its asset with `assetCode`, `assetRtuName` and
`assetLocationName` (ADR 0111). `FORECAST_STALE_AFTER_HOURS` (3) and
`FORECAST_MAX_HORIZON_HOURS` (64, held equal to the scorer's bound) live there,
and since `E1.4e` (Amendment 4) `pastForecastResponseSchema` (`{ asOf, buckets:
[{ t, p50 }] }`, only those two fields per hour) with `PAST_FORECAST_MAX_LEAD_HOURS`
(3) and `PAST_FORECAST_MAX_SPAN_DAYS` (366); import them, never restate them. **`forecast` is the fourteenth `widgetType`**
(`E1.4c`, migration `0159`, `contracts/forecast-widget.ts`): exactly one point,
no catalog source, and `config: {}` taken `.strict()` on the write arm. Both
template surfaces refuse it (R12), and the stock catalog spec fails a stock
template that holds one. **`anomaly` is the fifteenth** (`E1.2d`, migration
`0161`, `contracts/anomaly-widget.ts`, ADR 0135 Amendment 5): the same shape —
one point, no source, `config: {}` `.strict()`, refused by both template
surfaces — and the bound point only names the asset, so the site page does
not hide it as kW-only (ADR 0133 Amendment 2; owner ruling 2026-11-16, recorded in ADR 0135's `E1.2` build record).
**`ml_findings` is the sixteenth** (`E1.9f`, migration `0163`,
`contracts/ml-findings-widget.ts`, ADR 0135 Amendment 8 decision 13), and a
different shape: it binds **no point and no source** (both cardinalities
`{0, 0}`); its scope is its dashboard's own organization plus the one
location, asset group or asset the dashboard names. Its config is
`{ show?: "both" | "forecasts" | "anomalies", paragraph?: boolean }`, a plain
`z.object` that the write arm takes `.strict()`, with **no `.default()`** (a
default would make the schema's input and output types differ): the builder
always writes both keys, and the renderer reads `show ?? "both"` and
`paragraph ?? true`. Both template surfaces refuse it by name
(`TEMPLATE_ML_FINDINGS_MESSAGE`), no stock template holds one, and the wall
does not draw it.
`contracts/ml-anomalies.ts` (`E1.2b`) follows the `ml-forecasts.ts` pattern:
plain `z.object`s, none `.strict()`, `detector` a bounded string, and no run
field on the wire (not even the model name or version). `ANOMALY_UNUSUAL_SCORE`
(0.99), `ANOMALY_MAX_SPAN_DAYS` (31), `ANOMALY_LIST_MAX_DAYS` (7),
`ANOMALY_LIST_MAX_ROWS` (500) and `ANOMALY_MODEL_NAME` / `ANOMALY_DETECTORS`
(held equal to the Python constants) live there; import them, never restate
them.
`contracts/alarm-root-cause.ts` (`E2.3`, ADR 0136) is the same kind: plain
`z.object`s, none `.strict()`; `rule`, `strength` and evidence `kind` are
closed `z.enum`s (the web switches on them), strength is a **word** and the
schema has no number for it, and no user field reaches the wire.
`ROOT_CAUSE_MAX_CANDIDATES` (3) and `ROOT_CAUSE_ANOMALY_LOOKBACK_HOURS` (6) live
there. `ALARM_ENRICHMENT_TEXT_MAX` (2000, `contracts/operations-writes.ts`) is
the one limit for an enrichment text field: the schema, the textarea and the
root-cause fill all read it.
`contracts/ml-findings.ts` (`E1.9a`, ADR 0135 Amendment 8) is the same kind:
every object is one plain `z.object` (no intersection, no `.readonly()`, none
`.strict()`); the fact id, the kind and the paragraph `state` are `z.enum`s; a
sentence is an array of segments, and a segment is a **`z.union` of
`{ text }` and `{ assetRef }`** (two one-key objects with no shared
discriminant, so not `z.discriminatedUnion`). An asset reaches the wire only
as structured data — `assets: [{ ref, assetId, code, label, href }]` on each
card, and on each paragraph card the assets its own references were written
from — never as markup. **`code` is required** (`E1.9g`, Amendment 10 Q3; 1 to
64 characters, `bms.assets.code`), filled by `finishCard` from the same row as
`label`, and the web draws the chip from it rather than parse `label`. **The facts hash is in no schema**: it stays on the server,
and the paragraph route recomputes the facts rather than trust one from the
browser. `ML_FINDINGS_MAX_FACTS` (8) and `ML_FINDINGS_PARAGRAPH_MAX_CHARS`
(600) live there, with the two link builders `forecastFindingHref` and
`anomalyFindingHref` that the API uses to build every `href`.
`contracts/asset-health-inputs.ts` (`E1.8a`, ADR 0050 Amendment 5) is the same
kind: plain `z.object`s, none `.strict()` (parked `E1.8d`/`E1.8e` will add keys
an older bundle must still parse), the label fields a field map spread into
each row's one object, `healthBandSchema` embedded by reference; the input
`key` and `status` are `z.enum`s over `HEALTH_INPUT_KEYS` and
`HEALTH_INPUT_STATUSES`. `HEALTH_ANOMALY_CAP` (0.05),
`HEALTH_ANOMALY_BASELINE_ONLY_WEIGHT` (0) and `HEALTH_ANOMALY_CAPTION` live
there, with the two pure functions both sides call, `healthAnomalyPenalty` and
`advisoryHealthScore`, so the web subtracts from the score it shows and never
recomputes one. `contracts/health.ts` names no advisory field (the containment
test checks it), so the advisory number never reaches the copilot tool
`get_health_summary` or the metric catalog.
`contracts/degradation.ts` (`E1.5a`, ADR 0138) is the same kind: plain
`z.object`s, with no `.merge()`, `.extend()`, `.default()`, `.strict()` or
`.readonly()` and no intersection, so none of the three encodings below
applies. `daysToLimit` is `{ min, max | null }`, never one day. The window,
the 21-day floor, the 3-day recent mean, p < 0.05, the 1 to 90 day horizon,
the 200-asset cap and the two titles live there as constants.
`DEGRADATION_DRIFT_TARGETS` is a copy of `apps/ml/src/bms_ml/targets.py`, and
`tests/e1.5-degradation-containment.test.ts` holds the two equal.

**Three encodings preserve type identity and their obvious siblings do not.**
Measured on **9** conversions in the ADR's spike, each asserted against *two*
bars — strict conditional-type identity and mutual assignability — for **14
measurements** in total. They produced **3 strict
failures and 0 assignability failures**, so the strict bar is the only one that
discriminates: under assignability alone all three wrong encodings pass
silently and the package starts flattening intersections with no signal
anywhere.

- `A & B` → **`z.intersection(a, b)`**. `a.merge(b)` flattens the two into one
  object type, which is assignable to the intersection and is not it.
- `Omit<A, k> & B` → **`z.intersection(a.omit({…}), b)`**. `.omit().extend()`
  flattens the same way.
- An all-`readonly` object → **`.readonly()`**. The modifier is the thing that
  is lost, not the property types; `Date` converts fine via `z.date()`.

The check on those is a source scan for the flattening combinators in
`contracts/`, not a type test, because a flattened schema still typechecks
everywhere it is used.

**A required `unknown` property cannot be expressed.** `z.unknown()` produces an
*optional* key — Zod marks any key whose output includes `undefined` — and
there is no passing sibling: `z.any()` and `z.custom<unknown>()` behave
identically. Do not spend an afternoon on it as this repo already has. Record
the gap where the schema is, as `auditLogEntryDtoSchema.payload` does.

**Validate at the boundary; never transform there.** `checkResponse` returns the
**original payload**, not `result.data`. Zod strips unknown keys, so returning
the parsed value silently deletes any field the server has added since the
schema was written — a validator that quietly edits the data it validates is
worse than none. And **the failure direction is not symmetric**: throw in
dev/test so drift is impossible to ignore, log-and-pass in production because a
blank Control Room during an incident is a bigger outage than one wrong field.
Log **`path` and `code` only** — a Zod issue carries the received value, and
§9.6 applies to a console on a shared operations workstation exactly as it
applies to a log file.

**A vocabulary is declared once and everything else is derived from it.**
Re-export rather than restate across package boundaries:
`apps/api/src/rules/rules.schema.ts` exports the shared schema under its own
name, which is that file's own rule — *a copied enum is a copy that drifts* —
finally applied to itself.

**Where a read vocabulary genuinely must be wider than a write vocabulary,
build the wide one from the narrow one's `.options`** so the containment holds
by construction rather than by a test (§4.4). `F4.43` did exactly that —
`automationRuleCategorySchema` was `[...authorableRuleCategorySchema.options,
"electrical"]`, because migration `0022` wrote `electrical` directly and no
operator could author it. **That asymmetry is gone**, and the rule is kept here
as history rather than deleted, because the shape recurs: `F4.45` ended it not
by narrowing or widening either union but by noticing the two vocabularies were
*different axes*. So before you build one union out of another, check that the
wider one is genuinely the same kind of thing — an asymmetry that will not
resolve is often two vocabularies wearing one name.

**Before you declare a vocabulary, decide whether it is closed or open, because
they want opposite mechanisms.** ADR 0031 is the worked example, and it got this
wrong first.

- A **closed** vocabulary is one the business cannot extend without a code
  change anyway: a badge's *tone*, an operator — things the engine itself must
  understand **and cannot be told at runtime**. Declare it as a `z.enum`, back it
  with a `CHECK` if it is stored, and lean on exhaustive `switch`.
- An **open** vocabulary names *what a thing is* in the customer's world, and it
  grows with the business: a plant **domain**, a rule's **concern**, and an alarm
  **severity**. Put it in a table with a foreign key. A foreign key is
  **stronger** than a `CHECK`, not weaker — the column still cannot hold an
  undeclared value — and adding one becomes an `INSERT` a domain pack ships in
  its own seed rather than a migration and a deploy.

  A concern looks closed and is not, which is why it is listed here rather than
  above: four values have covered every rule so far, but the owner's ruling was
  *"categories should be configurable"*, and nothing in the engine branches on
  one — it is a badge, a filter and a sort key. **Whether the engine must
  understand a value is the test, not how stable the list looks.**

  **That test has a third answer, and severity is it (ADR 0032).** Severity was
  listed as *closed* above until `F4.46`, and by the test as stated it belonged
  there: the engine really does rank it, colour it, and will escalate on it. So
  the row asked for a `z.enum` and a `CHECK`, cited ADR 0031, and was building on
  a premise nobody had ruled — ADR 0031 does not mention severity at all.

  What the test misses is that *"the engine must understand it"* is a statement
  about **what the engine needs**, not about **where that has to live**. A value
  arrives unusable only if it arrives with nothing the engine can act on. Give
  the table the columns the behaviour needs — `bms.alarm_severities` carries
  `rank` for ordering and `tone` for colour — and a level declared by an `INSERT`
  arrives sortable and styled. **A vocabulary is only closed if the behaviour
  cannot be carried as data.** So before reaching for a `z.enum`, ask what the
  engine actually needs to know, and whether that is one more column.

  The practical difference is the whole point: client ask **B9** may add a fourth
  severity. Under the `CHECK` that costs a forward-only migration and a deploy;
  under the table it is one row, and the ranks are seeded 10/20/30 precisely so a
  fourth fits between two existing ones without renumbering live rows.

  **Two traps come with taking this route**, both paid for in `F4.46`. The
  *presentation* half stays closed and keeps its `CHECK` — `tone` is owned by the
  frontend and a value outside `StatusPill`'s palette renders nothing. And every
  **hand-written list** that reads the column silently goes stale: severity's
  `normalizeSeverity` was an `if` over three string literals that rewrote a newly
  seeded level to `warning` on every alarm it raised, and four SQL predicates
  matched severity codes rather than tones. Nothing in the type system pointed at
  any of them. **Opening a vocabulary invalidates every closed list that reads
  it, not only the ones the compiler can find** — grep for the *values*, not just
  the type.

  **The test's other answer is *closed*, and `widgetType` is it (ADR 0047,
  `F3.1a`).** Every example above moves a vocabulary from closed to open, so a
  reader could reasonably conclude that open is the destination and closed is the
  mistake. It is not. Run the same question — *what does the engine need to know,
  and is that one more column?* — against a dashboard widget type and the answer
  comes back differently: **what the engine needs is a React component, and no
  column holds one.** `rank` and `tone` are data; `<RadialGauge />` is code. So
  `widgetType` is a `z.enum` in `packages/shared/src/contracts/`, a
  `dashboard_widgets_widget_type_check`, and an exhaustive `switch` at the
  renderer — the mechanism this section prescribes for a closed vocabulary,
  reached through the open-vocabulary test rather than around it.

  **The metric catalog is the second closed answer, and it is the sharper one
  (ADR 0048 decision 1, `F3.35`).** A dashboard widget may bind a *named catalog
  entry* — `alarms.active.count`, `workorders.open`, `assets.health.score` —
  beside a telemetry point, because half the client mock's numbers are row counts
  and roll-ups rather than points. Run the same question against it and the
  answer is not "a component" but **a SQL query**, which no column holds either.
  An entry declared by an `INSERT` would satisfy every foreign key, the API and
  the save, and then **return nothing**, in front of an operator, with a green
  console — the blank rectangle one field over, and harder to notice, because a
  number that is absent looks like a number that is zero.

  This one also shows the *bound* that keeps a closed vocabulary small, which the
  `widgetType` example does not need. A **derived point** (`asset_points.kind`,
  ADR 0036/0037) already lets an administrator declare a new scalar by formula
  with no release. So the catalog carries only what a point cannot be — row counts
  over operational tables, and roll-ups across assets — and **a reviewer should
  refuse a catalog entry that could have been a derived point.** Closed does not
  mean "add freely by code change"; it means the release is the *only* path, so
  the list has to earn each member.

  **The discriminator, in one line: ask whether the thing the engine needs is a
  column or a component.** Since ADR 0048, a third answer sits beside
  *component*: **a query**. Both are code, and both close the vocabulary.

  What a lookup table would have bought is worth naming, because it is what makes
  this look like the ADR 0031/0032 shape: a type declared by an `INSERT` passes
  the foreign key, the API and the save, and then draws a **blank rectangle** in
  front of an operator with nothing in the console, the log or the network tab.
  That is `F4.43`'s failure through the opposite door, and worse — an unstyled
  badge is at least legible.

  **This does not make the product rigid, and the distinction is easy to lose.**
  A closed vocabulary restricts exactly one act: declaring a *kind* nobody has
  written code for. Composition stays unbounded — any number of widgets, any
  types, any points the tenant can see, every range, threshold, title, unit,
  colour, size and position. Where a request is *chart-shaped*, absorb it into
  `config` rather than into a new kind: ADR 0047's generic `chart` exists for
  exactly that, and it is the only lever that lowers the rate at which new
  widgets need a release. And **one shared palette, not one per tenant** — a
  per-organization catalog was offered at the §10 gate and declined, with ADR
  0031/0032 standing as the precedent that opening it later costs one forward
  migration.

The tell is not the current data. `assets.domain` held exactly four values
across all 148 rows, which is what a census showed and what a four-value `CHECK`
was ruled on; the roadmap had already scheduled **three domain packs**
(`E5.1`/`E5.2`/`E5.3`), so that list was known-wrong on a shorter timescale than
the roadmap itself. **Ask what the roadmap intends to add, not what the table
currently holds** — and migrations here are forward-only, so guessing wrong
costs a second one.

**Two consequences that are easy to miss when a vocabulary opens up.** An
exhaustive `switch` over it cannot stay exhaustive, so move the exhaustiveness
onto something that *is* closed — `rules-panel.tsx`'s `categoryStyle` became
`toneClass` (the unrelated `categoryStyle` in `maintenance-schedules-panel.tsx`
is still live and still correctly an enum switch), switching
on `rule_categories.tone`, so a newly seeded category arrives styled instead of
rendering the literal class `"undefined"` the way `F4.43`'s 48 badges did. And
the request schema stops rejecting unknown values, so an unknown code reaches
the database and returns a **500 where Zod gave a 400 naming the options** —
put the check back at each write boundary (`VocabulariesService`) rather than
letting the constraint be the error message.

**A vocabulary describing what a thing *is* belongs on the thing.**
`automation_rules.category` carried `electrical` for as long as migration `0022`
had been deployed, and that was never a concern — it was the *asset's* plant
domain, copied onto rows that reference it. One column holding two axes forces a
false choice, and it produced three items' worth of defects. `bms.assets.domain`
already held the fact, correctly, and unused.

**Widening a response union to make a validator pass is a scope decision, not a
fix.** `F4.43` widened one only after establishing from the migration that the
value was legitimate; the alternative reading was bad seed data, and the two
have opposite fixes. Ask which it is before editing the schema — and note that
what the database will tell you has changed: since `F4.45`,
`automation_rules.category` and `assets.domain` both carry foreign keys, but
`automation_rules.source` still has **no** constraint at all.

**`F3.21` widened one enum and added one contract file** (ADR 0090).
`onboardingChatMessageSchema.role` gained `action`, the code-written line for
each draft change the agent makes (and, since `F4.135`, ADR 0090 Amendment 4,
a `Not applied: <tool>` line for each refused draft write), so a client that knows only `user`, `assistant` and `system`
must accept it; the onboarding skill panel
(`components/copilot/onboarding-skill-panel.tsx`) is the one consumer outside
`apps/api` (`onboarding-chat-page.tsx` was retired in `F3.86`). `packages/shared/src/contracts/ai-assistant.ts` holds the
AI-assistant DTOs, and its response DTO is `.strict()` on purpose (owner
ruling 12): a key field that leaks into a response fails the parse instead of
being stripped. The DTO carries `keySet` and `keyLast4` only.

**`F3.22` extended two onboarding contracts in place** (ADR 0091).
`onboardingDraftSchema` gained `templates[]` and `assets[].template` in both
copies (`packages/shared/src/contracts/onboarding.ts` bounds length and count;
`apps/api` `onboarding.schema.ts` also refuses a variable key outside the
token grammar and the reserved `asset_code`).
`onboardingCommitResponseDtoSchema` gained `templateIds`,
`templatedAssetCount`, `templatedAssetPointCount`, `seededRuleCount` and
`dashboardCount`; it is a flat object, so no `z.intersection` or `.readonly()`
applies, and `assetIds` holds plain and templated assets alike.

**`F3.78` added the `users`, `user-grants` and `asset-group-writes` contract
files** (ADR 0089). `adminUserDtoSchema` carries `linked` (a boolean) and
`disabledAt` and **never `oidcSubject` or a password field** — the subject is
the join key and stays on the server. A user
write whose database half committed but whose Keycloak half did not answers
with a success status (create 201; deactivate, reactivate and temporary
password 200) and a `followUp`: `keycloak_enable_failed`,
`keycloak_disable_failed` or `keycloak_logout_failed`. The web screen must show
it, because retrying the same idempotent action is the repair. The other two
values ride an **error** body, where no row committed:
`keycloak_orphan_disabled_account` keeps the original error's status (the undo
failed too, so a disabled Keycloak account remains), and
`keycloak_create_outcome_unknown` rides a 502 (nothing was inserted).

---

## 5. Visual Reference

`ESKOM_SMOC.html` is the UX spec. Match it as strictly as the current
React architecture allows:

- Dark top bar, green nav, left module sidebar, KPI ribbon, dark status bar
  (the default design system, `nexus-soft`; the others are in *Design
  systems* below).
- IBM Plex font family.
- Green accent `#00A651`, status colour palette as defined in the file.
- For every new module, identify the closest original route / renderer
  before implementation (for example `R.mt` for Maintenance Kanban · Work
  Orders, `R.rl` for Rule Engine, `R.rp` for Reports).
- Match the original screen's information architecture first: sidebar
  section, page title, actions, card/table/Kanban layout, status pills,
  counts, and empty/loading/error states.
- If backend scope is smaller than the mockup, keep the same layout
  language and clearly omit only the unavailable controls/data.

Do **not** copy its string-concatenation render style. Build proper typed
React components in `apps/web/src/components/`.

Phase 5 Sprint I completed the dedicated UI/UX revisit pass. Future
completed pages should continue using the shared shell, page header,
card, status pill, and disabled command affordance language introduced in
that sprint. Every shell (*Design systems* below) reads one navigation model,
`apps/web/src/layouts/shells/navigation-model.ts`: add a navigation item there,
with its icon in `NAV_ICONS` (`shells/nav-icons.ts`), never in a shell, so scoped visibility, order and
active state stay the same in both shells.
The *Forecasts* item (`E1.4b`, ADR 0135 Amendment 3 R-e) sits in *Operations*
after *Energy Analytics*, icon `target`, for every signed-in user; the API
filters the rows, and every forecast screen says it is advisory. The
*Anomalies* item (`E1.2c`, Amendment 5 ruling 4a) sits right after
*Forecasts*, icon `circle-alert` (a notice, not an alarm), on the same terms;
every anomaly surface says advisory, and its marks use the `ink` role through
`anomalyMarkColour`, never an alarm colour. The alarm details panel's
*Possible causes — advisory* section (`E2.3`, ADR 0136 decision 6) follows the
same rule: its *Advisory* pill is the Anomalies page's
(`StatusPill tone="info"`), and everything else in it is `ink` or neutral —
strength is a word, never a severity colour or a number.
The *Findings — advisory* card (`E1.9`, ADR 0135 Amendment 8 decision 1)
keeps the same list language, since the mockups have no such screen: one
`SectionCard` per organization, the *Advisory* `StatusPill tone="info"`, the
*AI summary · advisory* box (`E1.9g`, Amendment 10: `bg-info-wash`,
`border-info-line`, the bot mark, a headline, points and a muted note) in the
info tone, and `ink` text — never an
alarm or severity colour, and a limit line names its rule, never the rule's
severity. The `ml_findings` widget is **builder palette only**: no stock
template, no template surface, and it is **not drawn on the control-room
wall** (`DashboardLiveCanvas`'s `wall` prop drops it; the `forecast` and
`anomaly` widgets still draw there); the compact card is on the organization
page and the site page body, not the wall either. On the organization page
the order is the cost chart, *Findings — advisory*, *Asset health*, *Bad
actors — advisory*, then the load trend (Amendment 10 Q5); on the site page
*Findings* stays above *Bad actors*.
The *Bad actors — advisory* card (`E1.8c`, ADR 0050 Amendment 5 decisions 4–6)
keeps it too: a `SectionCard` with no pill in its header; the *Advisory*
`StatusPill tone="info"` sits on each anomaly row and beside the caption, and
the *Lowest health score* tab, which holds rule scores, carries **no** pill and
says *Rule score only. Not advisory.* Every ML number on the asset health card
and under the donut says *advisory* with the same pill, comes after the rule
score and never replaces it, and uses no band, alarm or severity colour.
The degradation surfaces (`E1.5b`, ADR 0138) keep the same posture. The two
titles are *Degradation — advisory* (the section) and *Trending toward a limit
— advisory* (the card, after *Bad actors — advisory*, never on the wall). The
estimate is named **Time to limit (trend)** and carries the label *Estimated*,
the *Advisory* `StatusPill tone="info"` and the line *A trend from the last 28
days, not a failure prediction.* **No screen says "remaining useful life"**;
the estimate is never a failure prediction. Nothing is drawn when the answer is
empty, pending or failed, and the schedule note is display only.

A **locked entry the user must still be able to reach** (`F4.164`, the top-nav
Settings entry for a non-administrator) is the one exception to
`DisabledCommandButton`: that component sets native `disabled`, so it takes no
focus and a screen reader never announces why. Render such an entry as a
`button` with `aria-disabled="true"`, its reason in an `sr-only` sibling
referenced by `aria-describedby`, and text at 3:1 or better on its ground.
A collapsed sidebar or rail link shows only its icon and is named by its full
label (`aria-label` and `title`); since `F4.348` (ADR 0118 Amendment 4) the
icons replace the letter codes and `COLLAPSED_LABEL_OVERRIDES` is retired. A new
item takes a Lucide key in `NAV_ICONS` (keyed by label) that no other item uses;
L1–L9 in `apps/web/src/layouts/app-shell.spec.tsx` gate it over
`navIconEntries()`, hidden items included.
A button that is disabled while its own action pends changes its accessible
name while it pends ("Save" → "Saving…"; the `aria-label` when the button has
one) and carries `aria-busy` on that flag. A per-row button keys the pending
name on the mutation's `variables`, so only the running row changes. A button
disabled only because a sibling action pends keeps its name and is declared
with `data-pending-bystander="<flag>"`; the allowed markers are an exact list in
the gate. `tests/f4.164-pending-buttons-aria-busy.test.ts` (keyed on the label)
and `tests/f4.168-pending-disabled-buttons.test.ts` (keyed on `disabled`) enforce
it, sharing `tests/support/pending-button-scan.ts`; the `F4.168` gate docblock
lists what they do not cover.

**The canvas-colour question is resolved** (**ADR 0074**, `F3.28`,
2026-09-24): the light canvas above stays the default, and it is not open for
reconsideration inside a feature row. The user-selectable dark theme shipped as
its own row with its own ADR, `F3.65` (ADR 0078, closed 2026-09-29 in `F3.65a`,
`F3.65b`, `F3.65c`) — the colour-token layer, the stored choice, the dark
palette and the switch; see *Colours are role tokens* below.
This closes the `docs/BACKLOG.md` §5 *Reference layout language* gate that
`docs/ux/ion-exchange-reference-alignment.md` §3.3 recorded as blocking
`F3.28`; that document's mapping in §3.2 records the other seven parity
affordances `F3.28` delivered against the client's reference dashboards
(the Active Alarms rail, the breach value in alarm text, the KPI "vs
yesterday" deltas, the state legend, the Diagram/List toggle, the per-class
health strip, the Key Parameters gauges and the footer ribbon) — read it
before building a further reference-parity screen. The domain-first
navigation IA gap that same document names (§3.3, `F3.29`) is still open;
since **ADR 0130** (`F4.357`) the alarm bar is the "alarm bell in every shell"
of ADR 0118 decision 6 and delivers `F3.29`'s alarm-count badge, so `F3.29`
keeps only the site selector and the role subtitle.

**Colours are role tokens** (**ADR 0078**, `F3.65a`–`F3.65c`, 2026-09-28/29).
The vocabulary is the 52 roles in `apps/web/src/index.css` — RGB-channel CSS
variables under `:root` (light) and `:root[data-theme="dark"]` (the default
colour profile), plus one light and one dark block per other profile (see
*Colour profiles* below), mapped in
`apps/web/tailwind.config.js` as `rgb(var(--role) / <alpha-value>)`. The
Tailwind `colors` hold only the roles plus `transparent`, `current` and
`inherit` — the stock palette and `bms.*` are gone, so a stock class emits no
CSS. A call site names a role (`bg-surface`, `text-ink-muted`,
`border-critical-line`, `text-on-dark/70`), never a hue:

- **No stock palette or `bms-*` class, hex literal, `rgb()`/`hsl()`/`oklch()`
  literal, `dark:` variant, named colour or `prefers-color-scheme` anywhere in
  `apps/web/src`.** Palette, hex and colour functions are hard zeros, each
  named by file (R20, R21, R22 in `tests/f3.65-colour-roles-gate.test.ts`). A
  surface that needs a different treatment in dark gets a role, not a `dark:`
  class. A new role needs a light value, a dark value and a contrast pair in
  `tests/f3.65a-colour-contrast.test.ts`; the dark allowlist there holds only
  the formula editor's selected-text pairs.
- **The eight `series-1` … `series-8` roles colour trend strip points and chart
  series** (ADR 0078 Amendment 4, `F4.306`): a trend strip stores them by name
  in the widget config, `accent` stays its default. A chart takes them through
  `lib/chart-theme.ts`: the actual palette starts at `series-1` (`F4.341` A5c),
  and the past-forecast and live-forecast palettes (ADR 0135 Amendment 4,
  `F4.377`) use the spare roles. `tests/f3.65a-colour-contrast.test.ts` gates
  them at CIEDE2000 ≥ 20 from `warning` and `critical` and ≥ 10 from each other,
  in each theme and every profile (`colour-safe`'s members also in
  `tests/f4.346-colour-safe-series.test.ts`), so the gate guards chart lines and
  bands as well as strip points.
- **A forecast chart's first actual, past and live colours are each CIEDE2000
  ≥ 20 apart, in every profile and theme** (`F4.381`, the owner's ruling of
  2026-11-16). `forecastRoles` in `lib/forecast-colours.ts` picks the roles in
  code, with no token change, so `series-2` / `series-3` are the past / live
  colours only where they hold (`tests/f4.381-forecast-colours-distinct.test.ts`).
- **A named state paints with `ok` / `ok-strong`, never `accent`** (ADR 0110
  decision 3, `F4.310`): normal, ok, healthy, running, energised, closed, good,
  sent, ON — the status pills, the widget `ok` tone, the map `healthy` pin, the
  schematics and the mimic. `accent` is the brand only (buttons, links,
  selection, categories, quantities such as a load bar); on the chrome the brand
  is `accent-on-chrome` (the wordmark). `tests/f4.310-ok-state-gate.test.ts`
  refuses a state `case`, key or comparison that paints with an `accent` class.
- **Text on an opaque `bg-accent` fill is `text-on-accent`**, never
  `text-on-dark`: the dark accent is `#3DCD58`, and white on it is 2.09:1.
  White on chrome (header, footer, the green nav) is `on-dark`.
- **An opacity modifier on a role class must be a Tailwind scale step**
  (`/70`, `/60`) or an arbitrary `/[.72]`; `/72` emits no CSS.
- **JSX-owned SVG paints with `fill-*` / `stroke-*` role classes**, never a
  `var()` in a presentation attribute. A status helper returns a **whole
  literal class string** (`"stroke-critical"`), never one built by
  concatenation — Tailwind's scanner and the gate both read literals only.
- **Canvas and library colours read the roles through one resolver**,
  `resolveRoles` in `apps/web/src/lib/theme.ts`, reached through the store
  (`useThemeRoles()` or `currentRoles()` in `apps/web/src/stores/theme-store.ts`). ECharts takes the theme object from
  `lib/chart-theme.ts` and sets its series colours from the roles; Leaflet
  `pathOptions` and the CodeMirror theme read roles too. No other file calls
  `getComputedStyle(document.documentElement)` (gate G3 in
  `tests/f3.65c-theme-gates.test.ts`). A memo over colours must depend on the
  roles, or it keeps the old theme after a switch.

The theme is per browser: `localStorage["bms.theme"]`, read by the inline
script in `apps/web/index.html` before the first paint. Only `"dark"` gives
dark; light stays the default (ADR 0074). The switch is the sun / moon
**Theme** group in the header's user area (`components/theme-switch.tsx`): it
calls the store's `setTheme`, which sets `data-theme` without a reload and
writes `"light"` or `"dark"`. There is no "System" choice and no `matchMedia`.

**Colour profiles** (**ADR 0110**, `F4.310`, 2026-11-05; per organization at
first, since **ADR 0118** decision 8 the user's, else the organization's, else
the portal's, and thirteen closed names since `F4.346`). Each role is **fixed** (`FIXED_ROLES` in `apps/web/src/lib/theme.ts`:
the alarm and state roles, `ok`, `ok-strong`, `simulated-ink`, `on-dark`,
`scrim`) or **changeable** (`PROFILE_ROLES`: the neutrals, the accent family,
`accent-on-chrome`, the chrome, `on-accent`, `focus`, `series-*`). A profile
`<name>` is two `index.css` blocks,
`:root[data-profile="<name>"]:not([data-theme="dark"])` and
`:root[data-profile="<name>"][data-theme="dark"]`, that set every changeable
role and no fixed one; the default `nexus` is the base blocks and has none.

- **A new role goes into exactly one list** (`tests/f4.310-role-lists.test.ts`),
  and a changeable role needs a value in every profile block
  (`parseProfileBlocks` in `tests/support/colour-tokens.ts` fails closed).
- **Every profile holds the default's pairs** in both themes
  (`tests/f3.65a-colour-contrast.test.ts` Q0–Q5) with only the `CARRY_OVER`
  entries (the default's failures a fixed role or a WCAG exemption causes; the
  brand-green entries never carry over), S1/S2, `accent` and `accent-strong`
  ΔE2000 ≥ 20 from `warning` and `critical`, and `accent` ≥ 12 from `info` and
  `simulated-ink`; since ADR 0118 Amendment 1 A4, `accent` clears every alarm
  role in both themes. A new profile is a contract change
  (`colourProfileSchema`), an ADR 0118 amendment, and a migration that widens
  the three CHECKs (`bms.organizations`, `bms.portal_settings`, `bms.users`;
  a frozen migration keeps the list it shipped, `0137` holds the live ones).
- **No `data-profile` variant** (`[[data-profile=…]_&]:`, `data-[profile=…]:`)
  — a profile recolours through role values only (R4f2).
- **`data-profile` follows `/auth/me`.** Every `fetchCurrentUser` answer sets it
  through the theme store (`setProfile`; `nexus` removes it) and caches it in
  `localStorage["bms.profile"]`; the boot script applies the cache only with a
  stored session, and `clearSession` removes it, so the sign-in page shows the
  portal default (`bms.portal-appearance`, from `GET /public/appearance`).
  `currentRoles()` caches by theme, profile **and** design system.

**Surfaces are named, not spelled** (**ADR 0085**, `F3.71`, 2026-09-29). The
app has two surface styles, chosen per browser beside the theme: **Neumorphic**
(the default — shapes raised from or pressed into the `canvas` by soft shadow
pairs) and **Flat** (the `ESKOM_SMOC.html` look). A call site names what a
shape is with one of the `surface-*` classes in `apps/web/src/index.css`
(`surface-raised` for a card, `surface-pressed` for a well or a drawing's frame,
`surface-field` for every input / select / textarea, `surface-button`,
`surface-button-primary`, `surface-tab`, `surface-segment`, `surface-table`,
`surface-dialog`, `surface-pill` …) and never spells a surface as colour
utilities:

- **No `bg-surface` + `border-line` card and no `rounded border` field** in a
  class string (V1, `tests/f3.71-surface-card-ratchet.test.ts`, exact with its
  allowlist), and **no `surface-*` class beside** `bg-surface`, `bg-well`,
  `bg-well-deep`, `border-line`, `border-line-strong` or a `shadow-*` — a
  `disabled:bg-well` included; use `disabled:opacity-60` (V3). Tone utilities
  (`border-critical-line`, `text-warning-ink`, `after:bg-*`) are content and stay.
- **A new `surface-*` class has a neumorphic base rule and a
  `:where([data-surface="flat"])` rule** that resets every property the base
  rule sets (V4, V7), its state rules are `:where(:hover)` so a call-site tone
  still wins (V8), and it is used (V5) — all in
  `tests/f3.71-surface-gates.test.ts`, with the boot-script and token cases.
- **Shadows are tokens** (`--shadow-raised` …) built from role variables only,
  in their own `index.css` blocks keyed on `:not([data-surface="flat"])`; no new
  colour role. The chrome (header, green nav, footer) stays flat in both styles;
  schematics, maps, the mimic scene and charts keep their own drawing inside a
  `surface-pressed` frame. Text on the neumorphic card ground (`canvas`) uses
  `ink-muted`, `critical-ink` and `accent-strong`, not `ink-faint`,
  `critical-ink-soft` or bare `accent`.

The choice is `localStorage["bms.surface"]`, read by the same inline script as
the theme: only `"flat"` gives Flat. The **Surface** group beside the theme
switch (`components/surface-switch.tsx`, over the shared `PreferenceSwitch`)
writes it and sets `data-surface` without a reload.

**Design systems** (**ADR 0118** and Amendments 1–4, `F4.341`, `F4.346`,
`F4.347`, `F4.348`, 2026-11-09/10). Five closed names in `designSystemSchema`
(`packages/shared/src/contracts/design-system.ts`): `nexus-soft` (the default,
the look before ADR 0118), `enterprise-flat`, `swiss-grid`, `bento-ops`,
`control-room-dark`. A design system is a set of **design token** values (type,
spacing, shape, the four icon tokens) plus one **shell**; it **never sets a
colour role** — colour is the profile's, and the alarm roles stay fixed in every
one (decision 7). It resolves user > organization > portal, as the profile does,
and `data-design` on `<html>` carries it (`nexus-soft` removes it), cached in
`localStorage["bms.design"]` and removed at sign-out.

- **Tokens, not utilities.** Text size, leading and spacing go through the
  tokens in `apps/web/src/lib/design.ts` (`TEXT_STEPS`, `LEADING_STEPS`,
  `SPACE_STEPS`, `DESIGN_TOKENS`, `ICON_TOKENS`); a raw size or spacing utility
  is a hard zero (`tests/f4.341-type-spacing-gate.test.ts`). Each design system
  defines every token in both surface variants
  (`tests/f4.341-design-tokens.test.ts`); its explicit rules are
  `:where(html[data-design="<name>"]…)`, so they keep one class of specificity
  (`tests/f4.341-design-systems.test.ts`).
- **One type rule set** (Amendment 1 A6, `tests/f4.341-type-rules-gate.test.ts`):
  labels ≥ 12px in sentence case with no tracked capitals, weights 400/500/600
  only, the 4px spacing scale, wall text ≥ 16px, at most two families, and every
  `--font-num` face proven tabular. Fonts are self-hosted `@fontsource` files
  (`tests/f4.341-fonts.test.ts`); no run-time font call.
- **The accent allow-list** (Amendment 1 A5,
  `tests/f4.341-accent-allowlist.test.ts`): `accent` paints the primary button,
  the focus ring, links, a selection and the wordmark only. A new `index.css`
  rule naming `accent` goes on `ALLOWED_RULES` with its reason; a new opaque
  `bg-accent` site changes `ACCENT_FILL_FILES`' exact counts; no chart series
  is `accent`.
- **Boards change spans from a fixed table only** (`apps/web/src/lib/board-spans.ts`,
  `tests/f4.341-board-spans.test.ts`), never free placement.
- **Two shells over one navigation model** (`SHELL_OF_DESIGN` in `lib/design.ts`,
  `tests/f4.341-shells.test.ts`): `sidebar` (`nexus-soft`, `enterprise-flat`,
  and `swiss-grid` / `bento-ops` as token-only skins, held by
  `tests/f4.346-nav-skins.test.ts`) and `rail` (`control-room-dark`), both under
  `apps/web/src/layouts/shells/`. Both collapse through `useCollapsibleNav`
  (stored under `bms-sidebar-collapsed` / `bms-rail-collapsed`); at ≤ 767 px
  (`SHELL_RAIL_MAX_WIDTH`) the collapsed bar keeps a 64 px slot and the expanded
  one lies over the page and closes on navigation. Every item carries its Lucide
  icon (`NavIcon`, `currentColor`, the design system's icon tokens,
  `tests/f4.348-nav-icon-tokens.test.ts`). The page body is portalled into the
  active shell, so a shell swap never remounts the page.
- **The chrome header never runs past the screen** (`F4.347`): the user, Theme,
  Surface, Appearance and Logout fold into one Menu (`HeaderMenu` in
  `shells/shell-header.tsx`) at ≤ `HEADER_FOLD_MAX_WIDTH` (767 px) in the
  sidebar shell and ≤ `RAIL_HEADER_FOLD_MAX_WIDTH` (1279 px) in the rail; the
  width is the viewport less the docked Copilot's push, read from
  `useShellModel` (no `matchMedia`, F3.65 R16). A new header control goes into
  both the row and the panel.
- **One Appearance panel at three levels** (the portal tab under Reference
  Data, `/admin/organizations`, the header's Appearance): a choice previews the
  whole page, the shell included (`previewDesign`), Cancel restores, Save writes
  and re-reads `/auth/me`; "Inherit" writes NULL except at the portal level.
- **The one alarm animation** (**ADR 0130** decision 9, clarifying decision 7):
  the alarm bar's critical count and the new-alarm popup's header blink
  (`alarm-bar-blink`, a 1 s step in `index.css`, a static double outline under
  `prefers-reduced-motion`) while an unacknowledged critical alarm is unseen.
  It is part of the bar, identical in every design system; no design system may
  change, remove or add to it, and decision 7 (no design system adds a glow,
  blur or animation to an alarm state) still holds for every other alarm
  surface. It is plain CSS, not a Tailwind animation
  (`theme.extend.animation` stays the four `mimic-*` utilities).
- **Every page clears the alarm bar** (ADR 0130 decisions 1, 14, 19): its
  height is `--alarm-bar-h` (3rem); the shell roots and the wall root carry
  `alarm-bar-clearance`, and the Copilot launcher and window sit above it. A
  new full-screen surface uses the same class, never a `pb-[…]` utility;
  `tests/f4.357-alarm-bar-gate.test.ts` holds the mounts.
- **A new design system** is a contract change, an ADR 0118 amendment, a
  migration (the `design_system` CHECKs), a `SHELL_OF_DESIGN` entry and a full
  token block in both variants; the gates above cover it once it is in the
  contract.

---

## 6. Out of Scope for the Current Sprint

These are intentionally deferred. Do not implement them yet:

- **Multi-tenancy and row-level security are delivered** (**ADR 0043**,
  `E7.1a`–`E7.1d` and `E7.1g`) — organization-scoped RLS under `FORCE` on the decision-5
  table set, a `bms_tenant`/`bms_fleet`/`bms_auth` role split, org-scoped
  notification channels and rule identity gated by
  `canManageNotificationChannel`, and (`E7.1d`, PR #180) the `F3.8` admin UI
  split: both notification screens gate on `canManageNotificationChannels`
  rather than on `isMasterDataAdmin`, the create form carries an organization
  picker, and both tables name the owning tenant. `E7.1g` (Amendment 6, PR
  #185) closed what that screen exposed: a fleet-managed channel's `error` is
  redacted in a tenant's delivery ledger while its `channelCode` is not — see
  §4.7. `E7.1e` (**ADR 0046**, PR #188) widened the third gate: an
  `organization_admin` reads its own organizations' `bms.audit_log` rows, and
  never a `NULL`-organization row — neither pre-`0048` un-attributed history
  nor a platform event. `E7.1h` (Amendment 2, PR #191) closed what that
  widening exposed, on the Amendment 6 pattern: the same projection nobody
  re-read carried the acting operator's `oidcSubject` to the tenant, so a scoped
  reader now sees `actorEmail` and never the subject. `E8.6` (Amendment 3, PR
  #194) then followed that value into a second table — `rule_executions.trace`
  named its evaluator to every reader of `GET /rules/executions`, a route with
  no role gate at all — and removed it for anyone below `admin`. All three are
  one rule on three triggers; see §4.7. **Still deferred:** org-level **read**
  RBAC on
  `bms.audit_log` **for `location_admin` and `asset_group_admin`** — ADR 0046
  lifted ADR 0021's deferral for `organization_admin` alone, and decision 4
  keeps those two refused permanently rather than pending, because their scope
  is *sub*-organizational while an audit row carries an organization and
  nothing finer; attributing pre-`0048` history is a backfill with its own row
  and its own ADR (decision 2's consequence); per-organization SMTP relays
  (decision 13 — the
  ADR 0012 credential-store mechanism already exists, not wired to it),
  white-label branding per tenant, a `platform_admin` rung above `admin`
  (decision 2 — two named `admin` accounts express the distinction instead
  of a new role), and `telemetry.*`
  row-level security (decision 9 — no `organization_id` column, no policy;
  isolation stays application-layer through `readableAssetIds`, deliberately
  and permanently, not merely "not yet")
- **The device-timestamp question is decided and delivered** (**ADR 0061**,
  `F4.57`, PR #413) — and it was **not** decided by clamping. `time` is now the
  ingest **receive** time for every row, and a nullable
  `telemetry.point_values.device_time` records what the device claimed,
  **unclamped**, so the skew stays measurable rather than corrected away. Of the
  three answers `F4.37` named, the owner took "record both": a forward-only
  clamp leaves a lagging device silently omitted by every recency query, and
  substituting past a bound discards the device's own ordering. Ruling 4 and
  **ADR 0016 Amendment 5** extend it to the `F1.10` disk buffer — a segment line
  carries a required `rx`, so a replayed sample keeps its original arrival and
  replay stays idempotent.

  Two things it deliberately did **not** do. Rows written before migration
  `0069` keep the device clock in `time` and carry `device_time IS NULL`;
  nothing marks that boundary but the migration's own timestamp (ruling 2, over
  10 million rows). And **the clocks are still wrong** — `device_time` makes the
  skew visible, it does not fix any device.

- **Widening the enabled RTU set is still out of scope**, and ADR 0061 does not
  change that. The four RTUs held out are held for measured reasons — two with
  dark meters (`F4.58`, closed 2026-09-26: an enabled station's dead register now
  shows as `dark` on the ingest health body and logs `readings absent`), two
  whose rows landed outside every dashboard window —
  and enabling one takes its assets from simulated to dead. Receive-time
  stamping does make the second pair *able* to land inside a window at last, so
  the case for re-measuring is stronger than it was; the decision is still an
  evidence question `packages/db/src/ingest-enabled-set.ts` owns. Re-measure
  with `apps/ingest/scripts/fleet-probe.mjs`; do not widen the set unprompted.
- MFA (`F4.13`) / SSO / AD federation, self-service sign-up and identity
  governance (access reviews, approval workflows, SCIM). **Account
  administration through the Keycloak Admin REST API is promoted** (ADR 0089,
  `F3.78`); a password email, a reassign route for a deactivated user's report
  schedules and an asset-group delete are not built. **App-issued
  service-account tokens with expiry and revocation are not identity
  governance** (ADR 0125 Q13, `F4.17`; §4.7) and are in scope; Keycloak
  client-credentials service accounts, token IP allow-lists and an
  expiry-warning notification stay out
- Real protocol adapters for SNMP, OPC-UA, REST polling, DCS. **Modbus
  TCP (read only) left this list with ADR 0141 (`F1.2`, 2026-11-22)**; Modbus
  RTU direct serial and any Modbus write stay out (ADR 0141 Q2; `F3.12`).
  **BACnet/IP (read only, with COV) left it with ADR 0143 (`F1.3`,
  2026-12-03)**; BACnet writes stay out (`F3.12`), and BACnet discovery (Who-Is
  or an object-list scan) is not built.
  The **MQTT PHE ingest pilot is promoted for five RTUs** (ADR 0007 as amended
  2026-08-22), and **ADR
  0016 is promoted in full, §6 commit 4 included** (2026-08-14): the
  `IngestAdapter` interface, the host that supervises it, and the MQTT adapter
  ported onto it are all on `main`, and the legacy entry point is deleted.
  **That is the whole of what is in scope** — the boundary moved from commit 2
  to commit 4, and it did not widen: commit 4 removed a second entry point
  rather than adding capability. Each *further* protocol
  implementation stays deferred until it has **its own ADR**, which settles the
  protocol library where one is needed (licence, maintenance, transitive
  footprint) under §9.4. A protocol that happens to need no library — a REST
  poller on Node 20's global `fetch`, say — is **not** thereby ungated: the ADR
  is required unconditionally **under §10**, which is what moves scope, with
  §9.4 additionally applying wherever a dependency is involved. The dependency
  question is only one of the things the ADR answers. Nor is a new adapter cheap: it is an
  `apps/ingest/src/adapters/` file, a `registry.ts` key, an `INGEST_PROTOCOLS`
  entry where one is missing, a spec/test pair passing `runAdapterContractTests`
  (ADR 0016 §7) — **and that ADR**. Mechanical ease is not permission
- **ADR 0016 §6 commits 3 and 4 stay human-gated.** Commit 3 was the parallel
  run against the **live PHE pilot** and the cutover that followed it; running
  the host against a production deployment is not made in-scope by the ADR
  having been accepted. Both are done, on 2026-08-06 — the gate being satisfied,
  not removed, and it does not generalise to commit 4. **The record is uneven and
  should be read as it is:** the repository owner explicitly instructed *the
  cutover* (PR #19). The *parallel run* was performed inside a broader "bring the
  pilot up" request that never named §6 commit 3, so nothing in git authorises it
  specifically. It was read-only against a database the same request had just
  populated, which is why it did not read as the gated act — but the gate names
  the whole of commit 3, and an agent should treat "it was part of what I was
  already asked to do" as a weaker warrant than an instruction. **Commit 4 is now
  also done — 2026-08-14, PR #30 — and its gate was satisfied the way the gate
  asks.** ADR 0016 Resolved decision 4 required a *named owner*, not merely an
  instruction: the repository owner named themselves, and **ADR 0016 Amendment 3
  records it**. Worth keeping as the worked example of the distinction, because
  it nearly went the other way here: an agent asked to "start `F1.1`" has cleared
  *unprompted*, which is the weaker of the two things this bullet requires, and
  the owner still had to be asked for separately. Both gates are **satisfied, not
  removed** — a future §6-shaped step against a production deployment is gated
  again from scratch
- Template content sections whose consumer does not exist yet. **ADR 0019
  promoted the content model, and it is deliberately partial** — a section is
  contracted only as far as something on `main` can consume it. **One** thing
  stays closed, and it reopens when its consumer lands:
  - `optimisation` — **rejected** by the validator, not accepted untyped.
    Needs `E1.6`

  **`dashboards` left this list on `F3.1a` (ADR 0047)** — it was *"ordered point
  keys only; no widget types, no layout, no sizes"*, and the widget vocabulary
  that was missing now exists. `TemplateDashboardView` carries `widgets[]`, each
  typed and each carrying `pointKeys` the same content cross-check walks. **This
  is the third of the five reopenings ADR 0019 predicted**, after `kpis` (`F2.3`)
  and `alarms.philosophy` (`E2.1`).

  **`health` left this list on `E1.3` (ADR 0050, 2026-08-30)** — the fourth of
  the five, and the one whose blocking item turned out to be wrong rather than
  merely unbuilt. This entry said *"Needs `E1.1`"*; the client's 2026-08-22
  answer retired that edge, because the go-live score needs no model. The
  five-input SOW §4.3 score that does still need `E1.1` took its own row,
  `E1.8`. The section carries `weights` and `bands` and nothing that computes —
  ADR 0050 decision 1 keeps aggregation outside the formula, so `bms-calc-v1`
  is untouched.

  **It has a tab since `F4.355`** (ADR 0038 Amendment 7, 2026-11-11): the
  eighth, after Maintenance. The rest of this paragraph is the record of the
  time it had none.

  **It reopened at the schema only, and had no tab.** ADR 0050 Amendment 1
  decision 5 scoped `E1.3` to the score surfaces rather than to a tab of its
  own, so `health` is writable by the API, carried through
  `mergeTemplateContent` byte for byte, and edited by nothing in the authoring
  UI. **`health` used to share that class with `maintenance`, and no longer
  does.** ADR 0038's count moved five → six on `F3.1e` and **six → seven on
  `F2.19` (2026-09-04, Amendment 5 Part B)**, which gave `maintenance` a tab —
  so `health` was then alone in the writable-but-tabless class, and the sentence
  that used to describe it by analogy has nothing left to point at.
  `optimisation` is the one section still refused outright. An **eighth** tab
  was an ADR 0038 amendment, not a side effect — and Amendment 7 is that
  amendment, so `optimisation` is now the only section with no tab.

  What is **not** open, and is the more useful half of this entry. **`F3.1b`,
  `F3.1c` and `F3.1e` are all done** (2026-08-29): `dashboards` has a tab in the
  template authoring screen and the count is six, under ADR 0038 Amendment 4 —
  so this bullet no longer holds `dashboards` out of the tab strip; the API
  reads and writes the three tables; and all four widget types draw — **five
  since `F3.35`, and the fifth is the exception to this sentence**: `table`
  requires a catalog source, a template cannot express one, so it draws on a live
  dashboard and is deliberately not template-authorable (ADR 0048 Amendment 1).
  The count
  is still changed by amending ADR 0038, never by editing a gate, and there are
  **three** gates rather than the one this bullet used to name; see §2
  *Template authoring*.

  **`F3.1d` closed 2026-08-30 and the `F3.1` umbrella with it**, which discharges
  the last sentence this bullet held open — *"no route assembles a stored
  dashboard into a page"*. One does: `/dashboards` lists what a viewer may open
  and `/dashboards/:slug` lays the widgets on the grid and binds each to its
  points. **Only one of the two consequences this bullet warned about is
  discharged, and the distinction matters**: a `bms.dashboards` row created
  through the API now has a viewer, but **an authored *template* widget still
  reaches no screen**. The viewer renders rows that already exist in
  `bms.dashboard_widgets`; nothing converts
  `asset_templates.content.dashboards[].widgets[]` into one, and that conversion
  is `F3.2`. *(That sentence read "which is `⬜`" until 2026-09-17: `F3.2`
  closed under [ADR 0067](docs/adr/0067-per-asset-default-dashboards.md),
  PR #463, so the second consequence is discharged too — see the
  *Configurable dashboards* row in §2.)* ADR 0047 Amendment 4 drew the
  boundary in as many words —
  *"It is not `F3.2`. … The viewer renders rows that already exist."*
  **Nothing in the ADR 0019 tier list is held open by `F3.1` any longer**;
  `optimisation` is the one that remains, blocked on its own row. (`health` was
  the other until `E1.3` reopened it on 2026-08-30 — see above.) ADR 0047 decision 6's boundary was unchanged by the closure: `F3.2`,
  `F3.28`, `F3.32`, `F4.41` and the §5 dark canvas all stayed out. *(That
  sentence read "stay out" until 2026-09-24: `F3.28` closed under ADR 0074 —
  the light canvas stays the default and the dark-canvas gate is resolved,
  with the user switch as its own row, `F3.65` — while `F4.41` is still out.
  It also named `F3.32` until 2026-10-10, when that umbrella closed and its
  five open items moved to `F3.80`–`F3.84`.)* **Three of
  those are not §6 items and must not become ones** — `F3.2`, `F3.28` and
  `F3.32` are deferred backlog rows whose `F3.1` blocker this closure clears,
  and `F4.41` waits on a second frontend rather than on `F3.1` at all

  `alarms.philosophy` **left this list under ADR 0034** (`E2.1`): `skill` is
  now checked against `bms.alarm_skills` rather than accepted as free text,
  and `cause`/`impact`/`action` were never closed to begin with. Its
  remaining three enrichment fields (affected assets,
  energy/water/production impact, ETR) are **not** newly opened by this —
  they describe a *live alarm instance*, not an asset class, and stay off the
  template contract permanently, not merely until a consumer exists. Do not
  add them.

  **The reason is the boundary, not the plumbing, and this bullet used to say
  otherwise.** It carried a parenthetical — *"ADR 0034 §Context: no
  `automation_rules` row links back to the `TemplateAlarm` it may have come
  from"* — which was true when ADR 0034 was written and **false since
  2026-09-07**: `E2.4` (ADR 0058, migration `0067`) added
  `source_template_id`, `source_template_version`, `source_alarm_code` and
  `seeded_baseline`, so a seeded rule now names the exact entry it came from.
  The conclusion does not move, because it never rested on that premise: a
  template describes a **class**, and a class cannot carry one instance's
  affected assets, impact figures or ETR. The sentence is corrected rather
  than deleted because an agent that reads only the old parenthetical would
  conclude the fields are now openable, which is the opposite of the rule.
  Found while drafting ADR 0059 (`E2.2`), which had to work around it.

  `kpis.expression` **left this list under ADR 0036** (`F2.3`): `dialect`
  widened from a locked `"unvalidated"` literal to `z.enum(["unvalidated",
  "bms-calc-v1"])`, and `"bms-calc-v1"` triggers real parsing — grammar,
  whitelisted functions, and a `{pointKey}` cross-check against `pointKeys`
  (`packages/shared/src/calc-dsl/`, see §2 *Calc DSL*). Existing
  `"unvalidated"` rows keep validating exactly as before; nothing forces a
  re-save.

  **`F2.4` (ADR 0037) landed the evaluator** this paragraph used to defer:
  `packages/shared/src/calc-dsl/evaluate.ts` computes a value from a parsed
  expression against resolved inputs, and `apps/api/src/calc/` (see §2 *Calc
  engine*) decides what "the current value of `{X}`" means per formula —
  latest fresh sample within `max_input_age_seconds` on a NOTIFY batch
  (streaming) or on a self-scheduling interval (scheduled) — with
  null/stale-input and divide-by-zero both refusing rather than writing.
  **Still true of the code, and permanently true of `bms-calc-v1`**: a
  derived `template_points.formula` may reference measured points only, never
  another derived point. **What changed on 2026-09-04 is why.** ADR 0037 had
  declined to decide chaining, and `F2.8` was blocked on that same undecided
  question. **ADR 0055 decided it** — for a *new* dialect, `bms-calc-v2`,
  repealing ADR 0036 decision 7 rather than narrowing it, and taking on the
  dependency ordering and cycle detection that repeal costs. `v1` keeps its
  exact meaning forever (ADR 0055 decision 3): a `v1` formula never gains a
  cross-asset reference and never loses a refusal, so every rule in this
  paragraph is the live specification of `v1` and not a temporary state.
  **ADR 0055 shipped on 2026-09-05 (`F2.9`), and `F2.8` shipped on it on
  2026-09-06** — the stock incomer carries `site_kw`, `it_kw` and `pue` as
  `v2` points and the fitted PUE curve is gone from all three copies.
  Every guard the ADR repeals is still in place **for `v1`** and still refusing
  what it refuses — that is decision 3, and it is enforced at read time as well
  as at write time, because the failure that motivated it was a stored dialect
  label disagreeing with the formula beside it. A `v1`-labelled definition
  referencing a derived sibling is refused by the loader as
  `v1_references_derived`, whatever the label claims.

  Do not widen either of the two that remain to make a domain pack easier to
  author. That is exactly how `E5.1` ends up encoding a shape its consumer
  contradicts a year later, with packs already in the field. **`dashboards` is
  the worked example of the rule paying off, not of it being relaxed**: the
  section stayed at ordered point keys from ADR 0019 until `F3.1a` defined the
  widget vocabulary, and the template shape was then written *against* it
  — which is the sequence this bullet exists to protect, and the reason a pack
  authored today cannot contradict `F3.1b`–`F3.1e`
- Deploying template *maintenance* content into running objects. A maintenance
  plan does not become a `bms.maintenance_task_templates` row (its `asset_id` is
  `NOT NULL`); that wiring is `E3.x` work needing its own ADR. **The alarm half
  of this bullet is delivered** — `E2.4` (ADR 0058, 2026-09-07) makes every
  `content.alarms[]` entry become one `bms.automation_rules` row per created
  asset at instantiate, inside the same transaction. The three fields a template
  did not carry are supplied rather than invented: `ruleType` is always
  `threshold`, `condition` is the latest reading, and `action` is always
  `review`, which raises the alarm and pages nobody until someone joins a
  channel to the rule on purpose
- EMQX broker (PHE pilot connects directly over MQTT — TLS by default, plain
  only for an operator-listed host per ADR 0114; no broker). **The edge uplink
  receiver is in scope** (ADR 0123, `E7.2`): an edge runtime
  (`apps/ingest/src/edge-main.ts`) buffers and posts over HTTPS to the cloud
  ingest host's `POST /edge/v1/batches`, off unless `INGEST_UPLINK_PORT` is
  set. It is not a broker, and brokers stay out. Edge **hardware** — box
  selection, OS, fieldbus cards, modems, remote access (`E7.4`), over-the-air
  updates, an `arm64` image — stays out, and so do cloud-pulled edge
  configuration (ADR 0123 Q5-B) and rules or commands on the edge
- **Object storage beyond ADR 0066** — presigned URLs, `@aws-sdk/lib-storage`
  / multipart upload, thumbnails (`sharp`), an orphan-object sweep, and MinIO
  KES / SSE-KMS or TLS inside the compose stack. **MinIO itself, the S3
  client and `bms.asset_images` left this list on 2026-09-15** (ADR 0066,
  `F3.3`), **and the upload, delete, audit rows and the two image surfaces
  left it on 2026-09-16** (`F3.4`, Amendment 3)
- Two-way commanding with approval workflows
- **Work-order depth beyond ADR 0122** (`E3.1`, 2026-11-11): mobile execution
  and photo or signature evidence on a checklist item (`E3.2`); a CMMS/EAM
  connector (`E3.3`); SLA breach notification, escalation, pause,
  business-hours calendars and a response-time SLA; parts, labour and cost; a
  live view of the alarm's current enrichment beside the ticket's snapshot;
  four-eyes approval (self-approval is allowed and recorded); and the copilot
  filling the SLA, checklist or root-cause fields. **References, SLA due
  times, checklists and their templates, root cause, the alarm snapshot
  (`E3.4`), the timeline, and approve / reject / cancel left this list with
  ADR 0122**
- Audit **hash-chaining and append-only storage** (`F4.15`). `bms.audit_log` is
  now *readable* under ADR 0021, but it is not tamper-evident: nothing prevents
  an in-place update or delete. Whether audit **reads** are themselves audited
  is deliberately left open by ADR 0021 for `F4.15`/`F4.19` — do not settle it
  as a side effect of other work
- ~~Energy reports (**PDF**).~~ **Promoted 2026-09-21 by ADR 0071 (`F3.5a`)**
  — `GET /api/v1/reports/energy/export.pdf` beside the XLSX (ADR 0026
  *Amendment 2*, `F4.51`) and the CSV. **Scheduled delivery landed 2026-09-22 (`F3.5b`, PR #513).** What stays out: a bundled Unicode font (the standard fonts are ANSI
  only), NERSA / ISO compliance reports, and report templates other than
  `energy_consumption`
- Complex drag-and-drop node graph rule builders
- Three.js Control Room 3D
- General site-wide AI Copilot / chatbot **for operators and viewers** (since
  ADR 0099, 2026-10-10, a site-wide copilot is **promoted for the four
  administrator roles**, rows `F3.85`–`F3.87` — `F3.85`, release 1, built
  2026-10-10 to 2026-10-12, `F3.86`, release 2, built 2026-10-12 to
  2026-10-13, `F3.87`, release 3 (ADR 0099 Amendment 3), built 2026-10-15
  to 2026-10-16 — mimics by conversation, and attached images or PDFs behind a
  per-organization switch that is off by default, never stored, with the
  accepted residual that the secret scrub reads text, so a secret printed in
  an image reaches the provider; the **scoped admin
  onboarding wizard is promoted** via ADR 0011, and since ADR 0090 it runs a
  tool-calling loop over the session draft; since ADR 0091 that loop also
  onboards asset templates; since ADR 0092–0095 it also maps source tags, reads
  the organization's inventory, checks protocol config and undoes a draft step;
  since `F3.86` it is a copilot skill. Still out: streaming replies, a
  platform AI setting in the UI and model lists fetched from the providers;
  per-organization cost limits are answered in part by ADR 0099's daily usage
  limits. By ADR 0091 the onboarding chat still does not author template
  content, place template assets on a committed RTU or location or with no
  gateway, or make new template versions or migrations; the administrator
  copilot may propose KPI content and calc formulas, and since `F4.254` an
  asset template's create, new draft, archive, stock import and instantiate
  (content and publish since `F3.85`; ADR 0099 decision 3, the scope source).
  Migrate, seeded-rules reapply, default dashboards and migration preview stay
  manual for good (`F4.254` plan-gate ruling 2); the asset-point bulk update
  stays on the page (ruling 3). The calculated-point entries for a
  template-less asset (ADR 0099 Amendment 11, `F4.311`) are catalogued; the
  third `DELETE` allowed beside ruling 19's two is `calcPoint.delete` alone.
  `assetTemplate.adopt` (ADR 0099 Amendment 12, `F4.312`) is catalogued too;
  releasing an adopted asset back to no template stays out (ADR 0109
  Amendment 1, A7).
  The four maintenance-window writes are catalogued (ADR 0099 Amendment 19,
  `F4.359`): create and extend are red cards, offered only when a clause of the
  user's own message asks for them in the imperative; a proposed window holds
  at most 25 targets (the page keeps 200).
  Also still out: a copilot conversation list or
  history page (ADR 0099 Amendment 6), and an `ETag` header or `If-Match` for
  any other catalog entry (Amendment 5).
  Live device discovery over MQTT is promoted by ADR 0103 (`F3.24b`); OPC-UA,
  SNMP and REST discovery stay with `F1.4` / `F1.5`)

  **Beside this line, the ML findings paragraph (ADR 0135 Amendment 8 Q1,
  ruled 2026-11-17, `E1.9`).** Operators and viewers — everyone who can open
  the page — see one guard-checked, LLM-written advisory paragraph per
  organization card, labelled *AI summary · advisory* (Amendment 10, `E1.9g`), on `/forecasts`,
  `/anomalies`, the control-room organization and site pages and the
  `ml_findings` widget, when the organization's copilot switch is on and a
  model resolves. **This is not a promotion of the copilot:** no user types
  anything, there is no chat, no tool and no write, and the model sees only
  the pseudonymised fact sentences the same reader already sees. Findings stay
  out of the copilot chat and its read tools, alarms, notifications, reports
  and exports.
- NERSA / ISO compliance reports
- Kubernetes production manifests

Docker Compose, Dockerfiles, GitHub Actions CI, Redis-backed Socket.IO
pub/sub, Keycloak/OIDC authentication, and the observability baseline are
now in scope for Phase 1 only. Phase 2 Sprint 0 promoted documentation
and readiness analysis only, then selected Path B because real access is
not available. Redis has three approved uses — Socket.IO fan-out (ADR 0002),
**the BullMQ job queue with its `worker` process (ADR 0063, `F4.24`,
merged 2026-09-11)** and **the rate-limit counters `rl:v1:*`, each with a
TTL, including the shared evaluate-now window (ADR 0125, `F4.17`)**; caching
stays unpromoted, with one approved exception that is a Postgres table, not
Redis: `bms.ml_finding_paragraphs` (ADR 0135 Amendment 8 decision 7, §4.4). Keycloak is limited to local/pilot OIDC
authentication **and, since ADR 0089, account administration through its
Admin REST API**; MFA, SSO federation, and advanced identity governance
remain out of scope. Observability is limited to optional local/pilot
diagnostics. Protocol *brokers* remain out of scope; protocol *adapters* are
governed by the bullet above (ADR 0016 interface, host and MQTT adapter
promoted, plus Modbus TCP by ADR 0141 and BACnet/IP by ADR 0143; each further implementation still ADR-gated) — that bullet supersedes
this sentence. Work-order UI is
complete for Phase 5 Sprint B. Phase 5
Sprint C Maintenance Schedule Centre is complete. Phase 5 Sprint D basic
rule-engine UI is complete for simple threshold/time-window rules,
enable/disable controls, manual evaluation, and execution history. Phase 5
Sprint E Energy report preview and its CSV **and XLSX** exports are complete
(the XLSX since ADR 0026 *Amendment 2*). Phase 5 Sprint
G 2D Control Room foundation is complete for CR Main Dashboard, CR
Electrical SLD, and CR IT & Rack Load. Phase 5 Sprint H guided visual rule
builder is complete for simple threshold/time-window rule creation, draft
preview, publish, archive, duplicate, enable/disable, preview, and audit
history. The Phase 5 Control Room extension is complete for CR UPS
Monitoring, Battery Bank, HVAC System, Environment, and Dashboard
integration only. Phase 5 Sprint I UI/UX alignment is complete for all
completed pages and did not add backend contracts. Phase 5 Sprint J/K/L/M/N
Location and Access hardening is open: canonical locations, scoped users,
scoped REST/WebSocket reads, live-location dashboard markers, schematic
guards, Control Room asset-group UI gating, simulator focus settings, and
the telemetry dashboard index may remain, but the sprint is not complete
until the hardening checklist in `docs/roadmap.md` is finished. Report **PDF**
output and persisted report storage **are in scope since ADR 0071
(`F3.5a`, 2026-09-21)** — reports-domain **XLSX** since ADR 0026
*Amendment 2* (`F4.51`), audit-log CSV/XLSX since ADR 0021; this line used
to list both report items as out of scope. Scheduled report delivery **is in scope since ADR 0071 Amendment 2 (`F3.5b`, 2026-09-22)**. CR
Security, CR Alarm Management, CR Trends, Phase 6 3D, two-way commands,
setpoint changes, manual bypass, battery tests, equalize charge, HVAC
force-changeover, sensor calibration/test execution, real-ingestion rules,
and complex node graph builders remain out of scope
until their specific sprint is promoted. **The job queue itself is promoted
(ADR 0063) and carries eight queues in `ALL_QUEUES` (`heartbeat`,
`rules-sweep`, `reports-dispatch`, `reports-render`, `copilot-purge`,
`onboarding-discovery`, `calc-backfill`, `device-health`); scheduled rule evaluation on
it is `F3.11`, the command path `F3.12`, and each is still its own row.** A general AI copilot
remains deferred for operators and viewers; for the four administrator roles
ADR 0099 promotes a site-wide copilot (`F3.85`–`F3.87`). The one LLM-written
text operators and viewers see is the ML findings paragraph (ADR 0135
Amendment 8 Q1), which is not a copilot (the bullet above). The scoped admin onboarding wizard (ADR 0011;
its tool-calling loop since ADR 0090, its template onboarding since ADR 0091, its mapping, inventory,
protocol-catalog and undo tools since ADR 0092–0095),
the hierarchical master-data admin (ADR 0008–0010), and the PHE MQTT ingest
pilot (ADR 0007, 0012 — five RTUs since Amendment 1) are promoted and in
scope.

**Also promoted since, and in scope now** — the SOW-driven backlog
(`docs/BACKLOG.md`) delivered against `docs/build-operating-model.md`:
the Vitest runner and ratcheting coverage gate (ADR 0014, §4.6); asset
templates, versioning and instantiation (ADR 0015, §4.7); the `IngestAdapter`
interface, **its host, and the MQTT adapter** (ADR 0016, §6 complete through
commit 4; the further protocols are Modbus TCP, ADR 0141, `F1.2`, and BACnet/IP, ADR 0143, `F1.3`); the operations write matrix (ADR 0017, §4.7);
the asset source-axis separation making `assets.rtu_id` nullable while
`location_id` is `NOT NULL` (ADR 0018); the template content model
(ADR 0019, §2); and the template authoring UI with its formula editor
(ADR 0038 + Amendments 1–4, §2 *Template authoring*, `F2.5`) — which brings
CodeMirror 6 in as five §9.4-gated packages, and is the first `React.lazy`
boundary in this app; and the **notification service** with its channel admin
screens (ADR 0041, §2 *Notifications*, `F3.8`) — `nodemailer` and a Mailpit
`mail` Compose profile under §9.4, plus **ADR 0042**'s four test-only
devDependencies for `apps/web` component tests. **§6 was searched for a line
gating notifications, email, webhooks, escalation, `F3.7` or rule actions, and
there was none to soften** — the row was gated by §9.4 dependencies and by
`docs/BACKLOG.md`, never by an out-of-scope line here. **It promotes no further
channel**: `F3.9`'s SMS and push stay out of scope and behind their own row,
and the transport `switch` is what holds them there. **Escalation and
auto-clear shipped 2026-09-07** — `F3.10`'s profiles and the lifecycle sweep
are ADR 0057 and §2 *Alarm lifecycle*, so this paragraph gates neither any
more; `F3.7` (making a rule's stored `notify` actually fire) **shipped
2026-09-06** — both raise paths dispatch, the streaming engine only on a
transition, the sweep cross-organization as the sweep itself is, and the rules
card carries a per-rule channel picker (ADR 0041 Amendment 1). **It promotes
no closed content section**: `health`,
`optimisation` and `dashboards` stay out of scope in §6 and out of the tab
registry, held there by a source scan rather than by convention. **That was
true when ADR 0041 shipped, and the `dashboards` third of it has since gone in
two steps.** ADR 0047 (`F3.1a`) took `dashboards` out of §6's closed list — it
carries widgets — and **ADR 0038 Amendment 4 (`F3.1e`, 2026-08-29) put it in
the tab registry as the sixth tab**. The count was then six (seven since
`F2.19`, eight since `F4.355`) and is held by **three** gates, not the single source scan this paragraph names. **And the
`health` third has since gone the same way, in one step rather than two:** ADR
0050 (`E1.3`, 2026-08-30) took it out of §6's closed list, and it did **not**
enter the tab registry — Amendment 1 decision 5 scoped `E1.3` to the score
surfaces, so `health` was writable by the API and had no tab. **That used to be
described as `maintenance`'s shape rather than `dashboards`'; since `F2.19`
(2026-09-04) it is neither.** `maintenance` took the `dashboards` route and got
a tab under ADR 0038 Amendment 5 Part B, so `health` was the only section left
that the API accepts and the UI does not author — **until `F4.355`**
(2026-11-11), when ADR 0038 Amendment 7 made it the eighth tab. Every section
the API accepts now has an editor. `optimisation` alone is unchanged in both
halves and is the one closed section left, and the only one with no tab.
**The job queue and its `worker` process are promoted (ADR 0063 + Amendments
1–2, `F4.24`, merged 2026-09-11 as `7c4e933f`, PR #429).** What §6 used to
gate as "scheduler/job queues" and "Redis … job queues until a later
promotion" is now `bullmq` in `apps/api` under §9.4, one typed registry in
`apps/api/src/queue/`, a second entrypoint `apps/api/src/worker.ts` (the
production tree's `apps/worker/` was amended to it — decision 2), one queue
(`heartbeat`) reported on both `GET /health` surfaces, Redis with AOF and
`noeviction` bound to loopback, and a Redis service in CI. ~~**It promotes no
consumer of the queue**: `F3.11` (scheduled rule evaluation), `F3.12` … and
the ADR 0041 dispatch follow-up each stay behind their own row.~~
**`F3.11` is that consumer, and it is promoted** (ADR 0064 + Amendment 1,
merged 2026-09-11 as `bb01fdf5`, PR #435): a second queue `rules-sweep`, one
repeatable job every `RULE_SWEEP_INTERVAL_MS` (default 60 s) evaluating every
enabled, published rule on the worker with the streaming engine's write policy,
`NOTIFY bms_alarms` carrying the `created` broadcast so a raise from any
process reaches every process's sockets, and two provider-only module carves
(`AccessControlModule`, `NotificationsCoreModule`) so the worker resolves the
services without `AuthModule`'s controllers — held by fence rule 6, which
pins the worker's import closure to exactly the health and metrics controllers.
**What stays gated is unchanged:** `F3.12` does not start before Redis is
authenticated (ADR 0063 Amendment 2), the ADR 0041 dispatch follow-up is still
not a row, and a per-rule schedule, a `bms.rule_executions` retention policy
and a second worker replica are named deferred in ADR 0064's Consequences. **It
narrowed the row rather than the bundle**: EMQX and Traefik stay in the list
above with no row and no dependant; MinIO was `F3.3`'s ADR and **ADR 0066
promoted it on 2026-09-15**. The three
in-process sweeps stay in the API process (`F4.128` records their doubling
under `api-replica`). **`calc-backfill`** (ADR 0109 decision 7,
`F4.311`) is a further queue on the worker: one job per calculated-point
backfill run, in the leaf module `apps/api/src/calc-backfill/`.
Application-layer encryption at rest
is in scope (ADR 0012); **full-disk / volume / KMS encryption is a deployer
action and not implementable in this repo**. Object-storage bucket encryption
was settled the same way by ADR 0066 decision 8 (`F3.3`, 2026-09-15): SSE and
TLS to the store are deployer requirements, the bucket is private, credentials
come from the environment, and the API refuses an `http://` endpoint unless
`OBJECT_STORAGE_ALLOW_INSECURE=true` is set explicitly. Automated encrypted
backups (`E8.2`) remain **live backlog scope** — deferred, not cancelled. The
boundary itself is
still an open human decision; see `docs/security/encryption-at-rest.md` and
`docs/BACKLOG.md` §5.

When any other item above is needed, follow §10 (Promotion Process).

---

## 7. Definition of Done (Phase 5 Sprint I)

Phase 5 Sprint I is done:

1. Native WSL development and the Phase 1 compose path remain unchanged.
2. `AppShell` uses the completed mockup chrome: dark top bar, green route
   nav, grouped module sidebar, KPI ribbon, and dark status bar.
3. Core prototype pages use consistent headers, KPI/card framing, status
   pills, tables, loading/empty/error states, and route labels.
4. Operations pages for work orders, schedules, rules, and reports align
   with `R.mt`, `R.rl`, and `R.rp` without changing API payloads.
5. Completed Control Room routes align with `R.crOv`, `R.crSld`,
   `R.crIT`, `R.crUps`, `R.crBat`, `R.crHvac`, and `R.crEnv`, including
   `/cr-ups` for CR UPS Monitoring and `/cr-battery` for CR Battery Bank.
6. Disabled/non-commanding controls stay visibly disabled for commands
   that remain out of scope.
7. `docs/demo-script.md` reflects the completed shell, Operations, and
   Control Room demo flow.
8. `pnpm --filter @bms/shared build`, `pnpm --filter web smoke:cr`,
   `pnpm --filter web build`, `pnpm --filter @bms/db build`,
   `pnpm --filter api build`, and `node --check apps/sim/src/index.js`
   pass.

---

## 8. Local Dev Setup

Single source of truth lives in `docs/local-setup.md`. Summary:

1. Windows 11 + WSL2 + Ubuntu 22.04.
2. Inside Ubuntu: install Node 20, pnpm 9, Postgres 16, TimescaleDB.
3. Clone repo into the WSL filesystem (not `/mnt/c/...`).
4. `pnpm install` — which also runs `pnpm hooks:install`, pointing git at
   `.githooks/` (§9.11). `core.hooksPath` is per-clone configuration and
   cannot be committed, so **every checkout needs this once** or the
   commit-time rule checks are simply absent.
5. `pnpm --filter @bms/db roles && pnpm db:migrate && pnpm db:seed` —
   **`roles` runs FIRST.** Since **ADR 0045** it creates the five database
   roles, and the migrations grant privileges to them, so `db:migrate` on a
   fresh database dies at `0041` with `role "bms_owner" does not exist` if it
   runs first. `roles` and `migrate` connect as `DATABASE_URL_SUPERUSER`;
   `seed` connects as `DATABASE_URL`, which names `bms_owner` — a
   non-superuser, so `FORCE ROW LEVEL SECURITY` binds it.
6. Three native terminals:
   - `pnpm --filter api dev`
   - `pnpm --filter web dev`
   - `pnpm --filter sim start`
7. Optional Phase 1 compose profiles, including Keycloak and
   observability, are documented in `README.md`. Windows VM Docker-only
   deployment steps live in `docs/windows-vm-docker-deploy.md`.

No protocol broker yet. Just Postgres, Redis for realtime fan-out and the
BullMQ job queue (ADR 0063 — the `worker` service is a second entrypoint of
`apps/api`, not a new app),
Keycloak for local/pilot OIDC, optional observability services, Node, and
Docker Compose for reproducible development. Phase 2 is **no longer paused**:
the PHE MQTT pilot ships in `apps/ingest` (ADR 0007, 0012) across five RTUs,
and
ADR 0016 froze the adapter interface and — §6 complete through commit 4 — shipped
the host that runs it with MQTT ported onto it, as the sole entry point. Modbus TCP followed under ADR 0141 (`F1.2`) and BACnet/IP under ADR 0143 (`F1.3`). What remains gated is each *further
protocol implementation*, per §2 and §6 — not Phase 2 as a whole. Phase 5 Sprint A used the existing API and
database stack only; Sprint B added the Maintenance Kanban UI and
`sort_order` persistence for drag/drop. Sprint C added the Maintenance
Schedule Centre, schedule metadata, history, and work-order conversion.
Phase 5 Sprint J/K/L/M/N Location and Access hardening is open; use
`docs/roadmap.md` as the source for its hardening checklist before adding
new scope-sensitive features.

---

## 9. AI Agent Operating Rules (Current Sprint)

1. **Read this file and the affected source files before editing.**
2. Read `docs/AGENTS.production.md` for context on where the system is
   heading — but do **not** implement later-phase concerns yet.
3. Match the style of existing modules and the closest matching
   `ESKOM_SMOC.html` screen. If these conflict, preserve React/codebase
   architecture but prefer the mockup's user-facing layout and labels.
4. Never add a dependency without an ADR in `docs/adr/`.
5. Never invent file paths or library APIs.
6. Never log secrets, tokens, or full PII payloads. **This includes the
   onboarding chat transcript** (`onboarding_sessions.messages`) — it is user
   free text that once carried pasted broker passwords, and it is scrubbed on
   the way out to the client as well as refused on the way in (ADR 0022).
   **Nor an LLM provider key** (ADR 0090 Amendment 1): an organization's key
   is decrypted for one chat turn or one Test call and never cached, and it reaches no
   response, log line, audit row or error. The page shows its last four
   characters only. **Nor the `bms-api-admin` client secret or a temporary
   password** (ADR 0089): the secret is equivalent to global admin, because
   `manage-users` can set any realm user's password, the `admin`'s included;
   `KeycloakIdentityAdminClient` logs no request body and no Keycloak response body and
   maps an error to a fixed reason; a password is never logged, stored,
   audited or echoed. **Nor a replaced RTU credential** (ADR 0129): both
   replace paths are write-only, the response and the audit row carry ids and
   the fact of the change, never a value, and ingest detects the change by a
   fingerprint of non-secret fields, never by reading the plaintext twice.
7. Do not introduce EMQX or any item from §6 without a Promotion PR (see
   §10). MinIO / object storage is promoted (ADR 0066): reach it only through
   `apps/api/src/storage/` — one S3 client, one `buildObjectKey`, keys never
   from a client — and read §4 rule 13 for what stays deferred. Redis is
   approved for Socket.IO fan-out, for the BullMQ
   job queue (ADR 0063) — every new queue is declared in
   `apps/api/src/queue/queues.ts` with a Zod payload schema and a tenancy, and
   `F3.12` does not start before Redis is authenticated (ADR 0063 Amendment
   2) — and for the rate-limit counters (ADR 0125): `rl:v1:*` keys built in
   `apps/api/src/rate-limit/rate-limit-key.ts`, every one with a TTL, because
   Redis runs `noeviction`; a counter is not a cache, and caching stays
   unpromoted — "caching" here means a Redis cache. The one approved cache is
   `bms.ml_finding_paragraphs` (ADR 0135 Amendment 8 decision 7, migration
   `0162`, §4.4): stored outcomes of the findings paragraph, keyed by
   organization, kind and facts hash. Any other cache still needs an ADR;
   Keycloak is
   only approved for local/pilot OIDC and, since ADR 0089, account
   administration through its Admin REST API (`KeycloakIdentityAdminClient` for accounts; the `identity/provision/` CLI for realm configuration); observability is only approved for
   optional local/pilot diagnostics. Phase 2 may document real-ingestion
   candidates, but it must not implement adapters or brokers until real
   access exists. Phase 5 Sprint A is limited to work order foundation.
   Later Phase 5 and Phase 6 feature work requires sprint promotion before
   implementation.
8. Do not bypass the audit middleware.
9. Do not mass-rename or mass-format unrelated code.
10. Update this file only via a PR prefixed `chore(agents): ...`.
11. **Four of these rules are machine-enforced at two points. Never disable
    either, and never route a write around one.**

    | Rule | Where it is written |
    |---|---|
    | a committed `packages/db/drizzle/*.sql` is never edited | §4.4, forward-only |
    | a dependency needs an ADR: `package.json`, and since ADR 0135 a Python `pyproject.toml` (section-aware) and `uv.lock` (a newly locked package; any tool edit of the lock is denied) | §9.4 above, promotion §10 |
    | the drizzle journal stays consistent with its `.sql` files, strictly increasing, every `when` a finite number and never more than an hour ahead of the wall clock (F4.94) | §4.4 |
    | style hygiene on added lines | §4.5 |

    **Point 1 — `.claude/hooks/`, wired in `.claude/settings.json`.** Two are
    `PreToolUse` **deny**, so they stop the edit *before* the file is written;
    two are `PostToolUse` and feed the violation back mid-turn to self-correct.
    This point is strictly better than the second, because nothing is on disk
    yet and nothing has been built on top of the bad edit.

    **Point 2 — `.githooks/pre-commit`.** The same four rules over the staged
    tree. It exists because point 1 matches `Edit|Write|MultiEdit` — Claude's
    own file-writing tools — and therefore sees **nothing** when a file is
    written any other way. Two such paths already exist: a `Bash` heredoc or
    `sed` (the matcher does not list `Bash`), and any external agent invoked as
    a tool, which writes through its own process. Every one of them still
    reaches `main` through a commit.

    **It is a backstop, not a relocation.** Do not "simplify" this by deleting
    the `.claude/` half; that trades an early block for a late one.

    Two pass conditions differ between the points **on purpose**, because the
    two stages know different things:
    - The dependency gate at commit time passes when a `docs/adr/*.md` is
      staged in the same commit. The tool-time hook cannot see a future commit,
      so it blocks outright.
    - The journal check at commit time reads the **index**, not the working
      tree. Staging a `.sql` without its journal entry is exactly the
      commit-time mistake, and a working-tree read would miss it.

    The predicates live in `scripts/checks/` and are imported by both, so a
    rule cannot be weakened on one path while the other still passes.
    `tests/pre-commit-gate.test.ts` drives both entry points.

    **`git commit --no-verify` is the human's, never an agent's.** This is the
    same line the two `deny` hooks already carry: an agent that finds its
    commit blocked fixes the cause. A check that throws warns loudly and is
    skipped while the other three still run, so a crash degrades the gate
    visibly rather than disabling it silently.

---

## 10. Promotion Process (prototype → production rules)

When an add-on phase begins (e.g. "introduce Keycloak", "wire MQTT
ingestion"):

1. Open a PR titled `chore(agents): promote <section> from production`.
2. Copy the relevant section from `docs/AGENTS.production.md` into this
   file (replacing or extending the current rules).
3. Remove the same item from §6 (Out of Scope).
4. Update `docs/roadmap.md` to mark the phase as active.
5. Land the PR before any feature code for that phase is merged.

This keeps the active rules in lockstep with the codebase and ensures AI
agents are never asked to enforce rules that do not yet apply.

### 10.1 ADR-sourced promotion (how this actually works now)

The five steps above describe promotion from `docs/AGENTS.production.md`.
Most scope now moves a different way — an **ADR** in `docs/adr/` decides it,
and the ADR lands with the feature that motivated it. Two consequences, both
recorded here because the practice had diverged from the written process
silently:

- **A promotion may originate from an ADR** rather than from
  `docs/AGENTS.production.md`. Step 2 is then "summarise the ADR's decision
  here and link it", not a copy. The ADR remains the authoritative record;
  this file is the index.
- **Step 5 is inverted for ADR-sourced promotion, by construction.** The ADR
  is written and accepted *before* the feature (that is the §9.4/§10 gate),
  but the `chore(agents):` edit to this file cannot ride along in the feature
  PR — §9.10 forbids it. So the rulebook edit necessarily lands *after* the
  feature. It is discharged by a catch-up `chore(agents):` sweep, and what
  is owed is tracked in `docs/BACKLOG.md` §5 until it lands.

Step 5 still holds for `AGENTS.production.md`-sourced promotions, where no
ADR gate precedes the feature. **The gate that must never be skipped is the
ADR itself, not the bookkeeping in this file.**

**One owed promotion per `chore(agents):` PR.** Batching several into one
sweep makes the diff harder to review precisely when it is the rulebook being
changed, and §9.10's wording does not clearly permit it. If a batch is ever
warranted, ask first — it is not the default and not an agent's call.

---

## 11. Glossary (short)

- **SMOC** — Smart Metering Operating Centre (RSMOC / CSMOC: regional /
  central variants used in seeded location names).
- **BMS** — Building Management System.
- **SLD** — Single-Line (electrical) Diagram.
- **CRAC** — Computer Room Air Conditioner.
- **PUE** — Power Usage Effectiveness.
- **RTU** — Remote Terminal Unit; ingestion source under a location
  (`bms.rtus`). PHE RTUs are physical; Eskom RTUs are synthetic per-domain.
- **PHE / PHEWB** — West Bengal Public Health Engineering; the real MQTT
  ingest pilot source (pump houses via ThinkIoT).

Full glossary lives in `docs/AGENTS.production.md`.

---

## 12. Living Document

This file evolves with the system. Every sprint exit reviews `AGENTS.md`
for accuracy. Every promotion PR updates it.
