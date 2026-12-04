# Roadmap — TRINETRA BMS (Ion Exchange Enterprise EMS line)

> **Product line:** TRINETRA for Ion Exchange (India) Ltd. per ADR 0013;
> phases below predate the fork and keep their original Eskom-era names.
> **Active phase:** Part 2 / Phase 5 Sprint J/K/L/M/N — Location and
> Access hardening is open.
> **Pending scope:** [`BACKLOG.md`](./BACKLOG.md) (single managed backlog).
> **Source of truth for rules:** `AGENTS.md` (active), `docs/AGENTS.production.md` (target).

This roadmap has two parts:

1. **Prototype phase** — week-by-week plan to ship the seven-screen
   demo on the local laptop.
2. **Add-on phases** — numbered post-prototype phases. Each one
   graduates a chunk of `AGENTS.md` §6 (Out of Scope) into the active
   rulebook via the Promotion Process in `AGENTS.md` §10.

Calendar weeks are nominal. Schedule is open per `D-0001`; quality
beats the calendar.

UI rule for all remaining module work: each module must map to the
closest route / renderer in `ESKOM_SMOC.html` and match that UX as
strictly as the active React architecture and available data allow.
The promoted Control Room extension and the dedicated completed-page
UI/UX revisit pass are complete. Future completed pages should continue
using the aligned shell, page header, card, table, status, and disabled
command patterns.

---

## Part 1 — Prototype phase (~7–8 weeks)

End goal: a credible, demo-able BMS running entirely on the developer's
laptop. Pipeline:

`apps/sim → Postgres+Timescale → apps/api (NestJS) → WebSocket → apps/web (React) → user`

### Sprint 0 — Documentation & decisions (this week)
- **Status:** complete
- **Deliverables**
  - `AGENTS.md` (active rulebook) ✅
  - `docs/AGENTS.production.md` (north star) ✅
  - `docs/decisions.md` opened with `D-0001` ✅
  - `docs/roadmap.md` (this file) ✅
  - `docs/local-setup.md` ✅
  - `README.md` at repo root ✅
- **Exit criteria:** local laptop ready to run Sprint 1 (Postgres up,
  pnpm + Node installed, repo cloned into WSL).

### Sprint 1 — Foundation (Week 1)
- **Status:** complete
- **Goal:** monorepo skeleton + AppShell + login working end-to-end.
- **Deliverables**
  - pnpm monorepo: `apps/web`, `apps/api`, `apps/sim`,
    `packages/shared`, `packages/db`.
  - Postgres 16 + TimescaleDB running locally; first Drizzle migration
    creates `bms.users`, `bms.assets`, `bms.alarms`,
    `telemetry.point_values` (hypertable, 1-day chunk).
  - Seed: 1 admin user, ~6 sample assets, a few historical alarms.
  - NestJS API: `/health`, `/api/v1/auth/login` (JWT, bcrypt, hardcoded
    user table).
  - React app shell matching the mockup chrome — dark top bar, green
    nav, left module sidebar, KPI ribbon placeholder, dark status bar.
  - Login screen → stores JWT → routes to empty dashboard.
- **Exit criteria:** user can log in and see the empty AppShell with
  their name and role in the top bar.

### Sprint 2 — Telemetry pipeline (Week 2)
- **Status:** complete
- **Goal:** prove the live data path before any feature screen is
  built on top of it.
- **Deliverables**
  - `apps/sim` Node script generating electrical telemetry for ~6
    assets: voltage, current, kW, kVAR, power factor, breaker states.
    Configurable rate (default 1 Hz).
  - API: `GET /api/v1/assets`, `GET /api/v1/telemetry/points/:id/recent?window=15m`.
  - NestJS WebSocket gateway: `/ws/telemetry` namespace, broadcasts
    new readings keyed by asset/point.
  - React hook `useTelemetryLive(pointId)` (TanStack Query + Socket.IO
    listener).
  - Smoke test: simulator running → values visible in browser dev
    console via the hook.
- **Exit criteria:** live kW value for one asset ticks in the browser
  console, sourced from the simulator via DB → API → WS.

### Sprint 3 — Executive Dashboard (Week 3)
- **Status:** complete
- **Goal:** first user-facing screen, fully live.
- **Deliverables**
  - KPI tile row: total kW, sites online, alarms open, PUE (a fitted estimate
    until `F2.8`; since 2026-09-06 Σ site kW ÷ Σ IT kW from the incomers'
    derived points, or a dash when nothing is configured).
  - One ECharts trend chart bound to the live telemetry hook.
  - Layout matches mockup (`R.dash`).
  - Loading, empty, and error states for each tile.
- **Exit criteria:** numbers tick in real time; pulling the simulator
  out makes tiles go to "stale" within 10 s.

### Sprint 4 — Alarm Centre (Week 4)
- **Status:** complete
- **Goal:** live alarms with acknowledgement.
- **Deliverables**
  - Threshold engine in API: simulator values exceeding limits insert
    rows into `bms.alarms`.
  - REST: `GET /api/v1/alarms` (cursor pagination),
    `POST /api/v1/alarms/:id/ack` (requires reason).
  - WebSocket: `/ws/alarms` for new + state changes.
  - UI: live alarm table with severity colours, ack button, reason
    modal, audit-light record (who/when/why) into `bms.audit_log`.
- **Exit criteria:** simulator fault → alarm row appears in UI within
  2 s without refresh; ack persists and updates state for all clients.

### Sprint 5 — World Map (Week 5)
- **Status:** complete
- **Goal:** geographic view of Eskom stations and SMOC campuses.
- **Deliverables**
  - Leaflet, dark tile theme, Eskom station + SMOC campus markers
    sourced from `ESKOM_STATIONS` data shape (re-modelled into Postgres).
  - Marker colour reflects live aggregate status (sum of asset alarms
    + comm health) per site.
  - Click marker → popover with KPIs + drilldown link.
- **Exit criteria:** map shows live status; pulling a simulator asset
  flips its parent site to a degraded colour live.

### Sprint 6 — Electrical SLD (Week 6)
- **Status:** complete
- **Goal:** animated single-line diagram, telemetry-bound.
- **Deliverables**
  - Hand-laid SVG schematic (transformer, main breaker, busbars,
    feeders) matching mockup `R.sld`.
  - Component-to-point binding layer: each SVG node subscribes to its
    telemetry point.
  - Animated power-flow lines (CSS dash animation, speed scales with kW).
  - Status colours: running / fault / offline.
  - Click a component → side drawer with read-only detail. **No
    commanding** — that ships in production Phase 4.
  - Reusable `<LiveSvgComponent>` pattern documented in
    `apps/web/src/components/live-svg/README.md`.
- **Exit criteria:** SLD looks like the mockup, animates with live
  data, and the component pattern is reusable for CRAC.

### Sprint 7 — CRAC / Cooling (Week 7)
- **Status:** complete
- **Goal:** second domain proves the pipeline generalises.
- **Deliverables**
  - Simulator extended with HVAC domain: 4–6 CRAC units, supply &
    return air temps, fan RPM, chilled-water flow & temps.
  - New telemetry points alongside the electrical points; same
    `point_values` hypertable.
  - SVG schematic for the cooling loop (mockup `R.crac`).
  - Reuse `<LiveSvgComponent>` from Sprint 6.
- **Exit criteria:** CRAC schematic animates with live HVAC telemetry;
  no architectural changes to API, only new data points.

### Sprint 8 — Energy Centre + polish (Week 8)
- **Status:** complete
- **Goal:** breadth of narrative + demo readiness.
- **Deliverables**
  - Energy Centre dashboard (mockup `R.en`), pure ECharts:
    - Tile row: total kWh, peak demand, PUE, indicative cost.
    - Stacked area: source mix (grid / solar / DG split).
    - Bar: top 10 consumers.
  - Aggregations computed in API from the same electrical telemetry
    (no new simulator domain needed).
  - Polish pass: navigation, status bar accuracy, all loading / empty /
    error states, demo script in `docs/demo-script.md`.
  - Dry-run demo with a stakeholder.
- **Exit criteria:** end-to-end demo runs for ~15 minutes without a
  manual reload, simulator restart, or visible error.

---

## Part 2 — Add-on phases (post-prototype)

Each phase is a separate decision. None of them auto-trigger. Each
graduates the listed items out of `AGENTS.md` §6 via the Promotion
Process (`AGENTS.md` §10).

### Phase 1 — Pilot-ready hardening (~3 weeks)
- **Status:** complete
- **Graduates:** Docker Compose / CI/CD, Prometheus / Grafana / Loki,
  Keycloak / OIDC, Redis pub/sub for Socket.IO fan-out.
- **Goal:** deployable to a single VM for an internal pilot.
- **Highlights:** Dockerfiles per app, `docker-compose.yml`, GitHub
  Actions CI, Keycloak realm + OIDC integration replacing local JWT,
  Redis adapter on Socket.IO, OpenTelemetry SDK in every service,
  Prometheus + Grafana + Loki stack, basic SLO dashboards.
- **Development note:** laptop development remains supported. Heavy
  services should be run through compose profiles or on a small remote
  dev VM so an 8 GB development laptop does not need to keep the full
  pilot stack running at all times.

#### Phase 1 Sprint A — Container foundation and CI
- **Status:** complete
- **Goal:** make the prototype reproducible outside the current native
  WSL setup.
- **Deliverables**
  - Dockerfiles for `apps/api`, `apps/web`, and `apps/sim`.
  - `docker-compose.yml` with profiles for minimum local development,
    pilot-like local stack, and optional support services.
  - Environment variable inventory for API, web, database, and
    simulator configuration.
  - GitHub Actions workflow for install, typecheck, lint/build, and
    basic migration validation.
  - README or local setup updates for compose-based development and
    single-VM pilot startup.
- **Exit criteria:** a fresh machine can start the core app through
  compose, and CI proves the repo still builds from a clean checkout.

#### Phase 1 Sprint B — Redis-backed realtime
- **Status:** complete
- **Goal:** prepare realtime for more than one API process.
- **Deliverables**
  - Redis service added to compose.
  - Socket.IO Redis adapter wired into the telemetry and alarm gateways.
  - Configuration for Redis URL, reconnect behaviour, and local fallback
    expectations.
  - Smoke test or manual test script showing realtime broadcasts still
    reach clients when more than one API instance is running.
- **Exit criteria:** telemetry and alarm events still update the UI when
  the API is scaled beyond one process in the pilot-like compose profile.

#### Phase 1 Sprint C — Keycloak / OIDC authentication
- **Status:** complete
- **Goal:** replace prototype local JWT login with pilot-ready identity.
- **Deliverables**
  - Keycloak service and realm export for local/pilot development.
  - API JWT validation against Keycloak-issued tokens.
  - Web login flow updated to OIDC while preserving the existing app
    shell and route guards.
  - Role mapping for the current prototype roles.
  - Migration notes for retiring or bypassing the prototype local auth
    path.
- **Exit criteria:** a user can log in through Keycloak, open the app,
  and call protected API routes with the expected role claims.

#### Phase 1 Sprint D — Observability baseline
- **Status:** complete
- **Goal:** make the pilot stack diagnosable before real users touch it.
- **Deliverables**
  - OpenTelemetry SDK added to API and other long-running Node services.
  - Prometheus, Grafana, and Loki compose services behind an optional
    observability profile.
  - Structured logs routed to Loki.
  - Basic dashboards for API health, request latency, websocket activity,
    alarm volume, and telemetry ingest rate.
  - Minimal runbook for checking service health during a demo or pilot.
- **Exit criteria:** a developer can start the observability profile and
  use Grafana to confirm the API, websocket, and simulator are healthy.

### Phase 2 — Real ingestion (~4 weeks)
- **Status:** paused after Sprint 0 — Path B selected for now
- **Graduates:** Real protocol adapters (BACnet, Modbus, SNMP, OPC-UA,
  REST poller), EMQX broker, MQTT subscriber. Modbus TCP is built (ADR 0141,
  F1.2, 🔵 until the bench read) and so is BACnet/IP (ADR 0143, F1.3, 🔵 until
  the real-device read); the other protocols stay deferred.
- **Goal:** replace the simulator with at least one real device per
  protocol.
- **Highlights:** EMQX with TLS + ACL, `apps/ingest/mqtt` first, then
  one adapter per protocol; gateway model + `bms.gateways` filled in;
  buffer + backpressure rules from `docs/AGENTS.production.md` §7 — **the
  host side of those rules shipped 2026-09-06 (`F1.10`, ADR 0016 Amendment
  4)**: reconnect backoff since `F1.1`, and now a disk tier that spills a
  failed database write to a 1 h / 256 MiB buffer and replays it.

#### Phase 2 Sprint 0 — Real ingestion readiness
- **Status:** complete — Path B selected for now
- **Goal:** prepare for real ingestion without adding protocol adapters,
  brokers, or live-device dependencies before access is confirmed.
- **Outcome:** no real device, gateway, broker, API, file export, protocol
  details, credentials, network route, or sample payload/register/object
  list is available yet. Current simulator-to-telemetry baseline,
  point-key model, mapping questions, and source-health targets are
  documented in `docs/phase-2-ingestion-readiness.md`. Phase 2
  implementation is paused until real access exists.
- **Deliverables**
  - Candidate data source inventory covering REST, MQTT, BACnet/IP,
    Modbus TCP, SNMP, OPC-UA, and CSV/manual export fallbacks.
  - Readiness checklist for each candidate: host/IP, network path,
    credentials, protocol details, sample payload/register/object list,
    polling/message rate, point names, units, and security constraints.
  - Mapping plan from external gateway/device/point identifiers to the
    current `bms.assets` and `telemetry.point_values` model.
  - Source-health and stale-data rules for future ingestion services.
  - Decision record for the first Phase 2 implementation path:
    **Path A** when real access exists, or **Path B** when only contract
    and mock-gateway work is possible.
- **Non-goals**
  - No EMQX broker.
  - No BACnet, Modbus, SNMP, OPC-UA, MQTT, or REST adapter code.
  - No schema migration unless the readiness analysis proves it is needed
    before Sprint 1.
- **Decision:** Path B selected. Do not add EMQX, protocol adapters, or
  live-device dependencies. Resume Phase 2 implementation only when a
  reachable source, credentials, sample payload/register/object list, and
  source owner are confirmed.

### Phase 3 — Multi-tenancy (~2 weeks)
- **Status:** pending
- **Graduates:** Multi-tenancy, row-level security.
- **Highlights:** `bms.tenants`, RLS on every cross-tenant table,
  tenant scoping in JWT claims, tenant switcher in UI, per-tenant
  retention overrides on hypertables.

### Phase 4 — Two-way commanding & audit hardening (~3 weeks)
- **Status:** pending
- **Graduates:** Two-way commanding with approval workflow, audit
  hash-chaining.
- **Highlights:** `bms.commands` + `bms.command_results`, server-side
  safety gate, dual-approval flag, command audit screen, hash-chained
  `bms.audit_log` (nightly job), `Idempotency-Key` enforcement,
  end-to-end command tracing. Highest-risk surface — heaviest test
  coverage (95%).

### Phase 5 — Operations modules (~3 weeks)
- **Status:** Sprint J/K/L/M/N Location and Access hardening open
- **Graduates:** Maintenance / work orders, basic rule-engine UI, energy
  reports. MinIO / object storage **graduated on 2026-09-15 under ADR 0066
  (`F3.3`)** — its trigger was never report files (PDF reports are §6) but a
  row that stores a file, and `F3.4` closed that row on 2026-09-16
  (Amendment 3).
- **Goal:** add operational workflows on top of existing assets, alarms,
  simulator telemetry, and Energy Centre data while real ingestion remains
  paused.
- **Highlights:** work orders linked to alarms/assets, maintenance tasks,
  simple rules and execution history, energy report previews and exports,
  optional stored report history.
- **UX source:** `ESKOM_SMOC.html` Operations sidebar. Work orders map to
  `R.mt` ("Maintenance Kanban · Work Orders"). The Schedule Centre is a
  companion management screen in the same Maintenance domain so the Kanban
  remains work-order focused. Rules map to `R.rl`, and reports map to
  `R.rp`.

#### Phase 5 Sprint A — Work order foundation
- **Status:** complete
- **Goal:** create the operational backbone for alarm-driven and
  asset-driven work.
- **Deliverables**
  - `bms.work_orders` and supporting task/status schema.
  - Work order statuses: open, assigned, in progress, resolved, closed.
  - Priority/severity and links to assets and alarms.
  - API endpoints for list, create, update status, and close.
  - Seed/demo data.
- **Exit criteria:** complete — live Compose migration/seed, API route
  mapping, and authenticated create/status/close smoke passed.

#### Phase 5 Sprint B — Work order UI
- **Status:** complete
- **Goal:** make work orders usable from the web app while matching
  `ESKOM_SMOC.html` Operations → Maintenance (`R.mt`) as closely as the
  Sprint A API allows.
- **Deliverables**
  - Work Orders page placed under the Operations / Maintenance concept
    from the mockup.
  - Create/edit/close workflows.
  - Drag/drop Kanban ticket ordering persisted by
    `bms.work_orders.sort_order`.
  - Filters for status, asset, and priority.
  - "Create work order from alarm" action in Alarm Centre.
  - Audit entry for work order state changes.
  - Layout, labels, status colours, and actions aligned with the mockup's
    "Maintenance Kanban · Work Orders" screen where data exists.
- **Exit criteria:** complete — an operator can create a work order from
  an alarm, track it in the Maintenance Kanban, persist drag/drop order,
  and close it from the UI. Build, migration, compose migration, route
  mapping, and persistence smoke checks passed.

#### Phase 5 Sprint C — Maintenance Schedule Centre
- **Status:** complete
- **Goal:** support scheduled maintenance, not only alarm-driven work, while
  keeping the existing `R.mt` Maintenance Kanban focused on work-order
  execution.
- **Deliverables**
  - Dedicated Maintenance Schedule Centre at `/maintenance-schedules`.
  - Maintenance task templates, including UI creation and management.
  - Recurring schedule model with category and trigger metadata.
  - Asset-linked maintenance history.
  - Upcoming and overdue maintenance view with asset, category, due-state,
    and priority filters.
  - Schedule categories for preventive, predictive, condition-based,
    compliance, AMC, calibration, runtime, seasonal, inspection,
    corrective follow-up, deferred backlog, outage, energy optimization,
    and safety-critical work.
  - Work-order generation from schedule rows into the Maintenance Kanban.
- **Exit criteria:** complete — maintenance schedules can be created and
  managed in a dedicated Schedule Centre, viewed per asset/category, and
  converted into work orders while the Work Orders page remains Kanban-only.
  Build, migration, compose migration, route mapping, database category,
  and manual UI smoke checks passed.

#### Phase 5 Sprint D — Basic rule engine
- **Status:** complete
- **Goal:** introduce rules carefully without a complex visual builder,
  using the mockup's Rule Engine (`R.rl`) as the UX reference.
- **Deliverables**
  - Rule model for simple threshold and time-based rules.
  - Rule execution log.
  - UI to view, enable, and disable rules.
  - Clear distinction between simulator thresholds and future real-source
    rules.
  - Rule cards/table/actions aligned with `ESKOM_SMOC.html` where the
    active scope supports them.
- **Exit criteria:** complete — a simple rule can be enabled, evaluated,
  and traced through an execution log. Build, migration, seed, and
  browser-based Rule Engine smoke checks passed.

#### Phase 5 Sprint E — Energy reports
- **Status:** complete
- **Goal:** generate useful reports from current Energy Centre data,
  using the mockup's Reports & Analytics (`R.rp`) as the UX reference.
- **Deliverables**
  - Report preview screen.
  - Date range selection.
  - Energy summary: kWh, peak demand, PUE, indicative cost.
  - CSV export first; PDF only after the report content stabilizes.
  - Report template cards and preview layout aligned with
    `ESKOM_SMOC.html` where current report scope allows.
- **Exit criteria:** complete — a user can preview and export an energy
  summary CSV for a selected date range. Build, API smoke, and
  browser-based Reports smoke checks passed.

#### Phase 5 Sprint F — Report storage
- **Status:** complete — closed 2026-09-22 by `F3.5b` (ADR 0071, PR #513,
  squash `24fa4eb6`), after `F3.5a` (PR #509, `e7920c57`) on 2026-09-21. The
  sprint was skipped from 2026-08 until the owner ruled at the §10 gate that
  generated reports are stored, listed and downloaded from history
  (`F3.5a`), and that a per-organization schedule renders them on the
  worker and mails them (`bms.report_schedules`, the `reports-dispatch` and
  `reports-render` queues, the email attachment, the Schedules section).
  PDF output, which Sprint E deferred "until the report content
  stabilizes", landed in `F3.5a` as the third format beside CSV and XLSX.
- **Goal:** persist generated report files only after reports are useful.
- **Deliverables**
  - ~~Promote MinIO/object storage if persisted report files are required.~~
    **Promoted 2026-09-15 by ADR 0066 (`F3.3`)** for asset images; the report
    file store reuses `apps/api/src/storage/` and needed no new promotion.
  - ~~Store generated report files.~~ `bms.report_files` (migration `0077`,
    tenant-scoped) plus `POST /api/v1/reports/energy/files`; the object under
    `org/<org>/reports/<fileId>`.
  - ~~Report history page.~~ The History table on the Reports page, for
    master-data admins, scoped by the row's `location_ids`.
  - ~~Download previous reports.~~ `GET /api/v1/reports/files/:id/download`,
    API-proxied, `attachment`, `no-store`.
- **Exit criteria:** met — a saved report is listed and downloaded from
  history; verified on the compose stack and in the browser as three users
  (ADR 0071 Amendment 1).

#### Phase 5 Sprint G — Control Room foundation
- **Status:** complete
- **Goal:** bring the first IBMS Control Room 2D screens into the React app
  with seeded assets and simulator telemetry before broader UI alignment or
  future 3D work.
- **UX source:** `ESKOM_SMOC.html` Control Room routes `R.crOv`,
  `R.crSld`, and `R.crIT`.
- **Deliverables**
  - Seed DB assets for the Control Room electrical path, UPS/battery
    equipment, rack PDUs, Network Rack, and Videowall Server Rack.
  - Extend the simulator so these Control Room assets emit live electrical,
    UPS/battery, rack, and PDU telemetry.
  - Add `/cr-overview` for CR Main Dashboard with KPI ribbon, mini-SLD,
    UPS/HVAC tiles, rack summaries, energy snapshot, active rule warnings,
    and drilldowns for the completed CR modules.
  - Add `/cr-sld` for CR Electrical SLD with metering banner, detailed SLD,
    and Q1-Q12 breaker status/energy table driven by live telemetry and
    enabled rules.
  - Add `/cr-it` for CR IT & Rack Load with rack cards, PDU statuses,
    server inventory, and rule-driven UPS source mapping.
  - Keep the existing `/schematic/sld` DC1 electrical SLD unchanged.
- **Non-goals**
  - No CR UPS Monitoring, Battery Bank, HVAC System, Environment, Security,
    Alarm Management, or Trends pages in this sprint.
  - No Three.js Control Room 3D.
  - No two-way commanding, setpoint changes, breaker operations, or approval
    workflow.
  - No real ingestion/protocol adapters.
- **Exit criteria:** complete — Control Room assets exist in DB, simulator
  telemetry is present for those assets, and browser smoke verifies
  `/cr-overview`, `/cr-sld`, and `/cr-it` render live values.

#### Phase 5 Sprint H — Guided visual rule builder
- **Status:** complete
- **Goal:** let operators create and edit simple rules from the UI without
  introducing a free-form node graph or unsafe command automation.
- **Prerequisites**
  - Phase 5 Sprint D rule model, execution log, and enable/disable flow are
    complete and stable.
  - The available rule inputs are known from current assets and telemetry
    point keys.
  - Rule actions remain limited to notification, review, trace-only, or
    other explicitly promoted non-commanding actions.
- **Deliverables**
  - Guided IF/THEN builder for threshold and time-window rules.
  - Asset and telemetry-point picker backed by current API data.
  - Rule create, edit, duplicate, archive, and draft/publish API endpoints.
  - Server-side validation for asset/point compatibility, supported
    operators, threshold ranges, time windows, and action payloads.
  - Preview/test action that evaluates a draft rule against latest
    available telemetry without enabling it.
  - Audit rows for create, edit, publish, archive, enable, and disable.
  - UI states for draft, enabled, disabled, archived, invalid, and
    never-evaluated rules.
  - Clear copy separating operator-created rules from simulator alarm
    thresholds and future real-source rules.
- **Non-goals**
  - No two-way commands, setpoint changes, breaker actions, or approval
    workflow.
  - No real protocol adapter rules until Phase 2 resumes with confirmed
    source access.
  - No job queue or scheduler dependency unless a later sprint promotes it.
  - No complex drag-and-drop node graph until the guided builder proves the
    model and UX.
- **Exit criteria:** complete — an operator can create a draft threshold or
  time-window rule, preview it against current data, publish it,
  enable/disable it, duplicate/archive it, and see execution traces with
  audit history. Compose migration/seed, API/browser smoke, audit checks,
  duplicate-code cleanup, and build/lint verification passed.

#### Phase 5 Control Room Extension — Remaining 2D CR modules
- **Status:** complete
- **Goal:** promote selected Sprint G non-goals before Sprint I so the 2D
  Control Room covers UPS Monitoring, Battery Bank, HVAC System,
  Environment, and their effect on the CR Main Dashboard.
- **UX source:** `ESKOM_SMOC.html` Control Room routes `R.crUps`,
  `R.crBat`, `R.crHvac`, `R.crEnv`, and `R.crOv`.
- **Completed sub-sprints**
  - **G.1 — CR UPS Monitoring:** added `/cr-ups` with UPS-1, UPS-2, combined
    summary, live UPS KPIs, dynamic UPS block diagram, rule-driven status,
    and disabled/non-commanding Manual Bypass and Battery Test controls.
  - **G.2 — CR Battery Bank:** added `/cr-battery` with two battery strings,
    cell-level simulated telemetry, dynamic cell grid, per-bank
    temperature, battery alerts, rule-driven status, and disabled/non-
    commanding Equalize Charge and Capacity Test controls.
  - **G.3 — CR HVAC System:** added `/cr-hvac` with two precision AC units,
    lead/standby status, animated airflow/indoor-unit diagrams, setpoint,
    return/supply air, compressor/fan, run-hour balance, rule-driven
    status, and disabled/non-commanding Force Changeover and Set Schedule
    controls.
  - **G.4 — CR Environment:** added `/cr-env` with zone temperature/humidity,
    sensor floorplan markers, water leak and smoke sensor tables,
    rule-driven status where data exists, and disabled/non-commanding Test
    Sensors and Calibrate controls.
  - **G.5 — CR Dashboard Integration:** activated CR Dashboard drilldowns
    for UPS, Battery, HVAC, and Environment; added dynamic summary cards
    and included those modules in active warning rollups.
- **Data and simulator notes**
  - Keep feeder breakers such as `CR-Q10` and `CR-Q11` electrical.
  - Promote `CR-HVAC-1` and `CR-HVAC-2` to proper HVAC assets or add
    explicit CR HVAC point generation without losing breaker telemetry.
  - Add seeded environment/leak/smoke assets and simulator point keys only
    for local/pilot diagnostics; no real protocol adapters.
- **Non-goals**
  - No two-way commands, setpoint changes, manual bypass execution, battery
    test execution, equalize charge execution, HVAC force-changeover
    execution, sensor test/calibration execution, or approval workflow.
  - No CR Security, CR Alarm Management, CR Trends, Three.js 3D, or real
    ingestion/protocol adapters in this extension.
- **Exit criteria:** complete — operators can open all four promoted CR
  pages, see live simulated values and rule-driven statuses, drill into
  them from the CR Dashboard, and verify the existing CR SLD/IT pages
  remain stable. Shared, web, DB, API, CR smoke, lints, and simulator
  syntax verification passed.

#### Phase 5 Sprint I — Completed-page UI/UX alignment
- **Status:** complete
- **Goal:** revisit all completed pages and bring their UI/UX closer to
  `ESKOM_SMOC.html` after the Phase 5 operational workflows are complete.
- **Deliverables**
  - Compared every completed page against its closest mockup route /
    renderer (`R.dash`, `R.alm`, maps, `R.sld`, `R.crac`, `R.en`, `R.mt`,
    `R.rl`, `R.rp`).
  - Aligned navigation labels, sidebar grouping, page headers, action bars,
    cards, tables, status pills, and spacing.
  - Preserved existing API contracts and working data flows.
  - Updated `docs/demo-script.md` after visual changes.
- **Exit criteria:** complete — completed pages read as one coherent
  implementation of the original mockup without destabilising Phase 5
  functionality. Shared, web, DB, API, CR smoke, and simulator syntax
  verification passed.

#### Phase 5 Sprint J/K/L/M/N — Location and Access
- **Status:** active — reopened for focused hardening and demo inventory cleanup
- **Goal:** add canonical operational locations, DB-backed access scopes,
  location dashboard drill-down, and scoped UX before the next feature sprint.
- **Current sprint changes**
  - Bottom status bar aligned with `ESKOM_SMOC.html` powered-by copy:
    "Powered By: Euphoria Infotech India Limited".
  - Existing SMOC Pretoria North schematic/demo assets and their asset-group
    memberships moved under `CSMOC Gauteng`.
  - `CSMOC Gauteng` added to the focused simulator scope so those moved
    assets continue to emit live telemetry.
  - `SMOC Pretoria North` and its remaining inventory-only dummy assets were
    removed from seeded data and existing databases; the location no longer
    appears on the Main Dashboard or Sites Map after migration.
  - `/sld` Electrical SLD and `/crac` HVAC-CRAC are temporarily hidden from
    the left module menu while direct routes remain available for validation.
  - Final product branding set to `TRINETRA` across the login flow, app
    shell, browser title, and Executive Dashboard copy; the login screen now
    follows the `TRINETRA.html` split hero/sign-in card direction, uses the
    supplied `Trin.jpeg` logo, and includes
    "Powered By: Euphoria Infotech India Limited".
- **Next planned modification**
  - Replace the Location Dashboard "Top assets" table with a more informative
    paginated all-assets telemetry and risk panel that combines per-asset
    telemetry, freshness/staleness, alarm severity, warning state, and
    work-order context. Every scoped asset for the selected location must be
    reachable in the table; assets without telemetry should still appear as
    inventory rows marked "No telemetry".
- **Implemented before this hardening pass**
  - `bms.locations`, `assets.location_id`, asset groups, group membership,
    user-location grants, and user-asset-group grants.
  - Idempotent seed/backfill from `map_locations`, preserving `site_name`
    compatibility while moving APIs toward stable `locationId`.
  - Minimal demo assets cloned into empty RSMOC locations with unique
    location-prefixed codes.
  - Demo local users: global admin, Western Cape all-asset location admin,
    and Western Cape HVAC asset-group admin.
  - DB-backed `GET /api/v1/auth/me`, scoped asset/map/dashboard/telemetry,
    report, alarm, work-order, maintenance, and rule APIs.
  - Authenticated, per-socket telemetry and alarm WebSocket filtering.
  - Main Dashboard location KPI cards and
    `/locations/:locationId/dashboard` drill-down with denied/empty states.
  - App shell scope badge, limited-scope banner, scoped landing behavior,
    and sidebar hiding for asset-group-only module gaps.
  - OIDC logout redirect repair for the local/pilot Keycloak client and
    app logout flow.
  - Simulator throttling/focus for demo performance:
    `SIM_RATE_HZ=0.2`, `SIM_ASSET_COUNT=all`, and
    `SIM_SITE_NAMES=RSMOC Western Cape,CSMOC Gauteng,RSMOC KwaZulu-Natal`.
  - Telemetry maintenance/performance cleanup: `telemetry.point_values`
    cleared during diagnostics and an index added for dashboard latest-kW
    lookups.
  - `PV-INV-01` moved from RSMOC Western Cape, then grouped with the
    live schematic/demo assets now under `CSMOC Gauteng`.
  - Fixed schematic access guards so Pretoria-only SLD/CRAC pages require
    the complete bound asset set.
  - Control Room overview cards, quick drilldowns, and statuses made
    asset-group aware so WC HVAC users see only HVAC as active.
  - Main Dashboard location cards now mark locations with live telemetry,
    and the left module sidebar is collapsible while preserving mockup
    grouping/active-state language.
- **Hardening checklist**
  - Run a fresh DB migration/seed from empty native and compose databases.
  - Re-run Keycloak realm import/update checks for `admin`, `wc-admin`, and
    `wc-hvac-admin`.
  - Complete page-by-page role walkthrough for global, location, and
    asset-group admins, including direct URL access.
  - Decide whether RSMOC demo assets should become real reusable location
    schematics or remain dashboard/list-only demo assets.
  - Add focused automated tests for access-control helpers, route/page
    visibility, and scoped WebSocket filtering.
- **Previous focused validation:** latest focused checks passed for
  `pnpm --filter web build`, `pnpm --filter @bms/db build`, relevant
  lints, and Docker `web` rebuild/restart. Full clean migration/seed and
  all-role walkthrough remain pending for the revisit.

### Test & CI foundation (F4.4) — active
- **Status:** done (ADR 0014, PR #1)
- **Goal:** a test gate that actually runs, so work can be delegated without
  reading every diff (`docs/build-operating-model.md` §4). Wave 0 of
  `docs/BACKLOG.md`; the first item of the parallel run plan.
- **Delivered**
  - **Vitest** as the runner (the choice `docs/AGENTS.production.md` §10 already
    named), one project per app — `api`, `web`, `ingest`, plus a repo-wide
    `repo` project. `apps/web` inherits its own Vite resolution.
  - Assertions stay in `*.spec.ts`; thin `*.test.ts` wrappers call them. The
    migration was assertion-neutral by construction: 45 deletions, 0 additions
    against the spec files, all of it CLI bootstrap.
  - `tests/repo-invariants.test.ts` fails if any `.spec` file lacks a `.test`
    wrapper — Vitest excludes `*.spec.*` from coverage, so neither the runner
    nor the coverage gate would otherwise notice an orphan.
  - CI now runs `typecheck:tests`, **`db:seed`**, and `test:coverage`. Tests run
    last so a failing unit test cannot abort the job before `db:seed`.
  - Coverage thresholds set to the measured baseline (statements 3.60 /
    branches 1.86 / functions 3.37 / lines 3.72) and ratcheted upward as
    features land. §10's 80%/70% targets are **not** yet adopted.
- **Notable:** the CI `db:seed` step is the first end-to-end verification of the
  repaired drizzle journal (`0018`/`0021`/`0022`) on a genuinely fresh database.
  It passed.
- **Unblocks:** F4.5, F4.7, F4.8, F4.10 (Wave 1) and F3.21 (Wave 2).
- **Owed:** ~~a `chore(agents):` commit adding a testing section to `AGENTS.md`
  and correcting its §2 CI/CD row~~ — **done**, AGENTS.md §4.6.


### End-to-end browser suite (F4.7) — done
- **Status:** done 2026-10-12 (ADR 0100, #819). The labeled CI run passed
  7 tests in 16.9 s; the job took 3 min 18 s.
- **Goal:** a browser layer that runs on demand. Five Playwright specs on
  Chromium (local login, live simulator value, alarm acknowledge, master-data
  chain, location scope) against the built web bundle, the API from source and
  the simulator.
- **Delivered:** private package `apps/e2e` (`@playwright/test` 1.63.0), the
  `pnpm test:e2e` script, repo invariants in `tests/f4.7-e2e-invariants.test.ts`,
  and `.github/workflows/e2e.yml`, which runs on the `e2e` label or by manual
  dispatch only. `pnpm test` and `test:coverage` never collect it. Local run
  steps: `docs/local-setup.md`.

### Access control hardening (F4.11, F4.12) — done
- **Status:** done (ADR 0017, PR #2)
- **Delivered:** the operations write matrix. Sixteen mutating endpoints across
  rules, alarms, work orders and maintenance carried `JwtAuthGuard` and **no
  role check** — any authenticated user, `viewer` included, could author rules
  and close work orders. `assertOperationsWriteRole(jwt, class)` now gates them
  before the scope check, resolving the role from `bms.users` rather than the
  JWT claim.
- **Notable:** `rules/preview` was exempted in an earlier draft as
  "verified non-persisting". That was wrong — it inserts a `rule_preview` row
  into `bms.audit_log` on every call. Two independent reviews caught it. A
  `viewer` could otherwise have driven unbounded audit growth with
  caller-chosen strings.
- **Mirrored into:** AGENTS.md §2 Operations row and §4.7.

### Encryption at rest (E8.1) — partial by design
- **Status:** software scope done; the rest is permanently out of repo scope
- **Delivered:** AES-256-GCM for RTU connection credentials (ADR 0012),
  fail-closed on an unset `CREDENTIAL_ENCRYPTION_KEY`.
- **Deliberately not built:** full-disk / volume / KMS encryption is a deployer
  action and not implementable in this repo. **Object-storage bucket encryption
  was settled by ADR 0066 decision 8 on 2026-09-15 (`F3.3`: SSE and TLS to the
  store are deployer requirements, the API refuses `http://` without an
  explicit flag); automated encrypted backups (`E8.2`) stay deferred to their
  own backlog item, not cancelled** — see the ownership table in
  `docs/security/encryption-at-rest.md`. Its review raised **E8.3** and **E8.4**
  as new backlog scope.
- **Owed:** a retro ADR recording the boundary, or an explicit documented
  exemption. Tracked in `docs/BACKLOG.md` §5 as an open human decision — so the
  "permanent" half of this boundary is **not** settled yet.

### Access-control integration tests (F4.10) — done
- **Status:** done (PR #4)
- **Delivered:** all four `scopeFromSource` branches and the ADR 0017 write
  matrix, asserted against a **real** database with every expectation computed
  by independent SQL rather than read back from the service.
- **Notable:** two assertions shipped in a state where they *could not fail*,
  and only measurement found it — a fresh database had 147 assets and **zero**
  gateway-less, plus 16 locations and **zero** inactive, so two filters were
  indistinguishable from no filter. Fixed at the fixture
  (`packages/db/src/access-fixtures-seed.ts`), not the assertion.

### Asset templates (F2.1, F2.2) — done
- **Status:** done (ADR 0015 + Amendment 1, PRs #5 and #7)
- **Delivered:** `bms.asset_templates` + `bms.template_points`, where a row
  **is** a version and `assets.template_id` pins it. Published versions are
  immutable; editing one creates the next draft. Instantiation
  (`POST /admin/asset-templates/:id/instantiate`) builds assets from a
  published version and needed **no DDL** — F2.1 shipped `assets.template_id`
  ahead of it so F2.2 would not take the migration lock.
- **Amended during F2.2, both recorded in ADR 0015 Amendment 1:** the payload
  target became `rtuId` **xor** `locationId`, because ADR 0018 had since made
  `assets.rtu_id` nullable and the original RTU-only shape could not express a
  gateway-less asset; and §7's instantiate predicate was replaced, because
  `canManageTemplate AND canManageLocation` is **unsatisfiable** for
  `location_admin` — the one role §7's own prose exists to allow.
- **Notable:** a permissions rule with no caller is not verified by being
  reviewed. F2.1 defined the predicate and never exercised it; F2.2 was the
  first code to call it, and that is when the contradiction surfaced.
- **Unblocks:** nothing immediately — `F2.6` also needs `F2.4` and `F3.22` also
  needs `F3.21`. The critical path's next move was **E1.7**, below.
- **Mirrored into:** AGENTS.md §2 Asset templates row, §3, §4.7, §6.

### Template content model (E1.7) — done
- **Status:** done (ADR 0019, PR #9). No DDL, no new dependency.
- **Delivered:** `asset_templates.content` tightened from `z.record(z.unknown())`
  into a contract **tiered by whether a consumer exists**:
  - *Bound* — `alarms` and `maintenance` import their enums from
    `rules.schema.ts` and `maintenance.schema.ts` rather than restating them, so
    a template cannot author an alarm the rule engine cannot run.
  - *Anchored* — `kpis` carry an opaque `expression` behind a
    `dialect: "unvalidated"` discriminator (`F2.3` owns formula syntax);
    `dashboards` carry ordered point keys and nothing else (`F3.1` owns the
    widget vocabulary).
  - *Reserved* — `health` and `optimisation` are **rejected**, each naming its
    own blocking item (`E1.1`, `E1.6`).
  Reference validation runs on create, update and publish; publish also
  re-parses stored content, because `content` and `points` are patched
  independently and a points patch can orphan content the request never
  mentioned.
- **Deliberately not delivered *at the time*, and half of it since shipped:**
  nothing materialises a maintenance plan into `bms.maintenance_task_templates`
  (its `asset_id` is `NOT NULL`), which is still `E3.x` work with its own ADR.
  The alarm half was delivered by `E2.4` under ADR 0058 on 2026-09-07 — a
  template alarm becomes an `bms.automation_rules` row per created asset at
  instantiate, and the three fields a template does not carry are supplied by
  the ADR rather than invented.
- **Notable:** `E1.7`'s backlog row promises six things, and five of the six
  consumers did not exist on `main`. The item is really five reopenings gated on
  five different future items — `F2.3`, `F3.1`, `E1.1`, `E1.6`, `E2.1` — not one
  feature. Checking consumer state before designing changed the shape entirely.
- **Unblocks:** **`E5.1`** (water-treatment domain pack — P0 flagship, Ion
  Exchange's core business), plus `E5.2` and `E5.3`. `E2.2` and `E1.3` stay
  blocked on `E2.1` and `E1.1` respectively.

  > **This block is `E1.7`'s record and stands as written.** Two of its claims
  > have since gone stale, corrected here rather than edited into the sentences
  > above — the same convention the `F2.5` bullet below uses.
  >
  > **`E2.2` is no longer blocked on `E2.1`, and has since shipped**
  > (*Unblocks*, above). `E2.1` closed on 2026-08-19 under ADR 0034, which
  > unblocked `E2.2` the same day; the sentence above outlived that by three
  > weeks. `E2.2` itself was delivered on 2026-09-08 under ADR 0059 — see its
  > own section below. Three claims stale now, not two.
  >
  > **`E1.3` is no longer blocked on `E1.1`** (*Unblocks*, above). The client's
  > 2026-08-22 answer retired that edge rather than delivering it: the go-live
  > score needs no model. `E1.3` shipped on 2026-08-30 under ADR 0050, and the
  > five-input SOW §4.3 score that does still need `E1.1` took its own row,
  > `E1.8`. So `health` has left *Reserved* too, and `optimisation` is the only
  > section left there.
  >
  > **`dashboards` stopped carrying "ordered point keys and nothing else"**
  > (*Anchored*, above) when `F3.1a` landed ADR 0047 — it carries typed
  > `widgets[]` now. That claim was already stale before this sweep and was
  > left alone, which is what identifies this block as a record rather than a
  > live index. Noted, deliberately not edited.
  >
  > **`E5.1` closed on 2026-09-03** (*Unblocks*, above, and the chain this
  > block opened): the flagship shipped as six provisional water plant
  > templates under ADR 0040 — STP, ETP, cooling tower, WTP, RO, softener —
  > with 103 points over a 98-code water vocabulary, 40 pair-absent alarms
  > each carrying the `philosophy` object this block's §3 anchored, and 23
  > maintenance plans, through the stock catalog `F2.13` built (PR #293). The
  > client's redline of `docs/e5.1-derived-taglist-v1.md` lands as template
  > v2. **`E5.2` closed the same day** (PR #297): six machine classes — pump
  > set, VFD, air compressor, chiller, AHU, boiler — under ADR 0053, 141 points
  > over 107 new codes, 52 pair-absent alarms each with a `philosophy`, 24
  > plans, and the first domain (`mechanical`) added through the seed path
  > rather than a migration. **`E5.3` closed on 2026-09-04** (#300 and #301):
  > nine building classes — lighting zone, fire panel, access door, occupancy
  > zone, parking level, IAQ node, BAS gateway, lift, escalator — under ADR
  > 0054, 235 points over 206 new codes, 78 pair-absent alarms each with a
  > `philosophy`, 33 plans of which 10 are `safetyCritical`, a second domain
  > (`facility`) through the same seed path, and the class vocabulary in a
  > second file because `constants.ts` had reached §4.5's cap. It shipped as
  > two pull requests under one ADR and one plan, the pack measuring about
  > 1.8× `E5.2`. **That completes Track B's three domain packs** — the stock
  > catalog holds 27 entries over four packs and `bms.point_keys` 604 codes —
  > so **no row succeeds `E5.3` as the head of Track B**; which of the track's
  > remaining rows leads is the owner's to pick.
- **Owed:** ~~the AGENTS.md §2 promotion, in its own `chore(agents):` PR
  (§9.10)~~ ✅ **cleared** — §2 gained a *Template content* row, and §6 gained
  the two deferral bullets covering what ADR 0019 deliberately left closed.

### MQTT ingest beyond one RTU (F1.7) — five of twelve, measured
- **Status:** ✅ **2026-08-22** on `feat/F1.7-mqtt-fleet`, eight commits of
  work, and **merged the same day** — PR
  [#133](https://github.com/GhochangFu/EMS/pull/133), squash `1e33ca35`, which
  lists ten commits: the eight, the ADR 0007 Amendment 1 acceptance, and a
  merge from `main`. The "Not merged" sentence this replaces reached `main`
  already false, in the closure sweep
  ([#134](https://github.com/GhochangFu/EMS/pull/134)) that merged 69 seconds
  after the merge it denied — #133 at 15:10:23Z, #134 at 15:11:32Z.
  **ADR 0007 Amendment 1 accepted 2026-08-22** at the §10 gate, superseding
  decision 4's "one pilot RTU only".
- **Delivered:** per-RTU liveness on the health endpoint (a device that has
  never published is listed, not omitted); payload-to-topic binding, closing an
  impersonation path where one message both falsified a station's telemetry and
  silenced its outage alarm; a seed that asserts the enabled set **once**,
  stamps `meta.enabledSetVersion`, then defers to the operator in both
  directions; a read-only fleet probe that reports which keys arrive **empty**,
  not merely which arrive.
- **The set is five, not nine, and that is the substance of the item.** A 600 s
  probe found nine of twelve publishing. Four of those nine then failed a second
  filter: Salkumarhat I/II send all 27 keys with **17 carrying no reading** (the
  Modbus block, including the `kw` the dashboard counts), and Mora Nodir Kuthi
  II / Bhutnirghat II run **−3:02:36** and **−0:21:34** behind, so their rows
  land outside every recency window. Enabling an RTU makes `apps/sim` skip its
  assets, so a station that cannot deliver a readable value goes from simulated
  to **dead** — worse than leaving it on catalog data.
- **What this cost to learn:** an early diagnostic bounded on `now() -
  15 minutes` reported two *healthy* stations as writing nothing at all. They
  were the two lagging by more than fifteen minutes. Any dashboard doing the
  same omits them the same way — recorded as `F4.57`.
- **Two false greens, both found by review and killed by mutation:** the entire
  seed mechanism could be reverted verbatim with 145 tests still green, and the
  enabled set could change without the version stamp moving. Closed by a
  **two-pass** seed integration test (one pass cannot reach the branches that
  matter, because CI seeds a fresh database once) and by deriving the stamp from
  a digest of the set *and* pinning the five by name.
- **Verified:** 133 files / 495 tests serially, exit 0 — **on the branch, before
  the merge from `main`**; the squash message for `1e33ca35` reports 143 files /
  580 tests on the merged tree. Live at `rtus=5
  stale=0`, all five writing and all seven held-back writing zero; API checked
  at query level (OIDC mode blocks local login), `apps/web` N/A.
- **Unblocks:** nothing directly — no row lists `F1.7` as a whole-token
  dependency. `F3.16` and `E1.1` carry the `F1.x` wildcard, and `F3.16` overlaps
  the two rows below.
- **~~Owed: the `F4.37` ingest-side clamp~~ — settled 2026-09-10 as `F4.57`,
  and settled the other way.** The owner declined the clamp under ADR 0061 and
  chose to record **both** times: `time` is the ingest receive time and
  `device_time` keeps the device's own claim, unclamped. The false-fresh half
  this bullet describes is closed at the source rather than bounded. Verified
  live on all five enabled stations, each writing `device_time` with **zero
  spread within the device** and the ordering matching this fleet probe's
  independent measurement 19 days earlier.
- **Still owed:** the AGENTS.md §6 sweep in its own `chore(agents):` PR
  (§9.10), and of the seven rows this item raised — `F1.15`, `F4.57`–`F4.62` —
  six remain: `F4.57` closed, and `F4.58` (the absent-reading counters) still
  overlaps `F3.16`. *(2026-09-26: `F4.58` closed too — PR #580; it took the
  log line and the per-point health half, and left alarms to `F3.16`.)*

### Ingest adapter framework (F1.1) — strangler migration complete
- **Status:** ADR 0016 §6 **commits 2 and 3 landed** (PR #13, then PR #19 on
  2026-08-06), and **commit 4 followed on 2026-08-14** — see below.
- **Delivered:** `apps/ingest/src/host/` — supervisor (one per endpoint, owning
  every timer), exponential backoff with jitter, bounded drop-oldest sample
  queue, ADR 0018-axis binding plan, normaliser, the NOTIFY chunker that the
  remaining copy (`apps/sim/src/index.js`) collapses into at `F1.11`,
  plain-text health endpoint on `INGEST_HOST_HEALTH_PORT` (9103, kept separate
  from the retired 9102) — plus `src/adapters/mqtt.ts`, `src/adapter/registry.ts`,
  and a shared adapter conformance suite. `src/main.ts` is wiring only, and since
  commit 4 it is the **only** entry point: `src/index.js` was frozen throughout
  the migration and then deleted. Operator notes: `docs/ingest-host.md`.
- **Scope promoted:** the interface, the host, and MQTT — which ADR 0007 had
  already promoted and this only ports onto the interface. Individual protocol
  adapters (F1.2 Modbus — built, ADR 0141; F1.3 BACnet — built, ADR 0143; F1.4 OPC-UA, F1.5 SNMP/REST, F1.6 DCS)
  each still need their own ADR under AGENTS.md §10 — unconditionally, not only
  where a protocol library has to be settled under §9.4.
- **~~Owed~~ ✅ commit 3 — done 2026-08-06, and the premise it was owed on was
  wrong.** This section said the parallel run was "not reproducible locally; no
  pilot runs on a dev machine". There was no separate deployment: the PHE pilot
  had **never been brought up anywhere**. Once the broker credentials were
  supplied it came up on this compose stack, the parallel run went ahead against
  the live Bhutnirghat I feed, and the cutover followed the same day. Full
  evidence in `docs/ingest-host.md`; in summary — an empty point-set differential
  in both directions between legacy-only and host-only windows, no duplication in
  the parallel window, `kwh_total` continuous across the handover, and
  `INGEST_NOTIFY` suppression verified against a positive control.

  *Two caveats on that evidence.* The window boundaries were derived from the
  measured device-clock skew rather than per-row process attribution, and the
  parallel window is **one message wide** — the uniformity across all three
  windows makes the conclusion robust, but that single row is the only direct
  evidence of concurrent non-corruption.

  The pre-check this section recorded — a read-only differential showing the
  legacy `assets.rtu_id` query and the host's `asset_points.rtu_id` query
  resolving an identical 22-point set — was re-run against the real feed and
  held. Its own caveat, that it proved only "like with like" and nothing about
  the pilot's data, was **dissolved rather than answered**: the local seeded
  database *is* the pilot's. Same for Resolved decision 5. Treat the 22 as
  historical — the catalog is 21 since migration `0025` dropped
  `device_timestamp`.
- **~~Owed~~ ✅ commit 4 — done 2026-08-14, four of its five actions.** The
  repository owner took ADR 0016 Resolved decision 4's named-owner gate.
  `apps/ingest/src/index.js` is deleted, `"start"` runs `dist/main.js`,
  `start:host` is gone, the compose `command:` override is gone, and the
  `INGEST_NOTIFY` flag is deleted so `pg_notify` is unconditional. That last one
  was the point rather than tidying-up: after the cutover the flag's off-default
  was the only reachable state in which telemetry lands while every dashboard is
  dead, with no error and no alarm, and for eight days compose's
  `INGEST_NOTIFY: "on"` line alone stood between the pilot and that.
  `MQTT_RECONNECT_MS` and `INGEST_METRICS_PORT` went with the entry point that
  was the only reader of either.

  **The downstream half closed on 2026-08-14 as `F4.34`** (PR #33, merged
  `c27e9c8`). Commit 4 made that dead-dashboard state unreachable *by ingest
  configuration*; the API's `LISTEN bms_telemetry` still had no error handler and
  no reconnect, so the same outage was one hop away. It was worse than the
  narrowing recorded: `pg.Client` is an `EventEmitter`, an `error` event with no
  listener throws, and with no `uncaughtException` handler in `apps/api` and no
  `restart:` on the compose service, a dropped connection took the **whole API**
  down and left it down — reproduced against a live database rather than reasoned
  about. The listener now supervises itself, and
  `bms_api_telemetry_listener_connected` on `/metrics` is the signal that a
  realtime path has died while REST keeps serving. `/health` was deliberately
  left alone: it is a liveness probe, and restarting a process that is serving
  traffic correctly is not the right response to a lost subscription.

  **`F4.36` closed the last unvalidated path into that fan-out on the same day**
  (PR #36, merged `bb37187`). The payload was `JSON.parse`d and cast straight to
  `TelemetryReading[]`, and the damage was not the one the row predicted: one
  `null` reading threw inside `AlarmThresholdService.collapseLatest`, which runs
  before any rule, and the throw is caught as a *warning* — so a single bad
  entry silently suppressed alarm evaluation for every good reading beside it.
  Invalid readings are now dropped individually and the rest of the batch is
  delivered, precisely so one malformed reading cannot blind the alarm path.
  Watch `bms_api_telemetry_readings_dropped_total`.

  **`F4.37` closed the future-dated case on the same day** (PR #39, merged
  `3c7e1ce`), and it closed it in the web client rather than the schema. A
  future timestamp made `Date.now() - lastSeenMs` negative, which is also not
  `> FRESH_MS`, so a dead asset rendered `running` — permanently, since for an
  asset that never sends again the future never arrives. The API still accepts
  such a reading **deliberately**: `resolveSamples` trusts `sample.at` and the
  PHE pilot writes 33 minutes ahead of `now()`, so rejecting it server-side
  would delete real telemetry. Re-verified rather than assumed — a reading dated
  33 minutes ahead was published against the running stack and was accepted and
  broadcast with the drop counter unmoved. The client now clamps on arrival, so
  a skewed producer costs at most `FRESH_MS` of delayed offline detection.

  Two things about this item are worth carrying forward more than the fix. The
  first is that **the clamp alone would have shipped doing nothing.** Staleness
  is computed during render, so it is only re-evaluated when something
  re-renders — and the only thing that reliably did was an incoming reading,
  which is precisely what stops in the case the guard exists for. A `staleTick`
  in the provider is what makes it observable; the consumer pages'
  `refetchInterval` is not a substitute, because TanStack v5 structurally shares
  results and notifies nobody when a refetch changes nothing. The second is
  `F4.38`, raised here and **more severe than the item that found it**: the
  seven control-room pages derive their tiles without consulting freshness at
  all, so a dead leak or smoke sensor renders `normal` indefinitely — no clock
  skew and no attacker required. It was left for the owner because `mergeStatus`
  ranks `critical` above `offline`, and whether a sensor frozen mid-alarm should
  keep escalating is a product decision in a safety path.

  **`F4.38` closed it the next day** (PR #45, merged `00d1acc`) under
  **ADR 0027**, whose four decisions were taken at the §10 gate: staleness
  outranks every value-derived state, `offline` outranks `critical` in the page
  banner, a stale tile renders `—` rather than its last numbers, and aggregates
  exclude stale slices and flag the count. The banner ranking has a known cost —
  one dead sensor can outrank a *different* live critical — so every merging page
  carries a live-critical count that nothing outranks.

  Two things from it are worth more than the fix. **It was the first item
  verified against the running Docker stack under the rule added in PR #43**, and
  that check earned its place immediately: with nothing reporting for 3.3 hours
  the main dashboard read `OK` for every domain, four leak sensors read `DRY` and
  four smoke sensors `NORMAL`. Stopping the simulator with no reload showed the
  tiles flipping inside the freshness budget — proof that `staleTick`, not the
  gate, is what makes any of it observable. The check also found a bug no test
  could reach (one tile reading "4 sensors · 8 stale") and raised **`F4.39`**:
  the SLD's `BATT-1 · 384 V` is a hardcoded literal, so no staleness gate can
  ever reach it.

  **`F4.39` closed that the same day** (PR #48, merged `816f14e`) under
  **ADR 0028**, and it turned out to be about the assumption underneath
  ADR 0027 rather than about literals. ADR 0027 answered *"is this reading
  current?"* and took for granted that the thing on screen was a reading. The
  row as raised was wrong twice: it said no other page was affected (five are,
  though most of those are legitimate nameplate data), and it missed the worst
  class entirely — values **synthesized from real telemetry and labelled as a
  different measurement**. `Voltage Y` was the measured R phase `+ 0.7`; the
  battery grid derives all 32 cell voltages from one string reading. Those pass
  the staleness gate *correctly* — they blank when the source dies and move when
  the real reading moves — which is exactly what makes them convincing. A static
  `384 V` at least sits inert.

  The rule that came out of it: **a value may be labelled a measurement of X
  only if it comes from telemetry that measures X.** `kVA` from `kW` and `pf` is
  fine; 32 cell voltages from one string voltage is not. Everything static now
  renders through a marker component as nameplate, configuration or simulated.

  **The review record is the part worth keeping.** Three rounds killed nine
  mutations a green suite had already accepted and falsified five of my own
  claims. Restoring the two literal battery voltages — verbatim the defect the
  item existed to fix — passed everything. Gutting both marker components left
  every call site correctly wrapped and no marker rendered anywhere, which is
  the `F4.37` class arriving from a new direction: every check asserted that
  call sites *use* the guard and none asserted the guard *does* anything. And
  two findings in the final round were each the same defect one call site over
  from a fix made in the round before — which is why AGENTS.md §4.4 now says
  fixing the instance is not fixing the class.

  The deployment check earned its place a second time, finding four things no
  test reached, including a **failed rebuild that went on serving the previous
  bundle** — indistinguishable from a working fix until the asset hash was
  compared with what the browser had loaded.

  **And the invariant written to hold the fix was itself defective** — it
  searched each file for `isStale(`, and two pages call it a second time for an
  unrelated header value, so deleting the status guard outright left every test
  green. That is AGENTS.md §4.4's seventh instance: a guard defeated by a decoy
  call in the same file.

  **`F4.40` came out of verifying `F4.39` and is about the test suite rather
  than the product** (PR #52, merged `d2132eb`; sweep #53, `fae282c`). Two
  suites failed on `main` with a working stack, and both assumed **the database
  has no history** — which is true of CI, whose database is created per run, and
  of nothing else. A fixture cleanup deleted through a subquery on `asset_id`, a
  **segmentby** column: a constant filter there prunes compressed batches, a
  subquery cannot be folded to one, so TimescaleDB decompressed every batch to
  evaluate the predicate. Measured **186706 tuples decompressed while matching
  zero rows** — the cost set by what the statement must examine, not by what it
  deletes. And a policy check asserted `job_stats.total_failures = 0`, a
  lifetime counter that never resets, so one transient failure reddened the
  suite for the life of that database (1 failure against 432 successes, the
  aggregate current). `DATABASE_URL=… pnpm test:coverage` now completes on an
  aged database — 56 files, 162 tests — where before it could not run at all.

  **The item's most useful output was a line in the rulebook, not in its diff.**
  AGENTS.md told the next migration that deletes telemetry to follow migrations
  `0014` and `0021` as precedents, and both use `DELETE ... USING <temp table>`
  — the join form that now fails on a compressed hypertable. They were correct
  when written; migration `0028` added compression underneath them afterwards.
  Forward-only, so they stay; the static invariant is scoped to `.ts`
  deliberately, so it cannot fail the build on two files nobody may edit — which
  is exactly why the rule for the next migration had to be written in §4.4. It
  surfaced only by chasing an overclaim in one of this item's own comments.

  **§4.6 gained the half of its asymmetry it was missing.** It covered a skipped
  suite reporting green; it did not cover CI having no history at all. A suite
  can be permanently green in CI and structurally red on every real database,
  which is the worse direction: the pipeline reports success while the people who
  run the suite learn to ignore it.

  **`F4.20` gave the API an OpenAPI document, and its real subject is how much a
  green suite does not tell you** (PR #61, merged `2645263`; sweep #62; ADR 0029
  and both amendments). The document is generated from the Zod schemas that
  already validate each request, because `@nestjs/swagger`'s decorators read
  TypeScript metadata off DTO classes and this codebase has none — the default
  approach yields a route index with every payload an untyped object *while
  looking complete*. 43 handlers are joined to their schemas by Nest
  `operationId` in one registry file, so a renamed schema is a compile error
  rather than a stale document.

  **Two amendments, both from measurement rather than review.** The first:
  `zod-to-json-schema` emits **nothing** for `.refine`/`.superRefine`, so 63
  schemas convert with zero failures while **11 refinement sites vanish** — shown
  on `telemetryReadingSchema.time`, where a payload Zod rejects is accepted by
  the generated schema. The owner's chosen fix, carrying the validator's own
  message into the document, turned out to be impossible: `.refine` captures its
  message in a closure and `_def.message` is `null`. So the marker is derived and
  the prose is authored, and because `.describe()` placed *before* a refinement
  is silently discarded, the guard checks order rather than presence.

  The second **reversed an accepted decision**. Putting the document behind the
  JWT was built, deployed, and then measured not to work: Swagger UI sends no
  `Authorization` header when it fetches a spec, so the page rendered "No
  operations defined in spec!" with nothing able to recover it. The docs are now
  absent or open, never guarded, gated by `API_DOCS_ENABLED` — and since the API
  image sets `NODE_ENV=production`, the compose stack serves nothing until a
  developer opts in through their own `.env`.

  **Three defects were found by fetching the served document, none reachable by
  the suite.** `/docs/swagger-ui-init.js` answered 200 with no token at 128 KB,
  carrying every path in the API, so the guard was protecting one copy while
  another sat in the open — the exact failure the comment two lines above it
  warned about. A `GET`'s schema was split into query parameters in a way that
  discarded the object-level refinements, so both audit routes shipped with
  their window rules stated nowhere despite carrying a `.describe()` and passing
  every check. And the UI could not read its own document. This is the fourth
  consecutive item where the deployment check found what the tests could not,
  and the sharpest case yet: a green suite, two clean typechecks and a static
  invariant, and three defects in what was actually served.

  **One guarantee did not land in the form its ADR specified, and the reason is
  now a rule.** Decision 6 asked for a runtime operation count; a Nest module
  cannot be instantiated in a test here, because vitest's esbuild transform emits
  no `design:paramtypes` and constructor injection resolves to `undefined`. No
  test in this repo has ever built one — that is why every integration suite
  constructs services directly. The count was verified manually instead, and the
  static check standing in for it says so in its own comment rather than passing
  as the gate.

  The ADR 0016 §5 backoff moved to `packages/shared/src/ingest.ts` in the same
  change, because that listener became its second consumer and the ADR states
  those numbers precisely so a second policy never gets invented. Note that
  `packages/shared` sits **outside** the coverage denominator, so the extraction
  lowered the reported percentage while removing a duplicate and adding no
  untested line.

  **The fifth action did not land, and is reassigned.** Retiring the
  `MQTT_USERNAME` / `MQTT_PASSWORD` fallback needs an encrypted credential row to
  read instead, and `bms.rtu_connection_configs` is still empty — re-measured
  2026-08-14 rather than taken from Resolved decision 5's 2026-08-04 reading,
  because AGENTS.md is explicit that the emptiness is a measurement with a date
  and E8.3 shipped a UI that can write that table. `CREDENTIAL_ENCRYPTION_KEY`
  *is* set, so the blocker is data rather than configuration. It moves to
  **`E8.4`**, which already owns the credential surface. Recorded in **ADR 0016
  Amendment 3**, which also discharges Resolved decision 5's "confirm against the
  production pilot" caveat — the database the pilot writes to is the compose
  `postgres` service, so the database needing confirmation was the pilot's.
- **Still unretired on 2026-09-11, and now honest rather than silent.** `E8.4`
  shipped under ADR 0062 and kept the fallback (decision 10): the table was
  re-measured at **0 rows** as a superuser, so the condition ADR 0016 set for
  retirement is still unmet and the blocker is still data. What changed is that
  `resolveMqttConnection` now reports `credentialSource: "env"` when it hands
  back the environment's account, and the host logs one warning per RTU per
  process naming it — so an operator can see which RTUs still share the global
  broker account instead of inferring it. **`E8.4` stays open on this one
  action**, and ADR 0016 Amendment 6 records that the file itself changed.

  **Two structural guarantees are now repo invariants**, because no behavioural
  test can fail when a second entry point merely *appears* or when an
  `INGEST_NOTIFY` branch is added somewhere new: `apps/ingest/src` must hold
  exactly one entry point and it must be `main.ts`, and nothing outside the specs
  may read the flag or set it in compose. Both were mutation-tested, along with
  reinstating `notifyEnabled`, suppressing NOTIFY in `writeResolved`, rendering
  `notify=off`, and repointing `start` at the deleted file — six mutations, six
  failures.

  **One thing this closes off:** reverting the cutover used to be deleting one
  compose line, with no rebuild and no code edit. It is now reverting a commit.
  That fallback was given up deliberately — a permanent second entry point is
  precisely the strangler failure mode Resolved decision 4 named.
- **Known limits carried forward:** reload refreshes point *mappings* only (a
  new RTU or a changed endpoint needs a restart); RTUs sharing an endpoint share
  credentials — `F1.7` **raised** this, it did not close it, and the open row is
  `F4.62`; ~~a batch lost to a failed write is gone until `F1.10`
  adds disk buffering~~ ✅ **`F1.10` (2026-09-06)** — a failed write now spills
  the batch to a disk tier under the supervisor and replays it when the
  database returns, bounded at 1 h and 256 MiB; ~~telemetry authenticity rests
  entirely on broker ACLs, which `F1.7` should carry in its scope~~ ✅ **`F1.7`
  (2026-08-22)** — payload-to-topic binding closed the impersonation path, as
  the F1.7 section above records; broker ACLs are no longer the only check.
- ~~**Owed:** the AGENTS.md promotion (ADR 0016 Resolved decision 8)~~ ✅
  **cleared** — the §2 *Ingest adapters* and *Real ingestion* rows, the §3 tree,
  §6 and the §8 "also promoted" paragraph now describe the host, and §6 gained a
  second bullet holding commits 3 and 4 human-gated.

### Asset source-axis separation (ADR 0018) — done
- **Status:** done
- **Delivered:** `assets.location_id` is `NOT NULL` and `assets.rtu_id` is
  nullable; telemetry provenance moved to `asset_points.source_kind`
  (`measured` / `manual` / `computed` / `unmapped`), enforced by
  `asset_points_source_ref_check`. An asset must be *somewhere* and need not be
  *wired*, and one asset can now mix measured, hand-entered and computed points.
- **Unblocks:** F1.8, F1.9 — both merged 2026-08-20.
- **F1.8 (manual telemetry entry) merged 2026-08-20** — PR
  [#110](https://github.com/GhochangFu/EMS/pull/110): `POST
  /admin/telemetry-entry/manual-readings` and the Manual Entry admin screen
  (`/admin/manual-readings`), composing with `TelemetryWriteService` (Phase A,
  merged in PR #108) rather than re-implementing its catalog/unit-precedence/
  retention logic. **Notable:** a live Docker-stack verification pass (real
  Keycloak logins as all three seeded roles, not a mock) found a real bug in
  the shared `HierarchyFilterBar` component — the locations query was gated on
  the raw, never-set `organizationId` instead of the resolved locked-org id,
  silently emptying the whole location→RTU→asset cascade for every
  non-global-admin user on any screen using the picker. Fixed via TDD
  (`resolveEffectiveOrganizationId`); this was not caught by any prior review
  pass, only by driving the UI as a scoped user.
- **F1.9 (CSV/Excel telemetry bulk import) merged 2026-08-20** — PR
  [#109](https://github.com/GhochangFu/EMS/pull/109): `POST
  /admin/telemetry/import/preview` and `.../commit`, a pure row parser plus
  asset-code resolution composed with the same shared write path,
  scope-checked at both preview and commit so an out-of-scope `asset_code`
  and a nonexistent one are indistinguishable. **Notable:** rebasing onto
  ADR 0035's `xlsx` CDN pin (0.18.5 → 0.20.3) surfaced a second real bug —
  `cellDates: true` silently shifted every imported timestamp by the host's
  local UTC offset, for both CSV and genuine binary XLSX date cells, and
  the existing "real Excel date cell" unit test missed it because its own
  fixture builder wrote dates through the same buggy conversion on the write
  side, cancelling the read-side bug out. Fixed by decoding date-typed cells
  as raw numeric serials via `XLSX.SSF.parse_date_code` + `Date.UTC`, and
  text cells via `Date.parse` — both host-timezone-independent. Confirmed
  live: an explicit-offset timestamp uploaded through the real page landed
  in the database at the exact correct UTC instant.
- **Merge conflict:** #109 and #110 both independently edited
  `apps/api/src/admin/admin.module.ts`, `packages/shared/src/index.ts`,
  `vitest.config.ts` and `docs/BACKLOG.md` (each ratcheting coverage
  thresholds from their own isolated measurement). Resolved by hand after
  #110 merged first; coverage thresholds re-measured against the combined
  codebase (94 files / 286 tests: 47.5/43.34/48.55/47.61%) rather than
  trusting either PR's pre-merge number.
- **Owed:** the companion ADR on location *depth* (`locations.parent_id`,
  `parent_asset_id`, and retiring the Eskom-era `locations.type` union). The
  design question is answered — subtree inheritance is in — and F4.10 carries an
  armed tripwire (`assertLocationManagementIsFlat`) that goes red the moment
  inheritance widens `writableLocationIds`.

### Audit read API and export (F4.14) — done
- **Status:** done (ADR 0021, commit `73a9fd2`). No DDL, no migration lock, no
  new dependency — `xlsx` was already an api dependency. Landed directly on
  `main`, so unlike F2.1/F2.2/E1.7 there is no PR number to cite.
- **Delivered:** `GET /api/v1/admin/audit` and `/audit/export` (CSV + XLSX) in
  `apps/api/src/admin/audit/`. `bms.audit_log` had been written since ADR 0009
  and never been readable. Global admin only as shipped — widened to
  `organization_admin` for its own organizations' rows by **ADR 0046**
  (`E7.1e`, PR #188), which also rules that a scoped reader never sees a
  `NULL`-organization row. **The projection narrowed with the audience**
  (Amendment 2, `E7.1h`, PR #191): a scoped reader keeps `actorEmail` — the
  answer to *"who changed this"*, which the ledger exists to give — and never
  sees the acting operator's `oidcSubject`, removed in SQL. The writers still
  record it; the global admin's view is the forensic record.
  Offset-paginated with a `(created_at, id)`
  tie-break so pages are stable, export bounded by a required ≤366-day window
  and a 50,000-row cap that **refuses rather than truncates**. `E7.1i` (PR #196)
  added `audit_log_organization_created_idx` on
  `(organization_id, created_at DESC, id DESC)` to match that filter and
  tie-break, keeping the original chronological index for the unscoped read —
  though at present data volume the planner still prefers the old index plus an
  incremental sort, so the benefit is banked against growth rather than realised
  today.
- **Unblocks:** F4.15 (append-only audit + nightly hash-chaining) — the only
  item listing F4.14, and F4.14 was its only dependency.
- **Notable:** the security review found a **privilege-escalation path**, and it
  was reproduced against a real database before being fixed.
  `AccessControlService` falls back to the JWT claim when no `bms.users` row
  matches, so in OIDC mode an unprovisioned principal claiming `admin` resolved
  to an unrestricted scope and read the whole log; deleting a user's row would
  have *escalated* rather than revoked them. Every other `/admin/*` route
  survives this because a second scope check constrains it — audit read had no
  second check. ADR 0021 Amendment 1 adds a provisioning check. **The fallback
  itself is untouched** and still owes the ADR that F4.10 called for.
- **Owed:** a byte bound on the export. The 50,000-row cap was measured
  (42.6 MB / 2.47 s / 502 MB RSS) against a realistic payload, but `meta` is
  unbounded JSON, so rows can be far larger than the ones measured. Recorded in
  ADR 0021 rather than fixed, because narrowing an accepted cap is a gated
  change. Also open by design: whether audit *reads* are themselves audited,
  left to F4.15/F4.19.

### Onboarding credential capture (E8.3) — done
- **Status:** done (ADR 0022, commits `9e32b1c`…`7fa6784`). Raised by the E8.1
  security review. Landed directly on `main`, so like F4.14 there is no PR
  number to cite.
- **Delivered:** credentials leave the chat transcript entirely.
  `POST /api/v1/admin/onboarding/sessions/:id/credentials` is the only way in;
  a chat turn that appears to carry a credential is **refused** — not parsed,
  not stored, not forwarded to the model. The old `extractCredentials` parser
  and its plumbing were deleted so nothing can re-populate them. Migration
  `0026` purges `onboarding_sessions.messages` on every existing row, keeping
  the session rows because `audit_log` references them by id. The read gate was
  raised to match the write gate and moved into `loadSession`, so it covers all
  six onboarding entry points at once. `apps/web` gained the credentials
  surface it never had — a password-typed field in the preview drawer, cleared
  from component state on both success and failure.
- **Why it was a redesign, not a patch:** the wizard *actively prompted* admins
  to paste broker credentials into chat, `extractCredentials` parsed them out of
  free text, and `scrubSecrets` was a key-name denylist that cannot touch free
  text at all. Three vectors that had to close together.
- **Proved, not assumed:** the purge was demonstrated against the pilot database
  with a planted transcript inside a rolled-back transaction — `pnpm db:migrate`
  alone proved nothing, because the table held zero sessions.
- **Notable, and the most useful thing to carry forward: this took six review
  rounds, and the first five each found that the previous round's fix was
  defective or that the ADR asserted a property the code did not have.** The
  pattern was consistent — fixes landed where they were easiest to test rather
  than where they were load-bearing, and the document then described the intent
  rather than the code. Rounds found, in order: a privilege gap and an
  unredacted client path; a ReDoS introduced *by* the fix, plus a detector that
  deleted the product's own remediation copy; that the ReDoS "fix" had moved the
  quadratic rather than removed it, and the cost test guarding it measured
  nothing; a credential-misdelivery path where a whitespace-aliased RTU code
  shipped one broker's real password into another broker's connection config;
  and finally two Mediums — a widening of the redaction predicate that silently
  *narrowed* it on `clientKey`, and RTU codes able to name `Object.prototype`
  members. Every one is recorded in ADR 0022's six amendments, including the
  amendments' own corrections to each other.
- **Owed:** M1 (`safeParse(...).data ?? {}` discards an entire partial patch, so
  the OpenAI path can write nothing while reporting success — fails closed, on a
  path compose never enables), a cap on transcript length, and coverage of the
  `reconcile → attach → commit` composition through the real `mergeDraft`, which
  is currently tested function-by-function only. **This list named four things as
  belonging to `E8.4`, and ADR 0062 took two of them.** Key rotation shipped
  2026-09-11, and the discarded `keyVersion` is gone — the version now travels
  with every ciphertext carrier, the draft blob included. Pino's unredacted
  `authorization` header and binding a credential to a resolved endpoint rather
  than to an RTU *name* were **explicitly out of scope** for that ADR and belong
  to no row yet; the header is separately held by
  `tests/logger-redaction.test.ts`.

### Credential key rotation (E8.4) — partial by design, and the remainder is blocked on data

- **Status:** 🟡 **2026-09-11** under **ADR 0062** (Accepted 2026-09-10, eleven
  decisions, plus **Amendment 1** recording two owner rulings that widened
  decision 5), PR [#423](https://github.com/GhochangFu/EMS/pull/423), squash
  `876265c8`. Seven build tasks, three review gates, 22 commits. Plan:
  `docs/plans/e8.4-credential-key-rotation.md`.
- **Shipped (decisions 1–9 and 11).** One key resolver in `packages/shared`,
  used by both applications — the ingest carries its own AES-GCM implementation,
  so the *cipher* stays duplicated and the *key selection* does not. `decrypt`
  selects by the **stored** version and refuses any other rather than trying
  both: an AES-GCM tag check would make a guess *succeed*. The version travels
  with every ciphertext carrier. `rotate-credentials` re-encrypts both credential
  tables (three since `F4.186`) as `bms_fleet`, selected on ciphertext, compare-and-set, failures
  collected. An unconfigured key no longer reports a stored credential.
- **Not shipped — decision 10, and this is why the row is not done.** The
  `MQTT_USERNAME`/`MQTT_PASSWORD` fallback stays; `bms.rtu_connection_configs`
  held **0 rows** re-measured as a superuser, so ADR 0016's retirement condition
  is still unmet. The fallback is now *honest*, not retired.
- **Verified on the running stack**, images rebuilt `--no-cache` and confirmed to
  carry the code first: both applications refuse a dead window at boot; a planted
  row rotated v1→v2 with changed bytes and then decrypted under the **new key
  alone**; an unknown version failed with its class while the walk continued; the
  ingest logged the fallback at the reload that first served the row and not
  again.
- **Notable — the false green was reproduced deliberately.** Rotating against a
  container still holding the old window prints `skipped == scanned`,
  `failures: []`, exit 0 — bit for bit the runbook's completion signature, with
  nothing rotated. Only `currentVersion` distinguishes it. The runbook now makes
  the operator check that field, and the command refuses outright when no key is
  configured. A code review found it; no test could have, because the command
  cannot know what the operator intended.
- **Owed:** four follow-ups, none a defect of this work — the draft-blob carrier
  the walk does not visit, a wrong key reporting `error: "Error"`,
  `credentialSource` reading `"db"` when only one field came from the row, and
  the ingest env table in `docs/ingest-host.md` listing one variable of three.

### Telemetry continuous aggregates (F4.1) — done

- **Status:** done (ADR 0023, PR
  [#21](https://github.com/GhochangFu/EMS/pull/21), merge commit `329ff31`).
  Merged as a merge commit rather than a squash so the five commits stay
  separable — the `typecheck:tests` fix, the feature, the compose pin and the
  review round each carry their own justification.
- **Delivered:** four hierarchical continuous aggregates over
  `telemetry.point_values` — `point_values_1m` ← raw, `_5m` ← `_1m`, `_1h` ←
  `_5m`, `_1d` ← `_1h` — with refresh policies, `pnpm db:refresh-aggregates`,
  read-only Drizzle `.view().existing()` declarations, the shared read helper
  `apps/api/src/telemetry/point-aggregates.ts`, and **one** converted read site
  (`DashboardService.energySummary`).
- **Three measurements each killed a decision**, which is why this ADR is worth
  reading before touching the aggregates:
  - **`avg` does not compose.** `avg(avg_value)` over minute buckets was wrong in
    **151 of 169** hourly buckets because samples per minute range 1–60. There is
    no `avg_value` column at any level; the mean is
    `sum(sum_value) / sum(sample_count)` at read time. Summed over the window
    both forms agree, so a total-level test does not catch it.
  - **`materialized_only` defaults to `true` on 2.29.1** — the opposite of what a
    real-time platform needs. A fresh aggregate returned 0 rows while raw data
    existed. It is set `false` explicitly on all four.
  - **`refresh_continuous_aggregate()` cannot run in a transaction** and
    Drizzle's migrator wraps the run in one, so backfill is a script.
- **The test that was written for the defect did not detect it.** Mutating
  `avgExpr` to the naive form left the per-bucket equality suite green: at
  1m→minute and 1h→hour each output bucket draws exactly one source row, where
  both forms are algebraically identical. A second assertion folds `_1m` up to
  hourly (60 rows per bucket) and fails by 2.97 kW under that mutation. Worth
  remembering as a pattern — a per-bucket test can still be blind if the grouping
  is 1:1.
- **Read timings are labelled, because two of them do not compare.** An hourly
  rollup over the whole 5-day dataset folding `_1m` up: 144.7 → 11.8 ms
  first-run, 32.7 → 5.4 ms second-run. The shipped `energySummary` paths reading
  a level directly, after a container recreate left caches cold: 24 h via `_1m`
  34.4 → 15.5 ms, 7 d via `_1h` 92.2 → 20.1 ms. The defensible claim is
  **2–6× on this dataset depending on window and cache state, widening with
  volume**. An unlabelled pair here caused one misreading already.
- **Three reviews ran** (security, migration, compliance). No confidentiality or
  authorization finding. The migration review found the one blocking defect: the
  window predicate moved from `time >` to `bucket >`, which is a **semantic
  change** — the old form weighted the partial leading bucket as a full one.
  Kept, bounded at one bucket's contribution, recorded as ADR 0023 Amendment 1.
  The compliance review found the suite was permanently pushing the production
  aggregates' watermarks into the future, and that the one converted read site
  had no test executing it. Both fixed.
- **Also fixed on the way:** `pnpm typecheck:tests` had been **red on `main`**
  since E8.3 — seven fixtures missing required fields. E8.3 was verified with
  `build` + `test:coverage`, neither of which runs that step. The merge commit is
  the first green run on `main` since 2026-08-09.
- **Unblocks:** `F4.2` (retention/compression) and `F4.28` (the six remaining
  rollup reads). Both had `F4.1` as their only dependency.
- **Constraint handed to `F4.2`, measured not argued:** `_1h` and `_1d` must
  outlive raw. At 0.5% of raw's footprint they are the only long-term record once
  `drop_after` runs, and `_1d` alone cannot answer "the peak hour in March two
  years ago" — what ISO 50001 baselining (`F4.19`) needs. A raw `DELETE` also
  does **not** remove the aggregate rows and no policy repairs it.
- **Deliberately not done:** ~~the unclamped ingest `sample.at` that parks
  watermarks ahead of `now()`~~ — **both halves of that sentence were false, and
  `F4.57` measured it.** No watermark on any of the four aggregates was ever
  ahead of `now()`: each refresh policy's `end_offset` bounds it, so a
  future-dated row sits *above* the watermark and is served by the live tail
  (`materialized_only = false`). And the unclamped `sample.at` is gone —
  ADR 0061 made `time` the receive time. What is genuinely owed here instead is
  narrower: a **replayed** sample carries its original arrival, so
  `INGEST_BUFFER_MAX_AGE_MS` must stay under `point_values_1m`'s 3 h
  `start_offset` or a replayed row lands outside every scheduled refresh
  window. Also still owed: the **unmeasured** lock
  level `CREATE MATERIALIZED VIEW … WITH NO DATA` takes on `point_values` — the
  ADR states that as unverified rather than implying otherwise.

### Telemetry compression and retention (F4.2) — done

- **Status:** done (ADR 0024, PR
  [#22](https://github.com/GhochangFu/EMS/pull/22), merge commit `1ef3189`).
  A merge commit again, so the ten commits stay separable — the pre-existing
  `main` failure, the migration, the tests, three review fixes and the ADR
  amendments each carry their own justification.
- **Delivered:** migration `0028` (journal idx 28). Raw `point_values`
  compresses at 7 days and drops at **730**; `_1m`/`_5m` compress at 7 days and
  drop at **735**; `_1h`/`_1d` are **never dropped and never compressed** — after
  raw's 730 days they are the only record of a period, at hourly resolution
  (ADR 0023 decision 7). Plus a lower bound on `pnpm db:refresh-aggregates`, an
  8-test probe/catalog suite, and `tests/adr-0024-retention-bounds.test.ts`.
- **Compression on real pilot data: 62.1x on heap, 29.1x on total.** Two numbers
  because compressing a chunk replaces its btrees, and uncompressed indexes here
  are 2.4x the heap — so most of the on-disk win is index elimination rather than
  column encoding. A synthetic-value probe managed only 9.6x, so the ratio is a
  property of real telemetry, not of the settings.
- **The finding that shaped the item.** `drop_chunks` on raw leaves the aggregate
  rows perfectly intact — 34,596 before, 34,596 after, bit-identical — which is
  what makes retention viable at all. But a **refresh** over the dropped range
  deletes them: 34,596 to 7,068. And `pnpm db:refresh-aggregates`, shipped by
  `F4.1` and documented as the operator's recovery tool, refreshed the entire
  history. The first time `drop_after` ran, the repair command would have
  destroyed the archive.
- **Two of this ADR's own recommendations were reversed by measurement**, both
  before the gate, and the ADR records them rather than quietly rewriting:
  - A dropped aggregate range reads as **empty**, not as a slow fallback to raw.
    Retention drops only chunks *older* than the cutoff, so the watermark stays
    high and the range sits behind it, served from stored rows that are gone.
  - And it **cannot be rebuilt** — a refresh over exactly that range with raw
    complete reports "already up-to-date" and leaves 0 rows. So the proposed
    90-day `_1m` horizon would have opened a window in which raw held the data,
    the aggregate returned nothing, and no shipped tool could repair it. The
    fine levels now expire *with* their source instead.
  - The retention-aware level selector proposed alongside them was withdrawn for
    the opposite reason: tying the horizons together closes the failure class it
    would have guarded, so it would have been a test for a closed gap.
- **A single-level test could not have caught the worst bug.** Review found the
  refresh bound applied *raw's* floor to all four levels — correct only for
  `_1m`, since `_5m` reads `_1m`, `_1h` reads `_5m`, `_1d` reads `_1h`. Because
  policy jobs lag individually, raw's floor can sit older than `_1m`'s data and
  the cascade deletes `_1h`/`_1d`. The probe ladder was one level deep, which is
  exactly the one level where the bound was right. It now runs two.
- **What CI still cannot see.** Its database is fresh every run, so no chunk ever
  reaches the 7-day threshold and **no compression policy compresses anything
  there**. A green pipeline says nothing about compressed-chunk behaviour; that is
  how "DELETE from a compressed chunk works" stayed unknown until compression had
  fired on a database with history. Retention is equally inert in CI.
- **Left to operations, not code:** per-job `job_stats` is the only real
  verification that six new background policies work — one of them failed on its
  first run here (worker starvation, fixed in compose), while an ADR fact had
  already asserted they all succeeded.
- **Owed:** whether any Ion Exchange compliance obligation needs *sample-level*
  effluent data beyond two years. `_1h` covers ISO 50001 baselining and the
  `E4.x` analytics; a regulator asking for individual readings is a different
  question and a business one. It rides with the `E5.1` client email, and the
  two-year fuse means nothing is at risk before it is answered.

### Rollup reads on the aggregates (F4.28) — done

- **Status:** done (ADR 0025, PR
  [#23](https://github.com/GhochangFu/EMS/pull/23), merge commit `beb5f2d`).
  A merge commit again, so the seven commits stay separable — the `DATABASE_URL`
  gate extraction, the runtime-build fix, the selector, the conversion and the
  review round each stand on their own.
- **What it closes:** ADR 0023 decision 6 converted exactly **one** read site to
  establish the pattern and named the other six in a new backlog row so `F4.1 ✅`
  could not be misread as "reads are on aggregates". All six are now converted, so
  it can be. Four sites in `dashboard.service.ts` (`loadTrend`, `energySummary`,
  `energySourceMix`, `energyTopConsumers`) and three in `reports.service.ts`, each
  through `apps/api/src/telemetry/point-aggregates.ts`.
- **The gate decision:** the three `reports.service.ts` sites read `_1h`, chosen by
  the repo owner. That is the client-facing Energy Consumption CSV, and the options
  fail in opposite directions — raw includes samples arriving more than 3 days late
  but **returns zeros** for ranges past ADR 0024's 730-day horizon, while `_1h` is
  never dropped and misses those late arrivals. Recorded in the ADR as chosen,
  with what would reopen it (the `E5.1` compliance answer).
- **It falsified a premise of ADR 0024**, which withdrew its own decision 8 (a
  retention-aware selector) reasoning that reports "land on `_1h`, which carries no
  retention policy at all". That holds only while level choice is hard-coded per
  site. `levelForRange` therefore keys on how far *back* a range reaches, never on
  its duration, and `end` plays no part — it is routinely in the future. **ADR 0024
  Amendment 3** records the correction, along with a second one: `parseEnergyWindow`
  caps at **720** hours, not the 168 that ADR reasoned from, and what actually keeps
  `_1m` reads shallow is the 48-hour level switch rather than the window cap.
- **What the tests do and do not prove, measured rather than assumed.** Four of the
  six sites group by the read level's own bucket width, so exactly one source row
  feeds each output group and `avgExpr` is algebraically identical to the naive
  average-of-averages there — their parity tests prove predicate translation and
  level choice, and nothing about the mean. Confirmed by mutation: replacing
  `avgExpr` with the naive form kills **only** the two bare-`avg` sites. Those two
  additionally assert their own fold is ≥ 2, because at `_1h` **8 of 37** real
  assets have a fold of 1 and agree under both forms.
- **Two guarantees no behavioural test can carry** are static invariants instead: a
  read reverting to `date_trunc` over raw is invisible, because every parity test
  compares against the raw query it replaced and a revert compares that query with
  itself (measured — a fully reverted `loadTrend` left the suite green); and a
  dropped `bucketHours` factor is invisible while the factor is 1. Both found in
  review, both closed in `tests/`.
- **Also landed here:** the `DATABASE_URL` integration gate, extracted from **six**
  verbatim copies after `F2.1` set the threshold at three and `F4.14`, `F4.1` and
  `F4.2` each deferred it.
- **Deployed at merge time: database yes, API yes, frontend N/A.** Unlike `F4.2`,
  this item changes `apps/api` runtime files, so the container genuinely needed the
  rebuild — verified end to end under a real authenticated session: all four
  converted endpoints 200, the Energy Centre rendering **695 kWh / 415 kW** against
  a database where the aggregate and raw paths both give **695.37 / 414.66** over
  1310 buckets, and the reports range matching at **870.60 kWh / 383.57 kW /
  126.04 solar** over 23 buckets. `apps/web` was never touched.
- **Still owed:** nothing. `F4.29` — the formula-injection guard this item's
  security review raised and deliberately left out — is **done** (see below).

### One CSV escaping rule for both exports (F4.29) — done

- **Status:** done (ADR 0026, PR
  [#27](https://github.com/GhochangFu/EMS/pull/27), merge commit `ad979d1`).
  Three commits: the fix, the review corrections, and the invariant scoping.
- **The defect.** `reports.service.ts`' `csvCell` quoted but did not neutralise a
  leading `=` `+` `-` `@` TAB or CR, so an asset `code`, `name` or `site_name`
  starting with one was delivered as a **live formula** to whoever opened
  `GET /reports/energy/export.csv` in Excel or Sheets. `F4.14` had already solved
  this for the audit export, so the two exports disagreed on the same rule.
  Neither write path into `bms.assets` restricts those characters — both validate
  length only.
- **Not a promotion.** The CSV export was already in scope (AGENTS.md status
  line), and no dependency was added, so §10 was not engaged and §9.4 was not
  either. ADR 0026 exists because the change alters a **client deliverable's
  bytes** and because the numeric-exemption reasoning would otherwise be
  re-litigated — the audit guard's own rationale was lost exactly that way, ADR
  0021 never mentioning formula injection at all.
- **Settled at the §10 gate on 2026-08-10:** one shared
  `apps/api/src/serialise/csv.ts`, and **numeric cells exempt**. The guard exists
  to neutralise cells whose Excel *formula* reading differs from their literal
  text; for a numeric literal it does not (`=-5` is `-5`), so guarding the
  report's numbers would import them as **text** and break the client's own
  arithmetic. Justified structurally rather than from data — `kw` has no negative
  rows but `kvar` has 750, so a sign-based argument would not have survived.
- **A coupled defect fixed in the same change:** the reports quote trigger was
  `/["\n,]/` where the audit one is `/["\n\r,]/`. Adding the apostrophe alone
  would have emitted a CR-led value as `'\rfoo` *unquoted* and split the record.
- **Latent, not live:** 0 of 148 assets and 0 of 17 locations carried a leader or
  a quoting character, so today's export is byte-identical before and after. That
  is what made the fix safe and also invisible to any test reading real data — so
  the pre-fix `csvCell` was reimplemented verbatim from `068aeae` and its output
  proved byte-identical (400 bytes) to the golden the new spec pins.
- **Eight mutations verified to fail**, including all five repo-invariant checks.
  Dropping the guard fails the *audit* spec too, which is what shows the
  extraction is load-bearing for both call sites rather than a tidy-up.
- **The branded `CsvField` was compile-tested** (`TS2322` on a raw string in a
  row), not asserted — the claim class `F4.28` got wrong with its `tsconfig`
  exclusion.
- **Reviews found four of my own claims false**, each corrected in place rather
  than quietly fixed: the finiteness justification cited `COALESCE`, which guards
  `NULL` and not `NaN`; the leader-list comment named the wrong mechanism, which
  would have made deleting `\r` look safe; the XLSX exemption rested on "it is a
  string cell" when the real safety is the absence of any `<f>` element; and the
  repo invariant's coverage story was inverted — the check advertised as catching
  a new export would not have caught this very defect. **One assertion of mine was
  invariant under the mutation it claimed to guard** and was removed rather than
  repaired, the third instance of that trap in three items.
- **Deployed:** API rebuilt and the running container *proved* to carry the
  post-review code, then the compiled serialiser run inside it against a hostile
  fixture — three untrusted cells neutralised, negatives bare, benign output
  exactly 400 bytes. **No migration and no `apps/web` change**, so there was
  nothing to deploy at the database or frontend tier; recorded that way rather
  than as three green ticks.
- **Still owed: nothing. All three closed, and two of them found real defects.**
  `F4.30` set `Cache-Control: no-store` on the energy route (`20c4a53`).
  `F4.32` moved finiteness into the database — as a **range test**, because
  Postgres defines `NaN = NaN` as true and the prescribed `CHECK (value = value)`
  is a no-op there (`6160655`). `F4.31` ran the guard past the three real import
  parsers and **found a live bypass**: Google Sheets evaluated a cell led by one
  U+0020 space, shipped in both exports since `73a9fd2` (`c7eb6cb`).
- `F4.31`'s security review then raised **`F4.50`**, which is the same lesson one
  layer out. The guard assumed every consumer reads the file as
  comma-delimited. Excel 2013 evaluated `foo<TAB>=1+1` out of its cell in **four**
  consumers that do not — two clipboard pastes, a comma+TAB file open, and a
  `;`-locale file open. TAB, `;` and `|` joined the quote trigger
  (ADR 0026 *Amendment 1*). **What it closes is bounded, and the bound was found
  by attacking the claim rather than by shipping it:** Excel honours the `"`
  qualifier only when the quote opens a field, so the deciding variable is
  whether the **comma** is still among the consumer's delimiters. Where it is,
  the cell arrives intact — a real closure. Where it is not, two separators in
  one cell put the closing quote on a later fragment and `=1+1` evaluates anyway.
  Residual filed as **`F4.51`**, with the honest note that no cell-level escaping
  in that module can repair it.
- **`F4.51` closed that residual by changing format rather than escaping**
  (ADR 0026 *Amendment 2*, 2026-08-19). The owner was shown a write-path
  enumeration and ruled option (c)+(a). Rejecting `;`/TAB/`|` at the write path
  was the intuitive fix and is **impossible to complete**: the exported columns
  are written by 13+ Zod validation points across five modules, and the audit
  export's `actor_email` comes from `users.email`, which has no write path in
  this codebase at all. A partial guard there would have read as closed. The
  chosen fix was cheaper than the row assumed — `xlsx` was already a dependency
  for the audit export, so §9.4 did not gate it, and only the reports side
  lacked the format. `GET /reports/energy/export.xlsx` now ships beside the CSV,
  whose bytes are unchanged; both render from one table so they cannot drift.
  Verified on the compiled code in the container: the multi-separator payload
  occupies one cell and the workbook carries zero `<f>` elements. **The CSV keeps
  its residual and now documents it** — that is the `(a)` half, and it is a user
  choice rather than an unrecorded defect.

### Shared API contracts with a runtime (F4.23, F4.43, F4.44) — done

- **Status:** done (ADR 0030 and its three amendments). Four PRs, CI green
  throughout: [#64](https://github.com/GhochangFu/EMS/pull/64) accepted the ADR
  (`1450909`), [#65](https://github.com/GhochangFu/EMS/pull/65) the spike
  (`8facc97`), [#66](https://github.com/GhochangFu/EMS/pull/66) the schemas
  (`1b0da54`), [#67](https://github.com/GhochangFu/EMS/pull/67) the web
  validation (`b6e18d7`); `F4.43` followed as
  [#68](https://github.com/GhochangFu/EMS/pull/68) (`89079fc`).
- **The row's premise had shifted, and reading it against `main` is what found
  that.** `F4.23` asked for `packages/contracts` (Zod), `packages/ui` and a
  `telemetry-sdk` — three names transcribed from `docs/AGENTS.production.md`,
  the north-star tree whose own header says not to assume it is enforced. But
  the shared contract was **not missing**: `packages/shared` already exported
  **100** types covering essentially every response, imported at **148** sites,
  so the API is written against the client's contract today. What was missing
  was a **runtime** — every export was a `type`, `packages/shared` declared no
  dependencies at all, and `apps/web` imported `zod` **zero** times. And two of
  the three packages had no consumer anywhere: `telemetry-sdk` has **no stated
  purpose in the repository** beyond that tree. They were split onto `F4.41` and
  `F4.42`, deferred rather than dropped, rather than building a second path
  ahead of its consumer — the pattern this repo has already paid for twice
  (ADR 0016 §6, ADR 0029 Amendment 2).
- **The spike ran before the design was committed, and changed nothing** — worth
  saying because ADR 0029's reversed a decision. Both halves: *(a)* every
  structural class converts, measured as 14 conversions against **two** bars,
  giving 3 strict-identity failures and **0** assignability failures. That gap
  is the finding — the strict bar is the only one that discriminates, so under
  assignability alone all three wrong encodings pass silently. All three are
  encoding choices with a passing sibling, and they are now §4.8. *(b)* drift
  was **zero** across 99 declared paths on 4 endpoints — but the first sample
  was not good enough, 8 of 64 paths unobserved against one location, and **an
  unobserved path is neither satisfied nor violated**; widening to all 16
  locations closed it exactly. The scope limit is the point: 4 endpoints of 93,
  so *zero drift where measured* is not *the API has no drift*.
- **The failure direction is asymmetric, and (b) is what justified it.** Throw in
  dev/test, log-and-pass in production — no longer a hedge against suspected
  chaos, but cheap insurance for the 89 routes the spike did not measure, at no
  cost on the four it did. A blank Control Room during an incident is a bigger
  outage than one drifted field.
- **The migration was proved and the proof deleted.** 81 assertions of strict
  type identity between each schema and the type it replaced, **79 identical on
  the first run**; after the switch all 81 compare `z.infer<typeof S>` with
  itself, so keeping them would have been 79 vacuous guards. The two that
  differed share one cause and it is the only contract this change altered: a
  **required `unknown` property is not expressible in Zod**, and unlike the three
  encoding rules it has no passing sibling.
- **The first run against the deployment found a defect nothing else had.**
  `GET /rules` had **never** matched its contract: 48 of 89 rows carry
  `category = "electrical"`, written directly by migration `0022` for the PHE
  pilot, and the union did not contain it. Three things had to line up to keep it
  invisible — no `CHECK` constraint, a cast in `rule-mapping.ts`, and an
  exhaustive `switch` with no `default` returning `undefined` for a value
  TypeScript said could not occur. The visible cost was 54% of rules rendering an
  **empty, unstyled** badge with no way to filter to them.
- **Superseded by `F4.45` (ADR 0031 + Amendment 1), 2026-08-16.** The paragraph
  below describes the code as `F4.43` left it and is kept as the record of that
  step. It is **no longer current**: `electrical` turned out to be a plant
  *domain* sharing a column with concerns, so the axes were split, the 48 rows
  moved to `safety`, and both vocabularies became rows
  (`bms.rule_categories`, `bms.asset_domains`) referenced by foreign keys —
  there is no `authorableRuleCategorySchema` and no derived read union any more.
- **`F4.43` fixed it structurally rather than by test.** The read union is built
  as `[...authorableRuleCategorySchema.options, "electrical"]`, so read ⊇ write
  holds by construction and the containment test would have been a tautology —
  it was therefore not written. `rules.schema.ts` re-exports the shared enum
  instead of restating it, applying its own comment (*a copied enum is a copy
  that drifts*) to itself. Widening propagated into two places the compiler found
  and the author had not, both correct objections: ADR 0019's template authoring
  surface needs the *narrow* vocabulary, and `ruleBodyFromRow` rebuilds a draft a
  seeded rule never had — its two callers were **checked**, not assumed, and
  never re-parse the category, so editing a PHE rule's threshold cannot silently
  reclassify it.
- **Verified on the rebuilt containers**, which is the whole point: drift reports
  across 9 routes went **1 → 0**, `/rules` renders 48 Electrical badges and 41
  others (89, the exact database count), and **zero** elements carry the literal
  class `undefined`. Plus `pnpm build`, `pnpm typecheck:tests`, and 62 files /
  193 tests with `DATABASE_URL` set.
- **`F4.44` closed the half `F4.43` left open** (PR
  [#70](https://github.com/GhochangFu/EMS/pull/70), merged `df6d3d8`). `F4.43`
  widened what the API may *return*; the rule builder is where an operator
  *writes*, and it still offered four values while being opened to edit rules
  carrying a fifth. The symptom was not the one predicted from source, and the
  difference is the whole lesson: a `<select>` whose value matches no `<option>`
  renders its **first** option, so the form read `Operations` for 48 rules that
  are `electrical` — plausible, and wrong. A blank control would have looked
  broken. Saving then failed on a field the operator was never shown, or
  silently reclassified the rule if they "corrected" it.
  A locked category now renders read-only and is **omitted from the payload**, so
  the server keeps what it stores — verified against the real schemas rather than
  assumed, because `mergeRuleDraft` gives `category` no `undefined` check and a
  present-but-`undefined` key would have cleared it. The preview path was checked
  **before** the design was chosen: its audit row records no category, so the
  omission writes nothing false into `bms.audit_log`.
  **Why the compiler was silent, which is the part worth carrying:** widening a
  union only errors where a consumer's type was *narrower*. The builder's field
  was already the wide type, so the change made it compile more comfortably, not
  less — "the compiler found two propagations" was mistaken for "there are two".
- **Still owed:** `F4.6` (contract tests) is now unblocked and is what this
  existed to enable; `F4.41` and `F4.42` stay deferred until each has a consumer;
  `apps/api`'s module resolution is queued in `docs/BACKLOG.md` §5 as a decision
  rather than documentation of one. The `CHECK`-constraint question was
  **absorbed into ADR 0031** — it turned out to be one question asked of two
  columns, and not answerable on its own.

### Alarm severity as a vocabulary (F4.46, ADR 0032) — done

- **Status:** merged 2026-08-18 (PRs #88, #89).
- **What it was.** `F4.46` was a three-part defect on one column. The rule
  builder rewrote a severity it did not recognise back onto the row on save
  (closed earlier by #80); the alarms page **coloured and counted** an
  unrecognised severity as the least urgent thing on the board; and `major`
  appeared in three readers while existing in no contract, no schema and no row.
- **`major` was not dead data — it was the mockup's word.** `ESKOM_SMOC.html`
  and `TRINETRA.html` both draw a `Major` card with warning styling, while the
  product stores `warning`. The page was comparing stored values against a
  *display* vocabulary. The label stayed; the comparisons went. A third reader —
  a SQL predicate in `dashboard.service.ts` — meant the collision had reached the
  API, not just the web client.
- **Then the storage question, which the backlog row had answered wrongly.** It
  asked for a `CHECK` constraint and an exhaustive `switch`, citing ADR 0031.
  ADR 0031 does not mention severity, and its Amendment 1 had moved the opposite
  way. The owner ruled for a lookup table: `bms.alarm_severities` (migration
  `0030`), keyed by `code`, carrying **`rank`** for urgency and **`tone`** for
  colour, with foreign keys on `alarms.severity` and a nullable
  `automation_rules.severity`.
- **Why `rank` and `tone` are the point.** ADR 0031 could open `category` freely
  because nothing branches on it. Severity has behaviour attached, and the row
  read that as a reason to freeze the set. It is instead a reason to make the
  *behaviour* data: a level declared with no rank and no tone would arrive
  unsortable and unstyled, which is the `F4.43` empty-badge failure again.
- **Measured, not asserted.** Before seeding, an alarm at `severity = 'high'` is
  rejected by `alarms_severity_fk`. After one `INSERT` at rank 25 with tone
  `warning`, the same write succeeds and the page draws `HIGH` amber, counted
  under Major — with no code change. That is the whole cost of answering client
  ask **B9**, against a migration and a deploy under the `CHECK`.
- **Three review passes found real defects, and one falsified the ADR itself.**
  `AlarmThresholdService.normalizeSeverity` rewrote anything outside three
  literals to `warning`, so a rule seeded at `high` passed the foreign key and
  was then downgraded on every alarm it raised — the "no code change" promise
  false on the path that matters most. Also: a preflight hardcoding the three
  codes (so a re-run aborted on a value the table already held); `varchar(32)`
  columns against a `varchar(64)` key, turning a long code into a **500** on the
  path `assertAlarmSeverity` exists to make a 400; four *more* hardcoded severity
  literals in the dashboard SQL; a `tone` default that would have made an
  untoned level silently the calmest colour; and a rule-builder effect that
  persisted `severity: null` if a rule was opened before the vocabulary loaded.
- **The lesson worth carrying, now in AGENTS.md §4.8.** *Opening a vocabulary
  invalidates every closed list that reads it, not only the ones the compiler can
  find.* Most of the above were hand-written `if`s and SQL literals; nothing in
  the type system pointed at any of them. And the closed/open test gained a third
  answer: a vocabulary is only closed if the **behaviour cannot be carried as
  data**.
- **Still owed:** nothing blocking. Two retirement gaps are recorded in ADR 0032
  rather than fixed — `duplicateRule` copies a code without re-checking `active`,
  and a rule holding a retired severity becomes uneditable. Neither is reachable
  until something retires a value, which nothing does yet. Client ask **B9** is
  still open: if Ion Exchange confirms a `High` level, someone must rule its tone
  and its rank.

### Alarm enrichment schema (`E2.1`, ADR 0034) — done

- **Status:** merged 2026-08-19 (PR #102).
- **What it was.** The backlog row named seven fields — root cause, impact,
  affected assets, corrective actions, energy/water/production impact, ETR,
  skills. `E2.1` shipped the full row: a companion table to `bms.alarms`
  (`bms.alarm_enrichments`, one row per alarm, `ON DELETE CASCADE`), a join
  table for affected assets (`bms.alarm_affected_assets`), and a fourth open
  vocabulary — `bms.alarm_skills` — in the ADR 0031/0032 shape. Two endpoints:
  a read-time `GET /api/v1/alarms/:id/details` pairing the current value
  beside its threshold (the backlog row's cheapest useful piece, needing no
  schema at all), and `PUT /api/v1/alarms/:id/enrichment` to author the rest.
- **Companion table, not new `alarms` columns.** `F3.10`'s then-pending
  `bms.alarms.cleared_at` addition (landed in `0066`, 2026-09-07) was the
  reason: two backlog items altering
  the same table around the same time is exactly the collision a separate
  table avoids.
- **`skill` is coded; the rest stays free text.** Nothing today routes a work
  order by skill or aggregates impact numerically — the owner ruled that
  `E2.1`'s own reason for existing (telling an operator which trade to call)
  is what closes `skill`, not the amended §4.8 "engine must understand it"
  test alone. `TemplateAlarmPhilosophy.skill` (ADR 0019) tightened the same
  way, from free text to the same vocabulary — safe with no backfill, since
  no seed content had ever populated it.
- **Review found a real security gap, not a hypothetical one.** The
  enrichment write's affected-asset "replace" scoped the *insert* side against
  the caller's readable assets but not the *delete* side: a scoped caller's
  edit was silently destroying links to assets outside their access before
  re-inserting their own set. Reproduced with a failing integration test
  first, then fixed — the delete is now scoped the same way the pre-write
  check is. Three more findings, each with a test: the `PUT` route was
  missing from the OpenAPI registry (found independently by three of four
  reviewers); the request-body schema was declared in `packages/shared`
  rather than `apps/api`, against AGENTS.md §3; and two tests asserted on a
  caught error's message alone rather than `instanceof BadRequestException`
  first, the same weak-catch class caught once already mid-build.
- **The panel shipped short of the ADR's own decision, and the gap is
  recorded rather than hidden.** ADR 0034 decision 1 was to ship the full row
  in one PR. Compliance and code review both caught the web panel rendering
  only 3 of 8 enrichment fields and no affected-asset editor; extended to all
  8 read/write fields in the same fix pass. An add/remove editor for affected
  assets is still not built — the API and its scope guard are, and tested —
  called out inline in the panel rather than silently absent.
- **The affected-asset picker landed 2026-08-19** (PR #104): a search-and-toggle
  checkbox list over `GET /api/v1/assets` — already scoped server-side to the
  caller's readable assets, the same set the write endpoint independently
  checks `affectedAssetIds` against — with `filterAssetsByQuery`/
  `toggleAssetSelection` in `lib/`, tested first. No existing multi-select
  pattern existed anywhere in the repo to reuse; a checkbox list sidesteps the
  `F4.44` no-matching-`<option>` trap entirely rather than needing to guard
  against it. `docs/BACKLOG.md`'s `E2.1` row is flipped to `✅`.
- **Nothing still owed on `E2.1` itself.** `E2.2` (template alarm philosophy
  knowledge base) listed `E1.7` (✅) and `E2.1` (✅) as its dependencies and was
  unblocked from this day. **It shipped on 2026-09-08** under ADR 0059, three
  weeks later — the delay was bookkeeping rather than engineering, and
  `docs/BACKLOG.md` §1a records why. `E2.3` (AI-assisted root-cause suggestions) also needs `E1.2`
  (multi-variate anomaly detection), still `⬜`, so it stays blocked
  regardless.

### Calculation formula DSL + definition schema (`F2.3`, ADR 0036) — done

- **Status:** merged 2026-08-20 (PR #113).
- **What it was.** `E1.7`/ADR 0019 left `kpis[].expression` as an opaque
  string — `dialect: "unvalidated"` until a formula grammar existed to parse
  it against — and `template_points` had no formula column at all, so a
  derived point's *how* was undeclared. `F2.3` closes both gaps with one
  grammar: `bms-calc-v1`, a hand-rolled scalar-arithmetic DSL (numbers,
  `{pointKey}` brace references, `+ - * /`, parens, and five whitelisted
  functions — `min`, `max`, `abs`, `round`, `clamp` — each with a fixed,
  owner-ruled arity).
- **No evaluator, on purpose.** This item defines and validates the grammar;
  it computes nothing against live telemetry. That is `F2.4`'s scope, along
  with what "the current value of `{X}`" means (latest sample vs. rolling
  window) and null/stale-input/divide-by-zero handling.
- **Parser lives in `packages/shared`, not `apps/api`.** Both the API
  (write-time validation) and the authoring UI (`F2.5`, live preview —
  **shipped 2026-08-21, PR #120**) need the same grammar; a shared,
  hand-rolled parser avoids the duplication
  ADR 0026 had to clean up for CSV escaping. No new npm dependency in any
  workspace — `eval`/`new Function`/`vm` are never used, checked by a source
  scan over the `calc-dsl` directory and independently confirmed by mutation
  testing during review (a temporary `Function(...)` call was proven to fail
  the guard, then removed).
- **`template_points` gains two nullable columns**, `formula`/
  `formula_dialect` — additive, forward-only, no `CHECK` constraint. The
  `kind === "derived"` ⟺ `formula` present invariant is enforced at the Zod
  layer instead, mirroring the existing `rtuId`/`locationId` exclusivity
  precedent in the same schema file.
- **A derived point may reference measured points only, never another
  derived point — including itself.** Chaining would need dependency
  ordering and cycle detection, which is execution-engine complexity `F2.4`
  may or may not ever need; deciding it now would have been inventing
  `F2.4`'s scope on its own behalf.
- **Review found and fixed five issues, none Critical/High.** A numeric
  literal long enough to overflow to `Infinity` passed silently (now caught
  lexically); the no-eval regression test hardcoded its file/token list
  rather than scanning the directory (a future `evaluator.ts` could have
  slipped past it); a dead assertion inside an unreachable `catch`; the
  parser's own `formatCalcError` renderer was written but not yet wired into
  either validation site (fixed, so a malformed formula now names its real
  `code`/`position` instead of one generic sentence per site); and two
  overclaims in the ADR's Consequences section, narrowed during review rather
  than left standing.
- **Verified against the running stack, including a stale-container catch.**
  Integration suites ran against the live database with real derived-point
  fixtures, specifically covering `createDraftFrom` — the one write path that
  passes raw `PointRow[]` and would otherwise silently drop the new columns
  on "edit a published template". A follow-up live HTTP pass through the
  user's already-authenticated browser session caught the running `api`
  container serving code from *before* the review-round-2 fix commit — a
  well-formed 400 with a plausible but stale error message, indistinguishable
  from a real one without diffing the exact string against the source tree.
  Rebuilt and restarted before trusting the result; all five scenarios
  (valid create, malformed formula, unknown function, self-reference,
  derived-referencing-derived) then matched the current code, and the test
  rows were deleted afterward.
- **Not included, by this repo's own convention:** the `chore(agents):`
  sweep — AGENTS.md status line, §2/§3/§6, this file — is a separate
  follow-up PR filed after merge, not bundled into the feature branch (see
  `docs/BACKLOG.md` §5, "Owed `chore(agents):` promotions", ADR 0036 row).
- **Unblocks `F2.4`** (calc execution engine), which lists `F2.3` as its only
  dependency and is now eligible to start.

### Calc execution engine — streaming + scheduled (`F2.4`, ADR 0037) — done

- **Status:** merged 2026-08-21 (PR #116; the ADR alone had already merged
  separately as PR #115).
- **What it was.** `F2.3`/ADR 0036 froze `bms-calc-v1`'s grammar and parser
  but built no evaluator, no trigger, and no write path — three things ADR
  0036 named and explicitly declined to decide. `F2.4` builds all three.
- **The evaluator.** `packages/shared/src/calc-dsl/evaluate.ts`, pure — no
  clock, no I/O. Refuses a non-finite result **at the node that produced
  it**, not only the expression's root (`min({A}*{B}, 5)` refuses at the
  multiply, since a root-only check would let `min` silently absorb an
  overflowed `Infinity` back down to a finite `5`), and normalises `-0` to
  `0` everywhere, including a bare `{A}` reference. Required adding
  `position: number` to `CalcUnary`/`CalcBinary`/`CalcCall` in the AST
  (`CalcPointRef` already had one) — recorded as **ADR 0036 Amendment 1**
  rather than silently applied, since decision 4 calls the AST a component
  of a "frozen" package. What's actually frozen is the grammar (decision 1's
  production rules), which this does not touch.
- **Two trigger modes, per formula, never per engine.** `template_points`
  gains three nullable columns (migration `0036`): `calc_trigger`
  (`streaming`/`scheduled`), `calc_interval_seconds`, and
  `max_input_age_seconds` (default 300s, deliberately loose). Streaming
  mirrors `AlarmEngineService` — `hub.on("readings")`, a 60s-cached
  definition loader, one `try`/`catch` per formula. Scheduled is one
  self-scheduling `for (;;) { sweep; await sleep(...); }` loop — **never
  `setInterval`**, the same shape `apps/ingest`'s `runPollLoop` already
  uses, so no scheduling library and no §9.4 trigger.
- **The write path is the engine's own**, `CalcWriteService` — not
  `TelemetryWriteService`. No JWT (nothing to authorise), no
  `MasterDataAuditService`/`bms.audit_log` row (auditing every
  machine-generated sample would flood `F4.14`'s read API), computed
  provenance (`source_kind: 'computed'`, `rtu_id: null`), and
  `onConflictDoNothing`-only value writes — a recompute of the same instant
  is a database no-op, never an overwrite. Re-entrancy is closed twice:
  the streaming host's own input filter can never match the engine's own
  output (ADR 0036 decision 7 forbids a derived point referencing another
  derived point), and a same-instant recompute is a no-op regardless.
- **Review found and fixed a High and several correctness gaps, across two
  rounds.** First round (four agents in parallel): security found the
  scheduled host's `lastRunMs` keyed on the bare `templatePointId`, so a
  template instantiated on multiple assets let the first one processed each
  sweep starve every other one sharing it, silently, forever — no counted
  skip. Code review independently found the same line stored raw wall-clock
  time rather than a bucketed one, which drifts under variable sweep cost;
  a streaming double-evaluation bug when a batch carried fresh readings for
  more than one of a formula's refs; and the evaluator's `ref` node
  bypassing the finiteness gate every other node used. All fixed. **Second
  round, against the fix commit itself**, found by mutation-testing the
  fixes rather than reading them: the streaming double-eval regression test
  didn't actually gate (it counted `writeValues` calls, which is 1 either
  way, not values within the call); an invariant-test wiring check's regex
  matched a function's own declaration as well as its real call site; and
  the null-interval guard caught `null` but not `0` or a negative value,
  both of which hit the identical NaN trap. Also fixed, migration-reviewer
  found a latent bug (a synthesised `source_data_key` can overflow its own
  column even though the point key alone is valid, aborting a whole write
  batch instead of skipping one pair) — fixed with a pre-check.
- **Verified live, not only in tests.** Rebuilt and recreated the `api`
  container from the branch, then ran a fixture with two assets
  instantiated from one template specifically to reproduce the fixed
  cross-asset scheduler bug: both fired their scheduled derived value at
  every 15s bucket across 3 consecutive ticks, correctly isolated. Fixture
  cleaned up afterward.
- **Not included, by this repo's own convention:** the `chore(agents):`
  sweep is this document plus the AGENTS.md edits landing in the same
  follow-up PR that flips `docs/BACKLOG.md`'s `F2.4` row to done — filed
  after `F2.4`'s own PR merged, not bundled into the feature branch.
- **Unblocks `F2.5`** — since re-scoped from "calc configuration UI" to the
  full **template authoring UI** (ADR 0038), and **delivered 2026-08-21 in
  PR #120** — and `F2.6` (whose other dependency `F2.2` was already done),
  since re-scoped from "template calc-tags wired into the engine" to the
  **template version lifecycle** (ADR 0039) and **delivered 2026-08-22 in
  PR #130** — both now done. **Does not unblock `F2.8`** in practice
  despite `Depends: F2.4` being satisfied: `bms-calc-v1` still has no asset
  qualifier and no aggregate function, so `estimatePue()`'s cross-asset sum
  stays inexpressible as a derived tag without an ADR 0036 amendment or a
  site-level rollup asset — recorded on `F2.8`'s own `docs/BACKLOG.md` row.
  **That amendment arrived as ADR 0055 and shipped on 2026-09-05 (`F2.9`, PRs
  #324 and #325), so `F2.8` was startable — and it shipped on 2026-09-06
  (PR #329); see its own section below.**

### Cross-asset aggregation & balance calculations (`F2.9`, ADR 0055) — done

- **Status:** merged 2026-09-05 in two PRs — #324 (`51eeca3`) and #325
  (`65bd7ec`).
- **What it was.** ADR 0036 decision 7 forbade a derived point referencing
  another derived point, and `bms-calc-v1` references carry no asset
  qualifier — so a site total, an efficiency ratio and `estimatePue()`'s
  cross-asset sum were all inexpressible as derived tags. ADR 0055 repealed
  that ban rather than narrowing it, for a **new** dialect, and accepted the
  dependency-ordering and cycle-detection cost the repeal carries.
- **Why two PRs.** The first shipped the grammar, the column and the write
  guards while the engine **deliberately refused** to evaluate `v2`, counted
  rather than silent. That refusal was the honest state between the two: the
  dialect could be stored and validated before anything could compute it, and
  a local-only `v2` formula evaluated as if it were `v1` would have compounded
  its own value every tick. The second removed the refusal together with the
  ordering pass, membership resolution and cycle detection — only together,
  which is the whole reason the refusal existed.
- **What holds it.** One graph builder feeds both detectors, held by a source
  scan rather than by care. Membership resolves at the **owning asset's**
  location on both reference forms: `assets.code` is globally unique, so
  without that filter a formula would read another site's — and another
  tenant's — telemetry and produce a plausible wrong number. A `null`
  coverage ratio means **fail closed**, never "no limit".
- **`v1` is frozen forever** (decision 3), and that is enforced at read time as
  well as write time, because the failure it guards against is a stored dialect
  label that disagrees with the formula beside it.
- **Read the plan before touching this code.**
  `docs/plans/f2.9-cross-asset-calc-v2.md` carries 67 numbered corrections, and
  its body is stale wherever they correct it.

### Replace hardcoded PUE SQL with user-defined derived tags (`F2.8`) — done

- **Delivered 2026-09-06 in PR #329** (squash `2d145de`), on the grammar and
  engine `F2.9` shipped the day before. Plan:
  `docs/plans/f2.8-pue-derived-tags.md`; nine owner rulings, no ADR.
- **What PUE is now.** Three `bms-calc-v2` derived points on the stock
  incomer (`electrical-feeder` v2): `site_kw = sum({kw} @site)`,
  `it_kw = sum({kw} @group('IT_LOAD'))`, `pue = {site_kw} / {it_kw}` —
  scheduled every 60 s, fail-closed coverage. `IT_LOAD` is a reserved asset
  group code the importing organization creates per site. The API reads
  Σ `site_kw` / Σ `it_kw` over the incomers in scope (latest, bounded at
  15 minutes; and windowed for the energy page and the reports), and
  `pueEstimate` is `null` — a dash and a "not configured" hint on all three
  tiles, `PUE estimate,—,` in the CSV — where no incomer in scope computes
  the pair. All three `estimatePue()` copies of the fitted curve are gone,
  held by `tests/f2.8-pue-curve-is-gone.test.ts`.
- **The demo.** The ESKOM seed pins each site's `incoming-supply` asset to a
  seeded `BASELINE-ELECTRICAL-INCOMER` template carrying the same three
  points (`it_kw` reads `{rack_kw}`, the key the simulator emits on IT
  assets), creates the `IT_LOAD` groups, declares `rack_kw` on every IT
  asset, and keeps the engine's own outputs out of the health baselines on a
  re-seed. The simulator's IT load and provincial feeder band were re-sized
  so the demo ratio is plausible; the compose simulator covers three sites,
  so seven demo incomers stay silent (`F4.95`).
- **Still open:** `F4.95` (demo simulator coverage), `F4.96` (an open
  baseline draft blocks the next `compose up`). `F2.22` (the `v2` authoring
  affordances) closed 2026-09-11 and `F2.23` (the catalog code class) closed
  2026-09-12 — the two sections below.

### `bms-calc-v2` authoring affordances (`F2.22`, ADR 0055) — done

- **Status:** merged 2026-09-11 in two PRs — #431 (`41181e9f`, the
  template tabs) and #432 (`1b5c0882`, the override panel and the save
  check); plan `docs/plans/f2.22-calc-v2-authoring.md`, 48 corrections.
- **What it was.** `F2.9` gave the engine `bms-calc-v2` and left the
  browser stamping `bms-calc-v1` on every save, so a `v2` formula could be
  authored only through the API. This row is the nine deferrals the `F2.9`
  plan wrote down: a Grammar control on each of the three surfaces, `@`
  completion and the two reference forms, author wording for the ten `v2`
  error codes, a coverage input whose empty state reads *fail closed*, the
  `scheduled`-only trigger rule, the live preview with one sample value per
  cross-asset reference, the cycle refusal mirrored in the editor, `v2` KPI
  authoring, and the save-time refusal of a qualified reference that
  resolves nowhere.
- **What the row found.** ADR 0038 decision 5's live preview panel had
  never rendered — `F2.5` shipped the pure module and its spec and no tab
  imported it — so the owner ruled it into this row. No template KPI
  evaluates at all, `v1` included (`F2.33`, ADR-gated). And `F2.23`'s
  charset trap became reachable from the UI: a dotted point key is re-read
  as a qualified reference on a Grammar flip — **closed 2026-09-12 by `F2.23`**,
  which stops the catalog holding such a key at all.
- **Not promoted.** Nothing new entered scope; ADR 0055 already governed
  the grammar, and no `AGENTS.md` §6 line moves.

### One character class for the catalog codes (`F2.23`, ADR 0065) — done

- **Status:** merged 2026-09-12 as `3e3b4c86`, PR #437; plan
  `docs/plans/f2.23-catalog-code-charset.md`.
- **What it was.** ADR 0055's Q1 ruling made `bms-calc-v2` split a qualified
  reference `{CODE.key}` at the **first** `.`, and deferred the charset that
  makes the split unambiguous to a follow-up row. This is that row.
  `bms.point_keys.code` and `bms.assets.code` accepted any character: no
  `CHECK`, no Zod rule at any of the five write sites, no normalisation in any
  producer.
- **What shipped.** One class — letters of either case, digits, `_` and `-`,
  anchored at both ends — written down twice and proved identical:
  `CATALOG_CODE_PATTERN` in `@bms/shared` and migration `0070`'s two `CHECK`
  constraints, with a test pinning the SQL string byte-identical to the
  constant. `.regex()` at the five Zod sites. `catalogCodeSlug`, because the
  rule-based onboarding chat derived an asset code from the location name and
  `St. Mary's Works` produced `ST.-MARY'S-WORKS-ASSET-1`. A DB probe on
  SQLSTATE 23514. The tokenizer, the parser and the resolver are untouched —
  ADR 0055 decisions 3 and 4 freeze `v1` meaning, and a reference to a key the
  catalog can no longer hold is already `missing_input`.
- **What the row found, and it was in the row's own text.** It claimed three
  `F2.9` findings pointed here; finding 27 is the stock-catalog `v1`/`v2`
  parity scan and no charset closes it, so it was two. It also claimed no
  seeded or stock code contains a dot — true of the seeds, false of two RLS
  suites whose fixture codes spell the suite id (`e7.1b-…`, `f3.39-…`). The new
  `CHECK` refused them and four tests went red, caught only by the full suite
  under `DATABASE_URL`. **A unit-only run cannot gate a `CHECK`.**
- **Not promoted.** Nothing entered scope; `AGENTS.md` §6 moves no line. Left
  deliberately outside: `asset_groups.code`, `asset_domains.code`,
  `locations.code`, `rtus.code`, `asset_templates.code`, case-insensitive
  resolution, and any charset rule in the grammar.
- **Amendment 1, 2026-09-12 — the post-merge sweep found a third defect, and it
  was in decision 4 itself** (`fe98c02f`, PR #441).
  `cutToBoundWithHashSuffix` appends its distinctness hash only when the LENGTH
  cut fires; the slug shortens the name before the length is measured, so the
  hash never fired and `F4.104` owner ruling 6 was silently removed. Five
  distinct location names produced three codes, and every name with no
  character in the class produced the same `-ASSET-1` on a column unique across
  tenants. `catalogCodeFromLocationName` now hashes the original name whenever
  the slug drops anything. The same PR repaired two gates that did not gate:
  the migration's guard-pairing assertion passed with both guard names swapped,
  and a `cross-ref.ts` docblock claimed the row settles group codes, which
  ADR 0065 lists as out of scope. **Four pre-merge reviews missed all three.**
- **Still open:** `F4.136` (`F4.135` closed 2026-10-20, below), now narrowed to the readability of
  the hash suffix rather than a refusal.

### Template authoring UI + formula editor (`F2.5`, ADR 0038) — done

- **Status:** merged 2026-08-21 (PR #120, 36 commits squashed as `9cdc410`;
  the rulebook sweep followed as PR #121).
- **What it was.** `F2.1` shipped the template schema, `F2.3` the formula
  grammar and `F2.4` the engine that runs it — and none of the three had a
  screen. There was **no template UI in `apps/web` at all**: no client, no
  page, no reference. The row's old `4–5` estimate was sized against a host
  page that did not exist, which is why ADR 0038 re-scoped it from a
  calc-only editor to the full authoring surface at `16–20`.
- **Five tabs, and the count is the decision.** Details · Points ·
  Calculations · KPIs · Alarms, over one template *version*. The three closed
  `content` sections — `health`, `optimisation`, `dashboards` — get no tab,
  and that is held by a **source scan** rather than a type: a type cannot
  stop a sixth entry being added, and a behavioural test reading the registry
  would simply agree with whatever it found.

  > **This bullet is `F2.5`'s record and stands as written** — it is what was
  > true when `F2.5` shipped, and rewriting it would falsify the record of that
  > day (the convention `docs/BACKLOG.md:254` sets). Two things have since
  > changed, recorded here rather than edited into the sentence above:
  > **the count is six**, because `F3.1e` made `dashboards` the sixth tab under
  > ADR 0038 Amendment 4 — so `health` and `optimisation` are the two closed
  > sections now; and **the count is held in three places, not one**, the
  > extra two being `template-tabs.spec.ts` and `template-tab-guard.spec.ts`.
  > See *The template Dashboards tab* below.
  >
  > **A third change, 2026-08-30:** `health` reopened under ADR 0050 (`E1.3`),
  > so `optimisation` is the only closed section left. **The count is still
  > six** — `health` reopened at the schema and took no tab, because ADR 0050
  > Amendment 1 decision 5 scoped `E1.3` to the score surfaces. It is therefore
  > `maintenance`'s shape, not `dashboards`': accepted by the API, carried
  > through the merge, edited by nothing here.
- **One editor, two contexts.** A derived point's `formula` and a KPI's
  `expression` share the `bms-calc-v1` parser, so they share a component —
  but they share nothing else, so the rules are a discriminated union rather
  than a flag. Trigger policy belongs to Calculations and never to KPIs: a
  KPI is a read-time display value with no write path and no staleness
  policy, so ADR 0037's fields do not apply to it.
- **CodeMirror 6, and it never reaches a page that does not open it.**
  Composed from `minimalSetup`, never `basicSetup` (Amendment 1), through a
  single lazy module. **This is the first `React.lazy` boundary in an app
  that statically imports every page.** Decision 7 owed a measurement and
  gets one: the entry chunk contains **no CodeMirror at all**, the editor
  sits in its own 341.42 kB chunk, and `@codemirror/search` tree-shakes out
  of both. The scan has a positive control — swapping to `basicSetup` fires
  all five markers and costs 47,033 bytes — so the zero is evidence rather
  than a broken grep. Two traps are recorded with it: Vite mangles the
  identifier names, so only string literals survive minification, and six
  plausible markers are false positives that ship in `@codemirror/view`'s
  `baseTheme` regardless of which extensions are enabled.
- **Every rule lives in `apps/web/src/lib/` with a spec — eighteen modules.**
  Not tidiness. `apps/web`'s Vitest project runs `environment: "node"` over
  `src/**/*.test.ts`, so a `.tsx` is unreachable by every test in this
  repository, and the coverage `include` stops at `src/lib/**`. Logic left in
  a component is invisible to both gates.
- **Section 7 earned its place.** A green suite is not a deployment, and the
  browser pass found **four defects that all 483 tests could not reach**: a
  tab switch discarding unsaved edits silently across all five tabs; the new
  guard **disarming itself after a *failed* lifecycle action**, so the next
  click discarded the edit with no dialog; every server message rendering as
  its raw JSON envelope rather than the sentence; and the authoring forms
  being offered to a role that cannot save them. Each is fixed with the test
  that would have caught it.
- **The role defect is the one worth remembering.** `editable` asked "is this
  version frozen?" and never "who is looking?", so a `location_admin` saw all
  five forms editable on a draft. The lifecycle buttons *were* correctly
  hidden, so the page looked right — and pressing Save returned a correct 403
  that `clearSessionOnAuthFailure` treats as a 401, clearing the session and
  discarding the work. Found by the owner signing in as `wc-admin@bms.local`,
  which is the one check the agent could not run. Half of decision 10 had
  shipped.
- **Coverage** ratcheted three times as those defects were found and fixed,
  never lowered: 49.9/45.3/50.6/50.0 → **53.7/50.0/55.3/53.8**, measured at
  54.04 · 50.32 · 55.61 · 54.11 with **131 files / 483 tests and none
  skipped**. The gate was checked in both directions — raising statements to
  99 confirms it exits 1 rather than passing silently.
- **No API change, no migration, no seed** (decision 8), verified by filtering
  the diff rather than asserted. Three reviewers — correctness, security and
  AGENTS.md compliance — found **no Critical, High or Blocking** issue.
- **Raised rather than smuggled in.** `F4.52`: a 403 clears the session,
  shared across 42 `adminFetch` call sites, which also makes decision 10's
  residual case impossible as written — the org-scope 403 cannot render
  inline because the user is logged out first. `E2.4`: **closed 2026-09-07 under ADR 0058** — template
  alarms now seed rules at instantiate. When this was written they reached no
  rule engine, deliberate per ADR 0019 §3 and verified in code here,
  mitigated at the time by turning the Alarms banner from a disclaimer into an
  instruction.
- ~~**Still unverified:** the org-scope 403 in the browser.~~ **Verified
  2026-08-22 by `F4.52`** (see that section below). Opening an out-of-scope
  template by URL as `phe-admin@bms.local` now renders *"Template is outside
  your access scope"* inline with the session intact — and since `F4.63`
  (2026-08-23) it does so after **one** request rather than four. The blocker was not the
  second sign-in but the session clear — and decision 10's residual case is
  the **read** path, while D10's own text quotes the **write** path.

### Template version lifecycle (`F2.6`, ADR 0039) — done

- **Status:** merged 2026-08-22 (PR #130, 18 commits squashed as `9f56e46`;
  the rulebook sweep followed as PR #131).
- **What it was, and what the row's old title got wrong.** The row said
  "template calc-tags wired into the calc engine" — work `F2.4` had already
  shipped, since ADR 0037 put the calc columns on `template_points` and the
  engine resolved them at runtime. Nothing was left to wire. What actually
  remained is what ADR 0037 *Consequences* and ADR 0038 *Not in this ADR*
  both hand over in the same words: **how a new version's formula changes
  reach assets already built from the old one**. `F2.5` shipped the surface
  that creates version N+1 and nothing consumed it — an author could publish
  an edit and it reached no asset, by construction.
- **Two mechanisms, deliberately separate.** *Migration* re-pins
  `assets.template_id` between published versions of the same code:
  explicit, previewed as a version delta, audited. Not follow-the-latest,
  which is far less code but lets a publish silently change what a live
  plant computes. *Overrides* let one asset depart from its version on one
  point, in five nullable columns on `asset_points`.
- **It refuses rather than reconciles.** A delta that removes or re-keys a
  `measured` point is refused by name — that `asset_points` row is physical
  wiring `apps/ingest` and the rule engine read, and no automatic
  reconciliation of it is honest. So are a required measured addition whose
  pattern needs a token beyond `{asset_code}` (instantiation takes the rest
  per request and never stores them), a domain change, and a measured
  addition onto a point key the asset already has a row for. **No backfill,
  and no marker on history** — a series whose formula changed midway is an
  accepted, recorded hazard.
- **The asymmetry that made it tractable.** `template_points.kind` splits
  the problem. `measured` points become physical `asset_points` rows, so
  reaching them means touching live ingest wiring. `derived` points are not
  instantiated at all — their formula is read at evaluation time from the
  pinned version, so **re-pinning is the whole mechanism**.
- **The highest-risk line, and why a test scans for it.** Resolution is
  `coalesce(asset_points.<col>, template_points.<col>)`, per column,
  asset-first, over a LEFT JOIN. Every way of getting it wrong computes a
  wrong number *silently*: an INNER join drops every derived point with no
  `asset_points` row — the normal state; a reversed coalesce makes every
  override inert; a whole-row coalesce lets one override blank four
  inherited values. None throws, and every calc unit test constructs its
  dependencies directly, so reverting the query to a template-only `SELECT`
  leaves the whole suite green. `tests/adr-0039-resolution-merge.test.ts`
  scans the source for it, and the nine-case matrix was mutation-tested
  column by column.
- **What review caught.** Four reviewers found five real defects. The
  sharpest: an override formula could reference a **derived** point,
  including itself — the template authoring path forbids exactly that, and
  this endpoint is a second author for the same engine. On a `scheduled`
  trigger it compounds every interval until non-finite, because the
  scheduler stamps a fresh wall-clock bucket each tick so
  `ON CONFLICT DO NOTHING` never dedupes the series. Also: a raw 23505
  inside the transaction of a service whose contract is that every fallible
  decision precedes it; a read-then-insert race that turned a first computed
  value into a 500; a `computed` row that could be re-keyed from the mapping
  surface; and a join missing its `source_kind` filter — behaviour-neutral
  today, which is exactly why nothing caught it.
- **The `.tsx` gap was closed by hand.** `apps/web`'s Vitest project runs
  `environment: "node"` and the coverage `include` stops at `src/lib/**`, so
  a component is unreachable by every test in this repository. Both surfaces
  were therefore driven against the running stack, and the wiring that no
  test can see — query keys, invalidation, disabled reasons — was verified
  by clicking it.
- **Not included, by this repo's own convention:** the `chore(agents):`
  sweep is AGENTS.md (PR #131) and this document plus the `docs/BACKLOG.md`
  flip, filed after the feature PR merged rather than bundled into it.
- **Five follow-ups raised rather than smuggled in:** `F4.54` (the seed
  sweeps transient test assets into asset groups, making them permanently
  undeletable), `F4.55` (the `F4.1` aggregate teardown deadlocks against its
  own refresh policy and wedges the database), `F4.56` (the instantiate
  dialog collects no `sourceDataKeyVars`, so a tokenised pattern cannot be
  instantiated from the browser at all), new evidence appended to `F4.53`,
  and a comment-only correction to migration `0037`'s header that the
  drizzle hook correctly refuses to let an agent make.


### A 403 keeps the session (`F4.52`, ADR 0038 D10) — done

- **Status:** merged 2026-08-22 (PR #136, three commits squashed as
  `952165b`). No ADR — no new dependency, no schema change, no §10
  promotion; a defect fix inside merged `F2.5` / ADR 0038 scope.
- **The defect.** `clearSessionOnAuthFailure` treated **403 exactly like
  401** and cleared the session, so an authorization refusal logged the user
  out of a valid session and discarded whatever they had typed. The two do
  not mean the same thing: 401 is *we do not know who you are*, where
  dropping the token is the repair; 403 is *we know exactly who you are and
  you may not do this*, where the session is fine. Found during the `F2.5`
  section 7 browser pass and confirmed from two roles — a refused **save**
  as `wc-admin@bms.local`, and a refused **read** as `phe-admin@bms.local`
  opening an out-of-scope template by URL.
- **The ruling.** Option A: narrow the helper to 401 only, rather than
  pushing the decision out to each of the 42 `adminFetch` call sites.
- **Why the narrowing is safe, checked before any code was written.** No 403
  in this API becomes a success by signing in again. `JwtAuthGuard` is the
  only `CanActivate` in the app and throws `UnauthorizedException` for a
  missing, malformed, expired or unverifiable token in both the local and
  the OIDC path; there is no global guard and no exception filter that could
  remap a status. **One 403 carries no principal at all** — `audit.service.ts`
  refuses a valid token whose subject matches no `users` row — and it argues
  *for* the change, because re-authentication cannot provision an account and
  clearing the session there would loop the login. That case is why the first
  docblock wording ("every 403 is an authorization decision about a known
  user") was wrong and was narrowed.
- **It made ADR 0038 decision 10 reachable, then had to finish the job.** D10
  says the organization-scope case "falls through to the API's 403, rendered
  inline". The renderer was always there; the session clear was what stopped
  it running. Making the path reachable exposed a second defect nobody could
  previously see — the branch rendered the whole body,
  `{"message":"…","error":"Forbidden","statusCode":403}`, not the sentence.
  D10 asks for the message, so that belonged to this item rather than a
  follow-up. **D10 is now true as written, with no amendment owed** — though
  the two halves were verified by different routes: D10's text quotes the
  *write* path, while what was measured in the browser is the *read* path.
- **What the reviews caught, and both were real.** Three reviewers returned no
  Blocking, Critical or High finding. They did find that the premise the whole
  fix rests on was **prose in a docblock**, and that the render fix **shipped
  with no gate at all** — proved by reverting the line and watching 312 tests
  stay green. Both are now mutation-proved gates:
  `tests/f4.52-auth-failure-status.test.ts` (the guard throws no
  `ForbiddenException`, and no global guard or filter can remap a status) and
  a D10 scan in `tests/adr-0038-template-authoring-ui.test.ts` scoped to the
  load-error branch so the tab handlers cannot satisfy it.
- **Verified:** `pnpm typecheck` and `typecheck:tests` clean, **145 files /
  586 tests with none skipped**, coverage 56.73 · 52.97 · 58.75 · 56.71
  against thresholds 53.7/50.0/55.3/53.8. Both directions were run against
  the **rebuilt container**, with the served bundle checked for `===403`
  after each rebuild rather than assumed.
- **Known cost, accepted.** The API authorizes on the *database* role while
  the UI gates on the role claim stored at login, so a mid-session downgrade
  now leaves a stale menu until the token expires. The old behaviour resynced
  it only by destroying a valid session on every ordinary refusal.
- **Three things raised rather than smuggled in** — two of them now closed.
  `F4.63` (the `QueryClient` default `retry: 3` made a 403 cost four requests
  and ~40s before the message rendered) — **done 2026-08-23**, see below.
  `F4.64` (a 403 body interpolated an out-of-scope asset code,
  `asset-templates-migrate.service.ts:393`) — **done 2026-08-23**, see below.
  Still open: two sibling render sites showing a raw envelope
  (`asset-templates-page.tsx:192`, `alarm-details-panel.tsx:205` — neither
  newly reachable, so neither was folded in).


### A refusal costs one request (`F4.63`) — done

**2026-08-23, PRs #141, #142, #143.** `main.tsx` built a bare `new
QueryClient()`, so every query took the library default `retry: 3`. An
out-of-scope template read cost **four** 403s and ~40s of "Loading…" before the
refusal rendered. Invisible before `F4.52` — the first 403 ended the flow at
`/login`.

- **`ApiError` at the one `adminFetch` throw site.** The row called this the
  42-call-site chokepoint `F4.52` declined to touch; it is not. That declined a
  *breaking* change, and a subclass whose `message` is byte-identical breaks
  none of them. Owner ruled it on that basis, and ruled no ADR.
- **The predicate is conservative by ruling.** Only an `ApiError` with a 4xx
  other than 408/429 stops retrying. The ~20 clients that throw a statusless
  `Error` — `alarms.ts`, `dashboard.ts`, `energy-dashboard.ts`, `locations.ts`,
  `assets.ts` — behave exactly as before. The tidier rule would have changed
  every dashboard query for a defect measured on one admin path.
- **The retry budget was read, not assumed.** `failureCount` is `0` on the
  first failure (`query-core@5.100.5` `retryer.js`: read at line 89, incremented
  at line 94). The spec helper modelled it 1-based first; the library settled it.
- **Measured in the browser, same account and route as the defect.** As
  `phe-admin@bms.local`, after hard-reloading until DOM and server agreed on
  `index-Cs6Mz63G.js`: **exactly one 403**, message in under 3s, still one after
  13s. The session survived, so `F4.52` holds too.
- **Three gates, all mutation-proved**, because the predicate's own spec is a
  tautology — deleting `defaultOptions` restores the defect and leaves it green.
  The request-count gate's mutant reproduces the defect exactly: *"got 4"*.

### A refusal counts, it does not name (`F4.64`) — done

**2026-08-23, PR #140.** `asset-templates-migrate.service.ts` refused an
out-of-scope asset by naming its code — the human-readable identifier of a row
the caller was being told they may not touch. Low severity (the ids are
caller-supplied UUIDs, so no enumeration path); the argument was consistency,
since `asset-templates-instantiate.service.ts` already collapses the same
information to a count and explains its own withholding.

- **Owner ruled (b), count rather than name** — and the row's claim that both
  fixes were one line was wrong: counting means the loop cannot short-circuit.
- **Review caught a latency claim and it was fixed in the code.** Losing the
  short-circuit is not free — `canManageAsset` costs three lookups per call and
  batches reach 200. Resolving `writableLocationIds` **once** and filtering in
  memory is one query instead of N, fewer than before on both paths.
- **The gate already existed** — the spec asserted the code *is* in the
  message. A second out-of-scope asset makes the count a count, and a
  `forbidden` regex catches what a positive match cannot: a body that satisfies
  the sentence and names the assets anyway.

### Email + webhook notifications (`F3.8`, ADR 0041 + ADR 0042) — done

**2026-08-23, PR #147, merged as `c79b770`.** The last open ⭐ enabler in slot
2, and the thing `F3.7`, `F3.9` and `F3.10` were all waiting on: rules have
stored a `notify` action since `F3.6` with nothing on the other end of it.
Nine plan units, all four §4.6 layers, one migration adding four tables.

- **Inline and fire-and-forget, deliberately.** Decision 1 rejected a queue and
  Redis for this row. The load-bearing consequence is that `dispatch()` never
  rejects: a transport failure becomes a `failed` delivery row rather than an
  exception thrown back into the alarm path that raised it.
- **A delivery row for every attempt, including the ones that send nothing.**
  Three of the five statuses are skips. "No notification arrived" and "no
  notification was attempted" are different answers to an operator, and only
  the ledger can distinguish them.
- **The owner ruled against deferring the UI**, so the channel screen, the
  deliveries view and the readiness banner shipped inside the row — an item
  closed with its browser layer marked N/A is not closed. Effort moved `4–6` →
  `7–9` to pay for it.
- **The review gates found four defects the build did not.** An IPv4-mapped
  IPv6 bypass of the webhook egress guard, where the existing tests asserted the
  dotted form `new URL()` never produces and were exercising an unreachable
  branch; both `/rules/:id/notifications` routes missing the §4.7 scope check,
  so a location-scoped admin could redirect or silence another site's alarms;
  the channel admin gate reading the role from the token rather than
  `bms.users`; and no audit row for channel writes. Each fix has a test that
  fails without it.
- **CI found a fifth, and it could not have been found locally.** ADR 0042 named
  `jsdom` without a version; pnpm took `30.0.1`, which needs Node ≥ 22 through
  `undici@8`. This repository ships **Node 20** — both CI jobs and all four
  Dockerfiles. The build machine runs Node 24, so the local suite reported 636
  passing while CI could not start the two component workers at all. Pinned to
  `jsdom@^29.1.1`, whose `undici@7` guards the call rather than merely declaring
  a floor.
- **A version in one package did not bound the workspace.** `vitest` lists
  `jsdom` as an optional peer and `autoInstallPeers` gave the *root* importer
  the newest one regardless — and the root is the `vitest` CI runs. The
  resolution survived `install`, `dedupe`, `--force` and deleting
  `pnpm-lock.yaml` outright, because it was never stale. Only a root
  `pnpm.overrides` entry moved it. ADR 0042 Amendment 1 records it so the next
  bump does not rediscover it.
- **Left open on purpose:** the kind vocabulary is a lookup table, but the admin
  UI hardcodes two `<option>`s and the transport lookup is a `switch`, so `sms`
  needs no DDL and does need code — that is `F3.9`. **Raised, not fixed:** no
  `package.json` in the repository declares `engines`, which is the general
  defect behind the jsdom failure.

### Execute rule actions (`F3.7`, ADR 0041 Amendment 1) — done

**2026-09-06, PR #331, merged as `11ef0a8`.** The half of `F3.6` that was
still missing: rules had stored a `notify` action since `F3.6`, `F3.8` built
the service on the other end, and nothing in production called it. Five plan
tasks, no migration, no new dependency, no new ADR — ADR 0041 decisions 1, 4,
7, 9 and 11 had already ruled the shape.

- **One reader of a rule's action.** `rules/rule-actions.ts` holds
  `shouldNotify`, `toDispatchInput` and the fire-and-forget `notifyOnRaise`;
  both raise paths call it and nothing else. `review` is inert by ruling.
  `AlarmRaiser` stays ADR 0033's sole writer of `bms.alarms` and does not
  notify; its *result* widened by `severity` and `message`, so the notification
  text is the alarm text by construction rather than a second computation.
- **The two paths are deliberately asymmetric.** The on-demand sweep dispatches
  on every attempted raise, so a second press of *Evaluate now* against an
  unchanged plant records one `skipped_deduped` row per joined channel — the
  ledger answers "why was nobody told?". The streaming engine dispatches only
  on a transition: it re-observes every open alarm five times a minute, and a
  row per observation would be 35,400 rows an hour per channel into a table
  with no retention policy.
- **The sweep's dispatch is cross-organization, and stays so.** The security
  review named it: ADR 0033 decision 2 makes `POST /rules/evaluate` evaluate
  every tenant's rules, and the new dispatch follows every raise, so a
  `configuration`-role user in one organization can pick the moment another
  organization's real alarm is notified. Content never crosses. The owner kept
  it as built — gating the send would open alarms nobody is told about that the
  streaming path can then never notify — and ADR 0041 Amendment 1 records it.
- **The per-rule channel picker shipped inside the row**, on the `F3.8`
  precedent that an item closed with its browser layer N/A is not closed. Its
  review found the defect worth that precedent: `ChannelsService.list` hides a
  fleet-global channel from an org-scoped caller while the join list includes
  it, and the `PUT` replaced the whole set, so a Save with nothing ticked
  silently silenced the rule. Fixed on the server — a save keeps joins outside
  the caller's manage scope and audits `preservedChannelIds` — and in the
  picker, which carries hidden ids through and names their count.
- **What the review filed rather than fixed:** repeated sweeps grow
  `bms.notification_deliveries` with skips that neither the hourly ceiling nor
  any retention policy bounds — `F3.46`. **Closed 2026-09-06** by `F3.46`
  (below).
- **Verified on the running stack, all four layers.** A `pg_notify` transition
  with an email channel joined and `SMTP_HOST` unset wrote exactly one
  `skipped_unconfigured` row keyed rule:alarm:severity; the same reading again
  wrote nothing; a `trace_only` rule's fresh transition wrote nothing. The
  container booted on the new image with the new module edge resolved. In the
  browser, the picker persisted a join across a hard reload and removed it
  again, *Evaluate now* on a joined rule with an open alarm recorded one
  `skipped_deduped` row, and the deliveries view showed *Skipped — already
  open*. Full suite with the database: 1998 passed.

### Repeated sweeps stop growing the delivery ledger (`F3.46`, ADR 0041 Amendment 2) — done

**2026-09-06, two pull requests on one plan** (`docs/plans/f3.46-dedupe-skip-growth.md`):
PR #336, squashed `fd6117d`, and PR #339, squashed `64db1db`.

- **A refusal is now recorded once per key, not once per press.**
  `NotificationsService.dispatchToChannel` reads the delivery ledger before
  writing a `skipped_deduped` row and writes it once per `(channel,
  organization, dedupe_key)` for the life of the ledger; a failed read logs one
  warn and falls back to today's plain write, and the narrow window this
  leaves under concurrency is accepted as a growth bound rather than closed.
- **Two owner rulings shaped it.** The on-demand sweep's refusal key is
  `rule:no-alarm:severity`, because `AlarmRaiser` returns no alarm id either on
  an already-open conflict or on the E7.1b organization-mismatch refusal, so
  both share the key and suppression is per rule and severity rather than per
  alarm. And the work shipped as two pull requests rather than one, because the
  index belongs with `dedupe_key`'s first reader rather than gating it.
- **Migration `0065` discharges `0038`'s own promise** — "whoever gives
  `dedupe_key` a reader adds the index with it" — numbered `0065` rather than
  the plan's `0064` because `F2.7`'s PR 1 (#337) took `0063` and `0064` first.
  It is a partial index on `(channel_id, dedupe_key)` scoped `WHERE status =
  'skipped_deduped'`, with `organization_id` deliberately left outside the key
  since the rule id already belongs to one organization.
- **Verified by correlation, not by counting rows in isolation.** On the
  running stack, ledger rows were matched against `bms.rule_executions`
  timestamps: exactly two ledger rows fell within 5 s of their own sweep
  evaluation (the first refusal, and an acknowledged-then-re-raised
  transition), and five further rows belonged to a parallel session's suite
  run on the shared database — a trap worth naming for the next reader of that
  ledger. `0065` was also proved on a cold start against a scratch database.
- **Retention for the ledger stays deliberately unchosen.**
- **Residual, not closed here: `F3.47`.** `POST /api/v1/rules/evaluate` still
  writes one `bms.rule_executions` row per enabled rule per press — 289 on the
  seeded database — with no throttle and no retention policy of its own;
  `F3.46` bounds the delivery ledger, not the endpoint.
- **Forward pointer, discharged 2026-09-07.** `F3.10` (ADR 0057, PR 1 #338
  `452c1f4`, PR 2 #341 `f9aa102e`) added the escalation and cleared event kinds
  to the same dedupe key, and its `0066` replaced this index with the wider
  `notification_deliveries_channel_key_idx (channel_id, dedupe_key) WHERE
  dedupe_key IS NOT NULL`, which serves `hasRecordedSkip` and the event reads.

### Non-superuser table owner — makes `FORCE ROW LEVEL SECURITY` bind (`F4.16`, ADR 0043 decision 8 + ADR 0044) — done

**2026-08-24, PR #151.** `bms_app` (the database owner) stopped being the
API's runtime role — `bms_tenant` (policy-filtered) and `bms_fleet`
(`BYPASSRLS`, for reads a scope filter already covers) took over, split by a
`DATABASE_URL_TENANT`/`DATABASE_URL_FLEET` pair and a second `pg.Pool` in
`DatabaseModule`. Amendment 1 added a third role, `bms_auth`, for the
pre-tenant identity read login needs before an organization is known — there
is no `SET LOCAL` target during authentication — and moved the
`password_hash` revoke from `bms_tenant` into this migration rather than
leaving it for `E7.1`.

- **The closing review found and fixed a pre-existing fail-open gap** in
  `resolveDbUser`: an unprovisioned `admin` JWT claim resolved to unrestricted
  access rather than refusing. Closed as its own ADR, **ADR 0044**, because the
  fix reaches every `/admin/*` endpoint, not only this one.
- **Real-role RLS coverage was added for `locations`/`point_keys`**, both
  previously zero-coverage against a non-owner role.
- **Unblocked `E7.1`** — ADR 0043 decision 4 makes this a hard prerequisite:
  RLS without a non-owner connection role is theatre, since an owner bypasses
  every policy regardless of `FORCE`.

Mirrored into: AGENTS.md status line and §2 *Database roles* row (the role
inventory only — see the section below for the tenancy semantics this
migration made possible but did not itself add).

### Multi-tenant architecture — RLS, role split and org scoping (`E7.1a`–`E7.1d`, `E7.1g`, ADR 0043) — done

**2026-08-24 through 2026-08-28, PRs #155/#162/#166/#169/#180.** ADR 0043 and
its five amendments, plus ADR 0044 and ADR 0045. Split into four children at
the §10 gate because the counted write blast radius (~65 sites across the
decision-5 tables) and ADR 0045's owner-role work did not fit the original
`14–20` estimate. **All four children are now delivered.**

- **`E7.1a`** (ADR 0045, PR #155) gave the schema a non-superuser owner,
  `bms_owner`, so `FORCE ROW LEVEL SECURITY` — a no-op under the superuser
  `bms_app` — actually binds, plus a sixth role `bms_rollup` for the four
  continuous aggregates, which `refresh_continuous_aggregate` requires
  ownership for and no `GRANT` can substitute.
- **`E7.1b`** (PR #162) added `organization_id NOT NULL` and a
  `tenant_isolation` policy to the decision-5 table set (migrations
  `0046`/`0047`), wrapped the ~65 write sites in `withTenant`, and conformed
  the five decision-1 list reads (`alarms`, `work-orders`, `maintenance`,
  `rules.listRules`/`listExecutions`) to Amendment 3's hybrid read rule —
  `withTenant` by default, `fleetDb` with a named reason. Amendment 4 gave
  `bms.users` a nullable home organization for the global admin.
- **`E7.1c`** (PR #166 slice 1, PR #169 slice 2, squash `1586c48`) closed the
  post-write read-back residual `E7.1b` deferred, moved
  `notification_channels`/`automation_rules` identity to
  `(organization_id, code)`, added `AccessControlService.canManageNotificationChannel`
  (AGENTS.md §4.7's fifth gate), and — Amendment 5 — role-scoped the
  `NULL`-organization `WITH CHECK` branch `TO bms_fleet` on the four tables
  that carried it, closing a defect where a plain `bms_tenant` `INSERT` of a
  NULL-org row succeeded although `RETURNING` made it look refused. Suites at
  merge: api 358/358, repo 320/320, web 202/202, both typechecks exit 0. Four
  reviews found no Critical, no High; two false greens and two real defects
  (a rule wirable to a foreign org's channel; the read gate wider than the
  write gate) were fixed.
- **`E7.1d`** (PR #180, squash `af40aaa`) split the `F3.8` admin UI. The gates
  were wrong in both directions: the two master-data tabs were still
  `globalAdminOnly`, so an `organization_admin` never saw screens the API had
  served it since `E7.1c`, while the routes used a bare `AdminRoute` whose
  `isMasterDataAdmin` admits `location_admin` — and `ChannelsService.list`
  returns `[]` for that role, so the page was reachable by URL and answered
  with an empty table indistinguishable from an empty tenant. Both now gate on
  `canManageNotificationChannels`. The create form gained the organization
  picker `NotificationsService.sendTest` had been naming in its own 400 since
  `E7.1c`; until then the only channel the UI could create was fleet-wide, and
  a fleet-wide channel cannot be send-tested at all. Both tables name the
  owning tenant, and the readiness banner is untouched (ADR 0041 decision 10).
  Three reviews found no Critical, no High; six findings fixed, and a seventh
  found while fixing — `isPending` is false on error too, so a *failed*
  organization list rendered "You administer no active organization", a
  tenancy claim drawn from a request that never answered.
- **`E7.1g`** (Amendment 6, PR #185, squash `437cdfc`) closed the disclosure
  the `E7.1d` security review found in the screen `E7.1d` had just shipped.
  `ChannelsService.listDeliveries` filtered on the delivery's
  `organization_id` and never tested the joined channel's own — and decision 7
  keeps a fleet-managed global *shareable*, so a global admin can wire one
  onto a tenant's rule, `record()` stamps the rule's organization, and the
  tenant then reads a fleet channel's code beside a resolved internal hostname
  out of `error`. **Redact the detail, keep the code:** `error` is blanked for
  a non-`admin` caller when the joined channel's organization is `NULL`;
  `channelCode` stays, because ADR 0041 decision 10 needs a failed delivery to
  remain identifiable. One `CASE`, in SQL, keyed on the caller's role.
- **`telemetry.*` is untouched throughout** (decision 9) — no column, no
  policy; isolation stays `readableAssetIds`, by design.

Mirrored into: AGENTS.md status line, §2 *Tenancy* row (new), *Secrets* row and
*Audit read* row, *Operations* row, §4.3/§4.4, §4.7's fifth gate and all
**three** projection rules — ADR 0043 Amendment 6, ADR 0046 Amendment 2 and ADR
0046 Amendment 3, cross-linked there because each fires on a different trigger
and none generalises alone — and §6 (narrowed,
not deleted — per-org SMTP relays, white-label branding, a `platform_admin`
rung and `telemetry.*` RLS all stay deferred).

`E7.1e` (the org-scoped `bms.audit_log` reader, gated by **ADR 0046**) landed
2026-08-28 as PR #188, and `E7.1h` (its projection half, Amendment 2) as
PR #191 the same day, and `E7.1i` (the index behind the scoped read) as PR #196.
**`E7.1f` is done** (PR [#199](https://github.com/GhochangFu/EMS/pull/199),
squash `cf5e230`), gated by **ADR 0029** Amendment 3 and its Errata 1
(PR [#198](https://github.com/GhochangFu/EMS/pull/198), squash `be19046`), so
**every child of the `E7.1` split is now closed.** The line above this one has
been wrong twice before — it once named `E7.1f` last while `E7.1i` was open and
filed in the same pass, then named two while `E7.1i` was in flight — so re-check
it whenever an `E7.1x` appears rather than trusting it.

Two things `E7.1f` produced that outlive it. **Errata 1 withdrew the premise of
the amendment that gated it**: `.strict()` changes no byte of the generated
document, because a plain `z.object` already emits `additionalProperties:
false`. That inverts the defect — the document had published the strict contract
since `F4.20` while the server accepted the key, so the server was more
permissive than its own published contract. And the audit's method was corrected
mid-flight: asking "is an unknown key a caller error?" assumes there is one
caller, and the onboarding draft has three (the PATCH, the stored draft carrying
`_secrets`, and the model's `draftPatch`). Making it strict deadlocked the
ADR 0022 pilot and silently discarded LLM patches — neither visible to
`pnpm test`, because `_secrets` needs `CREDENTIAL_ENCRYPTION_KEY` and CI does
not set it. Those seven nodes stay permissive with the reason recorded.

`E7.1e`'s own reviews raised three follow-ups, all Wave 5. **`E7.1h` is done**
(PR #191, squash `a62e707`): a non-`admin` reader keeps `actorEmail` and never
sees the acting operator's `oidcSubject`, removed in SQL and keyed on the
database role. Its own reviews then raised two more, both landed as PR #192
(`f56cb4f`) — a static guard holding the *writers* to a top-level key, since the
jsonb `-` operator reaches nothing deeper, and **`E8.6`**, which found the same
operator subject in a second table: `rule_executions.trace.evaluatedBy`, reached
by a *wider* audience, because `GET /rules/executions` has no role gate at all.
**`E8.6` is now done too** (PR #194, squash `b13db40`), ruled as **ADR 0046
Amendment 3** before any code — the third instance of one projection rule. It
**removes without replacing**: unlike the audit log, where `actorEmail` survives
because a ledger must answer *"who changed this"*, a scoped reader of a trace
gets no evaluator at all, because `F3.6` chose `sub` *instead of* the email
rather than alongside it. That asymmetry is decision 8 and is recorded so the
obvious later "fix" — mirroring Amendment 2 and adding the email — is seen for
what it would be: disclosing plaintext addresses to `operator` and `viewer`, an
audience wider than Amendment 2 ever exposed. The now-dead `F3.6` justification
was corrected in the same commit. **`E7.1i` is also done** (PR #196, squash
`196a856`): migration `0049` adds
`audit_log_organization_created_idx` on
`bms.audit_log (organization_id, created_at DESC, id DESC)` and keeps the
original chronological index for unscoped reads — availability, not disclosure.
Its own measurement is the part to carry: **at current volume the planner still
prefers the old index plus an incremental sort**, and picks the new one only
with incremental sort disabled, so this is write cost now for a read benefit
that arrives with growth. **Still open:** `E8.5` bounds or scrubs the
`rtus.meta` value space that ADR 0021 decision 6's re-measurement could not
clear by field name.

### Configurable dashboard vocabulary and schema (`F3.1a`, ADR 0047) — done

`F3.1` — *configurable dashboard schema + builder UI* — was the largest single
row left in Wave 1, and on 2026-08-28 the owner split it into five children at
the §10 gate under **[ADR 0047](./adr/0047-configurable-dashboards.md)**, on the
`E7.1` precedent. `F3.1a` is the first and the only ⭐ one: it defines the widget
vocabulary and the schema every other child hangs off. It merged 2026-08-29 as
PR [#202](https://github.com/GhochangFu/EMS/pull/202), squash `b0b4f3f`, with the
ADR landing first as PR [#201](https://github.com/GhochangFu/EMS/pull/201).

**Six decisions were put to the owner one at a time and all six were ruled
before any implementation code. Four went as recommended; two changed the
draft.** The load-bearing one is decision 2: **`widgetType` is a closed
`z.enum` with a SQL `CHECK`, not a lookup table** — deliberately the *opposite*
of what ADR 0031 and ADR 0032 decided for rule concerns, plant domains and alarm
severities. The reason is ADR 0032's own test, applied rather than reversed: *a
vocabulary is only closed if the behaviour cannot be carried as data.* A
severity's behaviour is `rank` and `tone`, which are two columns; **a widget
type's behaviour is a React component, and no column holds one.** A type
declared by an `INSERT` would pass the foreign key, the API and the save, and
then draw a blank rectangle in front of an operator with nothing in the console,
the log or the network tab. `AGENTS.md` §4.8 now carries this as its first
worked example of the *closed* answer, because every example there since ADR
0031 moves a vocabulary the other way and a reader could otherwise conclude that
open is the destination rather than an answer.

The second decision that changed the draft came from the owner asking how an
admin adds a widget to the shared palette. The answer is that a new *kind* is
always a release — so the lever that matters is absorbing chart-shaped asks into
configuration. §7's three *Key Parameters* widgets (`radial_gauge`, `tank_level`,
`value_tile`) are taken verbatim, and its "24-hour area chart" becomes one
generic **`chart`** whose `config` selects line, area, bar or scatter from
ECharts. The builder will show *Trend* / *Comparison bars* / *Scatter*, never
ECharts series names. The radial gauge is **not** merged into it despite also
being an ECharts series: its config surface (min, max, thresholds, bands) is
disjoint from a cartesian chart's, and merging would put two unrelated halves in
one form in front of a non-programmer.

**What shipped is the schema half only.** Migration `0050` creates
`bms.dashboards`, `bms.dashboard_widgets` and `bms.dashboard_widget_points` with
`organization_id NOT NULL`, a `tenant_isolation` policy and `FORCE ROW LEVEL
SECURITY` in the creating migration — ADR 0043/0045's rule, followed the first
time rather than retrofitted the way `E7.1b`'s migrations `0046`/`0047` had to
be. The third table is the point of the design: a widget binds live
`bms.asset_points` rows through a real foreign key, where ADR 0019 had to
hand-build the equivalent orphan check because template `content` is `jsonb`.
The vocabulary and the per-type `config` union live in
`packages/shared/src/contracts/dashboard-builder.ts`; the drizzle declarations in
`packages/db/src/schema/dashboard-schema.ts`.

**The security review found one HIGH and proved it on the running stack**, which
is the part of this row worth carrying forward to anything else that stamps a
denormalised `organization_id`: **Postgres runs a referential-integrity check
with row security off**, so a foreign key never consults the parent's policy. A
correctly-stamped row bound another tenant's point and the `INSERT` succeeded.
The three tables *looked* like they met the standard `bms.asset_group_members`
sets in migration `0047` §3c while enforcing strictly less than it. Every policy
now checks its org-bearing parents with an `EXISTS`, in `USING` and in `WITH
CHECK`, verified live in both directions.

`F3.1a` also **opens ADR 0019's `dashboards` content section past ordered point
keys** — the third of the five reopenings ADR 0019 predicted, after `kpis`
(`F2.3`) and `alarms.philosophy` (`E2.1`). `TemplateDashboardView` carries
`widgets[]`, and `collectContentPointRefs` walks `widgets[].pointKeys`, so the
orphan check reaches the new half on create, update and publish.

**Nothing is still open: the `F3.1` umbrella closed 2026-08-30.** `F3.1b` (the
tenant-scoped read/write API) and `F3.1c` (the four renderers) **landed
2026-08-29** — PR [#210](https://github.com/GhochangFu/EMS/pull/210), squash
`4d1cfcd`, and PR [#211](https://github.com/GhochangFu/EMS/pull/211), squash
`6692af3` — and `F3.1d` (the builder surface and the viewer route) landed the
next day as PR [#215](https://github.com/GhochangFu/EMS/pull/215), squash
`2a79a42`.

They were planned as *"a genuine two-agent batch on disjoint packages"*, and
**the file-level claim held while the vocabulary-level one did not.** Neither
branch touched a file the other did. But `F3.1e` merged between them, and it had
independently written the same four chart-series labels and four widget-type
labels that ADR 0047 Amendment 2 §4 rules once — caught in CI by `F3.1c`'s own
source scan, not by review. The labels now derive from `widget-catalog.ts`.

Worth carrying into the next parallel batch: **"disjoint files" is not
"disjoint decisions"**. Two rows in one wave can share no source file and still
restate the same ruling, and the thing that caught it was an executable scan
that a third row happened to trip.

### The dashboard read/write API and the four renderers (`F3.1b` ‖ `F3.1c`) — done

**Done 2026-08-29.** `F3.1b` gives CRUD over the three tables, tenant-scoped,
in the ADR 0017 write matrix and audit-stamped; `F3.1c` gives the four
renderers behind an exhaustive dispatcher. Both closure records, with the
findings, are in [`BACKLOG.md`](./BACKLOG.md).

**Two are worth repeating here because they are about method, not about
dashboards.** `F3.1b`'s ruling-2 authorization guard — the check ADR 0047
Amendment 2 itself names as *"the case a later refactor is most likely to
lose"* — shipped as **dead code**, short-circuited by two earlier null guards,
and deleting it left the suite green; it now throws instead of falling through,
so removing it is a named crash. And `F3.1c`'s §4.6 browser pass found two
defects that **no test in the row could reach** — a gauge readout drawn across
its own dial, and a 13-character string in a 100-unit viewBox — because both
are geometry, and every spec in that row asserts numbers and strings.

**What was still missing after both:** nothing assembled a stored dashboard into
a page. The renderers take a widget and data as props; the route, the grid
layout and the point binding were `F3.1d`, and they landed the next day.

### The template *Dashboards* tab (`F3.1e`, ADR 0038 Amendment 4) — done

**Done 2026-08-29**, PR [#207](https://github.com/GhochangFu/EMS/pull/207),
squash `898b816`; its two ADR gates landed first as PR
[#206](https://github.com/GhochangFu/EMS/pull/206), squash `61ab0c5`. The
detail page moves from five tabs to six, discharging the condition ADR 0038
decision 2 wrote for itself — *"it becomes a tab when `F3.1` gives it
widgets"* — after `F3.1a` gave it widgets.

**The count was held in three executable places, not the one every document
named.** The source scan is the famous one; `template-tabs.spec.ts` is a
second; and `template-tab-guard.spec.ts` is a third that holds it
**arithmetically**, as a count of ordered tab pairs (`n(n-1)`, so six tabs give
thirty). That file never contains the word "five", so a search for the tab
count does not find it. A compliance review found it before the amendment
merged — after the amendment's own first draft had said there were two.

**`F3.1e` also discharged ADR 0047 Amendment 2's shared obligation**, which
`F3.2` would otherwise have inherited: each arm of the template widget union
now takes `WIDGET_POINT_CARDINALITY[type]` rather than one shared cap, so a
gauge binds exactly one point and a chart up to `MAX_WIDGET_POINTS`.
**Amendment 3 recorded that no stored content needed migrating, and kept the
finding falsifiable** rather than stating it as a preference.

**Effort moved `1–2` → `3–4`**: the owner ruled the full optional config set
over the plan's smaller recommendation, and the gauge's threshold-band editor
is nearly all of the increment. A correctness review found one real defect the
browser pass had missed — four view-name errors were computed and never
rendered, so a duplicate name greyed Save out with nothing above to fix, and a
blocked Save was the only thing between that and a destroyed stored view. **Dependants of the `F3.1` umbrella — `F3.2`,
`F3.5`, `E4.2`, `F3.28`, `F3.32` — unblock when the umbrella closes, not when
`F3.1a` did.** One decision is owner-gated and deferred to `F3.1b`: migration
L2, where `dashboards.location_id` and `asset_group_id` are `NO ACTION` while
`point_id` cascades, so deleting a location a dashboard is scoped to raises a
bare `23503`. Nothing deletes a location today.

### The builder surface and the viewer route (`F3.1d`, ADR 0047 Amendment 4) — done

**Done 2026-08-30**, PR [#215](https://github.com/GhochangFu/EMS/pull/215),
squash `2a79a42`; its ADR gate landed first as PR
[#214](https://github.com/GhochangFu/EMS/pull/214), squash `2dd1ab2`. **The
`F3.1` umbrella closes with it**, clearing the `F3.1` blocker on `F3.2`, `F3.5`,
`E4.2`, `F3.28` and `F3.32`. **Four of those five are now fully unblocked;
`E4.2` is not** — it depends on `E4.1, F3.1`, and `E4.1` was still `⬜`
(it closed 2026-09-20; see the `E4.1` entry below). The row's
own closure record is in [`BACKLOG.md`](./BACKLOG.md); four things belong here
because they are about method rather than about dashboards.

**A privilege escalation that every layer below the API agreed with.**
`update()` authorized the merged *destination* scope and never the *stored* one
— it asked "may you write here" and never "may you touch this row". A
`location_admin` could list an organization-wide dashboard, which read is
organization-wide by design, PATCH it with its own `locationId`, and re-home an
ownerless tenant-wide row under its site; `remove()` then deleted it, because
the stored scope was now theirs. RLS did not stop it, because every row involved
carried the right `organization_id`. **Tenant isolation is not scope
authorization**, and the two are easy to mistake for each other while the tests
are green.

**A count that was undercounted three times.** The 12-column canvas was restated
in TypeScript in three places by the brief's reckoning, four by the plan's, six
by the build's, and seven when the scan first ran. Each correction was made by
someone looking specifically for copies. The lesson is not "search harder" — it
is that a bound with more than one home needs an **executable** rule the day it
is written, because every manual count of it was wrong.

**ADR 0047's one open dependency question closed as *not needed*.** §Dependencies
made the drag/grid library a conclusion of the build rather than an input. The
conclusion is that Pointer Events plus numeric grid inputs are enough, so no
§9.4 gate was opened for the whole umbrella.

**One §4.6 check could not be completed, and is recorded rather than implied:**
pointer drag and resize on the canvas. `left_click_drag` dispatches mouse events
and the canvas listens for Pointer Events, so the browser automation cannot
drive it. The numeric grid inputs the plan names as the required affordance are
verified.

### Builder parity with the Nexus mock (`F3.35`, ADR 0048) — done

Closed 2026-08-31 under
**[ADR 0048](./adr/0048-dashboard-metric-catalog-and-table-widget.md)**, ruled at
the §10 gate before any implementation code — seven decisions, all as
recommended, three of which changed what the draft assumed.

**The finding that shaped it was not "more widget types".** Measuring
`docs/ion-exchange-nexus-dashboard-2026-08-29.html` against the closed `F3.1`
turned up two missing commitments and one structural gap, and the gap is the
load-bearing one: **half of Sheet 01's numbers are not telemetry points at all.**
Total Active Alarms is an alarm row count, Open Work Orders a work-order row
count, Asset Health a roll-up formula. Every widget bound `bms.asset_points`, and
`use-dashboard-telemetry.ts` had one data path — so a `donut` and a `table` would
still have had nothing to read.

**So a widget gained a second binding kind.** A **named catalog entry** resolves
either to one number (a *metric*) or to rows plus declared columns (a *dataset*),
and lives in a fourth tenant-scoped table, `bms.dashboard_widget_sources`.
`bms.dashboard_widget_points` is untouched: a catalog key is a **foreign key to
nothing**, because the catalog is code, and a fourth table says so rather than
making `point_id` nullable — which would leave a `NULL` meaning either "a catalog
binding" or "a bug", with a `CHECK` the only thing telling them apart.

**The catalog is a second closed vocabulary, and §4.8 now carries it as the
sharper worked example.** `widgetType` is closed because its behaviour is a React
component; a catalog entry's behaviour is a **SQL query**, and no column holds
either. What bounds the list is the part worth carrying: a *derived point* (ADR
0036/0037) already lets an administrator declare a new scalar by formula with no
release, so the catalog carries only what a point cannot be — row counts over
operational tables and roll-ups across assets — and a reviewer should refuse an
entry that could have been a derived point.

**Three stages, and they shipped C → B, not A → B → C.** The ADR contradicts
itself here and the contradiction is recorded rather than smoothed: decision 5
describes one migration that widens a `CHECK` *and* creates a table, which
assumes B before C, while decision 6's own staging table says Stage B depends on
Stage C's dataset half for its rows. Decision 6 wins. Errata 3 records that, and
also corrects a sentence in migration `0054`'s frozen header which attributed the
unbundling to an owner ruling that was never made — the reusable rule being that
**a claim about a person's decision is one no test or `grep` can disagree with,
so it must never be written into a file the owner will not review.**

**Three migration numbers were named and two were wrong.** Decision 5 said
`0051`; `F3.37` took it the day the ADR was accepted. Errata 1 said `0054`; Stage
C took that. Stage B shipped `0055`. The rule that survives all three: **an ADR
names a migration's job, never its number.** `0055` widens the `CHECK` with
`DROP` plus `ADD` rather than the `IF NOT EXISTS` guard `0053` uses, because the
constraint already existed carrying `0050`'s four values — an existence check
finds it, concludes there is nothing to do, and skips the widening while
reporting success.

**A template cannot author a `table`** (ADR 0048 Amendment 1, ruled by the
owner). Neither ADR 0047 nor ADR 0048 decided whether a template carries the
whole vocabulary; the fact that forced it is decision 4's asymmetry one level
removed. A template binds point-key **strings** because it has no asset yet, and
has no equivalent for a catalog binding. The rule ruled is narrower than "no
tables in templates": **a widget type is template-authorable when it can be fully
bound by point keys.**

**ADR 0048's one open §9.4 gate closed as *not needed*.** §Dependencies stated
outright that the natural reading of "a table widget" is a data-grid library, and
named it as a gate the build would have to open if it concluded it needed one. It
did not: a six-row card with a column picker is a `<table>`, the way `F3.1d`'s
canvas turned out to be Pointer Events. **Two ADRs in a row have now made a
dependency question a conclusion of the build rather than an input**, and both
answered *no*.

**A four-agent review found nine defects CI did not, three of them false
greens** — a test-only module emitted into the production API image because a
`.data.ts` matched none of `tsconfig.build.json`'s excludes (the `F4.28` failure
again); a renderer no test ever rendered with data, so its whole column picker
could be disconnected with a green suite; and a guard no test reached whose
removal turns a 400 into a 500, because zod's array `.min()` marks *dirty* rather
than aborting and the refinement still runs. The pattern across all three is the
same: **a green suite is evidence about the tests, not about the code.**

**Two things stay owed and neither is a defect.** Operational efficiency has no
catalog entry and must not gain one until the client defines its numerator — a
key with no query is exactly the failure this closed vocabulary prevents. Status
pills for `severity` and `priority` need a richer `columns` declaration in
`METRIC_CATALOG`, which is a shape change to decision 2 and therefore its own
record; deciding tone from a hand-written list that reads the column is the §4.8
trap decision 1 already closed once.

### The asset role vocabulary and section dashboard templates (`F3.37` ‖ `F3.36`, ADR 0049 + Amendments 1 and 2) — done

`F3.37` closed 2026-08-30 (PR #224); `F3.36` closed 2026-09-01. One ADR, two
rows, because a role vocabulary is master data three rows want — `F3.36` resolves
templates through it, `F3.28`'s per-class health strip needs to know which asset
is which part of a train, and `F3.32`'s mimic nodes must bind a named position
rather than a `uuid`. Carrying it inside `F3.36` was offered and declined: a
master-data vocabulary designed inside a dashboard row gets shaped for its first
consumer and the other two then work around it. **The cost accepted with that
split was a serial dependency where there had been none.**

**What ships.** `bms.dashboard_templates` (migration `0056`), tenant-scoped from
its own file, running ADR 0039's lifecycle whole. A widget binds an **asset-group
role plus a point key**, never an asset id, so one authored canvas instantiates
against any asset group — the mock's *"the same canvas bound to a different asset
group"*. The role lives on `bms.asset_group_members`, into the global
`bms.asset_roles` (migration `0051`, 26 seeded codes). Six defaults ship as a
stock catalog in the repository, imported per organization rather than seeded.

**Three decisions worth carrying, each because the cheaper option was real.**
A template flag on `bms.dashboards` would have reused the builder *and* the
duplicate dialog and was declined for versioning. Putting section templates
inside `asset_templates` was declined on a fact, not a preference: a template
widget references point *keys*, and a point key resolves against one asset's
points. And the role sits on the membership rather than the asset, because the
same pump is the raw-water pump in one group and a monitored load in another.

**Amendment 1 exists because a review predicted a specific future mistake.** The
ADR's Consequences said both of its tables were tenant-scoped. That is true of
`bms.dashboard_templates` and false of `bms.asset_roles`, which `F3.37` built
global — and an implementer reading the sentence as written would have added
`organization_id` in the next migration. A correction that lives only in a
migration header is invisible to the next row, which reads the ADR.

**Amendment 2 records two owner rulings taken at `F3.36`'s plan gate**, before
any implementation code. First: **instantiation never succeeds silently.** It
returns a per-widget report — `bound`, `truncated`, `partial`, `unresolved`, with
`matchedMembers` and `boundPoints` — because `F3.37` had already paid for that
distinction one level down, shipping `roleCounts` precisely because *"two-of-three
renders a widget that looks right and is one short"*. Second: the section column
is closed by a **new global `bms.dashboard_sections`**, not by extending
`bms.asset_domains`. That was against the recommendation, and the reason it went
the other way is worth keeping: extending the plant-domain vocabulary would have
added three options to every organization's asset, template and rules pickers.
The accepted costs are recorded rather than absorbed — two vocabularies now
overlap and will drift, and the effort moved 8–12 to 9–13.

**What the reviews found that the suite did not.** Four review agents ran nine
defects out of a green branch. The sharpest was inside the row's own centrepiece:
the resolution report summed across bindings, so a widget whose second role
matched *nothing* reported `bound` — the silent success Amendment 2 exists to
prevent, arriving through the code that implements it. Two authorization gaps
were reachable by a seeded account and invisible from the browser, because the
web layer hides the controls and never sends the request. And three assertions
were false green, including Amendment 2's own tie-break, which stayed green with
the ordering reversed; it is now mutation-tested.

**Registering the six routes in the OpenAPI registry made two silent gates bite**
— the strict-body ledger walks only what the registry reaches, so five `.strict()`
bodies were recorded by nothing.

**The browser found two more**, both of the kind only a person at the screen
sees: the report promised an unresolved widget *"renders 'no data bound'"*, which
is false for a `value_tile` that renders an em dash indistinguishable from
"bound, no telemetry yet"; and the instantiate picker offered six identical
`Electrical` options, so the verifier had to resolve its target by `uuid`.

**Two things stay owed and neither is a defect.** The stock catalog ships no
`radial_gauge` and no `tank_level`, though the mock draws both and `0051` already
seeds the roles they would bind — recorded in the catalog file rather than left
for a reader to mistake for a constraint. And a strict write-side mirror of the
widget spec is owed: `sectionTemplateContentSchema` is both the request shape and
the read contract for a `jsonb` column, so it cannot be `.strict()` without
making one stored extra key throw on every read.

### The global point-key vocabulary (`F3.38` · `F3.39` · `F3.42`, ADR 0051 + Amendments 1–4) — done

`F3.38` closed 2026-09-01 (PR #254), `F3.39` PR #258, `F3.42` PR #261. One ADR,
three rows, and the thing they settle is what a stock dashboard template is
allowed to name: **what the platform guarantees globally**, not what one
organization's catalog happens to hold.

**`F3.38` is why the ADR exists.** `F3.36` shipped a stock catalog whose eight
`pointKey` values matched no vocabulary any organization held, so it could never
resolve — for every organization, from the day it landed. The catalog was
authored against the mock rather than against the seed, and nothing compared the
two. The gate is now static: `tests/f3.38-stock-catalog-vocabulary.test.ts`
reads the shipped catalog and the shipped vocabulary and refuses a name that is
in one and not the other.

**`F3.39` removed the axis that made the defect possible.** `bms.point_keys` was
unique on `(organization_id, code)`, so the same code could mean different
things in two organizations — and PHEWB's catalog was a strict subset of
ESKOM's, which is a split that described nothing: a code names a *measurement*,
not an estate. Migration `0057` dedupes, drops `organization_id`, makes `code`
unique fleet-wide, and gives `asset_points.point_key` a foreign key into it. The
order is load-bearing and was the first draft's omission — the unique index
aborts on 15 duplicate pairs unless the dedupe runs first, on a database that has
already lost the column it would need to pick a survivor by.

**Sixteen orphans were admitted rather than refused**, because an `asset_points`
orphan is a measurement a device actually carries and refusing it would refuse a
fact. `F3.42`'s `0058` gives `template_points.point_key` the same foreign key and
deliberately does **not** admit its orphans: a template point key is *authored
text*, and `F3.38`'s whole failure was eight camelCase names typed into a
catalog. Auto-admitting one would make a typo permanent fleet-wide vocabulary,
which is the defect this ADR exists to close arriving through the other door.
The constraint only became askable because `0057` removed ADR 0015 §3 reason 2's
premise; the old rejection was sound and is simply no longer implied.

**Four amendments, and two of them are corrections rather than extensions.**
Amendment 1 lets the onboarding commit path *create* a code at
`organization_admin` — extend, never edit — and refuses any draft that names an
existing code while declaring a `unit` or `domain` the catalog does not hold. An
unset catalog field is a conflict, not a gap to fill: every organization shares
the row. Amendment 2 corrects decisions 2 and 3 against what actually shipped
(`code` did not become the primary key; the admitted orphans carry a NULL unit)
and adds inline notices to ADR 0010, 0015 and 0043 on every sentence `0057`
falsified. Amendment 3 is `F3.42`. Amendment 4 closes the half nothing enforced:
the catalog carries no policy, so its grants were its only containment, and
migration `0059` revokes `UPDATE` and `DELETE` from `bms_tenant` — `INSERT` and
`SELECT` survive, because one is Amendment 1's authorised path and the other is
how every tenant reads the vocabulary at all.

**What stays owed.** The six other platform-vocabulary tables still grant
`bms_tenant` all four verbs. That is deliberate while none of them has a
tenant-pool writer, and adding one is the trigger for a matching revoke —
recorded in Amendment 4's Consequences and in `AGENTS.md` §4.4, because nothing
enforces it automatically.

### The asset role vocabulary grows and gains a write path (`F3.40`, ADR 0051 decision 5) — done

`F3.40` closed 2026-09-02 (PR #267, squash `8d0c81e`). Migration `0060` adds two
codes and the row adds `POST`/`PATCH /api/v1/admin/vocabularies/asset-roles`,
gated to the global `admin` alone.

**The two halves are one row on purpose.** `0051`'s 26 codes name a substation
train — incoming supply, transformer, HT and LT panels, MCCs — plus the water,
STP, ETP and HVAC trains. They name none of the shapes the estate actually
holds, which is why `F3.38` left PHE WB's six electrical assets per site with a
NULL role rather than guessing. Shipping only the codes would have repeated
`F3.37`'s own effort correction: the codes are a migration, and the write path is
what stops the shape after next needing a release.

**What was measured, not inferred.** PHEWB runs four device shapes at six sites,
two of each per site: `PHE-MFM` (16 electrical keys — `kw`, `pf`, `kwh_total`,
the three-phase voltage and current set), `PHE-PUMP-M` (`breaker_main`),
`PHE-PUMP-C` (`chlorine_pump_on`) and `PHE-AIRSP1051M` (battery, network,
controller power). The first is a meter and the next two are pumps.

**The two codes NOT added are the decision.** One `pump` and not also
`dosing-pump`: the two pump shapes carry different points and are the same
*shape*, `0051` step 4 made the junction's role index deliberately NOT UNIQUE so
one role may match several members, and `F3.41` binds both keys on it — splitting
would commit `F3.41` to a second widget nobody has asked for. And nothing for
`PHE-AIRSP1051M`, which fits no role either: `0051`'s header states the asymmetry
that governs, since an unused role is easy to add and a wrong one is hard to
retire when the foreign key carries no `ON DELETE`. The next shape is a `POST`.

**`sort_order` appends at 170/180 rather than inserting.** `0051` banded
Electrical 110-160 with Water at 210. Inserting at 115 or 155 would assert that a
meter sits between the incoming supply and the transformer — a claim about the
train these shapes do not make. Appending claims only that they are electrical.

**Three single-migration role readers, and the row named two.** `f3.38`'s
`.toBe(26)` and `asset-groups.service.integration.test.ts`'s fixture
precondition were both in scope; `stock-catalog.spec.ts`'s `seededRoles()` was
not, and leaving it would have made `F3.41`'s first `meter` binding look like an
unknown code. All three now read `0051` **and** `0060`, and the count moved to 28
rather than being loosened — `f3.38`'s own comment had already prescribed exactly
that fix for exactly this case.

**Four reviewers ran, and the chain found what no single pass would have.**
Security found nothing; the migration review ruled it safe. The compliance review
found the two routes reached no OpenAPI registry entry, so both `.strict()`
bodies carried no recorded decision and no gate — verbatim the `F3.37` failure
the registry's own header records. Writing the controller coverage it also asked
for is what exposed a defect none of them named: a bad `:code` was a 400 that
became a 500 under Vitest, because a `ZodError` built by `@bms/shared`'s module
instance fails `instanceof ZodError` in `apps/api`. The correctness review then
found two more, both fixed at the class per §4.5 — an `update` that lost a
concurrent edit and could silently un-retire a role, and `?active=` answering
**500 on all seven admin list routes** because `parseActiveFilter` did
`parse(value ?? "all")` and `??` does not catch the empty string Express sends
for `?active=`.

**What stays owed, and none of it is filed.** `asset-groups.controller.ts:55`
carries the same cross-package `instanceof ZodError` shape and is the only other
one in `apps/api`, harmless in the CJS container and wrong under Vitest. §4.4's
grant rule is unguarded, so a future tenant-pool writer that forgets its revoke
fails no gate. And, at the time, the drizzle journal's `when` values ran about
6.5 days ahead of the wall clock, so a generated `0061` would have taken a
smaller timestamp than `0059` and `0060`, looked correctly journalled, and never
run on dev, CI or the PHE pilot while still running on a fresh database — filed
as `F4.94` and closed on 2026-09-05 (PR #327): the entries were re-stamped,
`db:migrate` re-syncs an existing database's stamps to the journal by hash, and
the journal gate refuses a `when` ahead of the clock.

**One delta from decision 5 awaits the owner's ruling.** Decision 5 says gated to
the global `admin` role *only*, and the `GET` this row added sits at
`requireMasterDataUser`. Both reviewers judged it in scope — `GET
/api/v1/vocabularies` serves active codes only, so without an admin read a
retired role can never be named again and retirement through the API is one-way.

**Unblocks `F3.41`**, which needs the owner's ruling on which of PHE WB's six
assets per site fills `meter` and which fills `pump`. The vocabulary now holds a
name for every one of them, so that ruling is a reading rather than a compromise.

### The stock catalog gains a second plant shape (`F3.41`, ADR 0051 decision 6) — done

`F3.41` closed 2026-09-02 (PR #271, squash `6248448`), and it is the row that
finally gives PHE WB a dashboard. `electrical-metered-pumping` is the catalog's
seventh entry and its first *second* entry for one section — which is the
feature rather than a duplicate. Six entries keyed only by section encode one
plant shape and silently exclude every other: `electrical` at a 100 kVA
substation and `electrical` at a village pumping station are different trains,
not different clients. Ten widgets bind the `meter` and `pump` roles `F3.40`
created against the keys PHE WB's assets really carry.

**The ruling the row was owed** was given the same day at the step 2 gate:
`PHE-MFM-*` fills `meter`, and **both** pump shapes fill `pump`. No
`dosing-pump`, therefore no migration — migration `0051` step 4 made the
junction's role index deliberately NOT UNIQUE so one role may match several
members. The twelve `PHE-AIRSP1051M-*` gateways stay unroled.

**Three things the row's own text did not predict, and each is worth carrying
forward.**

**A guard had gone stale, and no key was misspelled.**
`tests/f3.38-stock-catalog-vocabulary.test.ts` refuses a stock `pointKey` that
sits in no `*_POINT_KEYS` array, and states its premise in the failure message:
such a key means `bms.point_keys` *"can never hold it and no asset can ever
register it"*. That premise died for twelve PHE codes when `F3.39` landed. They
reach the table through migration `0057` step 4's data-derived insert — which
finds nothing on a cold start, because `asset_points` is still empty when a
migration runs — and through `phe-pilot-seed.ts`'s inline registration. Two live
paths, neither visible to the guard. `METERED_PUMPING_POINT_KEYS` closes the
fork, and ADR 0051 decision 3 had already ruled the codes admissible, so no ADR
was owed.

**On a cold start PHE WB got no asset groups at all.** `seed.ts` ran PHEWB's
`seedAssetGroups` pass *before* `seedPheCatalog` created its locations and
assets, and the loop's own comment conceded that the pass "matches nothing" on a
fresh database. That was survivable while the pass only derived `location_id`.
It stopped being survivable when this row made the same pass the thing that
writes the roles, because CI seeds exactly once against a fresh schema and so
does the PHE pilot. Proven both directions on scratch databases: 12 `meter`, 24
`pump` and 12 unroled gateways with the fix, and `expected 36, got 0` without
it. The local green was never evidence of this fix.

**`outcomeOf` tests `truncated` before `partial`, and that decided the widget
split.** One `pump` role matches four members per site carrying two disjoint
point sets, so every pump binding resolves on half of what it matches by
construction. On a cap-1 `value_tile` the report would read `truncated` — *"the
widget cannot hold them all, use another widget"* — which is false here: the
widget holds them fine and two members carry no such point. Both binaries
therefore sit on **charts**, and on **two** charts rather than one, because a
single chart binding both keys reports 4 matched and 4 bound, where the counts
read as complete and only the outcome word disagrees. The three meter tiles do
report `truncated`, and that is correct: the remedy it names is another widget,
and `meter-current-chart` is that widget.

**The catalog is two files now.** `stock-catalog.ts` crossed AGENTS.md §4.5's
1000-line cap, so the electrical entries and the shared canvas literals moved to
`stock-catalog-electrical.ts` in a separate, pure-relocation commit. Two
reviewers verified the move changed no entry, widget, binding or grid
coordinate. Because `tests/f3.38` reads the catalog as **text**, a third file
must join its `STOCK_RELS` the day one appears, or that half's bindings are
checked against no vocabulary at all.

**Four reviewers ran, and two found the same defect the row shipped.**
`seedPointKeyCatalog` assigned `unit = EXCLUDED.unit` outright while its sibling
in `phe-pilot-seed.ts` had always used `COALESCE`, and it runs last — so a
global administrator's `PATCH` on a point key's unit reverted at the next
`compose up`. The two seeds had disagreed for a long time; this row made twelve
codes overlap and turned a latent disagreement into a live regression. **The
guard written to close it had a defect of its own**, caught on the same commit:
it sliced each `INSERT` block at the first backtick, and an SQL comment quoting
an escaped backtick ended the block after 76 characters, before `ON CONFLICT` —
so it found the statement, counted it, and inspected nothing.

**Verified**: `pnpm test:coverage` at 1561 tests with no threshold moved; a cold
start with its counter-factual; the instantiation report checked row for row
against a running API and browser, 10 of 10 with no mismatch. MQTT, ingest and
simulator are N/A, and the reason is recorded rather than left silent.

**Still owed by the owner**: the 2026-09-02 ruling reaches no ADR. Nothing
compels one — no schema change landed, and decision 6 genuinely gates the row —
but Amendments 1 to 4 of ADR 0051 all record rulings from this same gate.

### Point metadata, the Excel mapping sheet and the bulk editor (`F2.7` · `F4.56`, ADR 0056 + Amendments 1 and 2) — done

`F2.7` closed 2026-09-07 in two pull requests on one ADR and one plan — PR 1
#337 (squash `22d4cea`) and PR 2 #342 (squash `a5fc671`) — and took `F4.56`
with it. It is the row the client's feature sheet named in one sentence on
2026-08-22: *map source tags to platform tags and assets; define units,
scaling, engineering ranges, quality flags; support bulk mapping/import*.
Parent/child, the same sentence's last clause, stays `F2.10`.

**The owner chose the whole sentence over the no-schema minimum**, which is
what made the ADR necessary, and then ruled the six design questions in one
sitting: five nullable metadata columns on both template points and asset
points in ADR 0039's coalesce shape; scaling in the ingest host; an
out-of-range sample discarded and counted rather than stored with a mark
(`telemetry.point_values` untouched, ADR 0050's threshold-based goodness
untouched); a two-valued quality policy on the protocol's own bit; one
workbook per location seeded from `source_data_key_pattern`; and — against
the recommendation — a commit that writes the valid rows and skips the rest,
after a mandatory preview. The in-app bulk editor stayed all-or-nothing, and
the plan says why the two surfaces differ.

**Two migrations, and the second was owed by the first.** `0063` added the ten
columns and six within-row CHECKs. The PR 1 reviews then measured that
PostgreSQL sorts `NaN` above every float, so `eng_min < eng_max` and
`scale_multiplier <> 0` both admit it; `0064` added the finite rule in `0031`'s
range form. Both landed before the importer that would have been the first
direct writer to test them. The numbering has a consequence for the board:
`F3.46` took `0065` and `F3.10` took `0066`.

**The ingest host applies the five in one fixed order per target** — quality
policy, scale, finite, range — and the order is a decision: a policy that
stored a bad-quality sample only for the range test to drop it would be
indistinguishable from `discard_bad` in the counters, and an overflow the
range test refused first would read as an instrument out of its band. Proven
live on the PHE broker: a ×1000 multiplier stored `236370`, a band of 10
dropped one minute-row and counted `outOfRange: 1`, the revert resumed raw.
`BINDING_QUERY` grew a LEFT JOIN to `template_points`, measured at 1.56 →
1.70 ms on the unique index.

**The sheet's contract is a fifteen-step evaluation order and a closed list of
24 error codes**, and export → import is an identity gated by name. That
property found two things nobody had predicted: the seed stores `unit = ''` on
52 Western Cape asset points, so the first round trip on the running stack
reported 52 changes from `''` to `null` until the snapshot read an empty stored
unit as null; and a retired RTU's code must be accepted where the row already
points at it, or a row nobody edited breaks the identity. A key swap between
two rows in one sheet needs a three-phase commit, because the unique index on
`(asset_id, source_data_key)` has no safe sequential order.

**The upload path is a security surface, and the reviews measured it.** One
4.8 MB workbook of 6,000 duplicate rows with 32,767-character cells produced
375 MiB of `duplicate_row` messages and ~32 s of blocked event loop — 83×
amplification from a route that writes nothing; and a 1.3 MB workbook whose
shared-string table inflates to 1.2 GiB took the API process to 2.5 GB RSS
before a row was read, because `XLSX.read`'s `sheetRows` bounds rows, not
strings. `spreadsheet-guard.ts` closes both — every echo of sheet text is cut
to 64 characters, and the zip's central directory is read for its declared
inflation before a byte is inflated — and `F1.9`'s importer, which had the same
read shape, runs behind the same guard. **Neither guard bounded a sheet's
declared *column* span**, which `F4.100`'s security review measured on
2026-09-07 at 53.6 s of blocked event loop from an 8,696-byte upload. That
figure understated it by about two orders of magnitude: `F4.101` closed the gap
the same day and found the reachable ceiling to be a **process kill** from
2,668 bytes, in this parser and in the mapping sheet both. `F4.102` records
that the onboarding upload predates every guard and never got any of them.

**Three lessons worth carrying.** Another session redeployed the shared api
and web from the root three times while a browser run was in progress, each
time landing a `main` image without the branch's routes; every verifier
dispatch now pins image ids and aborts on a mismatch. A `\\` in a `node -e`
argument under Git Bash becomes `\`, so the fix that replaces a raw NUL byte
with its escape re-inserted the byte twice before `String.fromCharCode(92)`
did it. And a whole-table "every row is NULL" assertion is permanently green
in CI and structurally red on the first real database that uses the feature —
the migration review caught it before it shipped.

**Eleven rows filed rather than smuggled in:** `F2.24`–`F2.31` (the version
delta ignores the defaults, the list shows stored not effective values, a
TEMPLATES sheet, an RTU picker on the form, a header version marker,
persisting `sourceDataKeyVars`, the template-side merged check, the
whole-object form) and `F4.97`–`F4.99` (a `bms_ingest` role, multipart routes
in OpenAPI, `tests/` under `--strict`). `F3.16` gained the drop counters and
the point-identity gap as its acceptance detail.

### Alarm lifecycle: auto-clear on normal and escalation profiles (`F3.10`, ADR 0057) — done

**2026-09-07, two pull requests on one ADR and one plan**
(`docs/plans/f3.10-alarm-lifecycle-escalation.md`): PR #338, squashed
`452c1f4`, and PR #341, squashed `f9aa102e`.

- **Acknowledgement is an annotation; a clear is the closure.** `bms.alarms`
  gained `cleared_at` and `normal_since`, the open-per-rule index moved to
  `cleared_at IS NULL` behind a guarded per-organization backfill, and an
  acknowledged alarm whose condition still holds no longer re-raises.
- **One sweep clears and escalates.** `AlarmLifecycleService` is the third
  host of the shared `runSweepLoop` (PR 1 extracted it from the calc scheduler
  and the health roll-up), 30 s tick: fresh non-matching samples for the
  rule's `clear_hold_seconds` (default 120 s) clear the alarm, stale never
  does; the steps of the organization-and-severity profile go once each to
  active unacknowledged alarms, idempotent by a ledger read.
- **Two event kinds on one key.** `:escalation:<n>` and `:cleared` ride ADR
  0041's dedupe key; `0066`'s `(channel_id, dedupe_key) WHERE dedupe_key IS
  NOT NULL` index subsumed and dropped `0065`'s.
- **Four tenant tables and an admin page.** Profiles, steps, step channels
  and the severity defaults under FORCE RLS, administered at
  `/admin/escalation-profiles` behind the channel-admin gate; nothing
  escalates until an operator maps a severity.
- **Verified on the stack:** a 30.4 s clear against a 30 s hold, the cleared
  row on the `sent` channel only, a `pg_notify` re-raise beside the cleared
  row, an acknowledgement inside the step window leaving no step row while
  the unacknowledged sibling got step 1, the first mapping's 52-alarm burst
  bounded once per key, and the four page states on the served bundle.
- **Residual — discharged 2026-09-08 by `F3.48`.** Ruling Q7's "a step refused
  by the hourly ceiling is never retried" held for `F3.10` and no longer holds:
  the refusal now writes no row, so the key survives and the next 30 s tick
  retries until the ceiling lifts, and a rate-limited row written earlier no
  longer blocks its key — which is what released the 52 stranded alarms Q7
  measured. See ADR 0057 Amendment 2. `F3.28`'s Active Alarms rail is
  buildable.

### The telemetry import reads a sheet by its absolute position (`F4.100`) — done

`F4.100` closed 2026-09-07 in one pull request, no ADR owed — a defect inside
`F1.9`'s shipped scope, with no schema, dependency, contract or route change.
PR [#346](https://github.com/GhochangFu/EMS/pull/346), squash `cb62c4d7`.

- **One mismatch, two faces.** `sheet_to_json` indexes **both** axes from the
  sheet's used range — measured on the pinned xlsx 0.20.3, `raw[0]` is the
  range's first row and `raw[n][0]` its first column — while `sheet[...]` is
  addressed absolutely. `F1.9`'s parser took its indices from the first and
  spent them on the second.
- **Rows**, the filed defect. On an A2-origin sheet — what a workbook becomes
  when a blank row is inserted above the header before saving — the first data
  row read the header's `time` cell and was rejected, and every later row was
  *accepted carrying the previous row's timestamp*, with a `rowNumber` one
  below its true Excel row. Nothing was raised structurally.
- **Columns**, found by the pre-merge reviews and fixed on the owner's ruling.
  A sheet starting at column B re-read the cell one column *left* of `time`.
  That usually fails closed and blames the operator's data for a parser fault;
  where the neighbour holds its own ISO timestamp it corrupts silently, the way
  the row axis did. Measured: a `captured_at` column beside `time` yielded
  `2001-01-01T00:00:00.000Z` for a cell holding `2026-08-19T10:00:00Z`.
- **The sibling parser was already right.** `F2.7`'s `mapping-sheet-rows.ts`
  anchors both axes (correction 56, `r + 1` and `range.s.c + c`). The lesson is
  that correction 56 was applied where it was found and not swept for; the same
  arithmetic sat one directory away for a fortnight.
- **What makes the fixtures gate.** Four properties, each measured red: distinct
  timestamps per row (the at-cap fixture gives all 20,000 rows one instant, so a
  shift is invisible in it), text ISO cells rather than date serials (the
  numeric-serial path never addresses the sheet), several origins rather than
  one, and the decoy column — without it the column axis only ever fails closed,
  and a "rejected" assertion would pass against both the defect and the fix.
- **A test that could never have failed.** The pre-existing at-cap assertion
  summed accepted and rejected rows. That sum is invariant under a shift that
  only moves a row between the two lists, so it was permanently satisfiable
  rather than merely loose. It now asserts each side.
- **Residual, since closed:** `F4.101` — the same function densifies a
  workbook's whole *declared* range, filed at 53.6 s of blocked event loop from
  an 8,696-byte upload and ruled by the owner into its own row. That figure was
  about two orders of magnitude short; see below. `F4.102` — the onboarding
  upload runs behind neither spreadsheet guard, and is now P1.

### A declared range costs what it declares (`F4.101`) — done

`F4.101` closed 2026-09-07 in one pull request, no ADR owed — it bounds existing
capability rather than moving scope, and `F2.7`'s guard constants set that
precedent by landing with their security fix. PR
[#349](https://github.com/GhochangFu/EMS/pull/349), squash `ef9cba42`.

- **Filed as a stall in one parser; it was a process kill in two.**
  `sheet_to_json` materialises every cell of the *declared* used range on both
  axes. None of the three guards already on the upload bounds that:
  `zipInflationProblem` bounds declared zip inflation, `sheetRows` bounds rows,
  `MAX_IMPORT_FILE_BYTES` bounds the upload. SheetJS clamps the column span only
  inside its row-clamp branch, which never fires while the declared end row is
  *under* `SHEET_ROWS_BOUND` — so `A1:XFD20102` sits in the one window where
  nothing clamps it. 329,351,168 cells from a **2,668-byte** upload; the process
  died with `JavaScript heap out of memory` after 78.9 s at a 512 MiB heap cap
  and 331.9 s at 2 GiB. A larger heap postpones the kill proportionally.
- **The row's own text was wrong twice, and both were caught by measuring it
  rather than by reading it.** It estimated a ceiling of roughly ten times its
  largest measurement and claimed no OOM; the ceiling is about a hundred times
  it, and it is a kill. And it stated that `mapping-sheet-rows.ts` is not
  vulnerable "because it addresses cells directly over a fixed header span and
  never densifies".
- **That second claim is the one worth carrying.** The densification reasoning
  was correct and beside the point. Densification was never the only amplifier:
  the sibling's *header scan* walked `range.s.c` to `range.e.c` — whatever the
  file declares — and ran *before* the row cap, so neither the cap nor the bound
  its sibling needed could reach it. `safe_decode_range` accumulates column
  letters with no XFD clamp, so `<dimension ref="A1:AAAAAAA20102"/>` decodes to
  321,272,406 columns and a **2,465-byte** upload killed the process there too.
  **Any loop bounded by a number the input declares is unbounded work, whether
  or not it allocates per cell.**
- **Two reviewers split on it.** One called the file safe after checking only
  the per-row loop; the other measured the kill. The numbers recorded here are
  an independent reproduction rather than either agent's, which is the whole
  reason a disagreement between review gates is worth resolving with a probe
  instead of a majority.
- **The fixes differ because the parsers differ.** The telemetry import gains
  `columnBoundedRange`, bounding the densified span to `MAX_HEADER_COLUMNS`
  (**64, the owner's ruling**, as `MAX_RANGE_START_ROW` was) counted from the
  range's own first column, and refusing a recognised header beyond that window
  **by name** — optional `unit` included, since dropping it silently would
  import the same rows carrying different data. The mapping sheet reads a fixed
  header, so it simply scans twelve columns plus one; the plus one is
  load-bearing, because `headerProblem` must see a thirteenth to call it one.
- **The origin is copied, never snapped.** `raw` is indexed from whatever range
  `sheet_to_json` is given, while `firstSheetColIndex` counts from `!ref`;
  moving the bound's `s` makes them disagree and re-opens `F4.100`'s column
  axis. `F4.100`'s four-origin suite does **not** catch that — measured. The two
  shifts cancel for everything read out of `raw`, and `rawCellText`'s
  `?? cellText(row, timeIdx)` fallback rescues the absolute read whenever the
  column it lands on is empty, as it is in those fixtures. The invariant is now
  asserted directly on the returned range rather than left to a fixture to
  imply — a reminder that a passing suite is evidence about its fixtures, not
  about the property.
- **Two branches no fixture reached**, both found by review: `!ref === undefined`,
  and `HEADER_SCAN_COLUMN_CEILING`, which never bound because no fixture was
  wider than `ZZ` — and which is the only thing between the telemetry parser and
  the input that killed its sibling.
- **After:** the 2,668-byte killer refused in 1.53 s, 16,384 × 2,000 from 56.0 s
  to 167 ms, and the mapping kill from dead to 29 ms with RSS flat at 70 MiB.
  Six mutations measured red, four on one bound and two on the other.
- **The API layer, owed here, closed with `F4.102`** on 2026-09-07 — the two
  rows share a deployed image, so one signed-in session cleared both. A
  recognised header past the window returns 400 (`Column 'time' is at BR, beyond
  the 64 columns read from the start of the sheet's used range`), and a normal
  preview still returns 200.

### The last unguarded upload, and an echo surface that took three passes to enumerate (`F4.102`) — done

`F4.102` closed 2026-09-07 in two pull requests, no ADR owed — AGENTS.md §6 had
named the gap verbatim since `F4.101`, which makes it a defect inside shipped
scope rather than a promotion.

- **Filed unmeasured; it is a process kill, and the cheapest one of the three.**
  The onboarding upload ran behind none of the three guards its two siblings
  had, and its `FileInterceptor` carried no `limits` object at all, so multer
  defaulted `fileSize` to `Infinity`. A **3,038-byte** workbook declaring
  `<dimension ref="A1:XFD20102"/>` with three real cells died with
  `JavaScript heap out of memory` after ~86 s at a 512 MB cap and 362 s at 2 GB.
- **Six gaps where the row named three.** The two it missed were a
  service-level byte cap — kept *as well as* the interceptor, because any future
  caller of the parse function bypasses the interceptor — and `quoteCell` at the
  echo sites, which was not in the row at all.
- **The echo surface took three passes to enumerate, and that is the lasting
  lesson.** The build bounded four sites. The pre-merge review measured a fifth,
  `topic`, interpolated unquoted one line below a `quoteCell` the same commit
  added: a 77,564-byte upload returned a 65.6 MB message, persisted. The
  post-merge review measured a sixth, the RTU `protocol` cell, cast rather than
  validated, where Zod 3's `invalid_enum_value` embeds the whole received value:
  a 231,182-byte upload returned 65.8 MB of `validationErrors`, and a 2.27 MB
  one took the draft jsonb to ~658 MB and died at the write. **All of them
  passed every guard**, because a shared-string table lets many cells reference
  one 32,767-character value.
- **Twelve revert-and-measure-red results were all honest while the conclusion
  was wrong.** The hostile fixture pinned `topic: ""`, so no assertion ever
  reached that line. A revert-check proves an assertion depends on the code you
  reverted; it never proves the enumeration is complete. Count the sites from
  the source, and check each fixture reaches the site it claims to gate.
- **Two docblock figures were measured false before merge and rewritten.** The
  worst case is 20,101 × 64 = 1,286,464 cells, not 20,102 × 64, because the
  refusal is `>=` and runs before `sheet_to_json`; and `A1:I1048576` is refused
  by neither branch — `sheetRows` alone neutralises it, since SheetJS's row
  clamp rewrites `!ref` down to the real extent.
- **After:** the 3,038-byte killer refused in milliseconds; the `topic` vector
  refused; the `protocol` vector from 65.8 MB to a 167-character 400 in 204 ms.
  The API layer verified against a pinned image: 413 over the cap, 400 on each
  refusal, and — load-bearing — the API's own `template.xlsx` re-uploaded still
  returns 200.
- **Residual, stated rather than assumed:** 20,095 RTU rows with `topic` at its
  255 bound still yield a 1.75 MB upload and a **13.16 MB** message. Cells are
  bounded; per-row counts are not. Accepted knowingly and filed as `F4.105`,
  with `F4.103`, `F4.104`, `F4.106` and `F4.107` beside it.

### A read bound is not a limit, and the fourth producer was the default one (`F4.103`) — done

`F4.103` closed 2026-09-08 in one pull request
[#362](https://github.com/GhochangFu/EMS/pull/362) (`330d9a8c`), no ADR owed —
the owner ruled the whole `F4.103`–`F4.107` batch closes on rulings recorded in
each row, as `F4.100`–`F4.102` did. No dependency, no DDL, no §6 promotion.

- **What the gap was.** `SHEET_ROWS_BOUND` (20,102) bounds what `XLSX.read`
  *materialises*; it is not a limit on what the draft may hold. A sheet one row
  under it parsed to 20,090 assets, those reached
  `bms.onboarding_sessions.draft` as jsonb, and `OnboardingCommitService` then
  walked them one statement at a time inside a single `withTenant` transaction.
- **The caps, derived rather than invented:** 100 RTUs, 500 assets, 500 point
  keys, 5,000 asset points. The shipped template holds 2 RTU and 3 asset data
  rows and the seeded estate is **99** assets, so the ceilings sit ~5× and 166×
  above the lists this system itself produces — the `MAX_TABLE_COLUMNS` idiom of
  leaving headroom rather than tightening onto the current maximum. Worst case
  falls from ~40,000 sequential statements to **6,700**.
- **The row scoped three enforcement points and the source needed four.**
  `handleRuleBasedTurn` — the deterministic branch ADR 0011 ships when no
  OpenAI key is set, and therefore the **default** path — builds its patch in
  code, never calls `safeParse`, and appends to `rtus` and `pointKeys`. Two
  reviewers found it independently. A third argued `mergeDraft` replaces the
  arrays wholesale so patches cannot accumulate; that is true of a `PATCH
  /draft` body and false here, because the concatenation happens **upstream, in
  the patch builder**. Settled by measurement, not by argument: a spec drives
  the real chat service and watches 99 RTUs become 100 in the written payload.
- **The generalisable lesson: count the producers, not the routes.** `F4.102`
  learned to count interpolation sites from the source rather than from a green
  suite. This row is the same failure one level up — an enumeration of *writers*
  that stopped at three because the fourth reaches the same store through a
  different door, and the door it uses is the one that is open by default.
- **The row's own numbers were wrong in four ways**, each corrected by
  measurement: the 40,000 figure omits ~20,090 uncached per-asset domain selects
  *and* attributes the shape to a route that cannot produce it (`toDraftPatch`
  writes no point keys and no asset points); `SHEET_ROWS_BOUND` and
  `MAX_HEADER_COLUMNS` originate in `F2.7`/`F4.101`, not `F4.102`; the seeded
  estate is 99 assets across two seed files, not the 51 a `grep -c` suggests;
  and four docblock claims the reviews measured false were corrected rather than
  left standing — one of them asserting a test stayed green under a mutation
  that in fact reddens it.
- **Also here.** The per-asset plant-domain check is de-duplicated to one call
  per distinct domain (4 calls before, 2 after, on 6 assets across 2 domains),
  and a source-scanning drift gate holds both `onboardingDraftSchema` copies to
  the same constants — bounding one and not the other typechecks and passes both
  suites silently, which under ADR 0030 is a contract the client would reject.
- **Verification.** Full suite 430 files / 2,353 tests green; database measured
  `(0 rows)` before and after with no schema change; six API claims on a pinned
  image with zero screenshots, including the regression direction — the API's
  own `template.xlsx` re-uploaded still returns 200.
- **A deployment near-miss worth keeping.** The first API image silently
  contained `main` despite an absolute `-f` and an absolute worktree context;
  only a grep of the served artefact caught it, and `--no-cache` was required.
  Every API claim would otherwise have been verified against code that did not
  contain the feature, and reported as passing.

### The alarm philosophy reaches the operator (`E2.2`, ADR 0059) — done

- **Status:** merged 2026-09-08 — PR [#360](https://github.com/GhochangFu/EMS/pull/360)
  (`814f079b`), PR [#361](https://github.com/GhochangFu/EMS/pull/361)
  (`eed57e4d`), a `chore(agents):` correction PR
  [#359](https://github.com/GhochangFu/EMS/pull/359) (`4ff59897`) that landed
  *first*, and a post-merge fix PR
  [#363](https://github.com/GhochangFu/EMS/pull/363) (`1507baee`).
- **What shipped.** The four `content.alarms[].philosophy` fields three domain
  packs have been authoring since `E5.1` finally reach the people the alarms are
  for. A `classPhilosophy` block on the Alarm Details panel, resolved through the
  provenance `E2.4` added in migration `0067`; and a browsable knowledge base at
  `/alarm-kb`, one entry per published asset class, open to `viewer`. No table,
  no migration, no dependency.
- **The gate produced six rulings, asked one at a time, and two widened the
  row.** Q0 read "KB" as *both* surfaces rather than the panel alone — declining
  the recommendation — which moved the estimate from 3–4 to 6–8 and split the
  work into two pull requests on one ADR. Q0b opened template content to
  `viewer`, deliberately not `isMasterDataRole`.
- **The measurement is why Q0 was right.** Of 290 `automation_rules` rows on the
  dev database, **zero** carry provenance — every one predates migration `0067`
  — so the panel block renders nothing for all 118 rule-linked alarms. The KB
  reads published templates directly and shows **170 authored philosophy rows
  across 21 classes in five domains** immediately. The two surfaces fail in
  opposite conditions; the panel alone would have looked like a feature that
  renders nothing.
- **Notable:** the post-merge review found seven things, and two of them would
  have closed the row on a page nobody could open. The KB had **no navigation
  entry** — reachable only by typing its URL, which defeats Q0b end to end. And
  its viewer test **could not fail**: it rendered the component directly while
  the component carries no role branch, so wrapping the route in `AdminRoute`
  would have locked every viewer out with the whole suite green. Both are now
  held by invariants that read the construct rather than the component. A third
  finding was a `DISTINCT ON (code)` that collapsed one asset class across
  tenants — certain rather than hypothetical, because importing the same stock
  catalog entry into two organizations writes the identical code.
- **Unblocks:** nothing directly. `E2.3` (AI-assisted root-cause suggestions)
  still needs `E1.2`.

### The step the ceiling refused is retried (`F3.48`, ADR 0057 Amendment 2) — done

- **Status:** merged 2026-09-08 — PR
  [#366](https://github.com/GhochangFu/EMS/pull/366) (`a0ec8f42`), plus a
  post-merge fix PR [#367](https://github.com/GhochangFu/EMS/pull/367).
- **The row's own proposed fix was measured wrong, and that is the finding.**
  `docs/BACKLOG.md` offered "drop `skipped_rate_limited` from the blocking
  statuses" as the no-DDL option. `eventDeliveryBlocked` blocks on two arms —
  `rows.length >= MAX_EVENT_ATTEMPTS` and "any row that is not `failed`" — under
  a `LIMIT` of three. Dropping the status from the second arm leaves the first
  standing, and the lifecycle sweep ticks every 30 s, so three rate-limited rows
  land inside 90 seconds and block the key for ever, while the ceiling counts
  `sent` rows over a trailing **hour**. The option would have burned the three
  attempts without ever reaching a tick at which the ceiling had lifted.
- **What shipped.** Three owner rulings. **Q1**: the ceiling writes no row when
  it refuses an escalation step, so the key is never spent and the next tick
  retries — the treatment security review H1 had already given a failed
  rate-limit *read*, extended from the read to the ceiling. Nothing else was
  needed: the escalation phase already re-dispatches every due step every tick
  and ignores the results, so writing nothing **is** the retry. **Q2**: a
  `skipped_rate_limited` row no longer blocks an event key, which released the
  52 backlogged alarms ruling Q7 had measured and stranded. **Q-A**: the
  escalation kind only.
- **Q-A came out of planning, and it is why the row is not one condition.** The
  amendment first said "a dispatch carrying an event", which covers the cleared
  message too — and a clear is dispatched once, from the clear phase, after
  which the alarm leaves the sweep's selection entirely. Under the blanket form
  a ceiling-refused clear would have got no send, no row, no retry and no log
  line: worse than the defect the row set out to fix, where it was at least lost
  visibly. The clear keeps its refusal row.
- **The exclusion is in the SQL, not in the sampled rows,** because the read
  takes three rows with no `ORDER BY` and its own comment gives
  order-independence as the reason that is sound. A filter over an unordered
  sample could return three rate-limited rows and leave both arms false for a
  key the three-attempt bound blocks.
- **Verification.** Seven mutation checks, each reddening a named assertion at
  the unit layer, against Postgres, or both. The index claim — stated three
  times and gated nowhere — became a measured `EXPLAIN`. The browser layer is
  N/A and says why: the only user-visible effects are absences, and SQL proves
  an absence better than a screenshot.
- **And the post-merge review found the retry itself had no gate.** The row
  shipped claiming three tests held "the sweep retries a ceiling-refused step"
  in composition. The third held nothing: the only place in the repository that
  ran two ticks over one alarm asserted only *absences* — no second row, no
  second send — which pass whether the sweep re-offers a due step or never
  dispatches again. Ruling Q1's one distinguishing consequence, the second
  offer, was asserted nowhere. A second-tick unit case now holds it, and the
  measurement of how little the old claim covered is that the mutation killing
  it leaves all 40 other alarm tests green, the integration second-tick
  assertions included. Three pre-merge review gates had not caught it, because
  each read one axis; the whole-change look did.
- **What was deliberately not fixed.** `skipped_unconfigured` blocks an event
  key by the same mechanism. The retry competes with the raise path for one
  hourly budget, with no staleness bound on a long-deferred step. The ceiling
  read is an un-memoized aggregate now issued once per due step per tick. And a
  raise notification that did not send is never retried, **whatever the
  reason** — that one is older than this row, because the loss is caused by the
  dedupe key changing rather than by the status: the outcome is recorded against
  the alarm, and the next evaluation arrives with no alarm id and keys on
  `no-alarm`. Ruling Q-A's own principle is also applied to only one of three
  branches. Five rows carry them, and two were filed with the wrong scope until
  the post-merge review corrected them — one would have produced a fix covering
  one case in three, and the other proposed a memo that would have removed the
  hourly ceiling for the tick that used it.
- **Residual — discharged 2026-09-08 by `F3.50`.** The `skipped_unconfigured`
  holdout above is closed; see the next section. The other four remain open as
  `F3.51`–`F3.54`.

### An unconfigured refusal stops answering (`F3.50`, ADR 0057 Amendment 3) — done

- **Status:** merged 2026-09-08 — PR
  [#369](https://github.com/GhochangFu/EMS/pull/369) (`b96588dd`).
- **The defect.** Decision 10's once-per-key read treated any non-`failed`,
  non-`skipped_rate_limited` row as a final answer, so a step refused because
  its channel had no URL, no recipients, no readable secret or no transport at
  all was never sent again. Configuring SMTP or a webhook afterwards changed
  nothing.
- **The row is still written, and that is the whole difference from `F3.48`.**
  A ceiling refusal is a self-clearing postponement, so ruling Q1 there could
  simply stop writing it. An unconfigured channel is a configuration fault an
  operator must see and fix, so the row is the signal. What changed is the
  **read**: the row stops *answering* once it predates
  `max(channel.updatedAt, PROCESS_STARTED_AT)`.
- **Two owner rulings. Q1** — that watermark. Five sites produce the status and
  they do not split cleanly in two: three are cleared by a channel PATCH, one
  only by a process restart, and the `secretState: "unreadable"` case spans
  both. The process boundary is principled rather than convenient, because
  readiness cannot flip inside a process, so process start is the only boundary
  at which a change is observable. **Q2** — any PATCH releases that channel's
  stranded keys, a rename included, because without column-level change
  tracking `update()` cannot tell a configuration write from a rename and the
  error direction is toward delivery.
- **The exclusion is scoped to one status against a timestamp,** written
  `or(ne(status, 'skipped_unconfigured'), gt(attempted_at, watermark))` inside
  the existing `and`. Not the literal `NOT (… AND …)`, which renders
  `"status" = $n` and reddens `F3.48`'s own SQL-shape gate; and never hoisted
  into the top-level `and`, which would drop a `failed` row older than the
  watermark out of the sample and reset the three-attempt cap on every channel
  edit. `F3.48` had to concede its equivalent mixed state was unreachable; this
  one is reachable, so the argument for keeping the exclusion in SQL is
  stronger here than where it was first made.
- **Verification.** Mutation checks at every layer, each reddening a named
  assertion. The restart half — which no suite can hold, since
  `PROCESS_STARTED_AT` is one constant per run — was **measured** rather than
  composed from two gates, which is the mistake `F3.48` shipped: against live
  rows an earlier watermark returns the refusal and a later one returns
  nothing, while a `failed` row of the same age is not released, and two
  processes were shown to produce increasing watermarks. A forced `EXPLAIN`
  confirmed no DDL. The container swap and the end-to-end sweep drill are
  explicitly **owed**, not claimed: the shared stack was in use by another
  session's work.
- **A review caught a false green of ours, and the measurement settled it.** A
  comment claimed two mutations died in the integration suite. Only one does:
  that suite builds its channel once, before any fixture row is planted, so
  `updatedAt: new Date()` in `toChannelRow` only moves the watermark to an
  instant still earlier than every fresh row. The unit spec is the sole gate on
  it, and the comment now says so instead of inviting its deletion. Two
  reviewers independently found a second wrong claim: "blocked again
  immediately" fails where a released key meets a closed ceiling, because
  `F3.48` writes no row for that.
- **What was deliberately not fixed.** `F3.51`–`F3.54` are untouched, and the
  ledger still has no retention policy.

### A cleared message's refusal is recorded at every exit (`F3.54`, ADR 0057 Amendment 4) — done

- **Status:** merged 2026-09-08 — PR
  [#372](https://github.com/GhochangFu/EMS/pull/372) (`2284a30b`).
- **The defect.** Ruling Q-A said a cleared message must keep a visible refusal
  row: it is dispatched once from the clear phase, `loadActiveAlarms` filters
  `cleared_at IS NULL`, so there is no later tick and a missing row buys no
  retry while costing the only evidence. `F3.48` wrote that into the exit it
  was changing and left two adjacent exits — the failed ledger read and the
  failed rate-limit read — still discriminating on whether an event was present
  at all. Both predate `F3.48`, which only made the inconsistency visible.
- **Two ternaries, and then a third change the security review asked for.**
  Testing `kind === "escalation"` inline is right for the two kinds that exist
  and silently wrong for a third: a new *retried* kind would take the recording
  branch and poison its own key for every later tick, with the compiler silent.
  All three exits now call one exhaustive predicate named for the property they
  turn on — whether the sweep re-offers the dispatch on its own. Measured: a
  third kind on `DispatchEvent` produces `TS2366` at that function.
- **The row's count of two was checked, not trusted.** Every `return` in
  `dispatchToChannel` was enumerated. There is no third — and the one other
  rowless event exit is correct as it stands, because when the ledger says the
  key is already answered, the row that answered it *is* the evidence and a
  second would restate what `F3.46` closed.
- **Verification, and what it cost to make honest.** The unit cases assert a
  positive (`recorded.length === 1`), never an absence. The integration suite
  holds the stronger claim — the row lands in Postgres — with its read failure
  synthesised by blinding one `select` projection, since inducing a real one
  means revoking a grant on a shared database. That helper's soundness rests on
  the service's four projections being disjoint, which was prose until the
  compliance review said so; it now counts what it blinded and each block
  asserts the count.
- **Three sentences in this change were false, and review caught all three.**
  The service header claimed the raise path keeps its row "throughout" when its
  own `F3.46` dedupe writes nothing; the amendment claimed two lines were
  "textually identical" when only the predicate was; and the amendment's growth
  bound named the already-answered exit for both branches, which needs the
  ledger read to succeed — true at H1, but at D3 that read *is* the failing one.
- **And CI caught a fourth.** The extracted spec was argued to be covered
  because another spec called it. `tests/repo-invariants.test.ts` disagreed:
  Vitest discovers only `.test` files and excludes `.spec` files from coverage,
  so a spec nothing discovers is invisible to the runner and the coverage gate
  alike. The suite now owns its own wrapper, channel, alarm and cleanup — which
  is the better shape anyway, since it no longer reserves severities around
  another suite's fixture.
- **Unblocks:** nothing directly.

### A bound on a schema binds only the producers that parse it (`F4.104`) — done
- **Status:** done 2026-09-08. No ADR — the owner ruled the whole
  `F4.103`–`F4.107` batch needs none: no dependency, no DDL, no §6 promotion.
- **The row as filed was inverted.** It blamed `onboardingDraftSchema` for
  bounding no string field and named `PATCH :id/draft` as the reachable route.
  Measured: the API copy bounds **23 of its 24** string fields, and the
  controller parses every `PATCH` body through it — so `PATCH` is the *bounded*
  producer. The unbounded one is the **upload**, which runs `parseUpload` →
  `toDraftPatch` → `mergeDraft` → the tenant-scoped update with nothing parsing
  in between, which is why every `.max()` was inert there and why `F4.102`'s
  `topic` and `protocol` bounds hold only because they sit **at the parse
  site**. Only the shared *response* copy bounded nothing at all.
- **What it cost.** Eleven workbook cells reached
  `bms.onboarding_sessions.draft` at 32,767 characters each, from a ~50 KB
  upload. A workbook built *exactly at* `F4.103`'s caps — 100 RTUs, 500 assets,
  and so refused by nothing that shipped before it — was 166,490 bytes and
  produced a **72.04 MB** draft in 201 ms. It does not crash; it stores, and
  re-serves on every later read. `F4.103` bounded how many items a draft holds;
  this bounds how large each one is, and neither implies the other. Separately,
  a 32,767-character `password` cell reached the credential store at **8×** the
  bound that path bypasses.
- **The shape, and why it is not a schema parse.** Per-cell length bounds where
  each cell is read, the shape `MAX_RTU_TOPIC_CHARS` already used three lines
  away. A blanket parse of the upload's patch would have imported `.min(2)` and
  two regexes and refused a workbook with one blank `code` cell wholesale —
  where today the validator reports it as a fixable per-field error. Length is
  the denial-of-service axis; completeness is not, and ADR 0011's partial-draft
  shape depends on keeping them apart. The rule-based chat branch **slices**
  instead of refusing, because a truncated name is visible in the wizard preview
  and editable while a truncated MQTT topic silently subscribes elsewhere.
- **Twenty-two of the twenty-four numbers are column widths.** Two are not:
  `pointKeys.description` is 2000, taken from the sibling route for the same
  `text` column whose other four fields already matched, so the onboarding copy
  was the drifted one; and `rtus.config.host` is 255, from RFC 1035's
  253-octet limit and the repository's own `varchar(255)` idiom, declared at the
  parse site because no schema field can consume a value inside a `z.record`.
- **What review changed.** Three gates returned no Critical, High or Medium
  finding, and six fixes followed anyway. Two were regressions this work had
  introduced: a slice that split a surrogate pair, turning a 200-emoji chat turn
  into a 500 that Postgres refused at the `jsonb` write; and a truncation that
  could collide on a globally unique column, now carrying a hash suffix. One was
  a false green in this row's own drift gate.
- **Three corrections, two of them the author's.** The plan claimed the commit
  path reached the vocabulary check unparsed — it does not, because `commit`
  validates thirty-one statements earlier, so that cut is defence in depth. The
  surrogate fix was first specified as code-point slicing, which keeps 255 code
  *points* — 400 code units for emoji — while the schema counts units, so it
  would have made the draft fail its own contract on every read. And
  `bms.onboarding_sessions` was reported as `(0 rows)` from an owner read, which
  `FORCE ROW LEVEL SECURITY` makes return 0 whether or not rows exist; it
  reported 0 with fourteen present.
- **What was deliberately not fixed.** The `z.record(z.unknown())` value space
  stays with `E8.5`; a blank `domain` cell still yields `""` and fails the
  response contract's `.min(1)`, which is the completeness axis this row does
  not own; and `location.code` keeps the plain cut because its uniqueness is
  org-scoped. `F4.108` and `F4.109` carry what was found in passing.
- **Unblocks:** `F4.107`, whose stated dependency assumption this row's shape
  invalidates and which now says so.

### A mutation proves an assertion only if it reddens that assertion (`F4.105`) — done
- **Status:** done 2026-09-09.
- **What shipped:** `MAX_ECHOED_ITEMS = 25` with `echoedItems()` and `moreTail()`
  beside `quoteCell` in `apps/api/src/admin/spreadsheet-guard.ts`, applied at the
  **six** list-rendering sites of the onboarding assistant message. `quoteCell`
  had bounded how *long* each echoed cell may be since `F4.102`; nothing bounded
  how *many*. The asset names take one budget of 25 across the whole summary
  rather than 25 per RTU line, with a reserve so every rendered line that has
  assets still names one — per-section on both axes was computed to leave ~51 KB
  where the shared budget gives ~12.7 KB.
- **Re-measured before it was planned, and the filed row did not survive it.**
  The row's own fixture, 20,095 RTU rows in a 2.4 MB upload, is now **refused in
  1,634 ms** by `F4.103`'s section caps, so its 13.16 MB message, 4,084 ms and
  658 MB RSS are all unreachable. The worst an upload can still produce measured
  **77,817 characters from a 62,640-byte upload** — 1.24× amplification, not the
  ~7.5× implied. It stopped being an availability row and became a
  message-quality one. Assets branch **84,945 → 12,718**; MQTT branch
  **65,757 → 16,950**.
- **The row named one site and the source had six.** The sixth,
  `formatPointKeysForChat`, measured **613 keys / 18,006 characters** on a clean
  seed with no attacker — about twice what the other five caps achieve — and the
  rationale written to justify leaving it open was false on both clauses:
  `listPointKeys` ignores its organization parameter because the catalog went
  fleet-wide at `0057`, and the commit path does influence its length.
- **The lesson, and why it is in §4.6.** Three separate tests here could not have
  caught their own failure: two of eight planned mutations reddened an *earlier*
  assertion and never reached their target; one exported assertion was a single
  `it()` with six sections, so a purity check and a size ceiling were unreachable
  by any mutation; and a comment named the wrong assertion as the guard, which
  reversing the input proved by leaving the whole function green. **Run the
  mutation and read which assertion failed — never that one did.** Third instance
  in a fortnight, after `F3.48` and `F3.50`.
- **The review found a defect this row created**, and the API layer found one the
  suite could not. The capped MQTT template omitted exactly the RTU its own prose
  said needed setup; and the "and N more" tail carried its unit at one of the two
  sites that collide in a single reply.
- **Not here:** the transcript cap on `onboarding_sessions.messages` stays
  `E8.3`'s residual; the fleet-wide point-key catalog still grows without a
  quota. `F4.110`, `F4.111` and `F4.112` carry what was found in passing.
- **Unblocks:** nothing. No row lists `F4.105` in `Depends`.

### A correction is a claim too (`F4.106`) — done
- **Status:** done 2026-09-09 — PR
  [#381](https://github.com/GhochangFu/EMS/pull/381) (`cd437299`).
- **What shipped:** the onboarding wizard presents every server refusal as a
  sentence. Five `err.message` reads move to `apiErrorMessage`; that shared
  unwrapper learns the one body shape it did not handle; the 413 "file is too
  large" sentence is extracted to `oversize-upload.ts` instead of copied a third
  time; `validateMutation` gains the `onError` it never had; the template
  download gains the `.catch` it never had; and both `uploadOnboardingExcel` and
  `downloadOnboardingTemplate` gain the `clearSessionOnAuthFailure` call their
  telemetry siblings have had since `F1.9`.
- **The row named one defect and the source had seven surfaces**, two of which
  rendered nothing at all rather than rendering badly. Silence is a different
  defect from ugliness and needed its own assertion.
- **The row's description is wrong for four of the seven, and that decided the
  shape of the fix.** Those routes throw `err.flatten()`;
  `HttpException.createBody` returns an object argument verbatim and this API
  registers no global filter, so the body carries no `message`, no `error` and
  no `statusCode`. There was no envelope to unwrap, so the obvious fix would
  have changed nothing for them — which is why the shared helper had to learn
  the shape rather than the page merely calling it.
- **The precedent the row named was documented on a false premise.** Nest maps
  multer's `LIMIT_FILE_SIZE` to `PayloadTooLargeException`, so the 413 body is
  the ordinary envelope, not "a framework error page" as four docblocks said.
  The special case survives for a different reason: multer's message carries no
  size figure.
- **The lesson, now in AGENTS.md §4.6.** One of those four corrections was
  itself false in the same class. The measurement that exposes a wrong sentence
  does not transfer to the sentence written in its place, though it feels as
  though it does. Four rows running — `F4.103` to `F4.106` — every false
  statement a review caught was in prose, not in code.
- **Three reviewers independently found the same overclaim**: the new clause's
  comment said "a change for none", when `err.flatten()` is thrown at ~70 sites
  across 25 controllers and 24 modules read the helper. This onboarding-scoped
  row therefore improves rendered refusals repo-wide while editing none of those
  files — measured non-increasing, never longer than the raw body it replaces.
- **One thing is open and is recorded as open.** The page suite failed once in
  five full `apps/web` runs. A real structural weakness was found and fixed, and
  it is provably *not* the cause — a delayed session yields a missing banner,
  not the observed string. Not reproduced in 50+ executions; ten consecutive
  green runs is the stability evidence, not a claim it is solved.
- **Verified:** five browser and wire claims, all passing, zero screenshots,
  against a dev server proven to be serving this work. The three wire bodies
  match the page-spec fixtures byte for byte, which is what stops five of those
  fixtures being vacuous. Database, cold start and API code are N/A and named.
- **Not here:** the ~30 identical sites on twelve other admin pages (`F4.113`,
  which must first decide whether the fix belongs at the `adminFetch`
  chokepoint), and the unbounded rendered refusal length (`F4.114`).
- **Unblocks:** nothing. No row lists `F4.106` in `Depends`.

### A raise notification that did not send is retried (`F3.51`, ADR 0041 Amendment 5, ADR 0057 Amendment 5) — done
- **Status:** merged 2026-09-09 — PR
  [#377](https://github.com/GhochangFu/EMS/pull/377) (`16dc9e89`).
- **The defect.** A raise records its outcome under `rule:alarm:severity`; the
  next evaluation arrives with `raised: false` and `alarmId: null`, so
  `buildDedupeKey` gives it the different key `rule:no-alarm:severity`, the
  dispatch lands in `F3.46`'s transition-dedupe branch, writes
  `skipped_deduped`, and sends nothing — whatever the original outcome had
  been (`failed`, `skipped_unconfigured`, `skipped_rate_limited`). The alarm
  stays open and the ledger row reads as a throttle rather than as a loss.
- **What shipped.** `runLifecycleSweep` gains a third phase,
  `runRaiseRetryPhase`, between the clear and escalation phases, re-offering a
  still-active unacknowledged alarm's original raise — same message, same
  dedupe key — to the channels `channelsOwedTheRaise` shows are still owed it.
- **Six owner rulings.** A retry path, not a sixth terminal status. The stop
  condition reuses `MAX_EVENT_ATTEMPTS` **and `eventDeliveryBlocked`'s whole
  predicate**, not a hand-rolled count — a hand-rolled one would spend the cap
  in 90 seconds on the unconfigured case, `F3.48`'s falsified premise
  reproduced on the raise path. A channel with **zero** rows under the raise
  key is not owed — the same-tick double-send guard, replacing any clock or
  grace constant. An acknowledged alarm is skipped, because the retry is the
  raise text verbatim. All three security findings were fixed on the branch
  rather than filed. `record()` now reports whether its row landed, and the
  phases keep a bounded in-process spent-set of the triples an insert failure
  hid from the ledger.
- **Three review passes before those fixes, three on the delta.** The first
  found a failed ledger insert made the retry unbounded and un-ceilinged,
  because neither bound above counts a row that was never written. The second
  found the fix incomplete — `runEscalationPhase` discarded the same signal,
  leaving the identical loop open on its sibling caller.
- **CI was red while three local gates said green, and that is the lesson to
  keep.** `dispatch()`'s return widened to `DispatchOutcome[]` and
  `rules/rule-actions.spec.ts` still declared `DeliveryResult[]`. `pnpm build`
  excludes `*.spec.ts` via `tsconfig.build.json`, `pnpm test` strips types
  with esbuild, and `pnpm typecheck` never looks at a spec file. Only `pnpm
  typecheck:tests`'s `apps/api` `tsc` leg caught it — and running that leg
  alone is the complete enumeration of what was missed.
- **Eleven false documentation claims** were corrected across both amendments
  and five source files, including an amendment that justified a ruling
  against a behaviour the code does not have.
- **What was deliberately not fixed.** `F3.52` and `F3.53` are untouched.
- **Unblocks:** nothing directly.

### A press of *Evaluate now* is bounded to a per-organization interval (`F3.47`) — done
- **Status:** merged 2026-09-09 — PR
  [#379](https://github.com/GhochangFu/EMS/pull/379) (`7017b12a`).
- **The defect.** `POST /rules/evaluate` runs the deliberately cross-organization
  fleet-wide sweep ADR 0033 decision 2 chose, writing one `bms.rule_executions`
  row and one `automation_rules.last_evaluated_at` update per enabled rule —
  289 of each on the seeded database — with nothing bounding how often a press
  could arrive. ADR 0033's own Consequences named the endpoint and deferred it
  to `F4.17` or a follow-up specifically on it; this is that follow-up, so no
  new ADR was owed.
- **What shipped.** `EvaluateThrottle` holds one `Map` in process memory and
  refuses a press with 429 and `Retry-After` when the caller's bucket swept
  less than `LIFECYCLE_TICK_MS` (30 s) ago — before the sweep runs and before
  the caller's own asset-scope resolution. `apps/web` gained a refusal notice,
  since the panel previously had no `onError` and would have gone silently
  inert under the 429.
- **Five owner rulings.** A route throttle, not retention — `bms.rule_executions`
  is a plain table, not a hypertable. Thirty seconds, per organization, in
  process memory — per user would let two admins double the rate. The refusal
  notice ships with the bound. `Retry-After` is set but not exposed across CORS,
  so the SPA reads the wait from the message body. And the sentinel splits: an
  unrestricted global admin and a grantless `configuration`-role caller each get
  their own bucket rather than sharing one.
- **The table stays unbounded; only the sweep is.** `AlarmRaiseService`'s
  streaming-path writes and `POST /rules/preview`'s per-call audit row are
  untouched, and the real ceiling is **K + 1 + G full cross-organization sweeps
  per 30 s per API process** — both reviewers found the discharge paragraph's
  first draft understated it as "K". `F4.17` stays open.
- **Five review passes found four tests that did not gate, and no correctness
  defect.** The sharpest: the controller's one call to `throttleKeysFor` passed
  the caller's identity, but no route test exercised the branch that reads it —
  a literal string typechecked and left the suite green, and a later change to
  `user.name`, which `bms.users` does not make unique, would have folded every
  grantless caller into one bucket the same way.
- **An unrelated finding, surfaced while checking one of the branch's own
  sentences.** `api-replica`, added on this branch so the per-process bound
  could be stated honestly, set neither `AUTH_MODE` nor `OIDC_ISSUER` — local
  login answered on its published port, gated only by the committed
  `change-me-in-compose` secret, for the whole authenticated route inventory.
  Fixed on the branch; `keycloak` joined the `realtime-smoke` profile with it.
- **Unblocks:** nothing directly.

### A cleared message that reaches nobody says so (`F3.55`, ADR 0057 Amendment 6) — done
- **Status:** merged 2026-09-09 — PR
  [#383](https://github.com/GhochangFu/EMS/pull/383) (`973e9e09`).
- **The defect.** `notifyCleared` read twice and returned early after each,
  neither sending, recording nor logging anything — the fully silent shape
  ruling Q-A calls worse than the defect `F3.48` set out to fix. Both returns
  sit one layer above `dispatchToChannel`, so `F3.54`'s two ternaries never
  reached them.
- **The owner ruling: a `warn` at both returns, no delivery row at either.**
  The reason differs at each. At the first, `sentChannelIdsForAlarm` answers
  empty — no channel holds a `sent` row for the alarm — so there is no channel
  a row could be attributed to. At the second, `loadEnabledChannelsByIds`
  answers empty over a non-empty set of ids — every channel is disabled now —
  so a row would record an attempt never made, and the ledger's whole value is
  that "no notification arrived" and "no notification was attempted" stay
  different answers. Neither is a refusal, the same distinction `F3.54`
  ruling 2 drew for `dispatchToChannels`'s two pre-check exits, which stay out
  of scope. The two warns are distinguishable and carry only the alarm id and
  the rule code (§9.6).
- **Review found no correctness defect — a comment and an assertion, both
  measured wrong.** The first warn's comment read the empty answer as only
  "the raise was offered and left no `sent` row". A rule with no
  `rule_notifications` join has no channels at all, so its raise is offered to
  nobody and writes no delivery row, and every clear of it reaches this
  return — not the rare case: no seed writes `rule_notifications`, and
  `asset-templates-instantiate.service.ts` deliberately does not write one at
  instantiation either, so on a seeded or template-built database this is the
  usual line. The comment and the amendment now give both readings. Separately,
  the §9.6 recipient-code guard, `!includes(`${code} `) && !endsWith(code)`,
  answered "no leak" against a line ending `is disabled c1,c2` — the
  comma-joined shape a future author would write — where the plain
  `!includes(code)` catches it; the guard is the plain form now. Neither
  finding changed a warn string or a delivery outcome.
- **Not fixed, named so it is not re-filed.** A *partially* disabled recipient
  set still dispatches to the enabled channels and warns nothing — only the
  wholly-empty case speaks. The escalation phase has an analogous silent
  `continue` over an empty channel list (`alarm-lifecycle-phases.ts:606`
  since `4a2d00ec` moved the phases out of `alarm-lifecycle.service.ts`)
  that Amendment 6 leaves untouched.
- **Unblocks:** nothing directly.

### The escalation retry gets its own budget, and a step too late to send is abandoned (`F3.52`, ADR 0041 Amendment 6, ADR 0057 Amendment 7) — done
- **Status:** merged 2026-09-09 — PR
  [#390](https://github.com/GhochangFu/EMS/pull/390) (`492afa04`). Nine owner
  rulings, twelve commits, four review passes.
- **Two changes.** The per-channel hourly ceiling became one query returning two
  counts: a raise is refused at `allSent >= ratePerHour`, while an escalation
  step, a cleared message or a *Send test* is refused at that **or** at
  `reservedSent >= floor(ratePerHour * 0.8)` — so events can never occupy more
  than 48 of the default 60 and twelve slots stay reachable by a raise alone.
  And a due escalation step more than `NOTIFY_STEP_MAX_LATENESS_MINUTES` (60)
  past `raised_at + after_minutes` is abandoned rather than sent late, recorded
  as the new sixth delivery status `skipped_stale` (migration `0068`), which
  blocks that step's key through `eventDeliveryBlocked`'s existing not-`failed`
  arm with no new retry logic.
- **The row was filed on a premise that had already expired.** It said a
  ceiling-refused raise is "then lost outright". `F3.51` merged the day after it
  was written, and a `skipped_rate_limited` row counts as *evidence* in
  `channelsOwedTheRaise` while being *excluded* from the eligible set — so the
  channel comes back owed and the sweep re-offers every 30 s. The harm is a
  delay. The owner kept the fix in scope knowing that.
- **The security review found the reserve doing the opposite of its purpose.**
  The count was unfiltered, so raises were charged against the reduced limit
  too: forty-eight sent *raises* an hour refused every step, every cleared
  message and every test send on that channel while raises went on to 60. The
  reserve was taking from the path it exists to protect — and a step held that
  long is exactly the step this row's own age cut-off then abandons, so the two
  halves compounded a late delivery into no delivery. The filter that fixes it
  is **structural**, `%:%:%:%`: a raise key has three segments and every event
  key appends one, so a future `DispatchEvent` kind is covered by construction,
  where a list of `:escalation:`/`:cleared` suffixes would fail **open**.
- **A ruling was taken on a false premise, and the record says so.** Moving the
  `skipped_stale` exit below the ceiling was proposed on the grounds that a
  budget-starved step could then never be abandoned for age it spent waiting.
  A correctness pass traced otherwise: `stepIsTooLate` recomputes each tick from
  a fixed `raised_at` against an increasing `now`, so once stale a step stays
  stale and is abandoned the moment the ceiling frees. **The end state is
  identical in both orders**; the position buys only the reason an operator
  reads meanwhile. Both amendments record it as believed-and-acted-on rather
  than quietly reworded.
- **The migration had been verified against bytes nobody ran.** The applied row
  hashed `d452088a…` while the committed file hashes `b257bb67…` — a draft of
  `0068` had taken the journal stamp, and drizzle applies a file only on a
  strictly-lower stamp, so the real bytes would never have executed there. A
  green readback proved a file nobody had run. Repaired by re-stamping the stray
  row one millisecond earlier, never deleting it.
- **The vocabulary is restated in fifteen places across eight files**, and the
  census was wrong three times running — one, then three, then thirteen. The
  last miss has a cause worth keeping: the `git grep` used `apps/**/*.ts`, which
  does not match `.tsx`, and hid the deliveries page's only "every status
  renders" fixture. **The glob is as much a claim as the count.**
- **Verified to the browser layer** on `api` and `web` rebuilt `--no-cache` from
  the branch: the pill renders `border-amber-200 bg-amber-100 text-amber-900`,
  not the grey `default:` fallback — the one claim no test could hold, because
  all three status switches carry a `default:` and a missing case compiles
  clean. Full suite 456 files / 2497 tests.
- **Unblocks:** `F3.53` (the same ceiling read's per-tick cost, now a two-count
  aggregate). Filed `F3.57` for the retried-raise staleness marker that ruling 1
  deferred to protect Amendment 5's byte-identity.


### A draft nested past ten levels is refused, and one already stored is repairable (`F4.115`) — done
- **Status:** merged 2026-09-09 — PR
  [#388](https://github.com/GhochangFu/EMS/pull/388) (`5770de96`), filed in
  [#385](https://github.com/GhochangFu/EMS/pull/385) (`edd2808c`).
- **The defect.** `redactDraftForClient` is on the path of every
  `GET /sessions/:id`, `validate`, `chat` and `mapSession`. It began with
  `structuredClone` and then walked the draft with a recursive `scrubSecrets`.
  `JSON.parse` is iterative in V8 and neither of those is, while
  `z.record(z.unknown())` inspects keys at depth 1 and never descends — so the
  draft's four free-form fields accepted any nesting depth. Measured inside
  `bms-api-1` on node v20.20.2: a **12,082-byte** body nesting `rtus[0].config`
  2,000 deep passed zod, passed `mergeDraft`, **stored**, and then made every
  later read throw. The repair `PATCH` threw too, because `mergeDraft` clones
  the *stored* draft before it replaces anything. There was no route back
  through the API.
- **The fix.** `MAX_ONBOARDING_DRAFT_DEPTH = 10`, derived from a measured floor
  of 5 — the deepest shape any shipped producer writes, `draft → rtus →
  rtus[i] → config → config.host` — with the ~2,000 clone failure, the 4,173
  response-serialiser failure and the ~6,000 jsonb-write failure recorded
  beside it for contrast. The refusal sits on `onboardingDraftSchema` rather
  than the `patchDraftBodySchema` wrapper, which is what covers the model's
  `draftPatch`; a stored deep draft stays readable because
  `OnboardingValidateService.validate` is a non-throwing `safeParse`. One
  `rebuildDeep` traversal now serves both `cloneJson` and `scrubSecrets`, with
  two deliberately different container predicates.
- **Three `structuredClone` sites, not two.** The third,
  `attachEncryptedCredentials`, was masked by `mergeDraft` cloning first — so a
  two-site fix would have left `POST :id/credentials` answering 500 while every
  route the ruling named answered 200. It has its own assertion, and the repo
  invariant enumerates the directory rather than listing three paths.
- **What the row taught.** `F4.107` classified itself as "a cost and disclosure
  question rather than an availability one", and that sentence was the false
  one. AGENTS.md §4.6 now records that a row's statement of what it is *not* is
  a claim like any other. The build also measured that a 5,000-deep fixture does
  **not** overflow a recursive `scrubSecrets` under vitest's worker stack, so
  the mutation the plan specified would have left the suite green with the
  defect fully present; every fixture is 20,000.
- **Unblocks:** nothing directly. Leaves `F4.116` — key count is bounded by
  nothing on the four `z.record(z.unknown())` fields. **The second half of this
  sentence used to say `location.meta` accumulates because `mergeDraft` merges
  `location` field-wise, and that was corrected on 2026-09-09 during `F4.107`.**
  The merge is one level deep, so a patch carrying `meta` replaces the whole
  object: ten patches of 100,000 B under distinct keys leave 100,033 B, and a
  patch sending `meta: {}` leaves 38. The value persists across patches that
  ignore it; it does not grow. `F4.107`'s plan §0 holds the measurement.

### The draft the model is shown is bounded, and the marker it may echo back is refused (`F4.107`) — done
- **Status:** merged 2026-09-09 — PR
  [#392](https://github.com/GhochangFu/EMS/pull/392) (`ccc58470`), plan in the
  same PR.
- **The defect.** `handleOpenAiTurn` embedded
  `JSON.stringify(redactDraftForLlm(draft))` in its system prompt on every
  turn, with nothing measuring the size. `F4.103` bounds item count, `F4.104`
  string length and `F4.115` depth — the ~0.68 MB a turn can forward is a
  *consequence* of those three limits meeting a 102,400-byte body limit, not a
  check anything performs.
- **The row was wrong on both of its own terms, and this was the second time in
  the batch.** It put the figure at ~4.7 MB "dominated by `_secrets`".
  `redactDraftForLlm` composes `redactDraftForClient`, which **deletes**
  `_secrets` — the term the row calls dominant never reaches the prompt, and is
  0.07 MB anyway. The 4.7 MB is schema-maximal; no producer can reach it,
  because `parseUpload` refuses an over-cap RTUS section and the body limit is
  exactly 102,400 bytes. The availability half was false in the other direction
  and shipped first as `F4.115`.
- **The fix.** `PROMPT_DRAFT_BUDGET_BYTES = 262_144`, derived from a **measured**
  floor of 82,280 B — the demo estate through the shipped producers, where the
  plan had estimated 71,035 — at 3.19× that floor and 2.56× one request body,
  with two per-turn ceilings recorded beside it: 651,960 B producer-reachable,
  and the model's context window at roughly 350–450 KB. Over budget, stage 1
  sheds the four free-form records and stage 2 sheds strings wider than any
  code/name column, so every code, name and protocol survives. 128 KiB sits in
  the docblock as considered and declined: it would shed `config` from a
  legitimate ~180 KB estate for no security gain, `config` being already
  secret-scrubbed.
- **Depth is checked before the first `JSON.stringify`, and that ordering is the
  point.** The serialiser is itself recursive and dies at 4,183 levels on the
  serving runtime, inside the bare `catch {}` that swallows it — so on the draft
  that most needs measuring, the measurement is what fails. A budget you cannot
  measure on the input is not a budget.
- **An instruction is not a control.** Stage 1 puts a *string* where `config` is
  `z.record(z.unknown())`, so the model is shown a shape the draft schema
  refuses, and only a sentence in the prompt stopped it echoing that back. The
  security review traced the consequence: the same marker on
  `pointKeys[].description` **passes** `safeParse`, and `mergeDraft` replaces
  that array wholesale, so a system literal would have been stored over the
  operator's prose and committed. `carriesPromptMarker` refuses such a patch in
  code — the whole patch, not the offending leaf, because dropping a `config`
  key lets `.default({})` blank a real connection config.
- **No fourth traversal.** `rebuildDeep` gained an optional `visitLeaf`, so both
  shed passes and the marker guard share the one iterative rebuild — §4.8, and
  the rule `F4.115`'s review caught this diff's predecessor breaking.
- **What review found.** Four reviews, three before the merge and one after on
  the fix commits the first three never saw: no Critical, no High, no
  correctness defect, no false green. Two findings were about tests and both are
  the class this batch keeps hitting — one exported assertion carried five
  claims in a single `it()` and `assert` throws, so blocks three to five could
  not run; and four mutation sentences claimed several assertions redden
  together when only the first ever does. The build had already found that the
  plan's own mutation for stage 1 **reddened nothing**, because that fixture
  nests its depth under a `config` key the pass replaces without descending.
- **Residuals, none blocking.** The depth pre-check is key-name-based, so a
  deep chain under any key other than `config`/`meta` would still reach
  `JSON.stringify` — latent, because all four producers were enumerated and only
  the four `z.record` fields can nest, but the function reads a jsonb column and
  does not name that invariant as a dependency. `carriesPromptMarker`'s first
  docblock line is false for a scalar root. The marker refusal is silent, and
  needs a `Logger` in `OnboardingChatService` before it can be anything else.
- **Unblocks:** nothing. No row lists `F4.107` in `Depends`.

### One ZodErrorFilter for a malformed parameter, and the stored-data parses that had to move first (`F4.108`) — done
- **Status:** merged 2026-09-09 — PR
  [#395](https://github.com/GhochangFu/EMS/pull/395) (`e5ae0c17`), gated by
  **ADR 0060** [#394](https://github.com/GhochangFu/EMS/pull/394) (`98308042`)
  with its Amendment 1.
- **The defect.** `POST /admin/onboarding/sessions/<not-a-uuid>/validate`
  answered `500 Internal server error`. `apps/api/src` registered **no exception
  filter at all** — `main.ts` had neither `useGlobalFilters` nor
  `useGlobalPipes` — so an escaping `ZodError` reached Nest's default handler.
  A 500 is recorded as a server fault, and the operator who pasted a bad link
  could not tell they had mistyped.
- **The row said two routes; it was 44.** Measured by brace-tracking each `try`
  rather than by proximity: 73 `idParamSchema.parse(` sites in 14 files, 29
  inside a `try`, 44 outside one across 12 controllers.
- **Why an ADR, when `F4.103` ruling 1 exempts this batch.** A global filter
  changes what every controller returns on a Zod failure, including routes
  nobody in the batch has read. That is a promotion §10 wants recorded.
- **Ruling 2 ordered the work rather than choosing between two options.** A
  global `@Catch(ZodError)` cannot tell client input from stored data —
  `ZodError` carries a path inside the parsed value and nothing about who
  supplied it. So the eight service parses of `*DtoSchema` and
  `sectionTemplateContentSchema` raise an explicit server fault through one
  shared `parseStoredContract(schema, value, context)` **first**, and only then
  is the filter registered. By that point every `ZodError` reaching it came from
  client input, and 400 is always the honest answer.
- **The ordering closed a disclosure nobody had filed.** Five of the eight are
  reached from inside a controller `try` that maps any escaping `ZodError` to
  `BadRequestException(err.flatten())`. `unrecognized_keys` names a row's keys
  and `invalid_enum_value` echoes its value, so a corrupt `content` on
  `GET /admin/dashboard-templates` answered **400 carrying `flatten()` of stored
  data**. The security review found it; Amendment 1 records it; and it runs
  opposite to the ADR's own framing that the eight were "500 before and after".
- **Verified live, which ADR 0060 calls non-substitutable** because no suite here
  boots the Nest application. Against a container rebuilt from the branch on node
  v20.20.2, 7 of 7 with zero screenshots: a malformed id answers `400` with the
  body exactly `{"formErrors":["Invalid uuid"],"fieldErrors":{}}` and no
  `statusCode`/`message`/`error`; `/admin/rtus/…` and `/admin/locations/…` carry
  the **identical etag**, so three controllers emit byte-identical bodies; a
  deliberately corrupted `dashboard_templates.content` still answers **500**
  naming `dashboard_templates.map.content`, with twelve searched terms all
  absent; an uncorrupted row answers 200; and the log carries the context literal
  plus `(1 issue(s): invalid_type)`, codes only. The row was restored
  byte-identical afterwards.
- **What review found, and the distinction worth keeping.** Four reviews, three
  before the merge and one after on the fix commits the first three never saw:
  no Critical, no correctness defect, nothing blocking. **Both Highs were gates
  that could not fail** — every reviewer traced the runtime and found it right.
  The `@Catch(ZodError)` check in `tests/f4.52-auth-failure-status.test.ts` was
  satisfied by the filter's own docblock text, so `@Catch()` left it green. And
  `zod` is two module instances under Vitest and one under the CommonJS
  resolution the API runs, so a future spec would observe a bare `ZodError`
  rather than the 500 — which also means none of the 71 `instanceof ZodError`
  catches in `apps/api/src` is observed under its real resolution by any unit
  test. Both are now AGENTS.md §4.6.
- **Four corrections to ADR 0060, all to counts written into it**, carried by
  Amendment 1: the service set is eight not ten; a bare `ZodError`'s 500 body is
  Nest's generic envelope, not its `issues`; `idParamSchema` is declared seven
  times, not three; and the "500 before and after" sentence. Three of the four
  were counts, which is the part worth remembering — a count written into a
  document stops reading as a claim.
- **Unblocks:** nothing. No row lists `F4.108` in `Depends`.

### A duplicate value an operator typed is a 400 naming the field, not a 500 (`F4.109`) — done
- **Status:** merged 2026-09-10 — PR
  [#400](https://github.com/GhochangFu/EMS/pull/400) (`e8e27bcd`). No ADR owed:
  `F4.103` ruling 1 exempts a refusal inside an existing route, and nothing here
  is a new surface, a new dependency or a schema change.
- **The defect.** `onboarding-commit.service.ts` contains **no** `onConflict`
  anywhere, so every one of its six draft-derived inserts wrote the draft's value
  verbatim and let `23505` reach Nest's default handler. An operator's typo was
  recorded as a server fault and named nothing.
- **The row was filed backwards and the owner superseded it.** It asked for a
  hash suffix on a truncated `location.code`. But `draftLocationSchema`
  *requires* `code`, so an operator — or the model — can simply supply one that
  already exists; truncation is one narrow way into a hole that is open by
  typing. The three derivation sites are unchanged and the conflict is answered
  where every constraint reaches, not only the one.
- **Nine mapped, not ten, and the tenth is argued rather than omitted.**
  `rtu_connection_configs_rtu_id_key` is unreachable — `rtuId` is the `id` a
  fresh `rtus` insert just returned from `defaultRandom()`, one config row per
  iteration. It was probed live to confirm the constraint exists and fires, then
  deliberately left unmapped: an entry for it would be a mapping no mutation
  could redden. **Five of the nine are cross-tenant, not the four the brief
  stated** — `rtus_external_rtu_idx` and `rtus_mqtt_topic_idx` are unique on one
  bare column.
- **A repair that did not work, and the measurement behind it.** Review found
  three of the integration case's four `expect`s unreachable — `expect` throws,
  and they sat below a body equality against a fixed string. Moving the echo
  check above it was the obvious fix, and it *still* did not fire under the
  mutation that appends `err.detail`. **Postgres omits the offending value from a
  unique violation whenever RLS is enabled on the relation**
  (`BuildIndexValueDescription` returns NULL). Probed on the same INSERT and the
  same server: as `bms_owner`, which the API connects as and which `FORCE ROW
  LEVEL SECURITY` binds, `err.detail` is `undefined`; as `bms_fleet`
  (`BYPASSRLS`) the full key arrives. `bms.point_keys` is the one exception of
  the six tables, its RLS dropped by migration `0057` — so **exactly one** mapped
  constraint hands the service the value on the production path, and it is the
  one reachable only as a race. Both dead assertions were removed rather than
  kept with an excuse, and §4.6 gained the rule: a repair is a claim too.
- **Two measured corrections to counts in the branch's own prose.** Dropping the
  `code === "23505"` guard half reddens **two** `it()`s, not one, and the reason
  given for the count was wrong as well. And
  `assertTheMapCoversEveryReachableUniqueConstraint` compared two hand-written
  lists in one file, so it never held the property its name claimed; renamed,
  with the limit now stated — a migration adding a unique index to any of the six
  tables reddens nothing and answers 500.
- **Verified.** `pnpm typecheck` 0, `pnpm typecheck:tests` 0, api+repo 231 files
  / 1243 tests, and **all 84 integration suites — 468 tests — green against the
  live database**. Four mutations, each read by the `it()` name it reddened.
  Browser **N/A**, no UI change; migration **N/A**.
- **One number that measured the environment, not the branch.** A first parallel
  run reported 8 failed files and 3 failed tests. It was taken while another
  session ran its own `vitest` against the same machine and the same Postgres,
  with orphaned workers from memory-killed retries holding ~560 MB. Re-run clean
  and in batches: no failure. Recorded because the convenient explanation was
  also the correct one this time, which is exactly when it is worth showing the
  work.
- **Unblocks:** nothing. No row lists `F4.109` in `Depends`. It filed `F4.119`
  (the `23503` foreign-key sibling) and `F4.120` (`assets_code_unique` is global
  and looks unintentionally so).

### The sweep remembers a closed ceiling for one tick, and only its closed answer (`F3.53`, ADR 0041 Amendment 7) — done
- **Status:** merged 2026-09-10 — PR
  [#396](https://github.com/GhochangFu/EMS/pull/396) (`8934bde9`). Two owner
  rulings, nine commits, three review passes. Fifth of the nine ready Track D
  items.
- **What shipped.** `ClosedCeilings` remembers, for the length of one lifecycle
  sweep tick, which `(channel, organization, budget)` triples the hourly ceiling
  has already refused. Only the closed answer: a `false` is never cached, so
  nothing can be sent on the strength of memory. `runLifecycleSweep` creates one
  per tick and it dies with the sweep — no TTL, no eviction cap — and
  `dispatchRememberingLostRows`, the site shared by the two re-offering phases,
  is the single caller that passes it. No schema change, no contract change, no
  new dependency.
- **The row was gated on fresh measurement, because every figure in it had
  expired.** Three shifts, one onto a path the row never names: `F3.51`'s
  raise-retry phase dispatches per owed channel per tick, which both ADR 0041
  Amendment 5 and ADR 0057 Amendment 5 assign to `F3.53` by name; `F3.52`'s
  two-count rewrite moved the per-read cost and not the query count; and
  `F3.52`'s `skipped_stale` row blocks its own key, so an abandoned step stops
  reaching the ceiling — which nothing had recorded anywhere.
- **The row's own recommendation was inverted by the measurement.** It treats
  the safe half of the fix as the less useful half. Driven over two ticks with
  the read counted, a sent step and a `skipped_stale` step each pay once and are
  then blocked by their own row; only a **ceiling-refused** step pays again, for
  ever, because `F3.48` ruling Q1 writes no row so the next tick can ask. The
  only case that spins is the case whose answer is `true`.
- **Measured on a deployed build**, `--no-cache` from the branch against an
  isolated database copy — 42 open critical alarms, 3 channels, the rate forced
  to 1 so every step is refused before any transport. Nine consecutive ticks:
  **126 dispatches, 3 ceiling reads**, ledger empty throughout. Per read, on a
  2.2 M-row table, 2.86 ms round trip of which 0.62 ms is the query — the
  aggregate was never the cost, the round trip was.
- **Every review finding was a false sentence, and two of them were successive
  attempts at the same one.** Security found the stated "one tick, 30 s" bound
  wrong on the raise path, because `runRaiseRetryPhase` skips a cleared or
  acknowledged alarm. The correction written for that then claimed the
  escalation phase had no equivalent exposure "because a due step stays due" —
  and correctness found that false in the same way: a due step stays due without
  staying **sendable**, since `stepIsTooLate` is checked after the ceiling, so a
  postponed step can cross its lateness cut-off and be abandoned as
  `skipped_stale`, which blocks the key terminally. **A correction is a claim
  too**, and this pair is the clearest instance the board has yet produced.
- **The adapter needed a database to catch.** `AlarmLifecycleDeps` is typed from
  the service method, so widening the method widened the type while the
  hand-written adapter kept dropping the third argument. With it left that way
  `tsc` exits 0 and `src/alarms` is entirely green; only the new integration
  case reddens. All five existing sweep specs replace `deps.dispatchToChannels`
  with a fake and never execute the adapter.
- **Two side-effects.** `notifications.service.ts` was at 982 of the 1000-line
  cap and needed 14, so `hasRecordedSkip` and `eventDeliveryBlocked` moved to
  `ledger-reads.ts` **before** the addition — 982 → **833**, gated by `diff -w`
  against the base bytes. That move orphaned two index-reader invariants in
  `tests/`, which is what turned the full suite red: they run in the `repo`
  vitest project, so no `apps/api` run and no typecheck could see it. Repointed,
  not weakened, and re-proved by mutation.
- **Unblocks:** nothing directly. Filed **`F3.58`** for the batched
  `loadRaiseAttempts` round-trip cost that `raise-attempts.ts` had been
  attributing to `F3.53` and that Amendment 7 does not reach. **`F3.58`
  closed won't-fix on 2026-09-10**: measured at one round trip a tick beside a
  78-round-trip channel read in the same loop, it is the batched term and the
  ones beside it are linear. Its measurement filed `F3.59`.

### The delivery ledger names the event kind, derived from the key (`F3.56`, ADR 0041 Amendment 8) — done
- **Status:** merged 2026-09-10 — PR
  [#401](https://github.com/GhochangFu/EMS/pull/401) (`305d679f`). Two owner
  rulings, five commits, three review passes plus a post-merge pass. Sixth of
  the nine ready Track D items.
- **What shipped.** `NotificationDeliveryDto` gains one flat required field,
  `event`, from the closed set `raise | escalation | cleared | test | unknown`,
  derived server-side in `ChannelsService.listDeliveries`'s `.map()` by
  `parseDeliveryEvent` in `dedupe-key.ts`. The deliveries page renders it as an
  Event column between Status and Detail. **No migration, no dependency, no
  write-path change** — ADR 0057 decision 9's "the kind lives in the dedupe key,
  not in a new column" stays true, because `event` is a projection rather than a
  stored value.
- **Why an operator needed it.** A `failed` row named a channel, a rule and a
  time, but not what the attempt was *for*. `F3.54` sharpened that: a refused
  cleared message now writes a `failed` row that reads exactly like a transport
  failure the sweep will retry three times, and it will never be retried at all.
- **The row's own text was wrong in one place and stale in another.** It says
  `rate-limit check failed` is ambiguous two ways; the string is written at two
  sites — the dispatch path and `sendTest` — so it is ambiguous **three** ways.
  And it cites `F3.54` ruling 3's cost for a sixth status as though it still
  held in full, when `F3.52` had since shipped exactly "a migration plus a
  contract change plus every reader" as `skipped_stale` in migration `0068`.
  The ruling stands on its other half: a status says what happened to an
  attempt, a kind says what the attempt was for.
- **The raw key was declined on measurement, not taste.** No source outside
  `apps/api` reads it, so exposing it would create the first client of a grammar
  already load-bearing for Amendment 5's byte-identity and
  `RESERVED_KEY_PATTERN`'s segment count. And the options are not
  information-neutral: the DTO carries no severity, while the key carries a rule
  uuid, an alarm uuid **and** the severity code — the severity being the
  incremental exposure, since the first two are already DTO fields.
- **Totality was proved by enumerating writers, not by counting rows.** One
  production insert with nine call sites: six on the dispatch path pass
  `buildDedupeKey` under a non-nullable `DispatchInput.ruleId`, three in
  `sendTest` pass literal `null`. No seed and no migration inserts a row, and
  `dedupe_key` was in the original `CREATE TABLE`, so no pre-column row can be
  mislabelled. A live count **was** run and is deliberately recorded as
  non-evidence: the shared ledger held zero rows, so it separated nothing.
- **Prefix-strip, because both cheaper parses are wrong.**
  `alarm_severities.code` is an open vocabulary with no format CHECK, so a colon
  in a code defeats a segment count and a code named `cleared` defeats a bare
  suffix match — `rule:alarm:cleared` is a raise of a `cleared`-severity alarm.
  Two residual limits are named in the amendment rather than claimed away, and
  each has a test that documents it.
- **`channels.service.ts` was extracted before the addition, not after.** It sat
  at 989 against the 1000-line cap, and §2 already said "extract before adding
  to either". `readiness()` moved to `readiness.ts` in its own commit — 989 →
  938, gated by `diff -w` showing only the signature and `this.fleetDb` →
  `fleetDb` — before `F3.56` took it to 964.
- **Seven false sentences, five of which only went false at the tip.** Each was
  true of its own commit and false once the whole change landed together. The
  sharpest: `dedupe-key.ts` called `parseDeliveryEvent` the key's "SECOND
  reader"; it is the fifth site to touch the column, and the reviewer's own
  correction of "fourth" was **also** short — it missed `isOverHourlyLimit`'s
  reserved-budget predicate. The count was beside the point anyway: the real
  distinction is that the other four match the key whole or test its shape,
  and this one takes it apart.
- **The first browser pass passed vacuously and said so.** With an empty ledger,
  "every row carries `event`" and "no row leaks the key" are assertions over
  zero rows. Five inert rows were inserted on a disabled channel wired to no
  rule, covering all five kinds, and then removed. The re-run is the evidence:
  three rows sharing an identical `failed | rate-limit check failed`, told apart
  only by `event`.
- **Unblocks:** nothing directly. `F3.57` (a re-offered raise carries no sign it
  is a retry) was open at the time and explicitly not this row's gap. It closed
  2026-09-10, and the reason given here — "Amendment 5 makes a re-offer
  byte-identical to its original, dedupe key included" — was measured false in
  the half that matters: the KEY is byte-identical and that is the mechanism,
  but the body reaches no ledger reader, so it was free to carry an age all
  along (ADR 0041 Amendment 9).

### The rule builder's picker offers what the validator accepts (`F3.49`, ADR 0058 Amendment 2) — done
- **Status:** merged 2026-09-10 — PR
  [#405](https://github.com/GhochangFu/EMS/pull/405) (`9a577afe`). Two owner
  rulings, five commits, three review passes. Seventh of the nine ready Track D
  items.
- **What shipped.** `GET /api/v1/rules/catalog` returns, per asset, the **union**
  of `pointKeysForAsset`'s hard-coded map and the point keys the asset's pinned
  template declares — computed by **one** function, `ruleTargetPointKeysByAsset`,
  which `assertCompatiblePoint` now also calls. **No migration, no dependency,
  no contract change, no web change.**
- **Why it mattered.** `E2.4`'s ruling Q1 widened the validator and deliberately
  left the picker alone, so `PATCH /rules/:id` accepted a water, mechanical or
  facility point key while the screen built for that edit never offered it. ADR
  0058 decision 1's local override — an engineer tuning one chiller's threshold
  — worked through the API and not through the UI, which for an engineer is
  indistinguishable from not working.
- **The acceptance set does not move.** Nothing savable became unsavable and
  nothing unsavable became savable; the screen now shows what the API had
  already accepted since `E2.4`.
- **One function, because two lists is what caused this.** `rule-points.ts` opens
  by declaring *"Both must agree, which is why it is one function rather than
  two lists"* — Q1 widened one half, so that docblock had been false since it
  merged. A second parallel union would have fixed the mismatch and kept the
  mechanism, so `assertCompatiblePoint` moved into that file and the map-miss
  laziness was dropped: a short-circuit is a second code path, and the catalog
  cannot be lazy at all.
- **Two alternatives declined on a measured fact.** Offering the asset's own
  `asset_points` rows, alone or in a three-way union, **inverts** the defect.
  `AssetPointsAdminService.create` gates a new row on the fleet-wide catalog
  alone — existence and `active`, then a 409 for a `derived` template key — and
  never consults the map, so such a row can hold a key the validator rejects.
  That would present a choice the PATCH answers with 400, and would hide every
  derived point: the case Q1 widened the check for.
- **The `ORDER BY` shipped ungated, and the first repair for it was dead too.**
  Two of the three reviews found the same false green independently: the unit
  fakes ignore their arguments and the fixture's three points sit at distinct
  `sort_order`s in insertion order, so a sequential scan returned them sorted by
  accident and the `point_key` tie-break never executed. The repair tied two
  points and moved the alphabetically earlier one to the end of the heap — and
  the mutation left it **green**, because Postgres leaves rows tying on every
  `ORDER BY` key in an *arbitrary* order, free to coincide with the assertion.
  No behavioural test can hold that leg. It moved to a source assertion; the
  `sort_order` leg stayed behavioural. **16 mutations run, none reasoned about.**
- **A consequence accepted rather than filtered.** `HEALTH_TEMPLATE_POINTS_SQL`
  builds each baseline template from every active, non-computed `asset_points`
  key **across the whole domain**, so `BASELINE-ELECTRICAL` carries `backup_min`,
  `battery_temp_c` and `supply_air_temp_c` across 41 assets. Those assets now
  offer nine keys where six are electrical. Filtering them would make the picker
  a strict subset of the validator again — the drift this row exists to remove —
  so the seed question was filed as `F2.32` instead.
- **Verified on the running stack, and the freshness grep earned its place.**
  The first `docker compose build api` packaged **pre-merge** source, because the
  root checkout's `main` was one commit behind `origin/main`; the grep caught it
  (`ruleTargetPointKeysByAsset` 0, the deleted `templatePointKeysForAsset` 2). A
  rebuild from the merged worktree gave 3 and 0. The browser pass then read the
  served bundle: `EC-CR-UTILITY` returns the exact twelve keys in
  `(map, then sort_order, point_key)` order with `site_kw`, `it_kw` and `pue`
  among them — the three `derived` points that prove there is no `kind` filter —
  and the Telemetry Point `<select>` offers `pue`. `PHE-AIRSP1051M-000000001`,
  which has no pinned template, returns exactly the four environment keys.
- **`rules.service.ts` left §2's near-cap list**, 990 → 970 → 972, by moving
  `assertCompatiblePoint` out **before** the feature added a line — the third
  consecutive row to leave that list the way it asks.
- **Unblocks:** nothing directly; no backlog row lists `F3.49` in `Depends`. Two
  rows were filed on the way out: `F2.32` (should a baseline template be a
  domain-wide union at all) and `F4.121` (`GET /rules/catalog` is unbounded in
  fleet size, and this row gave it a bind-parameter ceiling as well).

### The batched raise-attempts read is measured and left alone (`F3.58`) — dropped
- **Status:** closed 2026-09-10 as `⛔ dropped`, a won't-fix on measurement — one
  owner ruling, no ADR, and no code change beyond the docblock that had been
  inviting the row. The first dropped row in `docs/BACKLOG.md`.
- **Why no ADR, grounded in the rulebook rather than a precedent.** The
  authority is `docs/BACKLOG.md`'s own rule — "Removing scope? Mark `⛔`, don't
  delete" — together with AGENTS.md §10 and §10.1, which gate scope moving
  **in**; a drop is not a promotion. §5 of that file, the decision-ADR queue,
  never listed `F3.58`; ADR 0057 states the batch cost as a measured fact and
  claims no ownership of it; ADR 0041 says nothing about it. The one sentence
  asserting the cost was unowned lived in `raise-attempts.ts`, and this change
  removes it, so no amendment and no discharge marker are owed. An earlier draft
  cited `F3.47` as the precedent and **overstated it**: `F3.47` closed **done**
  having shipped a route throttle, discharging a consequence ADR 0033 had already
  recorded and leaving a marker in that ADR. This row ships nothing and leaves no
  marker.
- **What the row asked.** `loadRaiseAttempts` chunks its ledger read at 500 refs
  (`F3.51` review, Medium), so the raise-retry phase issues one statement per
  batch of eligible alarms a tick, and `raise-attempts.ts` said in as many words
  that **no row owns that cost**. The row's own instruction was to state whether
  it is worth building at all before proposing a shape, on `F3.53`'s precedent —
  that row's measurement inverted the fix its text had proposed.
- **Measured as `bms_fleet` on the local seeded stack** — named, so a later
  reader does not take these for a client production figure. 78 active
  unacknowledged alarms carrying a rule; all of them `notify`; **78 distinct
  rules**, one alarm per rule, so the phase's per-rule channel cache saves
  nothing. The read costs **1** round trip a tick; `loadRuleChannels`, in the
  loop that consumes it, costs **78**.
- **Why that closes it — a comparison of terms, not a superlative.** The first
  draft of this bullet called the read *the only sublinear per-alarm term in the
  sweep*. That was false, and both the correctness pass and my own census found
  it independently: `loadStepChannels` memoises on the distinct channel-id set
  **inside** the per-alarm loop, so ten thousand alarms due at one step cost one
  read — it divides by the alarm count where this read divides by 500. So this
  read is not even the best-batched term in the sweep, let alone the only one.
  What survives is the comparison that actually carries the ruling: **this read
  is batched and the terms beside it are linear.** `writeAlarmState` issues one
  `UPDATE` per changing alarm inside its per-organization transaction — a second
  census error of mine, which had called it one round trip per organization —
  `notifyCleared` reads once per cleared alarm, and both dispatch paths write
  once per offered channel. Optimising the batched term while the unbatched ones
  sit beside it in the same tick is the weakest available intervention. The row's
  own closing sentence had guessed exactly that: if anything is owed it is a
  bound on how many alarms one tick decides, an ADR 0057 question and not an
  ADR 0041 one.
- **Two figures are corrected rather than softened.** `notifyCleared` costs **up
  to two** round trips, not two: `loadChannels` is reached only when
  `sentChannelIdsForAlarm` returns ids, and with zero delivery rows here it
  returns none, so the measured cost on this stack is **one** — while on a
  configured fleet it is two *plus* the dispatch's own per-channel reads, so
  "two" was short in that direction too. And the denominator is
  `ceil(eligible / 500)`, not `ceil(alarms / 500)`: cleared, acknowledged,
  non-`notify` and organization-less candidates are filtered out before the
  batches are built, which `alarm-lifecycle-phases.ts` already states correctly.
- **`loadActiveAlarms` has no `LIMIT`, but *unbounded* is the wrong word.** The
  security pass supplied the bound: migration `0066` creates
  `alarms_open_per_rule_uidx` on
  `(asset_id, rule_id) WHERE cleared_at IS NULL AND rule_id IS NOT NULL`, and
  this read filters on the **identical** predicate, so at most one open row
  exists per asset-and-rule pair. The selection is bounded by **provisioning**,
  not by telemetry volume, and no unauthenticated input inflates it.
  `runSweepLoop` sweeps and then sleeps, so ticks cannot overlap and a slow read
  delays the next tick rather than stacking work. Both facts **strengthen** this
  closure. The residual is a cross-tenant *cadence* coupling, not exposure: the
  per-candidate sequential awaits let one tenant's distinct-rule count delay
  another tenant's clearing, which ADR 0033 decision 2 and `raise-attempts.ts`
  already document.
- **What the measurement found instead.** `loadRuleChannels` runs *before*
  `channelsOwedTheRaise`, and that predicate filters the channel list by the
  ledger rows — so an alarm whose organization-filtered row group is empty
  yields an empty owed list for any channel list, and its round trip cannot have
  changed the answer. Filed as **`F3.59`** — **built and closed 2026-09-10**, PR
  #420, and its premise held. The identical argument is
  already in the file immediately above, for the undecidable-batch case. One
  attribution correction: on *this* fleet those 78 reads are explained one line
  earlier than the evidence conjunct — with zero `rule_notifications`,
  `loadForRule` returns an empty list for all 78 rules and the loop exits at
  `channels.length === 0`, so `channelsOwedTheRaise` is never reached. `F3.59`'s
  conclusion survives, because a rule with no join also has an empty row group.
- **One figure is recorded as non-evidence.** This stack holds **zero**
  `notification_channels`, zero `rule_notifications` and zero delivery rows, so
  "78 of 78 channel reads are waste" describes an **unconfigured** fleet and is
  the most favourable possible shape. Where raises send, an open alarm holds a
  `sent` row and the read is needed. The steady-state saving is **unmeasured**
  and could not be measured here for want of a configured tenant, which is why
  `F3.59` carried measurement as its first task and named won't-fix as a
  legitimate outcome. **`F3.59` took that measurement and it changed the
  conclusion**: the *saving* is not configuration-dependent after all, because a
  rule with no `rule_notifications` join never dispatches, so never writes a
  delivery row, so its group is always empty — and ADR 0057 Amendment 6 names
  that rule the ordinary seeded and template-built shape. What is
  configuration-dependent is only how much of the fleet is in that class.
- **The 78 is this fleet's shape, not a law.** `loadRuleChannels` costs one round
  trip per *distinct rule*; it equalled the alarm count only because each of the
  78 alarms belongs to a different one of the 290 rules. On a fleet with many
  alarms per rule that read is far cheaper than 78, which narrows `F3.59`'s
  value as well and is recorded in that row. **`F3.59` then measured what the
  78 reads actually cost** — 183–200 ms of a 30 s tick against 2.5–4.1 ms for one
  batched read over the same rule ids — and that figure is what carried the
  batching finding into **`F3.60`** rather than a second won't-fix.
- **Scope was not substituted.** `F3.53`'s precedent is on the record: it
  corrected the comment attributing this cost to itself and deliberately did not
  widen. This row does the same — it records the reason and files the finding
  rather than quietly becoming the finding's row.
- **The board could not render a dropped row at all, and the owner ruled to fix
  it here.** Closing the first dropped row this repository has had found **two**
  code paths announcing it as active work, and the second is the one a partial
  fix would have left standing.
  - `stateOf`'s in-flight branch claimed any row whose id a branch name spells,
    ahead of the `dropped` branch. So the row read *In flight* — and the
    `dropped` branch never ran, which cost it its own `stateKey` as well. That
    is precisely the defect `planned` had until 2026-08-23, recorded in this
    same function: a state sharing another's key is counted by every aggregate
    keyed on it, and no chip can filter it.
  - The *In flight* stat tile, the *In flight now* section header and the cards
    under it read the in-progress set **directly** rather than `stateKey`. So
    guarding `stateOf` alone still left the client-facing card reading
    *"Actively being built now."* of a decision that had just been dropped, and
    the header reading *2 items* while one card rendered — `F4.86`'s
    three-numbers-one-meaning failure, in the file that carries the warning.
- **The seam matters more than the fix.** Both halves moved to a new
  `docs/scripts/backlog-state.mjs`, with the deciding input passed as a
  **parameter**: the generator is a top-level script whose import reads the
  status JSON and writes three HTML files, so nothing could drive it in place.
  And generating the board to grep the HTML **cannot** gate this — CI's checkout
  is shallow, so it derives no in-progress set at all and every such assertion
  passes vacuously against the exact input that produced the defect. That is
  written into the test file so a later rewrite does not undo it.
  `tests/f3.58-board-dropped-state.test.ts` holds eleven cases; **all six
  mutations were killed**, each reddening the case that owns its claim.
- **Three smaller consequences.** `Dropped` gains its own palette token in all
  three themes, so it is not one indistinguishable band with `Waiting` in the
  wave lanes and track bars. Scope now excludes dropped rows — 278 tracked,
  **277** in scope — while the rendered-row counts ("one square per item", "The
  full board") stay on 278, because the dropped row is still drawn. And the
  in-progress set is filtered at the point of presentation rather than at its
  source, because that set answers a different question — *which rows have a
  branch* — and that answer is correct.
- **My own first assertion passed while the defect stood.** It matched only the
  `F3.58 · P3 · <state>` tooltip form, which the in-flight card does not use, so
  it proved nothing about the one surface that was wrong. The replacement checks
  the section by name and asserts `F4.57` is still in it, so it cannot pass by
  rendering nothing.
- **The post-merge pass found nine more, and it had to.** The board fix landed
  after the three pre-merge reviews had already run, so it reached `main` with
  exactly one reviewer — me. Two of the nine were real defects, and **both
  reviewers found the same one independently**, which is the strongest signal
  available.
  - **Another false green in my own gate.** `cls: "lamp-dropped"` was asserted
    nowhere. Revert it to `lamp-idle` and all eleven cases stayed green while
    the swimlane chip and the full-board pill rendered idle-grey again — the
    "one indistinguishable band" this row claims to have fixed. Six mutations
    had been run; that line was not one of them. It is now its own case, and the
    mutation is killed.
  - **The scope fix was half-applied.** The item ring moved onto the
    dropped-excluding total; both person-week aggregates did not. Measured on
    the rendered page: the effort ring read *~909 person-weeks* where the same
    definition gives **908**, and Track D's bar read *~33 pw left* against
    **32**. Scope meant two things one line apart — `F4.86` again, in the file
    that carries the warning. Both now read `countsAsWork`, which is extracted
    and tested for the same reason `scopeTotal` is.
  - **A third total stays inclusive on purpose.** Each track's own `total` still
    counts the dropped row, because the track bar draws a `dropped` segment
    sized `n / total` and the segments have to sum to the whole. The *Total
    scope* tile's hint had said *across 8 tracks*, which those eight bars
    falsify by summing to 278 — so the hint changed, not the totals, and
    `scopeTotal`'s docblock now enumerates which surfaces are inside its
    meaning and which are deliberately outside it.
  - **A fifth surface was still unfiltered.** `check-backlog-republish.mjs`
    named a dropped row as in flight, on the very line whose comment claimed the
    meaning was written once. It is tracked, so it shares the predicate now
    rather than restating it.
  - **And a repeat.** A mutation-table sentence said one mutation "reddens on
    both assertions". `expect` throws, so only the first ever runs — the lesson
    this repository recorded at `F3.54`, written again here. The case is split
    in two so both assertions are genuinely reachable.
- **Repaired and re-proved:** fifteen cases, **seven mutations, seven killed**,
  including the `cls` one that had survived. The person-week figures were
  re-measured on the rendered board and moved as predicted, 909 to 908 and 33 to
  32.
- **Unblocks:** nothing. **This line has now been falsified four times by the
  very commit that wrote it**, because a closing row in this cluster kept filing
  its successor into the same Wave. It named `F3.57` alone; then both; then
  `F3.60`, which `F3.59` filed on closing; and `F3.60` closed 2026-09-11. **As
  measured on that date no Wave-2 Track D row is open** — F3.11 is Wave 1, F3.12
  Wave 3, F3.13 and F3.14 Wave 4, F3.9 Wave 5 — but read that as a measurement
  with a date on it, never as a standing fact. **Do not read a successor count
  from this line at all.** Read the Wave cell of each open Track D row, from §2
  rather than from §1.

### A re-offered raise says how old the alarm is (`F3.57`, ADR 0041 Amendment 9 + ADR 0057 Amendment 8) — done
- **Status:** merged 2026-09-10 — PR
  [#415](https://github.com/GhochangFu/EMS/pull/415) (`eb3ebb6e`). One owner
  ruling. No migration, no dependency, no contract change, no write-path change.
- **What shipped:** `raiseRetryDispatchInput` takes `now: Date` and appends
  `— alarm open for N min` to the BODY of a re-offered raise once a whole minute
  has passed. The subject and the dedupe key stay byte-identical.
  `RaiseRetryPhaseInput` gains a required `now`, which the sweep already held
  and which the clear and escalation phases have each taken since `4a2d00ec`.
- **The row was filed under a constraint that does not exist.** It said an age
  marker "in the subject or body would orphan every row already written under
  the raise key". `buildDedupeKey` takes `ruleId`, `alarmId`, `severity` and
  `event`; `notification_deliveries` has no body column and no subject column;
  `loadRaiseAttempts` matches on `alarm_id`, `organization_id` and `dedupe_key`;
  and `input.message` has exactly one reader. Only a marker reaching
  `buildDedupeKey` breaks anything, and that half of Amendment 5 stands.
- **The complaint needed correcting on both halves.** "Cannot tell a retry from
  a first attempt" is narrow — `channelsOwedTheRaise` blocks on any eligible row
  that is not `failed`, so a re-offered channel never recorded `sent`. The real
  defect is the missing age, and its mechanism is that `skipped_rate_limited`
  and stale `skipped_unconfigured` rows never count toward
  `MAX_EVENT_ATTEMPTS`: the two rulings that make a deferred delivery survivable
  are the same two that make it arrive stale.
- **The guard shipped backwards.** It asked `minutes < 1`, and `NaN < 1` is
  `false`, so an unparseable `raisedAt` rendered `alarm open for NaN min`. Ten
  mutations could not find it — `< 1` and `>= 1` agree on every age the suite
  drove, so nothing gated the direction of the comparison. A reviewer reading
  the operator did. Now `>= 1`, which fails closed.
- **Verification (AGENTS.md §4.6).** 12 mutations, 12 killed, **with the
  database attached** — the first batch ran without `DATABASE_URL` and produced
  a false "reddens only" sentence. **471 files / 2639 tests**, run in five parts
  because `pnpm test` was killed three times for low memory; 2639 reconciles
  against 2637 on `main`, the delta being the two clock cases. **Database
  layer:** `alarm-lifecycle-raise-retry.integration.spec.ts` against real
  Postgres — the body differs from the original raise's and the delivery is
  still found under `alarm.dedupeKey`, which is the ruling demonstrated rather
  than argued. **Browser N/A:** the ledger stores no body, so no web surface
  renders the clause. **Deployed API N/A:** no route, contract or schema
  changed; the surface is the sweep, which the integration case drives.
- **Unblocks:** nothing. `F3.59` closed 2026-09-10 having filed `F3.60`, and
  `F3.60` closed 2026-09-11 filing nothing — the first row in this cluster not
  to leave a successor behind it.

### The raise-retry phase reads every evidenced rule's channels in one round trip (`F3.60`, ADR 0041 Amendment 10 + ADR 0057 Amendment 10) — done
- **Status:** merged 2026-09-11 — PR [#424](https://github.com/GhochangFu/EMS/pull/424), squash `d867f7ad`. Nine commits, both amendments Accepted the same day.
- **The premise survived measurement**, which is what separates this row from the four before it. `F3.53`, `F3.57`, `F3.58` and `F3.59` were each filed against a premise that did not, and `F3.58` was dropped on it.
- **Measured on a running sweep, in statements.** A real `AlarmLifecycleService.sweep` over four evidenced rules issues **12** `rule_notifications` statements over three ticks with the adapter reading one rule at a time and **3** with this change — one per tick, constant where the old shape was linear in the rule count. Read from the server's own `log_statement='all'`.
- **On a scratch Postgres taken through the full cold start** (roles, the `docker-init` schema script, `db:migrate`, `db:seed`, 47 tables), because the fixture must be COMMITTED for the sweep's own connections to see it and a concurrent session was live on `notification_channels` in the shared database. That doubles as the cold-start gate.
- **The first measurement read 4 per tick for BOTH arms and is recorded rather than dropped.** `pg_stat_clear_snapshot()` clears only the backend that runs it, so through a pool the clear and the read land on different connections; and `idx_scan` counts one index descent per `= ANY(array)` element, so it reports 4 for one statement binding four ids. **Scans are the wrong instrument for a round-trip claim.**
- **The earlier ~40–50x probe figure is a different measurement** and keeps all four of its conditionals in ADR 0041 Amendment 10: both timed queries returned zero rows, so it compares the round-trip hop rather than the statement, and on that stack the read was not reached at all.
- **Where the read lives is a §4.5 decision, not the row's sketch.** `channels.service.ts` is at 964 of the 1000-line cap and about 150 lines landed, so the read is a module function in `channel-reads.ts` rather than the `ChannelsService.loadForRules` the backlog row names — the same reason `channel-reads.ts` and `raise-attempts.ts` both exist.
- **Four mutants survived a first pass and every one was a real gap.** `M12` and `M26` changed **no decision the phase makes** — the projection carries `rule_id` and the caller groups on it, so they only make the read return the whole fleet's channels every tick; `loadEnabledChannelsForRules` gained a `size` parameter for the sole purpose of letting `CI6` drive two batches, because every other fixture is one batch where the mutant is the identity. `M16` needed an alarm holding evidence in its own organization **and** a foreign row, where a foreign `sent` row would block a legitimate retry across tenants. `M23` was equivalent and is gated by `R28`.
- **The largest defect this row shipped was in its own tests, and it failed somebody else's suite.** All six integration cases **committed** their fixtures — `withRollback` catches the error `tx.rollback()` throws, and a case that simply returns commits, while the docblock claimed isolation. Measured: **298 `f360-*` channels, 298 `rule_notifications` rows, 236 deliveries** left in the shared development database, whose joins broke `storm-control.integration.test.ts` in CI. `tests/f3.60-withrollback-cases-roll-back.test.ts` gates the class; `integration-fixture-isolation.test.ts` could not, because it selects the suites it governs **by** the presence of `tx.rollback()`.
- **Two of my own conclusions were wrong.** I attributed the leaked rows to the concurrent `E8.4` session, and I reported the CI failure as pre-existing because it also failed on the base commit — against a database my own suite had already polluted. **A base-commit run is only a causality test when the environment is clean**; `main`'s recorded CI, green at that exact base, settled it.
- **Deployed API N/A:** no route, contract or schema changed; the surface is the sweep. **Browser N/A:** no `apps/web` change and no rendered surface.
- **Unblocks:** nothing — no row lists `F3.60` in `Depends`, and it files no successor.

### The raise-retry phase reads a rule's channels only for an alarm that holds evidence (`F3.59`, ADR 0057 Amendment 9) — done
- **Status:** merged 2026-09-10 — PR
  [#420](https://github.com/GhochangFu/EMS/pull/420) (`6cf73f87`), four
  commits. One owner ruling. No migration, no dependency, no contract change, no
  ADR 0041 change, no `apps/web` change.
- **What shipped:** the organization filter Amendment 5 put on
  `channelsOwedTheRaise`'s `rows` argument is **hoisted** above
  `loadRuleChannels` into a `const evidence`, the predicate is handed that very
  array as `rows: evidence`, and the candidate is skipped when it is empty.
  Because the predicate's stage 1 answers `false` for every channel with zero
  rows, an empty group is "not owed" for **any** channel list — so the skip is
  behaviour-preserving *for the owed set* **by construction**, one filter rather
  than two that can drift.
- **The row's premise held; its value sentence did not.** It said that for a rule
  with no `rule_notifications` join "the phase already exits one line earlier, at
  `channels.length === 0`". That exit is **after** the read. A rule with no join
  never dispatches, so never writes a delivery row, so its group is always empty:
  the no-join rule is exactly where the guard saves, and ADR 0057 Amendment 6 with
  ADR 0058 decision 2 name it the ordinary seeded and template-built shape. The
  saving is therefore not configuration-dependent and **the row understated
  itself**. The bound the other way: where raises send, an open alarm holds a
  `sent` row and the read is still paid.
- **Owner ruling 1: the guard as filed.** Batching the remaining reads into one
  round trip was declined here as a different defect on the same line — count,
  not deadness — and filed as **`F3.60`** with its measurement attached.
- **Measured from where the sweep runs.** Inside `bms-api-1` as `bms_fleet` over
  the docker network: 78 sequential per-rule reads 183–200 ms, one batched read
  over the same 78 rule ids 2.5–4.1 ms, bare floor for 78 `select 1` 81–90 ms.
  **A first pass from the Windows host over published 5433 was discarded** — it
  timed Docker Desktop's proxy, not the sweep's hop. 190 ms is 0.63% of the 30 s
  tick.
- **Verification (AGENTS.md §4.6).** Nine mutations, **eight killed**, run with
  the database attached. **M8 survives and is recorded rather than hidden**: a
  `catch` that falls through with no `reasons` instead of returning is a genuine
  equivalence, because the catch fires only when the read rejected, so its rows
  are empty and the guard skips everything. M1 and M3 were **re-run** after a
  repair changed R20's fixture, since a repair for a dead gate can be dead too.
  Three new cases in a new spec file, one `it()` each — the sibling stood at 905
  of §4.5's cap and its wrapper is a single `it()` over nineteen cases.
  **Database layer, on the running stack:** `pg_stat_all_tables` scan deltas, a
  pure read chosen over `ALTER SYSTEM SET log_min_duration_statement = 0` because
  that persists in `postgresql.auto.conf` and the database is shared with a second
  session — `rule_notifications` went from **+234 over three ticks to 0 over
  four**, with `notification_deliveries` +4 and `alarms` +4 as the controls that
  the sweep was alive. The container was proved to carry the change first: a
  `--no-cache` build with the worktree as context, the guard present in the new
  image's `dist` and **absent** from the old one, and the running container's
  image id identical to the built one. **Browser N/A:** no rendered surface and no
  bundle to reload.
- **The reviews' best find was a comment, and it was a live false green.** The
  guard's comment said the status exclusions stay inside the predicate "(case R21
  gates both)". R21 gates neither — both its rows are `failed` — and the
  `skipped_rate_limited` exclusion was gated by **nothing** at sweep level, so a
  later author hoisting those exclusions would have shipped green through every
  case in the repository while un-fixing the third of `F3.51`'s three cases.
  Fixed by making R20's evidence row `skipped_rate_limited`; the mutation now
  reddens it. Correctness and compliance found this and two other prose defects
  **independently**.
- **Two attributions corrected.** §4.6 authorises R22's synthetic **input**, not
  the keeping of a line whose production effect is nil — that half is the
  amendment's own defensive argument. And **R21 is a sentinel too**: no API path
  writes a delivery row for an alarm under any organization but its rule's, so
  its crossed row is reachable only by a direct database write. The filter is kept
  and gated because the phase runs on `fleetDb`, where no RLS policy stands behind
  it.
- **One defect inherited from `F3.57`.** The phase docblock still claimed "`now`
  is not a parameter, and its absence is the point — the re-offered message is the
  alarm's own, verbatim, with no age". `F3.57` falsified every clause; its prose
  sweep corrected the four sentences naming the byte-identity and missed the one
  naming the parameter.
- **Unblocks:** `F3.60`, which this row filed and which closed 2026-09-11.

### Object storage on the S3 API, MinIO in the stack, `bms.asset_images` (`F3.3`, ADR 0066 + Amendment 1) — done
- **Status:** merged 2026-09-15 — PR
  [#451](https://github.com/GhochangFu/EMS/pull/451) (`3c617a0f`), 21
  commits over `a0af1824` (the ADR, PR #450, accepted the same morning with
  five gate questions ruled as drafted). The last Wave 0 star; `E8.1`,
  `E8.2`, `E8.4` and `F4.123` stayed open in Wave 0 (`F4.123` closed
  2026-09-16, PR #459, ruling `E8.2`'s `Depends`). One dependency
  (`@aws-sdk/client-s3` 3.1132.0, §9.4), one migration (`0072`), no
  `apps/web` change.
- **What the owner ruled first.** Start now and retire §4 rule 13's
  report-file trigger (PDF reports are themselves §6; the consumers are `F3.4`
  and `E3.2`); `@aws-sdk/client-s3` over the `minio` client; API-proxied reads
  with MinIO on loopback rather than presigned URLs; `F3.3`/`F3.4` stay two
  rows; SSE and TLS are deployer requirements. Seven plan questions followed
  (Amendment 1), two of them the owner's: `minio` also carries the
  `realtime-smoke` profile, and CI runs MinIO with a `docker run` step because
  a GitHub Actions `services:` entry accepts no `command:`.
- **What the build measured that the plan could not.** Docker Hub no longer
  hosts `minio/minio` (registry API 404) — the image is pinned on `quay.io`.
  The SDK's "missing" names against real MinIO: `NoSuchKey` on GetObject,
  `NotFound` on HeadObject and HeadBucket, `BucketAlreadyOwnedByYou` (409) on
  the lost create race, `SignatureDoesNotMatch` on a wrong secret. A fixture
  inside a rollback transaction 404s for the wrong reason, because
  `withReadScope` opens its own tenant transaction — the round-trip rows
  commit one fixture and delete it by id.
- **What shipped:** `apps/api/src/storage/` — a config reader that mirrors
  `queue-config.ts`, the one `buildObjectKey`, an `S3Ops` seam, a bounded
  `ensureBucket` at boot, and `storage` on the API's `/health` (absent on the
  worker); `bms.asset_images` under FORCE RLS with a policy that checks the
  parent asset in USING and WITH CHECK; `GET /api/v1/assets/:assetId/images`
  and `…/:imageId/content` — JWT, `canReadAsset` before the service, an
  API-proxied stream with `nosniff`, a row/object length mismatch treated as a
  missing object; `minio` in compose and CI, where the storage integration
  spec refuses to skip; 42 static invariant rows (44 cases) in
  `tests/f3.3-object-storage-invariants.test.ts` after the post-merge sweep
  (ADR 0066 Amendment 2). **Four reviews applied:** the
  code review's stream teardown on client abort and Content-Length authority,
  the security review's overridable compose flags and the docblock that had
  called RLS a backstop on routes whose tenant context comes from the path
  asset (`canReadAsset` is the gate, and it is organization-bounded). The M4
  finding — the API authenticates as the MinIO root user — is `F4.144`.
- **A latent defect found on the way:** `parseStoredContract` classified a
  `ZodError` by `instanceof`, which is false under Vitest for a `@bms/shared`
  schema (the dual-package hazard its own docblock had measured), so every
  stored-contract violation driven through a service degraded to a bare
  `ZodError` and a 400. It now classifies by shape; two spec rows hold it.
- **Unblocks:** `F3.4` (upload, delete, audit, UI) — closed 2026-09-16, the
  next section. `E3.2` still waits on `F3.20` (`E3.1` closed 2026-11-11, ADR 0122).

### Image upload and delete, audit rows, an admin Images panel and a reader gallery (`F3.4`, ADR 0066 decision 7 + Amendment 3) — done
- **Status:** merged 2026-09-16 — PR
  [#456](https://github.com/GhochangFu/EMS/pull/456) (`a8979c48`), fourteen
  commits over `182fe4e6`: ten plan units, one review-fix pass and the closure
  docs, planned on Fable (`docs/plans/f3.4-asset-image-upload.md`) and built
  on Sonnet and Opus — and, for the write service and the write controller,
  on Fable, before the owner ruled the same day that Fable is not the
  implementer's model (PR #455). No dependency, no migration: `0072` was
  sufficient. `F4.145` closed with it.
- **What the owner ruled.** Two UI surfaces, not one: an admin "Images" side
  panel on `/admin/assets` and a **read-only gallery** for every reader with
  `canReadAsset`. The gallery lives on the **location dashboard's asset
  table** — the ruling first named the dashboard's asset-health section, which
  renders one donut per scope and carries no asset id. The panel is the
  right-docked `<aside>`, not the page's modal. `MAX_ASSET_IMAGES_PER_ASSET =
  20`, answered 409 past it.
- **What shipped.** `POST /api/v1/assets/:assetId/images` (multipart,
  `fileSize`/`files: 1`/`fields: 2`/`fieldSize: 4096`; `canManageAsset` before
  any read; the content type **sniffed** from the bytes and required to agree
  with the declared one — the sniffed type is stored and the declared label is
  never echoed; `sha256`/`byte_size` from the buffer; the object put first and
  the row inserted under `withTenant` with the asset's own organization after
  `SELECT … FOR UPDATE` on the asset; any later throw deletes the object).
  `DELETE …/:imageId` (row in a tenant transaction, commit, then the object;
  an object-delete failure is one `warn` naming the image id and leaves an
  orphan — decision 11, proved on the stack with MinIO stopped).
  `master.asset_image.create`/`.delete` audit rows carrying ids, a code and
  numbers only. Every thumbnail is an authenticated `fetch` → `Blob` →
  `URL.createObjectURL`, revoked on unmount, because a bare `<img src>` cannot
  carry the JWT.
- **What the reviews found before merge** (each fixed with a row that reddens
  under mutation): the WebP sniff compared through Node's `ascii` decoder,
  which strips the high bit, so eight aliased bytes passed the allowlist
  (High); the `F4.145` row missed a namespace import; the fail-closed cap
  compare had no reaching test; the delete's asset conjunct was the only
  intra-organization scope control and nothing gated it; multer's per-field
  size was unbounded; a second in-flight delete re-enabled its button; the
  gallery's 503 fallback was dead.
- **Verified (§4.6) — database, API, browser, object store; N/A: none.**
  Integration against real MinIO and the compose DB, 50 cases with 0 skips;
  the full suite with coverage thresholds green; on the stack 21 HTTP/UI
  claims as admin, 403/201/204 as a location admin, `bms_tenant` counts 1/0
  under owning/other organization with a row present, and with MinIO stopped:
  upload 503 after ~10 s, **list 200** (the storage gate checks configuration
  only), content 503, delete 204 plus the orphan warn without `org/`.
- **Deferred by name, unchanged:** presigned URLs, thumbnails/`sharp`,
  `If-None-Match`/304, the orphan sweep, the scoped MinIO key (`F4.144`).
- **Unblocks:** nothing directly; `E3.2` still waits on `F3.20` (`E3.1` closed 2026-11-11, ADR 0122).

### A BullMQ job queue and a `worker` process, split out of the infra bundle (`F4.24`, ADR 0063 + Amendments 1–2) — done
- **Status:** merged 2026-09-11 — PR
  [#429](https://github.com/GhochangFu/EMS/pull/429) (`7c4e933f`), fifteen
  commits over `a3107885`. Eleven owner rulings (Q1–Q5 at the ADR, six at the
  plan gate) and one security posture ruling, all as recommended. One
  dependency (`bullmq` 5.81.5, §9.4), no migration, no `apps/web` change. The
  first Wave 0 row taken up since `E8.4`, and the one four P1 Track D rows wait
  on.
- **What the owner narrowed first.** The row bundled four deferrals — an
  `apps/worker` on BullMQ, EMQX, Traefik, MinIO — and only the first had a
  dependant. Ruled BullMQ-only: MinIO is `F3.3`'s ADR, EMQX and Traefik stay
  in §6 with no row.
- **What shipped:** `bullmq` on the existing Redis; a typed registry in
  `apps/api/src/queue/` where a queue is declared once with a **Zod payload
  schema**, a tenancy (`tenant` runs inside `withTenant`, `fleet` as
  `bms_fleet`) and a retry policy, and `enqueue` refuses a missing or
  structural `jobId` (`RESERVED_JOB_IDS` — the security review reproduced
  `"meta"` being silently dropped and `"wait"` throwing `WRONGTYPE`), an
  unparseable payload, a non-UUID `organizationId`, or an unconfigured queue;
  a **second entrypoint of `apps/api`** (`dist/worker.js`, compose service
  `worker` on 4100) whose `WorkerModule` is a second root that starts none of
  the six `onModuleInit` loops — fenced by an import-closure test with
  `main.ts` as its positive control and measured as zero worker backends in
  `pg_stat_activity`; one `heartbeat` repeatable job reported on both
  `GET /health` surfaces (200 with `status: "degraded"` in the body after three
  missed ticks); `bms_queue_depth` and `bms_queue_jobs_total`; Redis with AOF,
  `noeviction`, a named volume and its host port on loopback; a pinned Redis
  service in CI so the integration spec gates rather than skips (17 tests ran
  there on the first run).
- **Decision 9 was narrower than its sentence, and the code review measured
  it.** "The worker refuses to start without `REDIS_URL`" held for that case
  only: a bound port, a missing database URL or an unreachable Redis printed
  *failed to start* and **kept consuming** — the unreachable case never reached
  the catch, because `upsertSchedule` awaited an ioredis reconnect forever.
  Amendment 2 widens it: a bounded `PING` probe and a port pre-flight before
  `NestFactory.create`, and `process.exit(1)` on any boot throw. All four cases
  re-measured at exit 1 in under six seconds with no key written.
- **Decision 3's test could not be written here.** No spec in `apps/api` boots
  a Nest module (esbuild emits no `design:paramtypes`, §4.6). Amendment 1
  substitutes the closure invariant plus the stack measurement, and records
  that BullMQ 5.81 lists node-redis as an optional peer — Context 6's "accepts
  no other client" was wrong, and the two-client cost stands as accepted.
- **Verified on the running stack**, images `--no-cache` from the branch: both
  `/health` surfaces `ok`; the counter one increment per tick; worker 0
  Postgres backends while the API holds its one `LISTEN`; the API without
  `REDIS_URL` boots and says `configured: false`; the worker without it exits 1;
  Redis recreated with the worker stopped **replayed the delayed tick** and the
  API kept its container; three missed ticks → `degraded`, worker start →
  `ok` in five seconds. Full suite 2896/2896, none skipped, both URLs set;
  coverage ratcheted to 79.9 / 77.0 / 81.2 / 80.1 — the largest jump the gate
  has banked, and almost none of it this row (98 unratcheted commits since
  `F1.10`).
- **The first `compose up` failed in `db:seed`** on 62 `FIXTURE-F310-*` assets
  leaked by the previous day's suite runs: the seed derives
  `ESKOM_<asset code>_<suffix>` into a `varchar(64)` unbounded. Filed as
  `F4.129`; the leaked rows (62 assets, 233 rules, 62 memberships, nothing else
  referencing them) were deleted by hand from the shared database, counts in
  `docs/plans/f4.24-bullmq-worker.md` §16.
- **Filed:** `F4.128` (every API process starts the same five loops, so
  `api-replica` runs each twice — Q5 kept the sweeps in `api`), `F4.129`.
- **Unblocks:** `F3.11` (Wave 1, P1) and `F3.12` (Wave 3, P1) on the board;
  **`F3.11` took it up the same day** — see the `F3.11` entry below;
  `F3.13`/`F3.14` follow `F3.12`. **`F3.12` does not start before Redis is
  authenticated** (Amendment 2 — `--requirepass` is its gate). The ADR 0041
  dispatch follow-up is now possible and still has no row.

### Phase 6 — Premium visuals (~3 weeks)
- **Status:** pending
- **Graduates:** Three.js Control Room 3D only.
- **Highlights:** GLB/GLTF model of the SMOC control room, live data
  bound to 3D screens, alarm indicators, and clickable zones/assets that
  navigate back to existing 2D screens.
- **Explicit deferral:** AI Copilot / chatbot is not part of this Phase 6
  plan. *(Since 2026-10-10, ADR 0099 promotes a site-wide copilot for the
  four administrator roles only, as rows `F3.85`–`F3.87`, all built by
  2026-10-16; operators and viewers stay without one.)*

#### Phase 6 Sprint A — 3D feasibility
- **Status:** pending
- **Goal:** prove Three.js fits without rewriting the React app.
- **Deliverables**
  - Choose the 3D integration approach.
  - Add one isolated 3D route/page.
  - Load a placeholder room scene or simple model.
  - Bind a few live KPIs to 3D labels/screens.
- **Exit criteria:** a prototype 3D route renders acceptably and consumes
  existing live data without destabilizing the current UI.

#### Phase 6 Sprint B — 3D control room MVP
- **Status:** pending
- **Goal:** make the 3D control-room view demo-worthy.
- **Deliverables**
  - Control-room scene.
  - Live status panels.
  - Alarm indicators.
  - Clickable zones/assets that navigate back to existing screens.
- **Exit criteria:** the 3D view can be used in a demo to show live status
  and drill back into established 2D operational screens.

#### Phase 6 Sprint C — 3D polish
- **Status:** pending
- **Goal:** make the premium visual layer stable and presentable.
- **Deliverables**
  - Performance tuning.
  - Loading and error states.
  - Browser compatibility check.
  - Demo script update.
- **Exit criteria:** the 3D view runs smoothly enough for the target demo
  machine and has clear fallback/loading behavior.

### Phase 7 — Compliance (~2 weeks)
- **Status:** pending
- **Graduates:** NERSA / ISO 50001 / Eskom internal audit reports.
- **Highlights:** report templates, retention policies enforced at the
  hypertable level, signed audit exports, ASVS Level 3 review of the
  command and audit modules.

---

## Crosswalk — `AGENTS.md` §6 ↔ phase

| §6 item | Graduates in |
|---------|--------------|
| Multi-tenancy, RLS | Phase 3 |
| Keycloak / OIDC / MFA / SSO | Phase 1 |
| Real protocol adapters (BACnet, Modbus, SNMP, OPC-UA, MQTT) | Phase 2 — MQTT promoted for one RTU (ADR 0007); the `IngestAdapter` **interface, its host and the MQTT adapter** are promoted (ADR 0016 §6 commit 2); each *further* protocol implementation still needs its own ADR; Modbus TCP is built (ADR 0141, F1.2, 🔵 until the bench read); BACnet/IP is built (ADR 0143, F1.3, 🔵 until the real-device read) |
| EMQX broker | Phase 2 |
| Redis cache and pub/sub | Phase 1 — pub/sub promoted (ADR 0002); **the BullMQ job queue and `worker` process promoted 2026-09-11 (ADR 0063, `F4.24`)**; caching still unpromoted |
| MinIO / object storage | **Promoted 2026-09-15 (ADR 0066, `F3.3`)** — the S3 client, MinIO in compose and `bms.asset_images`. Still unpromoted: presigned URLs, multipart, thumbnails, the orphan sweep, KES/TLS in compose |
| Two-way commanding with approval workflow | Phase 4 |
| Audit hash-chaining | Phase 4 |
| Maintenance / work orders / rule-engine UI | Phase 5 |
| Energy reports (PDF/XLSX) | Phase 5 |
| Three.js Control Room 3D | Phase 6 |
| AI Copilot | Administrators only: promoted by ADR 0099 (2026-10-10), rows `F3.85`–`F3.87`; not in the Phase 6 plan; still out for operators and viewers |
| NERSA / ISO compliance reports | Phase 7 |
| Docker, Kubernetes, CI/CD, Prometheus / Grafana / Loki | Phase 1 |

When a phase opens, the corresponding row(s) above flip to "in
progress" and the matching items move out of `AGENTS.md` §6 into the
active rules.

**This crosswalk is phase-shaped; current delivery is not.** Wave 0/1 work runs
off `docs/BACKLOG.md` against the loop in `docs/build-operating-model.md`, and
lands via ADRs that cut across these phase rows. When the two disagree, the
ADRs and `docs/BACKLOG.md` are authoritative — this table describes the
original plan, not the current board.

### `F3.11` — scheduled rule evaluation on the worker (ADR 0064) ✅ 2026-09-11

**The queue's first real consumer.** One fleet-wide `rules-sweep` repeatable
job on the worker evaluates every enabled, published rule each
`RULE_SWEEP_INTERVAL_MS` (default 60 s, floor 10 s, ceiling 1 h, fail-closed:
a value outside the range is a `QueueConfigError` and the worker exits 1).
Until this row a rule was evaluated only when telemetry arrived for its point
(the streaming engine, which never sees a dead meter and never evaluates a
`time_window` rule) or when a human pressed "Evaluate now". The gap
`docs/zoho-iot-gap-analysis.md` records as *"Scheduled/cron evaluation —
Missing — Priority High"* is closed.

**It takes the streaming engine's write policy, not the button's** (ADR 0064
decision 5): a `bms.rule_executions` trace and a notification dispatch only
when a new alarm is actually raised, so a quiet plant grows neither table;
`raisedBy: "rule_sweep"` in the trace tells an operator which path fired;
`last_evaluated_at` is one `UPDATE … = ANY($1)` per organization, with
`updated_at` untouched.

**The broadcast became cross-process on the way** (decision 4). `AlarmRaiser`
now publishes `pg_notify('bms_alarms', …)` inside its own tenant transaction
and no longer calls the gateway; every API process runs `LISTEN bms_alarms`,
reads the alarm by id and emits `created`. That is what lets a worker-raised
alarm reach a browser at all, and it repairs an `api`/`api-replica` split that
predates this row for the `created` case. `F4.133` carries
`acknowledged`/`cleared` onto the same channel.

**Effort was estimated at 4 weeks and took one day.** The estimate predates
ADR 0063; the plan's closure walk found that the worker fence forbids five
*module* files by path while the services themselves reach none of them, so no
service moved and the work was two provider-only carves plus the sweep.

**Three gates caught what the cheaper ones could not**, and each is recorded
in `docs/BACKLOG.md` §1b: the running stack found a dependency-injection hole
(`NOTIFICATIONS_CONFIG` unexported by the new carve) while `pnpm build`,
`typecheck:tests` and 3116 passing tests were green — a Nest module graph is
not a type; the full suite found two cross-suite defects invisible to a
filtered run (an FK race on committed fixtures, and a Postgres `40P01`
deadlock between two long-transaction fleet walkers whose savepoint rollback
erased a fire-and-forget ledger row); and the reviews found one High (the same
DI hole) and two Lows, one of which — a replayed `NOTIFY` re-emitting a
cleared alarm as `created` — is now guarded by the read-back's `clearedAt`.

**Measured on the stack, not asserted:** a sweep every 60 s over 289 rules in
~290 ms; both `/health` surfaces carrying `lastRuleSweep`; a breaching sample
raised on the worker, deduped on the next sweep, and counted by the API's
gateway; nothing raised in 200 s with the worker stopped, and `/health`
`degraded`; worker Postgres backends `bms_fleet` + `bms_tenant` and no
`bms_auth`. CI: 512 files, 3133 tests, no skipped gate. The one number still
owed — the T0+60 min quiet-plant row counts — was voided when the local
Postgres container was stopped mid-window; `F4.134` carries what the outage
revealed instead: a sweep that cannot reach the database fails every retry
while `GET /health` still reads `ok`.

### `F4.59` — `telemetrySource` moves with `ingest_enabled` ✅ 2026-09-12

**Two writers, one point.** The seed maintained an invariant the whole
telemetry path depends on — an RTU is `mqtt` on both `rtus.source_type` and its
assets' `meta.telemetrySource`, or on neither — because `apps/sim` skips
exactly the assets marked `mqtt`. The admin screen did not: nothing under
`apps/api/src` wrote `telemetrySource` at all. Enabling an RTU in the UI left
its assets on `catalog`, so the simulator kept writing them while ingest wrote
them too — two producers on one `(time, asset, point_key)`, resolved by
whichever upsert landed second. Silent data corruption, not a visible failure.
Disabling one left the assets on `mqtt` and the points went dead.

`RtusAdminService.update` now moves them in the **same transaction**. The owner
chose that over deriving the value from a view, which is the better fix and a
schema change wanting its own ADR.

**The naive fix made one case worse, and the guard for it was wrong twice.**
Handing assets to ingest unconditionally strands the ones whose RTU cannot bind:
they leave the simulator and ingest never takes them. The first guard tested
`source_type !== 'catalog'` — but the enum has three members and
`packages/shared/src/ingest.ts` records that `simulator` and `catalog` both
have no adapter. On the seeded fleet that mistake covered **44 RTUs owning 99 of
the 147 attached assets**, the largest group. The shipped gate is positive
membership in `INGEST_PROTOCOLS`, or a `rtu_connection_configs` row, so a fourth
source type that gains an adapter is handled with no edit.

**What the reviews added.** The security pass settled tenancy by execution
rather than argument: a rolled-back `bms_tenant` probe attached a foreign asset
to the RTU and showed the write **silently skips** it — no cross-tenant write is
possible, so the explicit organization predicate is defence in depth. The audit
row now records `assetsMoved`, the count only.

**Still open:** `F4.137` (no constraint makes `assets.rtu_id` respect the
organization; closed 2026-10-18, PR #890) and `F4.138` (the gate reads the location's organization while
the write uses the RTU's; closed 2026-09-27, PR #607). `F4.139` and `F4.140` closed 2026-09-16 (PR #461,
next section).

### `F4.139` + `F4.140` — one `telemetrySource` predicate, four writers ✅ 2026-09-16

**The invariant `F4.59` closed at the RTU end is now closed at every asset
end.** `F4.59` moved `assets.meta.telemetrySource` when `ingest_enabled`
flipped, and left its predicate inline. Three other paths set `assets.rtu_id`
without writing the key: the admin asset create/update (`F4.139`), the
onboarding commit (`F4.140`) and — found by the correctness review, fixed here
on the owner's ruling — template instantiation, which inserted a whole batch
with `rtu_id` and no `meta`. Each left the simulator and the ingest host with
opposite defaults for an absent key, so both wrote the same points.

The predicate now lives once, in `apps/api/src/admin/telemetry-source.ts`:
ingest enabled **and** (the declared source has an adapter **or** a
connection-config row exists) → `mqtt`, else `catalog`. Positive membership,
not exclusion — `F4.59`'s first draft tested `!== "catalog"` and would have
handed 99 simulator assets to a host that never binds them. The read runs on
the caller's tenant transaction; the merge keeps the caller's bag and the
derived value wins.

**Three rulings, one review finding, one gap the tests found.** Detach leaves
the stored value alone; the asset audit payloads carry the stored value; an
onboarded non-ingest asset carries an explicit `catalog`. The security
review's Low — a caller could set `telemetrySource: "mqtt"` on an asset with
no RTU and silence the simulator — is fixed by stripping the caller's key on
that branch while the stored one survives. And a dropped null guard survived
fifteen cases, which is why A15 exists: a mutation that survives is
a missing test, not a passing one.

**Verification.** 45 new or refactored cases across six files, one claim per
`it()`, every mutation named with the case it reddened; the full
`pnpm test:coverage` gate green against the compose database. Browser layer
N/A (no `apps/web` change). API response shape unchanged (ADR 0030 N/A).

### `F4.55` — the probe aggregate's refresh policy ⬜ still open

**A regression guard shipped; the row did not close.** `0a208935` adds
`assertProbeAggregatesCarryNoRefreshPolicy`, because the deadlock the row
describes is **not reproducible against committed code**:
`add_continuous_aggregate_policy` appears in three commits repo-wide and none
put one on a probe, and the live database carries exactly four policies, all
`point_values_*`. Option (a) is already how the file works.

The provenance holds, so the row stays open rather than closing on a fix that
fixed nothing: PR #130 is `feat(f2.6)`, merged 2026-08-22, and the row says the
wedge happened *during* that work. The incident and its measured detail are
real — 16 minutes of mutual blocking, 59 backends queued, a silently wrong
`energySummary` of 200.76 against a raw 208.58. Only the cause is misassigned.
If it recurs, look at the teardown contending with the **production** refresh
jobs, which options (b) and (c) address and (a) does not.

### `F4.60` — `rtus.rtu_code` is unique fleet-wide where it is set ✅ 2026-09-12

**A routing key that could not route.** ADR 0016 §3 names
`bms.rtus.rtu_code` the ingest host's `deviceKey` — "the existing routing key,
named" — and the column carried no unique constraint. The `F1.7` review filed
the consequence as duplicate `stale rtu=<code>` lines and a loose
topic-attribution `Set`. Measured in the source, it is worse:
`bindings.ts:644` **merges** the point targets of both RTUs under the one key,
so a payload from either device writes **both** RTUs' assets on every shared
`source_data_key`. Telemetry attributed to a station that never sent it.

Migration `0071` adds `rtus_rtu_code_idx`, and both write paths now answer the
resulting `23505` instead of letting it become a `500`: `409` on the admin RTU
routes, and the existing per-field `400` on the onboarding commit.

**The key is global, and ADR 0016 Amendment 7 records why**, because it is the
opposite of the direction ADR 0043 decisions 6 and 7 moved two other identity
keys. `BINDING_QUERY` carries no `organization_id` filter — the ingest host
reads the whole fleet — so a per-tenant key would leave two tenants on one
broker merging each other's telemetry. A `rtu_code` is not an operator-chosen
name like `GW-01`; it is the identifier a device puts on the wire, and for the
PHE fleet it is the station's IMEI.

**The row's own specification was wrong twice, and both corrections were
measurements rather than arguments.** Its predicate, `WHERE rtu_code IS NOT
NULL`, would make two *cleared* RTUs collide — `bindings.ts:414` reads `''` as
*no code*, and `''` is the only way a PATCH can clear the column. And the
`'' → NULL` backfill had to run **outside** the `SET ROLE bms_owner` bracket:
under `FORCE ROW LEVEL SECURITY` that role sees 0 of 56 rows and the statement
reports `UPDATE 0`, normalising nothing, silently.

**The first index migration in this repo with a live-enforcement gate.** Its
two precedents assert the `.sql` text and stop, which cannot tell a written
migration from an applied one, nor a `UNIQUE` index from a plain one. A
negative control alone would not have gated it either — "a duplicate is
refused" is true under every predicate this item considered, including the two
that are wrong — so two positive controls carry it, and mutating the live index
to the row's own predicate reddens the `''` one alone.

### `F4.123` — what `E8.2` actually waits on ✅ 2026-09-16

**A ruling written back into the board, not code.** `F4.123` was raised on
2026-09-10 because `E8.2` (automated backup and recovery) showed an empty
`Depends` cell while the repository had neither a scheduler nor a backup
destination, so the board offered it as ready by an empty cell rather than by
a ruling. By the time the row was picked, both capabilities had landed: `F4.24` (BullMQ worker,
2026-09-11) and `F3.3` (MinIO, 2026-09-15).

The owner ruled the first of the row's two admissible outputs: `E8.2` depends
on `F3.3` and `F4.24`. The backup runs as a scheduled worker job, ships to a
new S3 bucket through the `F3.3` client, and is encrypted with a key that the `E8.4` key resolver
(ADR 0062) selects, so no second backup key is invented. `E8.4` itself is not
a dependency: its one open item is the MQTT password fallback, which the
backup key does not use. A compose-level `pg_dump` into a host volume was
offered and rejected because it leaves no off-host copy and no path to one;
the S3 endpoint is that path once it points off the host. `E8.2` stays ⬜ and
dependency-clear, and a `GATES` entry now holds it for its own ADR, so the
board shows it as gated rather than ready.

**The security review of the ruling handed four questions to that ADR**, each
verified against the code rather than argued: the key window holds two
versions, so a retention longer than two rotations orphans dumps; the rotation walk
reaches two credential tables and not a bucket; the resolver has no purpose
parameter, so one key would cover both a dump and the ciphertext inside it;
and CI sets no key, so the restore drill must make its own. The `E8.2` row
carries them in full.

### `F3.2` — per-asset default dashboards instantiated from an asset template (ADR 0067) ✅ 2026-09-17

**The row five template ADRs pointed at.** ADR 0015 made `asset_type` *"the
axis `F3.2` groups by"*; ADR 0019 authored `content.dashboards` and said the
materialisation *"needs its own gate"*; ADR 0047 declined to spend that gate
inside `F3.1e`; ADRs 0048, 0049 and 0052 each named `F3.2` the owner of
instantiating a template dashboard into `bms.dashboard_widgets`. No §5 entry
existed, so [ADR 0067](adr/0067-per-asset-default-dashboards.md) was drafted
and ruled in-session on 2026-09-16, one question at a time. PR
[#463](https://github.com/GhochangFu/EMS/pull/463).

**What ships.** `bms.dashboards` gains an asset scope and an asset-template
version stamp (migration `0073`, a three-way scope check, two stamp checks, the
tenant policy re-created with five parent legs). A template's views
materialise into dashboard, widget and point rows for each asset — inside the
asset-instantiation transaction after the rule seed, and through
`POST /admin/asset-templates/:id/default-dashboards`, which backfills pinned
assets in chunked, resumable transactions and skips the ones already stamped.
Every one of the 27 stock classes gains an `overview` view, gated at build time.
The dashboards list shows `Asset · <code>`; a published template carries a
*Create default dashboards* action with its report; the instantiate dialog
shows a result line, the first surface `ruleCount` ever reached.

**Seven owner rulings**, three at the gate (materialise rows; both triggers;
stock content), three at the plan (`assetCode` on the summary DTO; the result
line; no `stockVersion` bump) and one at review (the chunked backfill — the
8,000-row bound had made the route a dead end above 889 assets). **Four
reviews, none blocking, every finding applied**: the PATCH that kept a stamp
when the asset moved; RLS and CHECK refusals surfacing as 500s; a location
arm that trusted `assets.location_id` without proving its organization; a
repeated point key that would have hit a unique constraint on every
instantiation; a backfill that reported `created` having written nothing; a
batch-bound control whose fixture failed before the bound.

**Verified on every layer** — the full gate with the database, Redis and
object storage set (565 files, 3810 tests, no skips); the migration's recorded
hash equal to the file's; a cold start on an empty volume; API probes from
the logged-in SPA tab; a `browser-verifier` pass on the new bundle. The
`chore(agents):` sweep is owed separately and touches the status line and §2
only — `F3.2` is not a §6 item. `F3.31` unblocks; `F3.45` follows this row on
the stock catalog files.

### `F3.31` — operator-facing Assets browser (ADR 0068) ✅ 2026-09-17

PR [#466](https://github.com/GhochangFu/EMS/pull/466). A read-only
`/asset-browser` route under *Operations*, open to every authenticated user
within `readableAssetIds`: a table of Code · Name · Site · Domain · RTU ·
Source · Active with text, domain and site filters, and a side panel that
shows the asset's health and its `F3.2` default dashboards as viewer links.
`GET /assets` gains six static columns and `GET /dashboards` gains
`assetId`. No schema change, no new package.

**Eight rulings**, five at the gate (nav placement now, moving with the §5
navigation-IA decision; a new route over a scoped editor view; static
columns over a batched band read; `assetId` on the query over a client
filter; no role predicate) and three later — `templateId` on the row, an
organization predicate on the `rtus` join (security review), and the route
name: **`/assets` is Vite's build directory**, and the §4.6 browser pass
found nginx answering 301 → 403 for it. That last one is the reason the
browser layer exists as a gate; no jsdom test could have seen it.

**Verified on every layer that applies** — CI green; API probes from the
logged-in SPA tab on the rebuilt images; a browser pass on the new bundle.
Database is N/A. The `chore(agents):` sweep is owed separately and touches
the status line and §2 only — `F3.31` is not a §6 item. No row depends on
it.

### `F3.44` — a read-only viewer for stock dashboard-template entries ✅ 2026-09-17

PR [#471](https://github.com/GhochangFu/EMS/pull/471), sweep
[#472](https://github.com/GhochangFu/EMS/pull/472). The stock card on
`/admin/dashboard-templates` showed one summary line and one Import button
per entry; nothing let an administrator read an entry's widgets before
importing it. A View link per entry now opens
`/admin/dashboard-templates/stock/:code`, which renders the entry through
the same `DashboardCanvas` and `WidgetEditor` the authoring page uses, with
`editable={false}`, and carries Import (behind `mayAuthor`) that lands on
the new draft. Web-only; no ADR (ADR 0049 decision 3 already rules the
catalog read-only).

**The decision differs from `F2.14`**: every header control on the detail
page is status-gated, so no synthetic status is safe and no adapter is
built — the shared seam is `WidgetEditor` itself, moved to
`components/dashboard-templates/`. **Four rulings**, all as recommended:
View for every master-data role (the server admits `location_admin`),
Import navigates, the `sources` gap is row `F3.61`, the subtitle count is
derived.

**Verified on every layer that applies** — CI green on both PRs; the full
suite with the compose database; three mutations and a three-way red on the
guard; the browser as `admin` (7/7, a real Import and its cleanup) and as
`location_admin` (claim 7). Database and API N/A. The post-merge sweep
found the stock card rendering a raw error body and a false binding count,
fixed in #472. No `chore(agents):` line is owed. Unblocks `F3.61`.

### `F3.45` — water, STP and ETP stock templates rebound to the E5.1 codes ✅ 2026-09-17

PR [#469](https://github.com/GhochangFu/EMS/pull/469). The three water
stock dashboard templates bound `flow_rate`, `ph`, `cod` and
`dissolved_oxygen` at eight sites — four keys no vocabulary holds, so every
one of those widgets resolved nothing. The sites now bind the six `E5.1`
codes (`raw_water_flow_klh`, `treated_water_flow_klh`, `influent_flow_klh`,
`aeration_do_mgl`, `neutralization_ph`, `effluent_cod_mgl`), the tile
labels match the seeded units, and the `f3.38` allowlist that exempted the
four is deleted rather than emptied — an empty list with a passing clock
gates nothing. No ADR: ADR 0040 decision 2 already ruled the vocabulary.

**One ruling** (`pump-house` → `treated_water_flow_klh`) and **one recorded
consequence**: a v1 plant is one asset holding one role per group, and each
entry binds two roles, so the other role's widgets report `unresolved` —
reported, never silent, until `F2.10`'s train. A new integration pair
instantiates the shipped `stp-overview` against a real `aeration` member
and proves `bound`, which the text scan cannot.

**Verified on every layer that applies** — CI green; `f3.38` and the pair
mutation-run; the database layer on the running stack. The API layer is
**not verified**: the image build was killed for memory, and the catalog is
a compile-time constant, so the served value follows the built commit.
Browser N/A. The post-merge sweep found one Low in the pair's `afterAll`
and three prose defects, fixed in the closure PR. No `chore(agents):` line
is owed. Unblocks nothing. The demo still shows every water stock widget
`unresolved` — the seed creates no water asset; that is a candidate row.

### `F3.34` — the asset-group dashboard scope, authorable by `admin` and `organization_admin` ✅ 2026-09-17

PR [#475](https://github.com/GhochangFu/EMS/pull/475), sweep
[#476](https://github.com/GhochangFu/EMS/pull/476). The row was created at
`F3.1d`'s plan as *the `asset_group_admin` authoring path*, with a threefold
refusal inventory. Re-read from source at its step-2 gate, that inventory
was half stale: `GET /admin/asset-groups` exists since `F3.37`, and
`canManageDashboard` already admits the role on the group and asset arms.
[ADR 0047](./adr/0047-configurable-dashboards.md) **Amendment 5** ruled B of
four: the `assetGroup` scope kind renders for `admin` and
`organization_admin` only, fed by the existing endpoint, with **no
permission moves**; Amendment 2 ruling 2's promise for `asset_group_admin`
describes the API and its UI path is the new row `F3.63` (⚠ ADR first).

**What it fixed on the way**: the edit page and the duplicate dialog
prefilled an asset-group dashboard as *organization* and re-saved it
organization-wide. Three pure helpers replace nine `kind` switches; the
PATCH sends both scope columns explicitly and its spec matches the body
exactly so `assetId` can never enter it. Two API proofs added, no API
source change: `location_admin` is refused the group arm, and a foreign
`assetGroupId` is refused by RLS on create and update.

**Verified on every layer** — CI green on both PRs; the full suite with the
compose database; every named mutation killed; the browser as `admin` (5/5,
a real create, rename and duplicate, read back as `bms_fleet`) and as
`location_admin` (no option, the `Location` radio as control). None N/A.
The sweep found two gates that did not gate and CI found five racing
waits, all fixed in #476. No `chore(agents):` §6 line is owed. Unblocks
`F3.63`.

### `F3.63` — the `asset_group_admin` dashboard authoring path ✅ 2026-09-18

PR [#479](https://github.com/GhochangFu/EMS/pull/479), sweep
[#480](https://github.com/GhochangFu/EMS/pull/480). The row Amendment 5
deferred out of `F3.34`. Rebuilt from source at its step-2 gate, the
refusal inventory was six surfaces, not the row's three: `AdminRoute` (the
SPA's only route guard), the two Manage/Edit links, the scope predicate,
and three master-data reads the builder calls — `GET /admin/locations`
(never named), `GET /admin/asset-points` (three throws, not one) and
`GET /admin/asset-groups`. [ADR 0047](./adr/0047-configurable-dashboards.md)
**Amendment 6** ruled A of three: the path opens **beside** the master-data
boundary, not through it — `isMasterDataRole`, `requireMasterDataUser`,
`canManageAsset`, `canManageDashboard`, `AdminRoute`'s membership and every
`/admin/*` read gate are not edited. A second ruling gives the editor a
read-only `asset` arm for ADR 0067 dashboards, which prefilled as
*organization* before.

**What it built**: `DashboardAuthorRoute` on `canAuthorDashboards` on the two
builder routes; `GET /assets/:assetId/points` gated on `canReadAsset`,
returning a five-field picker DTO (the security review found the admin
projection carries ingest wiring no non-admin route exposes); the group
option for the role from `/auth/me` (which gains `organizationId`); an
asset→points chain in the picker; the three callers' reads forked by role.
The scope model's `asset` kind omits both columns from the PATCH.

**Verified on every layer** — CI green on both PRs; the full suite with the
compose database; every named mutation killed; the browser as the role
(11/11 — a real create with zero `/admin/*` requests, read back as
`bms_fleet`), as `location_admin` and as `admin`. N/A only the asset line
in a browser (no seeded row has `asset_id`; held by jsdom). Two root
fixture gates bit the new spec, which now owns its rows. The browser run
found a display defect (a disabled placeholder shows option 1 on a foreign
row); the sweep found three more the four pre-merge passes missed — the
dialog without the scope gate, an `admin` regression on a deactivated
location, and a false-green route scan — all fixed in #480. No
`chore(agents):` §6 line is owed. Unblocks nothing.

### `F3.62` — `Delete draft` leaves the deleted dashboard template's page ✅ 2026-09-18

PR [#483](https://github.com/GhochangFu/EMS/pull/483), squash `bc7f281f`.
Created 2026-09-17 from the `F3.44` browser pass. `deleteM.onSuccess` on
`dashboard-template-detail-page.tsx` only invalidated the list query, so after
a successful `DELETE` the SPA stayed on the deleted row's URL with the draft
still in the header from the cached row, and the next lifecycle click
answered 404. The handler now navigates to `/admin/dashboard-templates`, as
the twin `asset-template-detail-page.tsx` has since `F3.36`. No ADR: web-only,
no contract, no dependency.

**Verified**: two jsdom cases on a probe route, each red on its own mutation
(the landing case without the `navigate`; the refused-delete case with the
`navigate` outside `onSuccess`); `tsc` exit 0; three reviews, no findings.
Database and API N/A; browser skipped — the probe route holds the claim. One
nit on record, shared with the twin page: the cached detail query survives a
delete for one refetch round trip on a browser Back. Unblocks nothing.

### `F3.43` — the chart legend names the asset (ADR 0069) ✅ 2026-09-18

PR [#486](https://github.com/GhochangFu/EMS/pull/486), squash `a3cb6f4f`; the
guard fix it surfaced, [#485](https://github.com/GhochangFu/EMS/pull/485).
Created 2026-09-02 by the §4.6 browser pass on the Sheet 02 demo dashboard:
`widgetDataFor` named every series `pointKey`, ECharts keys the legend by
name, so five breakers' `kw` collapsed into one legend entry.
[ADR 0069](./adr/0069-chart-legend-asset-label.md) ruled four questions as
recommended: `assetCode` (`varchar(64)`, required) on the widget point DTO,
riding the `bms.assets` join `resolveBoundPoints` already made for its
organization predicate — no second fetch; a series is always
`<assetCode> · <pointKey>` through a named `seriesNameFor`; the inspector
labels stay as they are.

**What the reviews caught**: a second producer of point rows — the
section-template instantiate read-back, parsed from `unknown`, so the
compiler said nothing and every instantiation with resolved bindings
answered 500 after committing. Replaced by `resolveBoundPoints`, which is
also the tighter read. The ADR now says: enumerate producers by the parse
call, not by the literal.

**Verified on every layer**: four named mutations; the full suite with the CI
env (579 files / 4038 tests); the compose database for the three API suites;
the browser on the rebuilt images — the live legend read five distinct
`<code> · kw` names where the row measured five copies of `kw`. Database
N/A. Post-merge sweep clean. Unblocks nothing.

### `F3.61` — the dashboard-template `WidgetEditor` renders and edits a widget's named metrics ✅ 2026-09-18

PR [#489](https://github.com/GhochangFu/EMS/pull/489), squash `4d870035`.
Created 2026-09-17 at the `F3.44` plan gate. `WidgetEditor` rendered
`bindings` only, so a metric-catalog widget read as a widget with an empty
Bindings list on both the authoring page and the stock viewer. It now carries
a **Named metric** block mirroring `WidgetInspector`'s — the list by catalog
label, a remove control and `MetricSourcePicker` reused unchanged — gated on
the type's source cap and on the other binding kind being empty. No ADR: the
catalog is code and the picker fetches nothing.

**Amendment 1, ruled in at the plan gate.** The template write path had none
of the dashboard write path's cross-field rules and instantiation copied
`config` and `sources` verbatim. The owner folded that gap into the row: the
template contract now refuses a widget carrying both kinds, a source whose
shape the type cannot draw, more sources than the cap, and a table column its
dataset does not declare — reading `WIDGET_SOURCE_SHAPES`,
`WIDGET_SOURCE_CARDINALITY` and `METRIC_CATALOG`, pinned by a repo scan. No
binding minimum (ADR 0049 decision 6). Effort 1–2 → 3.

**Verified**: 468 files / 3302 tests; the four violator queries on the compose
database at 0 rows each; the DB-live suites for the template module 20/20;
`browser-verifier` 9/9 on the rebuilt bundle including the live 200 at zero
sources and the instantiated builder's refusal without a dataset; CI green as
the DB-live full gate after the local run was memory-killed. Three reviews:
compliance and security clean; code review five test-quality findings, fixed
in-row. No `chore(agents):` line is owed. Unblocks nothing.

### `E4.1` — the sustainability metrics engine, umbrella and three children (ADR 0070 + Amendments 1–2) ✅ 2026-09-20

`E4.1a` ⭐ (#492, #493, 2026-09-19), `E4.1b` (#497, #498, 2026-09-19) and
`E4.1c` (#502, #503, #504, 2026-09-20). Gated 2026-09-18 by
[ADR 0070](./adr/0070-sustainability-metrics-engine.md), drafted and ruled
the same day: the row's original cell asked for savings baselines, carbon
factors and downtime deltas "as derived tags", and the gate found the calc
grammar had no node for a stored scalar and none for a time window. The three
children are those two grammar extensions and the content that waited on
them — `bms.calc_parameters` and the `$key` reference (`E4.1a`), rolling and
calendar windows over the continuous aggregates with `bms.locations.timezone`
(`E4.1b`), and `E4.1c`: the Rand tariff absorbed into a parameter with
`bms.organizations.currency`, and forty-nine `bms-calc-v3` sustainability
points across nineteen stock entries that empty twenty-five records from the
deferral ledger. Each child's closure record is in
[`BACKLOG.md`](./BACKLOG.md); the twelve `E4.1c` plan-gate rulings and the
three overturned recommendations are in ADR 0070 Amendment 2.

**Three things belong here, about method.** A row's own inventory of what
the grammar cannot express was half stale by the plan gate — the plan
re-derived it from the ledger's lists, not from the ADR's example list, and
the owner widened the scope to everything expressible (Q6); the ledger's
totals were then derived from the lists by the implementer and recounted by
three reviewers. Every layer paid for a run, not a read: a seed module that
typechecked failed on first execution (`inconsistent types deduced`), a
DB-gated stock-import suite that no implementer ran carried stale version
pins into two PRs until the full suite found them, and the compose count
`642` the plan repeated everywhere was `636` on a cold start. And the
post-merge sweep class recurred: a fix applied in one PR's modules (the
`window_empty` sentence, the `minCoverageRatio` claim) had siblings in the
other PR's.

**Verified on every layer, three times.** Full suite 4299 / 4413 / 4477
passed; fourteen reviews across the three PRs; the compose database
(`0076` hash-matched, the seed row, 642 point keys); the source API on `:4001`
in both directions (the tariff, the two-currency dash, every stock import at
201, the feeder and the pump swept live); `browser-verifier` 5/5 + 5/5 + 4/4
with no screenshot. Post-merge sweep #505: no behaviour defect, a test
claim that named a guard the row does not have. **Unblocks `E4.2`, `E4.3`
and `E1.6`.** Ships no Water
Recycle % or Operational Efficiency % formula — B14 is still the client's.

### `E4.2` — sustainability and benchmarking dashboards (ADR 0072) ✅ 2026-09-23

Four pull requests on one ADR and one plan: #519 the read path (squash
`bb598dc6`), #520 its post-merge sweep (`ca3ef9fc`), #521 the content and the
surface (`b9d6e645`, thirteen commits), #522 its post-merge sweep (`542884cb`).
Gated 2026-09-22 by
[ADR 0072](./adr/0072-sustainability-and-benchmarking-dashboards.md), drafted
and ruled the same day; seven questions, all ruled as recommended, and an
eighth (Q7) found from source after the first six.

`sustainability.total` and `sustainability.by_location` are the first
`METRIC_CATALOG` entries that carry fields on their write schema —
`{ pointKey, aggregate }` — so `bms.dashboard_widget_sources.params`, stored
since ADR 0047 and read by nothing, now has a reader. Each resolves the latest
sample per carrying asset inside a freshness bound (three times a scheduled
derived point's interval, a flat fifteen minutes for a measured one) and
answers a `coverage { fresh, carrying }` figure the tile renders as
`n of m assets` and the benchmark table as `n/m`. On top of that: fourteen new
point keys, twelve calendar-window stock rows on eight classes,
`sustainability-overview` at `stockVersion: 2` with eighteen widgets,
`GET /dashboards?section=`, and the *Sustainability* sidebar entry with its
entry route. ADR 0072 decision 1 also amends ADR 0049 with an
**organization-wide instantiate arm**: a section template could previously
reach only an asset group, which made the enterprise view unreachable.

Migration `0079` was needed and the plan said none — `0054` had frozen the
`dashboard_widget_sources.catalog_key` CHECK to five keys. PR 2 needed none,
verified from migration history rather than from the dev database.

Eight reviews across the four PRs, and the two post-merge sweeps still found
what the pre-merge passes missed. PR 1's sweep: `unit === ""` read as "this is
money" when 247 catalog codes carry `""`, and `carrying` counting inactive
assets on three of four scope arms. PR 2's pre-merge review: five gates green
but dead, including a floor left at slack that its own comment said to raise,
and nothing pinning which point key each of the fourteen tiles binds. PR 2's
sweep: a calendar-window `sum` is `mean(observed) × every hour of the period`,
so a partial outage reports a whole period while the asset still counts as
fresh — the 24 water `sum` codes now say *estimated over the whole period*, and
the guard itself is the new row `E4.4`.

Verified against the running stack on a local-auth API built from the branch,
the container being OIDC-only: import 201, publish 200 (which runs the
point-key check over all fifteen bindings), organization-wide instantiate 201
with all three scope columns NULL, `electrical-overview` with a null group 400,
`?section=sustainability` exactly one instance and `?section=nope` empty, and
coverage `{0,50}` then `{1,50}` with a value after one inserted sample. Browser
N/A by gate — the extension runs on another machine. Ships no Water Recycle %
or Operational Efficiency % formula: B14 is still the client's. Unblocks
nothing on its own; `E4.3` waits on `E5.1`.

### `E4.4` — a coverage guard for a windowed `sum` (ADR 0070 Amendments 3–4) ✅ 2026-09-23

Two pull requests on one ADR amendment and one plan: #525 the gate (squash
`c24c6ceb`) and #526 the build (`bbca792e`, fifteen commits). The `E4.2` PR 2
post-merge sweep raised the row, and it was gated, built and closed the same
day. Four gate questions were ruled as recommended. Of the four plan
questions, three were ruled as recommended and one against the recommendation:
reword all nineteen catalog docblocks.

A window `sum` is `mean(observed samples) × every elapsed hour`. A meter
offline for ten days of a month therefore reported a whole month, and the
asset still counted as fresh. The sum now refuses `window_sparse` when less
than 90% of the elapsed window holds samples. Coverage is counted inside the
level statement the read already runs, so no statement is added. A `1d`
bucket counts a day, and every finer level counts clock hours. The guard sits
in `combineSegments`, so it covers every window `sum`: 49 stock rows, not the
44 the row named, and every client formula.

The code review found the one real defect. The planner splits the live-tail
hour between a `5m` segment and a `1m` segment, and each part counted only if
it held a sample itself. A fifteen-minute poller therefore refused early every
day on the `today` rows. The owner ruled that a shared hour is merged
(Amendment 4 item 1). The review also found the `1h` coverage unit gated by
nothing (S6 added) and a cleanup that skipped the re-materialize after a seed
failure.

Verified on the compose database: the sparse suite passed 11/11 and the E4.1b
suite 18/18. The branch image was deployed to `bms-api-1` and booted cleanly.
The live refusal on the stack is N/A by gate (owner ruling): no stack asset
carries a window-`sum` point. Browser N/A by gate. A `55P03` retry for
`materializeCompleteBuckets` is the new row `F4.149` (closed by `F4.71`). Unblocks nothing.

### `E4.3` — water balance and wastewater recovery (ADR 0073) ✅ 2026-09-24

Six pull requests on one ADR and one plan: #531 the role (squash `732bec9e`),
#533 its post-merge sweep (`d96a0004`), #534 the balance (`86612d51`, fourteen
commits), #535 its sweep (`397157dd`), #536 the demo water plant
(`a1da8399`) and #537 its sweep (`15138527`). Gated 2026-09-23 by
[ADR 0073](./adr/0073-water-balance-and-wastewater-recovery.md) (#530),
drafted and ruled the same day; seven questions, two ruled against the
recommendation. The plan's twelve questions were all ruled as recommended.

The gate found that the shipped Sustainability Overview double-counted water:
each water class summed its own inlet, so a series plant counted the same
water once per stage. Each asset now carries a water balance role (`intake`,
`discharge`, `reuse` or `internal`, migration `0080`), and an optional
`balanceRole` on `sustainability.total` / `by_location` narrows the sum to one
role. `sustainability-overview` v4 sets `intake` on its four water bindings and
adds a *Water balance by site* table on the new `water.balance` dataset
(migration `0081`): Intake, Reuse, Discharge, Consumed or lost = Intake −
Discharge, and coverage. Five water classes gained `outlet_kl_*` rows at stock
v5; the softener did not, because its totalizer resets. The ESKOM seed gained
a five-asset demo plant at CSMOC Gauteng on mirror templates, and the
simulator emits its flows for `WTR-` codes only.

The two later sweeps found what the reviews missed. The PR 2 sweep: a site
whose second intake meter could not report still answered a confident
`consumed`; it now answers `null`, like a stale discharge. The PR 3 sweep: the
seed moved every ESKOM water asset onto the simulator RTU on each boot, so an
admin's MQTT water meter went dark (owner ruling R3: `WTR-` codes only), and
an admin's own `DEMO-WATER-PILOT` template stopped the boot.

Verified on the rebuilt stack on boot day: `verifyHierarchySeed` exit 0, each
`WTR-*` asset writing only its own class's flows, and the API on the
local-auth `:4001` answering carrying 1 for `kl_today` with the `intake` role
and carrying 5 without it. The balance itself read one `CSMOC-GP` row with
`null` cells and `0/3`, because every volume row refuses as `window_sparse`
until a full `today` window exists. The balance numbers were checked the
same night, once the CSMOC Gauteng day (Africa/Johannesburg) had begun under
the running simulator: intake 204.52 KL, reuse 43.02, discharge 29.82,
consumed 174.70 (reuse not added), coverage `3/3`, matching the flows
(mean × elapsed hours); the STP as `discharge` read reuse `null`, discharge
72.85, consumed 131.67, `3/3` — the expectation written before the run.
Browser N/A by gate.
ADR 0073 Amendment 1 records fifteen corrections. New rows: `F4.151` (a
`WTR-*` code that already exists), `F4.152` (the builder notes for a role-less
water total) and `F4.153` (CI has no general check that refuses an edit
to a committed migration). Ships no Water Recycle % formula: B14 is still the client's.
Unblocks nothing.

### `F3.28` — domain dashboard parity with the client reference layout (ADR 0074) ✅ 2026-09-24

Three pull requests on one ADR and one plan: #542 the alarms rail (squash
`5fcb5b9f`), #543 the KPI deltas (squash `14094473`, unblocked by #544's
MinIO move, squash `7bf7e9dd`, once quay.io started answering 401), and #545
the class strip and page (squash `a42289e7`). Gated 2026-09-24 by
[ADR 0074](./adr/0074-domain-dashboard-parity.md) (#541), drafted and ruled
the same day; ten questions and one follow-up, ten ruled as recommended, Q1
answered outside its options — the light canvas stays the default and a user
light/dark switch becomes its own row, `F3.65`.

The row built the missing affordances on `/cr-overview`'s existing pattern
rather than a new page. Slice 1 composed the breach value into the alarm
text on write, added `state` and `assetIds` to `GET /alarms`, and replaced
the rules-based right rail with an Active Alarms rail plus severity summary.
Slice 2 added a `prior` value to `GET /dashboard/kpis` and a point-at-instant
read, giving `/` and `/cr-overview` "vs yesterday" deltas and icons computed
on the server, on each value's own live definition. Slice 3 added a
per-ADR-0049-role summary read, the class strip, the state legend, a
Diagram/List toggle over `BreakerTable` (extracted from `/cr-sld`), four Key
Parameters gauges and the capability footer.

ADR 0074 Amendment 1 records seven rulings the build needed: the `/` Total
load delta keeps decision 5's own-definition rule per tile, so a new site's
whole reading counts as growth, while `/cr-overview` keeps its separate
same-inputs rule; the role summary counts a group only when the caller can
read it, narrowed to readable locations for a scoped caller; inactive assets
are excluded from it; a null Key Parameters reading shows an em dash rather
than a dial at zero; a second `/ws/alarms` socket and four point keys shared
with `/cr-sld`'s tiles (and `MiniSld` and the live-critical subtitle) were
accepted as found; a bound query parameter made the role-summary read plan
every chunk until rewritten as a checked literal; and `worstSeverity` carries
`tone` beyond what the plan named.

Verified per slice on every layer named. Slice 1: suite 664/664 files green;
API on local-auth `:4001` and browser 11/11. Slice 2: suite 674/674 files
green; API 13/13 on local-auth `:4001` (the prior at exactly 86 400 000 ms
before `asOf`, scoped priors, the at-instant scope checks); database — the
hand-queried prior figures matched the API exactly; browser 10/10. Slice 3:
5874/5879 tests, one real failure (`integration-fixture-isolation`, fixed in
`a64f36fe`) and four load timeouts, all five files passing alone at 89/89;
API 11/11 on local-auth `:4001`; database — offline both directions across a
35 s simulator stop; browser 8/8. No migration in any slice.

**Cascade:** no row lists `F3.28` in *Depends*. New row from the closure:
`F4.155` — the `/locations/:id` "Unacknowledged rows" hint is stale the same
way `/`'s was before slice 2 fixed it. `F3.65` and `F4.154`, raised at the
gate, are unaffected. `F3.28` keeps Wave `—`, per the ADR's own Consequences.
Owed separately: the `chore(agents):` sweep for ADR 0074.

### `F4.156` — a PHE user no longer sees the Eskom SMOC Control Room ✅ 2026-09-25

PR #550, squash `32f8de32`. Raised the same day from an owner observation:
`phe-admin` (`organization_admin`, PHEWB) saw the whole *Control Room 2D*
menu and could open every `/cr-*` page, which are the Eskom SMOC data-centre
control room bound to 43 `CR-*` assets at `RSMOC-WC`. No data leaked: every
server read the pages make filters by `readableAssetIds`, re-verified by the
security review. The owner ruled a control room for each organization as the
durable answer ([ADR 0076](./adr/0076-control-room-for-each-organization.md),
#549, rows `F3.66`–`F3.70`, `F4.157`) and this row as the interim gate.

The menu group and a new `ControlRoomRoute` on all seven routes now need at
least one readable `CR-*` asset in `GET /assets`, fail closed while the read
is pending, and apply the per-area asset-group rule on the route too. The
review fixes, each ruled by the owner, went further than the gate: the query
cache now clears whenever the session ends or the user changes, not only on
Logout, and `setSession` requires the OIDC id token, so the `/me` re-set can
no longer erase it.

Verified: web 1342 tests, repo 1125 (64 DB tests skipped), both type checks,
a mutation per spec; three reviews; browser on a branch-built container —
`phe-admin` 6/6, `admin` 5/5. Database and API N/A (web-only).

**Cascade:** `F3.70` lists `F4.156` and still waits on `F3.66` and `F3.67`.
No `chore(agents):` sweep is owed (compliance review).

### `F3.30` — System Status and Data Quality indicators (ADR 0075) ✅ 2026-09-25

PR #552, squash `65cb22ed`, one pull request on one ADR and one plan. Gated
2026-09-25 by [ADR 0075](./adr/0075-system-status-and-data-quality.md) (#548),
drafted and ruled the same day: nine questions, all ruled as recommended.
Data Quality measures asset freshness over any point key, not gap coverage
(no expected interval exists) and not the unmapped ratio (static); System
Status is the queue and storage health plus an inferred MQTT field-data
check, with a failed request standing in for the database; both sit in the
bottom status bar, clear of the open *Domain-first navigation IA* decision.

The row added `GET /api/v1/system/status` and a `SystemStatusIndicator`
beside the status-bar clock, polled every 30 s, with a 10 s timeout and one
retry (an owner ruling at review). It also moved the four `kw`-only
freshness tests — the location cards, their RTU rows, `/` Sites online and
the map's comm status — onto the ADR 0074 any-point 25 s rule through one
shared CTE; on dev about half the reporting assets have no `kw` point, so
the cards' fresh count had been under-counting by that much. Total kW did
not change.

ADR 0075 Amendment 1 came from the stack check, before merge. The real MQTT
devices report every 60 s, so under the 25 s window a healthy feed read 4–12
of 20 fresh and Data Quality would have shown about 20–60 % "Poor". The
status read now uses its own 150 s reporting window; the cards, `/`, the map
and the class strip keep 25 s, answering "is this reading live?" where the
status bar answers "is data arriving?". Errata 1 corrects the dev chunk
count to 64.

Verified: every unit test-first with a recorded mutation; integration
suites 96/96 against Postgres; web 1373/1373; both type checks. The local
full suite never completed — stopped for a rebase onto `F4.156` and then by
the harness for low memory — so CI was the gate, by owner ruling, green on
the merged head. Three reviews: compliance clean, one security Low and seven
code-review items fixed. Stack: the route answers 401/404 correctly on a
rebuilt container; browser 8/8, including the red outage state with the API
stopped; after Amendment 1, seven reads over 90 s were identical. No
migration.

**Cascade:** no row lists `F3.30` in *Depends*. New row from the build:
`F4.158` — a location card's Total kW is multiplied by the RTU and alarm
joins (dev: 32,838 kW against a per-asset 273.7 kW). Owed separately: the
`chore(agents):` sweep for ADR 0075.

### `F4.158` — a location card's Total kW is the per-asset sum ✅ 2026-09-25

PR #555, squash `4aa3042e`, raised by the `F3.30` build. `locationKpis`
summed each asset's latest `kw` over the location's RTU and alarm joins, so
a card counted it once per RTU times the asset's alarm rows: on dev CSMOC
Gauteng read 35,441.5 kW against a per-asset 294.0, and every two-RTU site
read exactly double. The sum now runs per location in a `kw_by_location` CTE
before the joins, under the same asset scope as the card's counts. The
location page and the organization header take the fix with it. No ADR and a
short plan, both by owner ruling.

Verified: three integration cases test-first, six mutations each red on its
own case — including the two wrong fixes `SUM(DISTINCT)` and `MAX`, and the
global-scope branch the code review found untested; 292/292 on the related
suites; CI green. As the global admin the API matches the per-asset psql sum
for all 16 locations. Schema, worker, ingest and sockets N/A.

**Cascade:** no row lists `F4.158` in *Depends*. New row from the stack
check: `F4.159` (P3) — the `/` Total kW for a global user still sums `kw`
from asset ids with no asset row (dev: 41.0 kW from two leaked fixture ids).
Owed separately: the `chore(agents):` sweep.

### `F3.67` — the site Control Room view setting (ADR 0076 decisions 3–6) ✅ 2026-09-25

PR #558, squash `2c3fe9c7`. The first of the five rows ADR 0076 (#549) created
for a Control Room per organization; `F3.66`, `F3.68`, `F3.69` and `F3.70` all
read what it adds.

Migration `0082` adds `bms.site_control_room_views`: at most one row per site,
`kind` and `builtin_key` as CHECKs, a removed dashboard nulled rather than
cascaded, FORCE RLS with a three-conjunct policy. No row means the generated
view, so a new organization needs no backfill. One resolve read,
`GET /api/v1/control-room/sites/:locationId/view`, answers the effective view
and applies the fail-safe once for every later row: a removed or re-scoped
dashboard, or an unknown built-in key, answers `generated` with a notice. The
admin reads and writes it through a "Control Room view" field on the location
Edit modal. The seed gives `RSMOC-WC` the built-in SMOC view.

The owner ruled three questions: only the global admin sets a built-in view;
the seed row is insert-if-absent; and, at the step-5 review, only the global
admin replaces one, with the field read-only for everyone else.

Verified: schema, service, resolver, contract, schema-body, wiring, web and
seed gates, each it() reddened under a named mutation; four reviews, every
finding fixed (the migration review's read probes for the policy's USING half
among them); API 11/11 and browser 11/11 against a scratch database; CI's
roles → migrate → seed on a fresh schema. The shared dev database takes 0082
on its next migrate.

**Cascade:** `F3.66` and `F3.68` are now unblocked (they list only `F3.67`);
`F3.69` and `F3.70` still wait on `F3.66`. New row from the run: `F4.160` —
web specs that render `AppShell` reach the real system-status read, so a
running local API turns 14 of them red. Owed separately: the `chore(agents):`
sweep (AGENTS.md §3 gains `apps/api/src/control-room/`).

### `F3.66` — the Control Room shell (ADR 0076 decisions 1–2) ✅ 2026-09-26

PR #565, squash `884bc0ce`; plan `docs/plans/f3.66-control-room-shell.md`.

One "Control Room" sidebar entry, in the Operations group after Alarm Centre
and visible for every scope but `none`, replaces the *Control Room 2D* group.
It opens onto three levels: `/control-room` lists organization cards
(`N sites · M online · K alarms`); `/control-room/org/:organizationId` lists
site cards plus an `ActiveAlarmsRail`; `/control-room/site/:locationId` reads
`F3.67`'s resolve endpoint, shows its fail-safe notice, and renders a body per
`kind` — the generated kind gets an interim card until `F3.68` wires up the
real view, the built-in kind gets the seven `/cr-*` links filtered by the
per-area rule, the dashboard kind gets a link card. A level with one item is
skipped, and the breadcrumb reflects the skip (`lib/control-room-levels.ts`).
The three routes run under a new `ControlRoomScopeRoute`; the existing
`/cr-*` routes keep `F4.156`'s `ControlRoomRoute` unchanged.

The step-5 review raised one more question the owner ruled the same day
(OQ5): `GET /alarms` and `GET /alarms/summary` now take an optional
`organizationId`, intersected with `readableAssetIds` and never widened by
it, so the rail sends one organization id instead of up to 200 asset ids —
clear of the `assetIdsQueryField` cap. OQ1–OQ5 in all were ruled at the plan
and step-5 gates.

Verified: `typecheck` and `typecheck:tests`; the alarms integration suite
175/175 on a scratch database; `code-reviewer`, `security-reviewer` (run
twice), and `agents-compliance-reviewer`, every finding fixed; the stack
rebuilt `--no-cache` from the branch; the browser half via
`browser-verifier`, logins typed by the owner — `phe-admin` 8/8 (the entry
level is skipped straight to PHEWB's 6 sites, the rail sends
`organizationId`, ESKOM reads "No sites for this organization", RSMOC-WC
reads "not available in your access scope", Lotapata shows the interim card,
`/cr-overview` redirects to `/`) and `admin` 8/8 (two organization cards,
PHEWB 6 and ESKOM 10 active sites — the 11th, `ESK-DECOMM-01`, is inactive;
breadcrumbs correct; the seven SMOC links present; `/cr-hvac` renders; a hard
reload keeps the path; the nested highlight holds). CI re-run green after
rebasing onto `F4.159`'s post-merge fix (#564).

**Cascade:** `F3.68` still waits on `F3.67` alone (already `✅`), so it stays
unblocked and unrelated to this row. `F3.69` (`Depends: F3.66, F3.67`) and
`F3.70` (`Depends: F3.66, F3.67, F4.156`) each have every other dependency
`✅` already, so both are now fully unblocked. `F4.160` stays open, narrowed — the `F3.66` step-5 run stubbed the shell's own
`app-shell` spec, so the row now names three web spec files reaching the
network, not four: `control-room-overview-page`, `dashboard-builder-edit-page`,
`dashboard-builder-page`. Owed separately: the `chore(agents):` sweep.

### `F4.159` — kW and PUE count only telemetry whose asset exists ✅ 2026-09-26

PR #561, squash `19078686`, raised by the `F4.158` stack check. Telemetry has
no foreign key to `bms.assets`, so a global user's figures summed every
`asset_id` that still had a sample, including ids whose asset row was gone:
on dev the `/` Total kW read 2652.09 against 2611.09 for the assets that
exist. The owner widened the row from the two reads it named to the whole
class: ten reads now join `bms.assets` in the step that sums — the ribbon
Total kW and its prior, the `/` trend, the Energy Centre kWh, peak and source
mix, the per-asset cost, the energy report's total and source totals, and
both PUE reads. The Energy Centre reads moved first to
`apps/api/src/dashboard/energy-centre.ts`, unchanged, taking
`dashboard.service.ts` from 994 to 688 lines. ADR 0070 Amendment 5 supersedes
Amendment 2 item 1's rule that orphan telemetry fails the cost closed: the totals and
the cost now leave out the same ids.

Verified: thirteen integration cases test-first, each red with the value it
names; each of the ten joins removed alone reddened only its own case; CI
green. On the rebuilt container the served Total kW equals the psql sum over
existing assets and the location card sum. HTTP N/A — no controller or
contract change. The browser was wrongly called N/A: while ticks arrive the
Total kW tile shows the socket's batch sum, which still counted orphan
readings. The post-merge review found it; a follow-up PR filters them at the
socket gateway, and corrects the ADR citation above (first written as
decision 7).

**Cascade:** no row lists `F4.159` in *Depends*. Owed separately: the
`chore(agents):` sweep (AGENTS.md names `dashboard.service.ts` as the home of
four rollup reads; three are now in `energy-centre.ts`).

### `F3.68` — the generated site view (ADR 0076 decision 7) ✅ 2026-09-26

PR #569, squash `e669ba54`; plan `docs/plans/f3.68-generated-site-view.md`.
ADR 0076 decision 7, plus Amendment 1 (stale values shown dimmed, departing
from ADR 0027 decision 3 for this view only) and Amendment 2 (migration
`0084`, the 7-day window).

Migration `0083` adds `bms.point_keys.headline_rank smallint NULL` (CHECK >
0; lower ranks first, ties broken by `point_key`, not a unique column).
Migration `0084` adds a BEFORE INSERT trigger that refuses a non-null
`headline_rank` from `bms_tenant` — a column grant would have broken
onboarding, because Drizzle names every column on insert. The seed
`seedPointKeyHeadlineRanks` fills only NULL ranks, after the last catalog
writer: `on_off` → 10, `kw` → 20, `kwh_total` → 30, `pf` → 40, `frequency_hz`
→ 50.

`GET /api/v1/control-room/sites/:locationId/generated` reuses `F3.67`'s
readable rule and 404, adds the asset-group scope, and reads the latest
value with two statements per point, each bounded to a literal 7-day window
— the unbounded form took 70 s for `RSMOC-WC` on the dev database; the
bounded form takes about 73 ms end to end. `headlineRank` is now editable on
the point-key admin API (global admin only) and on `/admin/point-keys`.
`GeneratedSiteView` renders KPI tiles, one panel per asset domain, and one
card per asset — Live / Stale / None, the first four points by rank, then
"All points" inline, live values over `/ws/telemetry` with each sample
clamped once, stale values dimmed — wired into `F3.66`'s site page.
`adminPointKeyDtoSchema` moved to `contracts/point-keys.ts`, keeping
`admin.ts` under the 1000-line cap.

The owner ruled OQ1–OQ4 (lower ranks first; "All points" inline, not paged;
the seed fills NULL ranks only; ties by `point_key`), stale values shown
dimmed rather than hidden, the `0083` guard accepted without `conrelid`,
`0084` built as a trigger rather than a revoked grant, and the 7-day window.

Verified: unit and jsdom specs under named mutations (two dead gates
repaired — R3's tie rule needed a forced query plan, and the per-row dimming
check needed a live neighbour); integration on a scratch database `bms_f368`
and a cold start (558 API tests in the touched suites); code, security,
migration (`0083` twice, `0084`) and compliance reviews, every finding
fixed; the shared database migrated to `0084` and seeded — exactly eight
ranked codes, a `bms_tenant` ranked insert refused, an unranked insert
allowed, rank `0` refused by the CHECK; the stack rebuilt `--no-cache`;
browser as `admin`, 8/8 — Lotapata shows 2 panels and 8 cards matching the
API, point order checked on every asset, a 16-point card collapses to its
first 4, `RSMOC-WC` keeps its SMOC links, `RSMOC-EC` renders, and the rank
round trip 50→45→50 holds on `/admin/point-keys`. The live overlay was not
observed changing on the running stack (a static power factor sample), so
the jsdom W5 gate is the only proof of the clamp. CI's first run failed two
tests — an ADR 0045 text scan read a docblock, and R13 raced a parallel
suite's asset insert — both fixed in `880eb4a9`, then green.

**Cascade:** no row lists `F3.68` in *Depends*. `F3.69` and `F3.70` were
already fully unblocked by `F3.66`'s closure and are unaffected by this row.
Open after this run: `F4.160` (three web spec files, unchanged by this row);
a possible follow-up row for `/locations/:id`'s unbounded `latest_points`
read, raised but not opened — the owner decides whether it is in scope.
Owed separately: the `chore(agents):` sweep.

### `F3.69` — the dashboard site view (ADR 0076 decision 8) ✅ 2026-09-26

PR #572, squash `f433ad25`; plan `docs/plans/f3.69-dashboard-site-view.md`.
ADR 0076 decision 8.

A site whose Control Room view is `dashboard` now renders that dashboard
inline on `/control-room/site/:locationId`, under the site page's own
breadcrumb, header and notice banner, in place of `F3.66`'s interim link
card. `DashboardLiveCanvas` holds the dashboard viewer's live canvas (the
telemetry hook, the tiles, the empty state, `DashboardCanvas` +
`DashboardWidgetLive`), so the viewer and the site view share one wiring;
`/dashboards/:slug` is unchanged. `SiteDashboardView` reads the dashboard
with the viewer's query key and the site's organization id — the resolver
already proved the dashboard belongs to that organization — and decides from
the data, so a failed background refetch keeps the canvas. No API route, no
contract change, no migration, no seed.

The owner ruled OQ1 (one `Open in Dashboards` link, no Edit link) and OQ2 (a
failed read with no data shows an inline alert with `Try again`, which
invalidates the site page's resolve read and refetches the dashboard; the
fail-safe rule stays in the API). The step-5 security review found that
`readableOrganizationIds` and `scopeForUser` stop on different conditions,
so one mixed-grant `viewer`/`operator` reads the site but gets a 404 on the
dashboard read — closed, no leak; the owner ruled it a separate row,
`F4.161`.

Verified: jsdom specs under named mutations — a separate spec binds
`Try again` to the page's real resolve key, S7c proves no other key is
invalidated, and V13b was repaired (its `??` wait let a dropped null-slug
guard stay green); the API positive control (a location-scoped user reads its
site's dashboard by slug) and N1/N2 (a foreign `organizationId` answers 404
on the tenant and fleet branches), 20/20 on the dev database; code, security
and compliance reviews, every finding fixed or ruled. The stack's `web` was
rebuilt from the branch (the first build missed the compose OIDC build args
and showed the local login form); as `phe-admin`, a temporary Lotapata
dashboard rendered inline with two tiles matching the API, a tile value
changed live (1.46 → 1.47), a hard reload kept the path, and after the
dashboard's deletion the page showed the `dashboard_removed` notice and the
generated view. The fixture was removed. CI green on the first run.

**Cascade:** no row lists `F3.69` in *Depends*. `F3.70` merges second and
resolves the `SiteViewBody` seam. Raised: `F4.161` (P3). Owed separately:
the `chore(agents):` sweep, if it finds a mention of the interim card.

### `F3.70` — the built-in SMOC site view (ADR 0076 decision 9) ✅ 2026-09-26

PR #574, squash `852cc1b1`; plan `docs/plans/f3.70-smoc-site-view.md`.
ADR 0076 decision 9.

For `RSMOC-WC` in `ESKOM` only, the seven SMOC pages are now tabs at
`/control-room/site/:locationId/{overview,sld,ups,battery,hvac,env,it}`,
hosted by the site page behind one shared `SchematicTelemetryProvider`. The
seven `/cr-*` routes redirect to the matching tab through
`SmocLegacyRedirect`, which decides from data; a caller who cannot read the
site lands on `/control-room` instead. Access is "can read the site" — the
resolve read's 404, the KPI list, and `ControlRoomScopeRoute` all apply
unchanged. The per-area asset-group rule filters the tabs; a disallowed tab
shows "Outside your asset-group scope" and does not mount its content. An
unknown tab, or a tab URL on a site that is not the SMOC site, redirects to
the bare site path. `code` was added to the location KPI row (`GET
/dashboard/locations` and the `/locations/:id` KPI half). `F3.69` (#572)
merged first; `F3.70` resolved `SiteViewBody` so that both its dashboard
branch and this row's builtin branch stand together.

This row also removes the `F4.156` interim gate — `ControlRoomRoute`,
`useControlRoomAccess`, `canAccessControlRoomPath`, `hasAnyControlRoomAsset`,
and its route test all go, removed by F3.70 (#574). The seven SMOC page
contents moved to `apps/web/src/components/control-room/smoc/`, and
`pnpm --filter web smoke:cr` — broken since `F3.66` merged on main — was
repaired.

The owner ruled OQ1 (the site page hosts the content), OQ2 (the scoped-out
card), OQ3 (`code` on the KPI row), OQ4 (no access goes to `/control-room`),
OQ5 (a stale or unknown tab URL goes to the bare site path) and OQ6 (move
the files). Review C1 and security L1 both turned on the same fact: the
SMOC site is `code = RSMOC-WC` AND `organization.code = ESKOM` (`isSmocSite`),
so the SMOC tabs mount only there — any other `builtin` site renders the
generated view instead. The smoke-script fix was ruled in scope for this row.

Verified: named mutations per unit; four review false greens closed; after
the rebase, `web` 1596 passed and 7 failed (only the two `F4.160` files under
`pages/admin/`), `repo` 1228 passed, and `typecheck`, `typecheck:tests` and
`smoke:cr` were all green. The overview spec no longer renders `AppShell`,
so `F4.160` now names two web spec files, not three. The `code` field was
proved on both KPI reads by integration cases on a scratch database. Code,
security and compliance reviews all ran, findings fixed; the stack was
rebuilt `--no-cache` (bundle `index-B4rfERB_`). Browser: `phe-admin` 6/6 —
`RSMOC-WC` is absent from the site list, `RSMOC-WC` itself and its `/hvac`
URL both answer "not available", and `/cr-overview` / `/cr-hvac` land on the
PHEWB overview; `admin` 8/8 — seven tabs, a live HVAC value, `/cr-hvac` and
`/cr-overview` land on their matching tabs, a hard reload keeps the tab, and
`/foo` redirects to the site in 210 ms; `wc-hvac-admin` — two tabs only,
`/sld` and `/cr-sld` show the scoped-out card with no schematic, `/hvac`
renders. CI green on the first run.

**Cascade:** ADR 0076's rows `F3.66`–`F3.70` are now all `✅`. Open after
this run: `F4.157` (the location-type lookup table, still needs its own
ADR), `F4.160` (now two web spec files instead of three), and `F4.161`
(P3, in build by another session). No row lists `F3.70` in *Depends*. Owed
separately: the `chore(agents):` sweep.

### `F4.161` — one source-selection walk for `readableOrganizationIds` and `scopeForUser` ✅ 2026-09-26

PR #578, squash `1dcb2751`; plan `docs/plans/f4.161-read-scope-stop-rule.md`.
No ADR (owner ruling: a bug fix).

`readableOrganizationIds` stopped at the first grant source with any
organization; `scopeForUser` stopped at the first source that reached an
active location or asset. A mixed-grant `viewer`/`operator` could therefore
open a Control Room site whose dashboard then answered 404. Now one walk
decides the source for both: `selectReadScopeSource` returns the first
source whose `LIMIT 1` probe (`readScopeSourceYields`) reaches an active
location, else the last source unprobed, and both methods resolve from that
pick. Single-source roles keep today's result and cost.

The owner ruled six points: no ADR; mirror `scopeForUser` exactly; keep the
per-source organization derivation (OQ1); the probe over a full mirror
(OQ2); the API check on a local-auth `:4001` API with a fixture viewer; and
an operator/viewer whose only grants reach no active site gets `[]`.

Verified: 22 real-database cases (red on main S1–S3, S11, S12), the pure walk
P1–P6, the `F3.69` dashboard-by-slug case, named mutations each reddening
their target, six neighbour suites, and the `:4001` check in both
directions (200 → 404 after the site grant's removal). Code, security and
compliance reviews, every finding fixed or ruled. The fixture location type
is `rsmoc`, agreed with `F4.157` (ADR 0077). CI green on the first run.

**Cascade:** no row lists `F4.161` in *Depends*. No `chore(agents):` sweep
owed (the compliance review found no AGENTS.md sentence that states the old
rule).

### `F4.58` — absent readings get a signal ✅ 2026-09-26

PR #580, squash `500471e1`; plan `docs/plans/f4.58-absent-reading-signal.md`.
No ADR (owner ruling Q0: the adapter reports through `context.logger`, the
channel ADR 0016 §5 rule 9 names; the frozen adapter types are unchanged).

The MQTT adapter dropped an absent reading before a `SourceSample` existed,
so a dead field meter and a wrong mapping looked the same and nothing logged
either. Now the adapter logs one `readings absent` line per message per
affected station — `empty` (published but unreadable: the register did not
answer) or `missing` (not in the payload: the mapping names a key the device
never sends), with the first key of each. The host keeps last-seen per bound
point, and the ingest health body gains `dark=<n>` and one `dark rtu=… key=…`
line per point silent past `INGEST_STALE_AFTER_MS` on a live RTU — capped at
50, same boot grace as `stale`, and the verdict stays `ok`. Every identifier
in that body is now percent-encoded outside a safe set (security review L1,
fixed in the PR by owner ruling).

Verified on the live PHE feed: Bhutnirghat II, enabled on a scratch database
only, logged `empty:1, firstEmpty:"s12_r01"` and read `dark=1` for `s12_r01`
after the 300 s window; the five enabled RTUs on the stack read `dark=0`.
Alarms and `prom-client` stay with `F3.16`.

**Cascade:** no row lists `F4.58` in *Depends*. Owed separately: the
`chore(agents):` sweep (AGENTS.md:937).

### `F4.157` — the location type becomes a lookup table (ADR 0077) ✅ 2026-09-27

PR #583, squash `e9e4a63a`; plan `docs/plans/f4.157-location-types.md`.
ADR 0077 (#577).

Migration `0085` adds the global vocabulary `bms.location_types` —
`smoc_campus`, `rsmoc`, `csmoc` and `pump_station`, no RLS, `bms_tenant`
SELECT only — moves the six PHEWB locations and their map pins to
`pump_station`, and then adds `locations_type_fk`. The PHE seeds write
`pump_station`, so a cold start agrees with a migrated database. One
`locationTypeCodeSchema` replaces every three-value enum in the contracts.
`GET /api/v1/admin/location-types` serves the active rows to master-data
users, and the admin location writes and the onboarding commit refuse an
unknown or inactive type with a 400 that lists the codes. The map takes each
pin's type and label from its location (`kindLabel`), and a pin carries live
health when it joins a location, so the PHE pins keep their health. The
location KPI row gains `typeLabel`, which the location header and the KPI
card show. Excel onboarding refuses an empty or unknown type without echoing
the cell; the chat asks for the type with the active labels and never
defaults. The admin locations page fills its Type list from the API.

The owner ruled six ADR gate questions and seven plan questions; OQ4 (the
KPI `typeLabel`) was taken into scope against the recommendation. The code
review found that a type reply could rename a draft location in the chat;
the fix shares one draft merge between storing and validating a turn, and
the owner then ruled that the chat keeps a stored location only while it
waits for a type. Security L1 (`bms_fleet` keeps DML on the table) was ruled
kept, matching `bms.point_keys`. ADR 0077 got a dated correction: the PHE
pins had shown the organization code, not "RSMOC".

Verified: a named mutation per new test; a full suite on a scratch database
(6502 passed, 7 failed — only the two `F4.160` files); a cold start and a
second seed on an empty database; `0085` applied to the dev `bms` database
(hash equal to the file, rows moved, FK present, tenant writes refused); the
stack rebuilt `--no-cache` (the API boot maps the new controller; bundle
`index-DsEvAS0Q`); browser as `admin` 9/9 and as `phe-admin` 6/6. Code,
security, migration and compliance reviews ran, with a focused re-review of
the chat fix. CI green on the first run.

**Cascade:** no row lists `F4.157` in *Depends*. New row: `F4.162` (a
global-admin page for location types, with the two known limits it must
close). Owed separately: the `chore(agents):` sweep (eight open
vocabularies, the `admin.ts` line count, §3 entries for the new files).

### `F4.163` — the map uses OpenStreetMap tiles and opens on the caller's sites ✅ 2026-09-27

PR #586, squash `b02c9449`. No ADR, no plan file (a one-change row raised
and ruled by the owner).

The CARTO `dark_all` basemap that `/map` loaded now answers every tile with
an "API key required" image. The owner ruled the standard OpenStreetMap tile
layer instead, with its required attribution, and no CARTO or other keyed
provider. `MAP_TILE` in `apps/web/src/lib/map-site.ts` is the one place to
point at a self-hosted tile server if production traffic outgrows
OpenStreetMap's light-use tile policy. The map also opened at a fixed South
Africa view; it now fits once to the pins that join a location (else every
pin), so a PHEWB user opens on West Bengal, and the 8 s refetch does not undo
the user's pan and zoom. The `/map` caption no longer names CARTO. The light
map departs from the dark map in the mockups by the owner's choice.

Verified: five new cases (`map-site.spec.ts` T1, T2, B1–B3), each reddened by
its named mutation only; `typecheck`, `typecheck:tests`, `repo` 1242 passed.
Web rebuilt `--no-cache` (bundle `index-D9BvMR18`, before the caption edit).
Browser as `phe-admin`: 24/24 tiles from `tile.openstreetmap.org` with status
200 and none from CARTO, the OpenStreetMap attribution, the six PHEWB markers
all in view on first load, a normal map in the screenshot. The pan-then-refetch
check could not be driven by the browser tool (not checked); a marker did not
move over 20 s of refetches. CI green on the first run.

**Cascade:** no row lists `F4.163` in *Depends*. No `chore(agents):` sweep
owed (AGENTS.md does not name the basemap).

### `F4.71` — every live shared-database test flake fixed, then measured ✅ 2026-09-27

PR #590, squash `2c95ced6`; plan `docs/plans/f4.71-shared-db-flakes.md`.
No ADR (owner ruling: test-only plus one CLI guard). Closes `F4.149`.

The row asked to measure three `*.rls` suites. CI history said otherwise:
since the `maxWorkers: 2` cap, 19 of 348 `main` runs failed and none was a
row-named suite. The owner broadened the row to fix every flake still live.
Positional fixture reads of `bms.organizations` and `bms.locations` now
prefer the oldest (seeded) row, and the `F4.53` rule covers them, `tests/`
and the fixture helpers. The report cap rows run in their own organization.
Manual aggregate refreshes retry `55P03`. The backfill CLI skips a level
whose window holds no complete bucket, which removes the chunk-boundary
`22023`.

Measured on a scratch database with the CI environment: five runs at 2 and
five at 4 workers, no shared-row race, no leaked row; every red run was a
local 5 s load timeout. `maxWorkers` stays 2. The owner-ruled gate
(`--testTimeout=30000`) passed except the 7 known `F4.160` web tests; CI
was green on the first run. Four reviews, no High, every finding fixed.

**Cascade:** no row lists `F4.71` or `F4.149` in *Depends*. New rows:
`F4.165` (the CI-only web flake on the dashboard-builder edit page) and
`F4.166` (`refreshAggregatesFrom` can still raise `22023`). One
`chore(agents):` sentence owed: AGENTS.md §4.4's backfill bullet does not
say the CLI now skips a level with no complete bucket.

### `F4.162` — a global administrator manages the location types (ADR 0077 Amendment 1) ✅ 2026-09-27

PR #593, squash `c528dfea`; plan `docs/plans/f4.162-location-types-admin.md`.
ADR 0077 Amendment 1 (#588).

`/api/v1/admin/vocabularies/location-types` lists every type with its
fleet-wide location count (inactive locations included), creates one (lower
snake_case code; a duplicate is a 409), renames or reorders one (a body that
names `code` is a 400), and deactivates or reactivates one. Every handler
gates on the global `admin` before any read; writes run on the fleet pool in
a transaction with an org-less `master.location_type.*` audit row. The
existing active-only `GET /api/v1/admin/location-types` is unchanged. A new
page, `/admin/location-types`, is shown to the global administrator only;
for any other role it renders a status line and issues no query. The admin
location row gains `typeLabel`, so the edit form shows a retired type as
"Label (retired)" and sends `type` only when it changed. Onboarding: the
draft PATCH refuses a type that is not active, the validator reports an
inactive stored type (the phase stays `location`, `readyToCommit` is false),
and the rule-based chat asks for the type again instead of moving to the RTU
step. No migration. `onboarding-chat.service.ts` (991 lines) first moved its
MQTT template and assets summary, byte for byte, to
`onboarding-chat-summaries.ts`.

The owner ruled seven ADR gate questions and four plan questions, each for
the recommended option. The code review found that I8b's active fixture
location could race another suite's active-location count and that nothing
gated the inactive-locations count; the fixture is now inactive and gates
it. Security L1 (two roles untested on the counting route) and L2 (an
uncapped code list in the validator message) were fixed. Recorded as known
limits: the OpenAI chat branch does not force the type question again, and a
reactivation between the chat's question and the answer renames the
location.

Verified: a named mutation per new test, the DB cases run on a cold-started
scratch database; a full suite there (6652 passed; the failures were the
`F4.160` web set and load timeouts that pass alone), repeated on the tree
merged with `main` after a `package.json` conflict with `F4.71`; the stack
rebuilt `--no-cache` (the API maps the five new routes; bundle
`index-DmeGK8Yz`); API and browser as `admin` 21/21 and as `phe-admin` 9/9,
the check's data removed afterwards. Code, security and compliance reviews
ran. CI green on the first run of the merged tree.

**Cascade:** no row lists `F4.162` in *Depends*. Owed separately: the
`chore(agents):` sweep (§3 entries for the new files, §4.4's "no write route
yet", the §6 status text and the §10.1 record for Amendment 1).

### `F4.166` — the request-path aggregate refresh skips a level with no complete bucket ✅ 2026-09-27

PR #596, squash `f20b2284`. No ADR (owner ruling).

A row stamped ahead of the clock gave `refreshAggregatesFrom` a `_1m`
window with no complete minute, and TimescaleDB raised `22023`. The
`calc-write` suite's `now + 60 s` value hit it on every full CI run; the
callers logged a warning, so nothing failed. Manual telemetry entry accepts
rows up to 60 s ahead, so production reached it too. Each level now checks
`inscribedWindowIsEmpty` on the instants it passes to the `CALL` and
skips an empty one; an invalid date throws before `SET ROLE`.

Verified: unit cases per level and an integration case that was red on
`main`; five mutations reddened their targets. CI green on the first run,
and its log holds no `refresh window too small`. Four reviews, no High or
Medium.

**Cascade:** no row lists `F4.166` in *Depends*. No `chore(agents):`
sentence is owed: AGENTS.md does not describe this helper.

### `F4.141` — the three remaining `rtus` unique constraints answer 409 ✅ 2026-09-27

PR #598, squash `01a3640f`; plan `docs/plans/f4.141-rtus-unique-conflicts.md`.
No ADR (owner ruling: this row as written).

`POST /admin/rtus` and `PATCH /admin/rtus/:id` answer a duplicate
`externalRtuId`, `mqttTopic` or `code` within a location with `409` and a
constant message, where the driver's `23505` reached Nest as `500`. `F4.60`'s
one-constraint translation became a map over all four `bms.rtus` unique
constraints; anything else is rethrown by identity. The owner ruled the three
new messages, the location-scoped wording, and the suite rename.

Gated by map unit cases, a service fake for the rethrow, and six integration
cells; seven mutations each reddened their assertion. Verified live on the
rebuilt API from an authenticated SPA tab: three duplicate POSTs and one PATCH
answered 409 with the exact messages, no driver detail, no 500. Browser N/A.
Three reviews; two test nits fixed, one informational security note recorded.

**Cascade:** no row lists `F4.141` in *Depends*. New row `F4.167` (the RLS
suite's orphan audit rows) and a note on `F4.113`. No `chore(agents):` §6
change owed.

### `F4.164` — four shell states made visible to keyboard and screen-reader users ✅ 2026-09-27

PR #599, squash `9c361c8c`; plan `docs/plans/f4.164-shell-a11y.md`. No ADR
(owner ruling at step 2).

The locked Settings entry is now a focusable button with `aria-disabled`, a
described reason and 3.43:1 text. A `KpiTile` error is an alert, and its stale
caption follows the ring. All 47 pending label-swap buttons carry `aria-busy`,
held by a `tests/` source scan that fails closed. The collapsed rail has
unique codes (DS, AS, RTU, PT), and each collapsed link is named
"label (code)" for WCAG 2.5.3.

Verified: jsdom cases per claim with every planned mutation reddening its
target; CI green on the first run; the browser layer on the rebuilt web
container passed except a real keyboard Tab, which was not driven. Two
reviews; the code review's three gate holes were fixed test-first.

**Cascade:** no row lists `F4.164` in *Depends*. New row `F4.168` (the
buttons that go disabled while pending with a static label). A
`chore(agents):` §5 note on the focusable locked entry follows separately.

### `F4.167` — the rtus RLS suite removes the audit rows its lifecycle writes ✅ 2026-09-27

PR #603, squash `615f5016`; plan `docs/plans/f4.167-rtus-rls-audit-cleanup.md`.
No ADR (test-only).

`rtus.service.rls.integration` now deletes the four `master.rtu.*` audit rows
each run writes, and records the RTU id straight after `create` so a failed
later step no longer leaks the RTU. Two new cases hold it: the lifecycle wrote
exactly four audit rows, and after removal none remain. The dev database's
1,560 orphan rows from this suite were deleted once by owner ruling; 76
`F4.59` build-day rows remain.

Verified: five mutations reddened their named case, one failure-path claim is
held by a database count; CI green on the first run. Three reviews, one nit
fixed.

**Cascade:** no row lists `F4.167` in *Depends*. A note on `F4.15`: its
append-only storage must account for the suites that delete their own audit
rows. No `chore(agents):` change owed.

### `F4.129` — a long asset code or name no longer stops `db:seed` ✅ 2026-09-27

PR #605, squash `31156916`; plan `docs/plans/f4.129-ladder-rule-code-bound.md`.
No ADR (owner ruling: the hash-suffix cut).

The ESKOM ladder seed wrote each rule's code and name from the asset's code and
name with no bound, into `varchar(64)` and `varchar(255)`. One long asset code
(42+ characters) or name (236+) made every later `compose up` fail with
`22001`. `ladderRuleCode` leaves a code that fits unchanged and hash-suffixes a
cut one to exactly 64; `ladderRuleName` cuts the asset name by code point. The
name half came from review, and the owner ruled it into the same PR.

Verified: 14 unit cases and an integration case with a 60-character code and a
250-character name; five mutations reddened their targets. On the stack,
`main`'s seed failed on such an asset and the branch seed passed with every
existing code unchanged. CI green on the first run. Four reviews and a
re-review, no open High or Medium.

**Cascade:** no row lists `F4.129` in *Depends*. New rows `F4.169` (a
lowercase asset code with an edited ladder threshold stops `db:seed` with
`23505`) and `F4.170` (the same unbounded pattern in `hierarchy-seed.ts`). No
`chore(agents):` sentence is owed: AGENTS.md does not describe this seed.

### `F4.138` — RTU writes refuse an organization that disagrees with the location's ✅ 2026-09-27

PR #607, squash `83455f89`; plan `docs/plans/f4.138-rtus-tenant-agreement.md`.
No ADR.

`update`, `deactivate` and `reactivate` authorized through the location's
organization but wrote under the RTU's own `organization_id`. A shared guard,
called after the grant check, now refuses a mismatch with a 500 before the
tenant transaction opens (ADR 0060 ruling 2). Drift is latent: 0 rows differ.

Verified: unit and integration pairs, the drift made as `bms_fleet` under the
real roles; nine mutations reddened their planned cases. CI green on the first
run. Three reviews, one fixture finding fixed.

**Cascade:** no row lists `F4.138` in *Depends*. No `chore(agents):` change
owed.

### `F4.168` — a button disabled while pending changes its name and carries `aria-busy` ✅ 2026-09-28

PR #609, squash `dc7529e0`; plan `docs/plans/f4.168-pending-static-labels.md`.
No ADR (owner ruling at step 2).

The row named about 18 buttons from a text search. A parse keyed on the
`disabled` expression found 34: buttons that went disabled while their action
ran but kept a static name, three `F4.164` Import buttons whose `aria-label`
did not change, and one dialog button the new gate found. Each now names its
pending action ("Saving override…", "Deleting…") and carries `aria-busy` on
its own flag; per-row buttons key on the mutation's variables, and two
bystanders are declared with a marker.

Verified: a `tests/` gate keyed on `disabled`, sharing the `F4.164` scanner;
one jsdom spec per shape; CI green on the first run; the browser layer on the
rebuilt web container. Two reviews; the code review's five false greens were
fixed or listed as not covered.

**Cascade:** no row lists `F4.168` in *Depends*. A `chore(agents):` §5 update
for the wider rule follows separately.

### `F4.171` — the `F4.53` rule demands `created_at` as the leading `ORDER BY` key ✅ 2026-09-28

PR #610, squash `9f03a237`. Raised from the `F4.138` code review and built in
the same PR. No ADR.

The rule accepted `created_at` anywhere near the `ORDER BY`, so a fixture read
that sorted by a random uuid first passed it. `rtus.telemetry-source` had one:
it could adopt another suite's temporary organization and break that suite's
teardown. Every `LIMIT` now needs its own `ORDER BY` led by `created_at`, not
`DESC`; the one read is corrected.

Verified: eight mutations reddened their targets; review found two old-rule
false greens, both fixed. CI green on the first run.

**Cascade:** no row lists `F4.171` in *Depends*. No `chore(agents):` change
owed.

### `F4.61` — the ingest health endpoint is reachable only from inside its container ✅ 2026-09-28

PR #615, squash `2ebb8d5a`; plan `docs/plans/f4.61-ingest-health-network.md`.
ADR 0016 Amendment 8.

The health body names every enabled RTU without authentication, and every
sibling container could read it. The handler now answers `GET /` and
`/health` for exactly one loopback `Host` only; `ingest` shares a compose
network with `postgres` alone; and the port is no longer published, because
on Docker Desktop every container reached the loopback publication through
`host.docker.internal`. Operators read it with `docker compose exec ingest
wget -qO- http://127.0.0.1:9102/`.

Verified: 38 mutations reddened their targets; the stack check measured the
defect before and its absence after. CI green on the first run. Three reviews;
the security review's finding became Decision 3.

**Cascade:** no row lists `F4.61` in *Depends*. Raised `F4.173` (`api` and
`worker` exit when Postgres restarts). No `chore(agents):` change owed.

### `F3.65a` — colour role tokens, the stored theme choice, and the shell ✅ 2026-09-28

PR #617, squash `12000ab3`; ADR 0078 (#614) and its Amendment 1; plan
`docs/plans/f3.65a-colour-tokens.md` (Fable), twelve owner rulings.

`apps/web` now names colours by role. Forty-one RGB-channel CSS variables sit
under `:root` and `:root[data-theme="dark"]`, mapped in Tailwind so opacity
modifiers keep working; an inline `index.html` script reads `bms.theme`
before the first paint, and light stays the default. The shell and the login
page moved onto role classes with two declared light changes. The other pages
(`F3.65b`) and the charts, schematics and visible switch (`F3.65c`) follow.

Verified: five `tests/` gates — tokens, contrast in both themes, the
shade-to-role map, the exact per-file ratchet with hard zeros, the boot script
— each new assertion shown red on its mutation; the browser layer on the
rebuilt web container, 20/20 by exact values. Two reviews; the code review's
five false greens and one wrong mapping rule were fixed test-first.

**Cascade:** `F3.65b` is now startable (it depends on `F3.65a` alone). The
`chore(agents):` §5 rule follows separately (#618).

### `F4.173` — api, worker and sim survive a Postgres restart ✅ 2026-09-28

PR #620, squash `06c96c50`; plan `docs/plans/f4.173-pg-pool-error-listener.md`
(Fable). No ADR (owner ruling).

pg emits `'error'` on a client whose backend the server ends, and with no
listener Node exits. The three `DatabaseModule` pools had none, so a Postgres
restart took down REST, auth, the websockets and the worker, and no compose
service restarts them. `createPool` now adds a pool listener for idle clients
and a per-checkout client listener for checked-out ones, since pg-pool drops
its own for that span and every `withTenant` checks a client out. Each logs
one line with `err.message` only. The simulator got the same two listeners.

Verified: a DB-gated suite boots the real module and ends only its own
backends — 15 cases, each shown red on its own mutation; a static gate for
the sim. The stack check recreated Postgres under running `api`, `worker` and
`sim`: all three stayed up, `/health` answered 200, the sim kept ticking. CI
green on the first run. Three reviews; the code review found the checked-out
half, fixed in the same PR by owner ruling.

**Cascade:** no row lists `F4.173` in *Depends* except the new `F4.175`
(`/health` has no database probe), raised by the owner's ruling. Whether
compose sets `restart:` stays an open owner question. No `chore(agents):`
change owed.

### `F4.175` — `/health` shows a Postgres outage; `/health/ready` answers 503 ✅ 2026-09-28

PR #622, squash `2833a102`; ADR 0063 Amendment 3. No plan file.

Since `F4.173` both processes stay up through a database outage, and `GET /health`
probed only Redis and the object store, so it answered `ok` while Postgres was
down. `GET /health` stays a liveness probe (always 200) and gains a `database`
section that degrades the verdict. The new `GET /health/ready` answers 200 or
503 from a bounded `select 1` on the fleet pool, unprefixed on both processes.
The reviews found the route mounted under `/api/v1` on the API and a probe
flood that could queue abandoned pings in the pool; both were fixed in the PR.

**Cascade:** no row lists `F4.175` in *Depends*. The worker port binding is
with the owner.

### `F3.65b` — every page and component on role tokens ✅ 2026-09-28

PR #625, squash `d8cb4dd0`; ADR 0078 Amendment 2; plan
`docs/plans/f3.65b-pages-on-roles.md` (Fable), seven owner rulings.

Every stock-palette and `bms-*` colour class in `apps/web/src` — 2,997 uses
in 137 files — now names a role, so the whole SPA follows `data-theme` apart
from the charts and schematics. A one-shot codemod driven by the shade-to-role
table did the rewrite in six directory groups; 110 sites took a merged shade,
each listed with its colour distance. Palette is a hard zero from here (R20).

Verified: the codemod's own fixtures; the colour gates, including R20 and the
new contrast pairs, each new assertion shown red on its mutation; the browser
layer on the rebuilt web container in light and dark by exact values. Two
reviews; the code review's priority collision went to the owner, and its
default-border, ring-offset, map-popup, knob and marker-letter defects were
fixed test-first.

**Cascade:** `F3.65c` is now startable (it depends on `F3.65b` alone), with the
punch list its row records.

### `F4.169` + `F4.170` — the stack boots after ordinary admin writes ✅ 2026-09-28

PR #627, squash `bb441b02` (one PR by owner ruling); ADR 0080, with amendments
to ADR 0051, 0070 and 0076; plans `docs/plans/f4.169-*`, `f4.170-*` and four
`f4.169-f4.170-addendum-*` files; owner rulings 1–20.

Both rows began as seed bugs that stopped `db:seed`: a lowercase asset code with
an edited ladder threshold (`23505`), and a long location code or name
(`22001`). The ladder seed now matches a seeded rule by asset and suffix, and the
simulator RTU code and name are bounded. The stack check and four review rounds
then found more admin-reachable boot stops on `main`, and the owner folded each
in: the boot gate counts presence of the seeded sets, not totals; canonical ESKOM
locations carry a seed-owned `meta.seedKey` that the admin API never writes, and
the seed restores their slug and code; the seed no longer moves or deletes an
admin's row by a free-text match.

Verified: CI green (the first run failed one source scan, `e4.1b`, fixed in the
PR); scratch-volume cold start and the first-boot window; the running stack with
each admin state, every seed exit 0 and the hashes restored. The API over HTTP
was not exercised (a shared-container rebuild and a human login); the service
integration specs cover the write path.

**Cascade:** no row lists `F4.169` or `F4.170` in *Depends*. `F3.32` (demo
deploy 2026-10-01) needed the presence checks. Raised: `F4.172` (the recorded
residuals) and `F4.174` (an admin `mechanical` asset stops the health seed).
A `chore(agents):` sweep can refine `AGENTS.md` line 974 (hash-cut RTU codes and
the `site_name` predicate).

### `F3.32a` — a fixed plant mimic widget and the Ion Exchange demo organization ✅ 2026-09-28

PR #629, squash `fa0fc794`; ADR 0079 (#623) with Amendment 1; plan
`docs/plans/f3.32-fixed-plant-mimic-widget.md` (Fable).

The first stage of the `F3.32` mimic builder, for the first stable version due
2026-10-02. A `mimic` widget type draws one fixed preset, the water train; each
node finds its asset by membership role at read time and shows live values, a
status colour and "Not assigned" when no member carries the role. The builder
offers it only on an asset-group dashboard. A one-off command,
`demo:ion-exchange`, creates the Ion Exchange demo organization with its own
plant, group, mimic dashboard and login.

Verified: CI green, a scratch cold start with the command and a re-seed, and
9 of 9 browser checks on the rebuilt stack. Four reviews; the High (a mimic left
after a scope switch) and the other findings were fixed in the PR.

**Cascade:** `F3.32` stays open for the drawing builder (ADR 0079 decisions
8–9). No row lists `F3.32a` in *Depends*.

### `F3.32b` — the water-train mimic in the Ion Exchange reference style ✅ 2026-09-28

PR #632, squash `d4ee8d5b`; ADR 0079 Amendment 2.

The v1 mimic was plain boxes. It now draws the reference's look: tinted panels,
an illustrated symbol per unit with its values, flow along pipes that carry
fresh data, and an alarm callout under the unit that raised it, coloured from
the severity vocabulary. The owner reviewed it on the rebuilt stack.

**Cascade:** the unit-level preset stays open under `F3.32`.

### `F3.32c` — the mimic layout builder ✅ 2026-09-29

PR #635, squash `1c118873`; ADR 0081 (#634); plan
`docs/plans/f3.32c-mimic-layout-builder.md` (Fable), five gate rulings and seven
plan points.

An organization admin draws a plant on `/admin/mimic-layouts` — symbols, panels,
labels and pipes, with move, resize, undo and redo — or starts from the Water
train preset. The layout is stored in three tenant tables (migration `0088`),
and a dashboard's `mimic` widget can now name a layout instead of the preset.
Each unit finds its asset by membership role, as the preset does, so one layout
serves many plants.

Verified: CI green twice (again after `F3.65c` merged), mutations on every
guard, a scratch cold start, and eight browser checks on the rebuilt stack. Four
reviews; the High (a reopened layout showed its pre-save drawing) and the other
findings were fixed in the PR.

**Cascade:** `F3.32` stays open for network mimics, layouts in templates, KPI
overlays and the unit-level reference preset (ADR 0081 decision 10).

### `F3.32h` — the `qet`, `wmpid` and `drawio` shape modules load on first use ✅ 2026-09-30

PR #664, squash `f14f814f`; the owner ruled it into v1 on 2026-09-30. No ADR: slice-2
ruling R12 of `F3.32f` names the design.

- The three third-party libraries and their per-file credits leave the main chunk:
  847,813 → 780,230 B gzip; `qet` 27,951 B, `wmpid` 17,284 B, credits 15,416 B and
  `drawio` 8,452 B load on first use.
- A glyph loads its own library and draws the `unit` outline (`data-glyph-loading`)
  until the load lands; the palette notice and `/attributions` read the notices through
  the store. The hook sits in each glyph, not in the scene and the palette (a deviation
  from R12 that covers every draw site).
- `chunk-split.spec.ts` fails on any static import of a lazy module.

Verified: CI green first run, reviews fixed, browser B1–B5 PASS.

**Cascade:** discharges the `F3.32f` bundle follow-up; raises `F4.181` (a tab open
across a redeploy cannot load a removed chunk).

### `F3.32f` — administered and uploaded mimic symbol libraries ✅ 2026-09-30

ADR 0086 (#651, squash `8b9fd8b5`); the owner ruled the full row into v1, released
per slice; draw.io is in at the v29.3.2 pin with the licence risk accepted by the owner.

- **Slice 1** — PR #656, squash `272b4be6`: migration `0091` (the Lucide label reads
  "ISC and MIT"); the API refuses an inactive symbol or a symbol from a retired
  library, except what the stored layout already uses; unknown library codes are
  dropped on read; the `/attributions` page.
- **Slice 2** — PR #659, squash `54ed14f0`: migration `0092`; libraries `qet`
  (QElectroTech, 137, CC BY 3.0), `wmpid` (Wikimedia Commons P&ID, 157, public domain
  / CC0 only) and `drawio` (131, v29.3.2, CC BY 4.0); the shape grammar moved to
  `packages/shared/src/contracts/mimic-shapes.ts` with a strict, linear transform;
  per-file credits on `/attributions`; main chunk +77 KB gzip.
- **Slice 3** — PR #661, squash `02acf501`: migration `0093` — organization libraries,
  symbols and settings (FORCE RLS); the `mimic-symbol-libraries` API with a
  per-organization switch and SVG upload parsed with `saxes` (DOCTYPE, entities, PI,
  CDATA, script and style refused); organization symbols embedded in the layout read;
  the Symbol Libraries admin page.

Verified: CI green on each PR, cold starts on scratch databases, integration through
`0093`, a security review whose two ReDoS blockers were fixed, and a browser run
(B1–B11 all PASS).

**Cascade:** raises `F3.32h` (lazy-load the three shape modules) and `F4.177`–`F4.180`.
Owner items outside code, settled 2026-09-30: customer terms do not restrict the
QElectroTech symbols (CC BY 3.0 §4(a)), and the Wikimedia fetch User-Agent contact
`https://www.euphoriainfotech.com` is correct.

### `F3.32g` — mimic preset preview and library glyphs in the presets ✅ 2026-09-29

PR #649, squash `f0ef958f`; owner rulings 2026-09-29 (in v1, no ADR).

The layout library now draws the chosen "Start from" preset under the select, before
Start: the starter itself, with its unit and pipe counts and its libraries. Seventeen
units of the six domain presets draw a Tabler, Lucide or Material Design Icons glyph
from the owner-approved table; the water train keeps its core glyphs and its tanks
keep the live level fill. A started preset chooses every library its glyphs use, so
its first save passes the API. Web only: no migration and no API change.

Verified: CI green on the first run, a code review with its finding fixed, and a
browser run on the rebuilt web image (all seven previews, and a started preset saved
and redrawn).

### `F3.32e` — preloaded mimic symbol libraries ✅ 2026-09-29

PR #647, squash `e35ff776`; ADR 0084 (#643); plan
`docs/plans/f3.32e-mimic-symbol-libraries.md` (Fable).

A layout now chooses its symbol libraries: Core (the 29 own drawings), Tabler
Icons (MIT), Lucide (ISC) and Material Design Icons (Apache 2.0) — 438 symbols
in all. The palette has a tab per library and a search box. Migration `0090`
turns the symbol list into a lookup table with a foreign key; the drawings are
vendored code with their licence notices.

Verified: CI green on the first run, a scratch cold start, four reviews with
their findings fixed, and a browser run on the rebuilt stack.

**Cascade:** raises `F3.32f` (organization libraries, an admin switch, SVG
upload and sources that need per-file licence work, ADR first).

### `F3.32d` — mimic symbols and presets for every asset domain ✅ 2026-09-29

PR #641, squash `92bbaf97`; ADR 0082 (#640); plan
`docs/plans/f3.32d-mimic-domain-presets.md` (Fable).

The mimic editor was water-only. It now has 29 symbols in eight palette groups
(electrical, IT and UPS, HVAC, mechanical, environment and facility added), and
six new presets — one per asset domain — that a dashboard widget can show and
the layout library can start from. Migration `0089` widens the symbol CHECK and
adds 18 role codes. The water train draws exactly as before.

Verified: CI green on the first run, a scratch cold start, three reviews with
their findings fixed, and seven browser checks on the rebuilt stack; the owner
reviewed the six drawings.

**Cascade:** raises `F3.32e` (an administered symbol library, ADR first).
`F3.32` stays open for network mimics, layouts in templates, KPI overlays and
the unit-level reference preset.

### `F3.65c` — charts and schematics follow the theme; the switch ✅ 2026-09-29

PR #636, squash `4ca20b09`; ADR 0078 Amendment 3; plan
`docs/plans/f3.65c-charts-schematics-switch.md` (Fable), nine owner rulings.

The last hex colours in `apps/web` — charts, the CRAC, SLD and SMOC schematics,
the world map, the formula editor and the login hero — now read the 41 roles,
through one resolver and one theme store, and repaint on a theme change without
a reload. A sun / moon switch in the header's user area writes `bms.theme`.
The colour gate is at zero: palette, hex and colour functions are hard zeros by
file, and the stock palette and the `bms` block are gone from the Tailwind
config.

Verified: the colour gates and every chart, map and editor toggle spec, each
new assertion shown red on its mutation; the browser layer in light and dark on
the rebuilt web container (the formula editor held by its unit specs). Two
reviews; the code review's CodeMirror dark-theme blocker and five ungated chart
toggles were fixed test-first.

**Cascade:** `F3.65` is complete. A `chore(agents):` PR brings AGENTS.md §5 up
to date.

### `F3.33` — IONSiTE NEXUS replaces TRINETRA on screen ✅ 2026-09-29

PR #644, squash `cbac533d`; ADR 0083 (four gate questions, owner-ruled);
plan `docs/plans/f3.33-ionsite-nexus-rebrand.md` (Fable).

The product reads **IONSiTE NEXUS** wherever a user sees its name — the web
shell, the login page, the tab title, report mails, test notifications, the
API documentation and the onboarding assistant — with a two-line text wordmark
in the theme's roles in place of the TRINETRA logo image, and the client's own
descriptor as the tagline. Contracts (the webhook signature header), internal
identifiers and repository documents keep their names. A repository gate fails
if the old name comes back to a user-visible source.

Verified: the gate and every changed string held by a spec, each shown red
first; the full suite; the API titles served by the rebuilt container; the
browser in both themes. Two reviews; the code review's comment-stripper false
green was fixed test-first.

**Cascade:** none. A `chore(agents):` PR records the on-screen name in
AGENTS.md and CLAUDE.md. Demo host: an existing Keycloak realm keeps
"TRINETRA" until an admin edits its display name.

### `F3.71` — a neumorphic surface style beside the flat one ✅ 2026-09-29

PR #652, squash `ff0708f1`; ADR 0085 with Amendment 1 (owner-ruled at the
start gate after an approved Control Room prototype); plan
`docs/plans/f3.71-neumorphic-surface-style.md` (Fable).

A user chooses **Neumorphic** or **Flat** beside Light / Dark; the choice lives
in the browser and applies before first paint, neumorphic by default. The
colour palette is unchanged: depth comes from soft shadow pairs built from the
existing roles. Every screen names its surfaces through one vocabulary, so Flat
keeps the look the app had before. The chrome stays flat, and schematics, maps
and charts keep their own drawing.

Verified: new gates for the boot script, the shadow tokens, the vocabulary and
flat parity, each shown red by its mutation; the full suite; the rebuilt web
image in the browser in all four combinations; two reviews. The owner reviewed
the running app and tuned the shadow strength.

**Cascade:** none. A `chore(agents):` PR records the surface style in
AGENTS.md §5 beside `ESKOM_SMOC.html`.

### `F4.176` — the Control Room site view stops firing ~2,900 `/recent` reads per load ✅ 2026-09-30

PR #657, squash `6ef449cc`; ADR 0074 Amendments 2 (owner-accepted, first
commit of the PR) and 3 (closure); plan
`docs/plans/f4.176-schematic-latest-read.md` (Fable). In v1 by owner ruling.

The schematic provider read `/recent` once per asset and point key, twice, so
the SMOC site view made 2,924 requests on each load and the browser refused
most of them. A new batched read, `GET /telemetry/points/latest`, answers the
latest sample of each pair in the window, with one index probe per pair; the
provider now makes one request for every 50 assets. The reviews replaced a
`DISTINCT ON` that grew with the window (up to 14.7 s cold) with the per-pair
probe (62–109 ms), refused control characters in a key, and made a failed or
drifted batch leave the others applied.

Verified: every gate shown red by its mutation; the integration suite against
Postgres; the full suite; the rebuilt API over HTTP; the browser with the
simulator running — one SMOC load made 0 `/recent` and 1 `/points/latest`
reads, and `/sld` and `/crac` still show live values.

**Cascade:** no row lists `F4.176` in *Depends*. Three residuals are recorded
in ADR 0074 Amendment 3, without a row. No `chore(agents):` change owed.

### `F3.72` — one Control Room section: the estate level, `/` as the entry level, the Assets & RTUs site tab ✅ 2026-09-30

PR #663, squash `4d1721e4`; ADR 0087 decisions 1–3 (#660); plan
`docs/plans/f3.72-control-room-section.md` (Fable; owner rulings OQ1–OQ9 and
the step-5 landing ruling). In v1 by owner ruling.

The "Dashboard" menu entry is gone: "Control Room" holds the estate (the old
`/` content plus organization cards), the organization level (now with Asset
health, the load trend and its dashboards) and the site. `/` renders the
user's entry level in place, so a user with one organization or one site
sees that level at once. The site view gains an "Assets & RTUs" tab with the
old location page, and `/locations/:id/dashboard` redirects to it. Each level
lists the library dashboards for its scope. Three optional API filters narrow
the caller's readable set; an unreadable id answers empty, never 403.

Verified: new cases red→green in every unit; the code review's three
false-green gaps closed by mutation-red cases; the security review's L1
fixed and L2 tested on the real database; the browser run as `admin`,
`phe-admin` and `wc-hvac-admin` on images built from the branch.

**Cascade:** `F3.73` (the SMOC standard site template) lists `F3.72` and is
now unblocked, after the first stable version. Owed: the `chore(agents):`
sweep (AGENTS.md names `/` as the dashboard).

### `F3.73` — the SMOC standard site template ✅ 2026-10-01

Five stacked PRs, all merged 2026-10-01 into the first stable version by
owner ruling (the v1 cutoff moved to 13:00 IST that day): #670 (`cabf67f4`,
the tabs seam, 0094), #673 (`d6966a53`, template target and per-tab scope,
0095), #674 (`b2891ffd`, five site widget types, 0096), #675 (`3f966350`, the
SMOC standard template, the site-layout actions and the seed) and #676
(`a080726d`, the web tabs, *Make site layout* and the closure docs); #675 and
#676 merged together by owner ruling. ADR 0087 decisions 4–7 and Amendment 1; plan
`docs/plans/f3.73-smoc-site-template.md` (Fable; owner answers OQ1–OQ7 in §9,
deviations in §12).

A dashboard has tabs. A tab binds at most one asset group of the dashboard's
site, so a `mimic` works on a domain tab; the same-location rule is held in
the database (migration 0094). A site template (`target = 'site'`) holds the
SMOC standard content: Overview, then `sld`, `ups`, `hvac`, `it`, `env` and
`water`. Five widget types read `GET /dashboards/:id/site-widgets`: the active
alarms rail, the state legend, the asset-class strip, the module summary card
and the critical-systems list. Three actions make a copy through one planner
(`SiteLayoutService`): the per-site "Make site layout" button, the instantiate
site arm and the bulk "Apply to all sites". The seed makes copies for CSMOC
Gauteng and the six PHE stations. The site view shows the tabs; the builder
edits them. A later template version does not overwrite an edited copy, and
the generated view stays as the fail-safe.

Verified: unit, jsdom and integration cases red→green per PR; the mutations
the plan names red their assertions (substitutions in plan §12).

**Cascade:** `F3.74` (live breaker state) and `F3.75` (`RSMOC-WC` onto the
template) list `F3.73` and are unblocked. Owed: the `chore(agents):` sweep
(AGENTS.md still names one dashboard per site).

### `F3.77` — the site Overview leads with alarms, and a wall mode ✅ 2026-10-02

Three PRs, merged in order 2026-10-02: #685 (`63022eeb`), #686 (`ae196e63`)
and #688 (`d86a3a09`). ADR 0087 Amendment 3 (accepted 2026-10-01, #684); plan
`docs/plans/f3.77-overview-and-wall-mode.md` (Fable; owner answers OQ1–OQ7 in
§11). Shaped with `/impeccable shape` after the F3.73 design critique; the
brief and `apps/web/PRODUCT.md` landed in #684.

SMOC standard stock v3 changes the Overview only: the problem tiles (Active
alarms, Offline assets, Total load, Asset health), the active alarms rail beside
the "Critical systems" list, the asset-class strip, and the state legend as one
row. The module cards leave the stock Overview. A seventh widget icon,
`offline`, is used by the Offline assets tile. The seed moves an untouched
seeded Overview to v3 through a frozen stock history, and supersedes any older
stock row of its own (`isSeedStockSiteTemplate`). Every group tab shows a status
marker. Wall mode (`?wall=1&every=30` on the site route) hides the app shell,
shows a seconds clock and the time of the newest read, rotates through the tabs,
and pauses on a key press or a click. A 401 on a wall URL keeps a same-origin
return path, and the sign-in page shows "Session ended". No colour changed.

Verified: TDD with mutations per task; a full suite with coverage per PR on its
own scratch database; a merge-skew check of B and C on the moved main; the
shared stack rebuilt from `d86a3a09`, with all seven seeded Overviews at v3;
browser 9 of 9 with the pane visible (order, legend fit, the icon, markers, Open
links, wall bar and rotation, pause and resume, session ended, return after
sign-in).

**Cascade:** `F3.74` PR5 takes stock v4 on this seam (Amendment 3 ruling 10).
No `chore(agents):` sentence is owed by this row.

### `F3.74` — live breaker state on the electrical mimic ✅ 2026-10-03

Five PRs, merged in order: #687 (`17175232`), #690 (`14c746f6`), #694
(`41cd928a`), #695 (`7bb6283d`) and #697 (`c2eee4fa`); ADR 0088 (#680) and its
Amendments 1 and 2; plan `docs/plans/f3.74-live-breaker-state.md` (revision 3).
Effort 13–15 days.

PR5 ships SMOC standard stock v4 (the electrical tab: `lv_single_line` and a
breaker table titled "Breakers"; the Overview: a compact diagram beside the
class strip), a seed upgrade that moves an untouched seeded tab to v4 per tab
and leaves an edited tab whole, the demo dashboard `sld-demo-rsmoc-wc` at
`RSMOC-WC`, and a simulator that trips CR-Q9. No migration in PR5; PR4 took
`0099`. Owed: the browser check after the stack rebuild, and the
`chore(agents):` PR for AGENTS.md lines 870–871.

### `F3.21` — the tool-calling onboarding agent loop ✅ 2026-10-03

PR #705, squash `9ff272e1`; ADR 0090 (#702, `a34638d8`) and its Amendment 1
(#703, `bead5a88`); plan `docs/plans/f3.21-agent-tool-calling-loop.md`.
Effort 5–7 days.

- The onboarding chat runs a model with 17 tools that edit the session draft:
  at most 8 tool calls and 45 s per turn, 20 history messages. The model
  cannot commit. `propose_commit` binds a proposal to a hash of the draft, and
  only the user's `confirm commit` or the Commit button commits it, after a
  `FOR UPDATE` re-check of that hash. Since `F3.86` (2026-10-13) the typed `confirm commit` is retired; the Commit button or the copilot's `onboarding.commit` Confirm card commits.
- Three providers behind one port: OpenAI, OpenRouter and Anthropic. `.env`
  sets the platform default (`LLM_PROVIDER`). An organization can store its
  own key on a new admin page, `/admin/organizations/:orgId/ai-assistant`, in
  the new table `bms.organization_llm_settings` (migration `0100`, FORCE RLS,
  the key encrypted, only its last four characters shown).
- With no provider, or after a provider error, the rule-based path runs, with a
  notice.

Verified: CI green; a cold start; `0100` on the dev stack; one live
OpenRouter turn; `browser-verifier` 10/10. Not checked live: the OpenAI and
Anthropic providers (no keys).

**Cascade:** `F3.22`, `F3.23`, `F3.24`, `F3.25`, `F3.26` and `F3.27` are
now unblocked — each of their other dependencies is done. Owed: the
`chore(agents):` sweep, and `F4.185` (the shared credential scrub).

### `F4.186` — key rotation re-encrypts the stored AI-assistant keys ✅ 2026-10-04

PR #709, squash `8a2d32b9`; raised by the `F3.21` `chore(agents):` sweep (#707).
No ADR: ADR 0090 Amendment 1 A3 already names ADR 0062 rotation for
`bms.organization_llm_settings`. No migration.

- `rotate-credentials` walks the table as its third carrier and reports it as
  `organizationLlmSettings`; it writes only the ciphertext, the IV and the
  version, never `key_last4` or `updated_at`.
- The AI-assistant save takes a per-organization advisory lock and reads the
  row `FOR UPDATE` inside its transaction, so a save cannot undo a rotation,
  keep another provider's key, bring a deleted key back, or clear a key
  unaudited (security review M1, re-review L-a, L-b, L-c).
- `docs/security/encryption-at-rest.md` names four encrypted stores.

Verified: CI green first run, reviews fixed, 9 mutations killed, full api
project green, running-stack rotation skip → rotate → decrypt MATCH. Browser
N/A.

**Cascade:** no row lists `F4.186` in *Depends* except the new `F4.187`
(`remove()` audits from an earlier read). No `chore(agents):` change owed.

### `F4.187` — removing the AI-assistant setting audits the row it deleted ✅ 2026-10-04

PR #713, squash `035550ce`; raised by the `F4.186` security re-review (I-3).
No ADR, no migration.

- `remove()` takes the same per-organization advisory lock as the save, then
  deletes with `RETURNING` and audits the row it deleted. A save that commits
  while the remove waits is described correctly, and a delete that removed
  nothing writes no audit.
- One helper holds the lock key for the save and the remove.

Verified: CI green first run, reviews fixed, 7 mutations killed, full api
project green, running stack: a delete audited its row exactly, and a repeat
delete wrote no audit. Browser N/A.

**Cascade:** no row lists `F4.187` in *Depends*. No `chore(agents):` change
owed.

### `F4.188`, `F4.189`, `F4.190` — the `F3.78` follow-ups ✅ 2026-10-04

PR #718, squash `2efdab93` (`F4.188` and `F4.189`); `F4.190` is an ops step
with no PR. No ADR, no migration.

- `F4.188`: `keycloak:provision` bounds every request by the client's
  10 s limit and fails by step and limit, never hanging on a Keycloak that
  accepts the connection and never answers.
- `F4.189`: the create-user, create-asset-group and add-member bodies are
  `.strict()` (owner ruling); an unknown key is a 400, not dropped.
- `F4.190`: the shared Keycloak runs on `bms-keycloak-data`; the realm was
  re-imported, the four linked rows relinked to the pinned ids at the owner's
  sign-ins, and the shared api has its `bms-api-admin` secret again.

Verified: CI green first run; three reviews, their test gaps fixed; full suite
10,733 pass (the four failing files are shared-DB state, one of them red on
`main` too); running stack: the built controller answers 400 on an unknown
key, the new CLI exits 0 against the live Keycloak, and all four subjects match
the live Keycloak ids. Browser N/A beyond the owner's sign-ins.

**Cascade:** no row lists `F4.188`, `F4.189` or `F4.190` in *Depends*. No
`chore(agents):` change owed.

### `F3.78` — user, access-grant and asset-group administration ✅ 2026-10-04

Four PRs: #696 (`7c991951`), #704 (`e6a391e1`), #711 (`100346da`) and #712
(`311711a1`); ADR 0089 (#693, `91be9e70`, accepted 2026-10-02); plan
`docs/plans/f3.78-user-administration.md`. MFA is deferred to `F4.13` (owner
ruling).

- PR1: migration `0098`; the `oidc_subject` link to a Keycloak account;
  `disabled_at` checked on every request, with an open socket closed through
  NOTIFY; `KeycloakIdentityAdminClient` (`bms-api-admin`); Keycloak provisioning and
  its runbook.
- PR2: the `/admin/users` API (create in Keycloak first, with an undo; a role
  PATCH mirrored to the realm role; deactivate and reactivate; a temporary
  password) and the grants API. The seed skips linked users' rows and grants.
  The `bms-keycloak-data` volume.
- PR3: the Users & Access screen: users list, create, edit and
  temporary-password modals, a grants drawer, the local-mode and unlinked
  states, an uncontrolled password field.
- PR4: asset-group create, update, add-member and remove-member API and
  screen; OpenAPI request bodies for the users, grants and asset-group routes;
  the fix for the asset-groups filter bar, which navigated to the Locations
  page (on `main` since `F3.37`).

**Cascade:** no row lists `F3.78` in *Depends*. Owed: the `chore(agents):`
sweep; `F4.188` (the provisioning CLI has no request timeout), `F4.189` (three
request bodies are not `.strict()`) and `F4.190` (the one-time realm re-import
on the shared Keycloak, an owner-gated ops step).

### `F3.76` — the Master Data Hub in five areas ✅ 2026-09-30

PR #668, squash `427adf8d`; the owner ruled it into v1 on 2026-09-30, with no
ADR (navigation only). Proposal canvas:
https://claude.ai/artifact/ChtpKCXjEpT5bfrovDP25h.

- The seventeen Master Data tabs are five areas: Sites & Equipment,
  Reference Data, Templates & Visuals, Data Input and Notifications. The page
  shows the area tabs and the selected area's sub-tabs; the sidebar shows
  the hub and one entry per area.
- `/admin` is a landing page with one card per area the role sees.
- A drill-down selects the level whose table it shows. Symbol Libraries has
  a tab; the Notifications tab is called Channels.
- Every tab keeps its own role gate; a `location_admin` sees four areas.

Verified: CI green first run, reviews fixed, 13 mutations killed, browser
B1–B9 PASS.

**Cascade:** no row lists `F3.76` in *Depends*. No `chore(agents):` change
owed.

### `F4.182` — the RTU dialog sets the device ID ✅ 2026-09-30

PR #671, squash `2a84b6ac`; raised the same day by the v1 user guide as item
PO-1, and the owner ruled it into v1. No ADR: ADR 0016 §3 already names
`rtus.rtu_code` the routing key, and the API already accepted it.

- The Add and Edit RTU dialogs have a "Device ID (dev_id)" field, and the RTU
  list has a "Device ID" column. The ingest host matches each MQTT payload's
  `dev_id` against this value.
- The value is trimmed. An edit sends it only when it changed, so an Edit
  never turns a NULL into `''`. A duplicate shows the `F4.60` 409 sentence.
- The ingest host reads device IDs only at start, so a restart is still
  needed after a device ID is set. The v1 guide states this step.

Verified: CI green first run, reviews fixed, 4 mutations killed, browser
B1–B7 PASS.

**Cascade:** no row lists `F4.182` in *Depends*. No `chore(agents):` change
owed. Not in this row: a device-ID column in the onboarding workbook and the
rule-based chat, and an MQTT topic field on the dialog.

### `F3.79` — a site map on the Control Room organization level ✅ 2026-10-04

PR #722, squash `3895db42`; raised and ruled by the owner on 2026-10-04,
with no ADR (no route, schema, contract, dependency or role-gate change).

- The organization level shows a full-width **Site map** card above the site
  cards and the alarms rail: only that organization's pins, and a pin's popup
  opens the site's Control Room overview.
- Every active location is a map pin. Only the seed wrote
  `bms.map_locations`, so a location created in Locations admin or by
  onboarding had no pin; `MapService.sitesLive` now adds each active location
  that no pin joins, from its own columns.
- `GET /map/sites` scopes a pin that joins a location by the location id, not
  by its name (security review: location names are tenant free text and not
  unique, so a name match showed another organization's same-named location).
- A new location's default coordinates are Mumbai (19.076, 72.8777) in the
  admin form, the onboarding agent and the workbook.

Verified: CI green, reviews fixed, 12 mutations killed, browser PASS as
`admin`; the owner checked the Control Room as `phe-admin`. The four leaked
`F3.35`/`F3.73` test locations were deleted from the shared database.

**Cascade:** no row lists `F3.79` in *Depends*. No `chore(agents):` change
owed.

### `F3.22` — the onboarding agent onboards asset templates ✅ 2026-10-04

ADR 0091 (#717, `d7b6bdcf`); PR 1 #720, squash `2735b52b`; PR 2 #724, squash
`40384388`; plan `docs/plans/f3.22-agent-templates.md` (PR 1 in §§1–12 with the
§2a amendments, PR 2 in §13). Effort 4–5 days.

- PR 1 made the template create, publish and instantiate cores take a
  transaction, with no change in behavior. `VocabulariesService` reads on the
  caller's transaction.
- PR 2 added draft `templates[]` and `assets[].template`, and raised the agent
  tools from 17 to 24. A stock template imports, or the agent authors a
  points-only template. The proposal names every publish, for example
  `will publish 'water-softener' v1 (cannot be edited afterwards)`.
- One transaction commits it all: the templates are created and published, and
  the templated assets are instantiated through the cores. The web preview
  shows the new lines.

Verified: CI 1,000 files / 10,930 tests (PR 1) and 1,012 files / 11,105 tests
(PR 2); two review rounds on each PR, all findings fixed; live on the rebuilt
stack (`bms-api-1` image `926cf8a5`) with OpenRouter `z-ai/glm-5.3-flash`,
`browser-verifier` 8/8. Cold start N/A (no migration). Not checked live: the
OpenAI and Anthropic providers. Test rows remain in organization PHEWB:
location "F322 B Plant", RTU-F322B, template `water-softener` v1, assets
SOFT-F322-1 and SOFT-F322-2.

**Cascade:** no row lists `F3.22` in *Depends*, so nothing is unblocked. Owed:
the `chore(agents):` sweep (the AGENTS.md "17 tools" text and the ADR 0091
promotion), and three rows raised by the live check: `F4.192` (an
all-templated draft needs one extra turn), `F4.193` (version wording and two
review lows) and `F4.194` (the chat page opens a new session on every load).

### `F4.192`, `F4.193`, `F4.194` — the `F3.22` follow-ups ✅ 2026-10-04

PR #727, squash `89516729` (`F4.192`); PR #728, squash `659f87fd`
(`F4.193`); PR #729, squash `7aebcd87` (`F4.194`). No ADR, no migration, no
contract change; one owner ruling each.

- `F4.192`: a draft whose every asset is templated skips the `point_keys`
  phase, so the agent proposes it with no extra turn; a refusal with no field
  error names the phase.
- `F4.193`: the import line names the version the commit publishes first
  (`it publishes as v1 on commit (stock release v5)`), the Committed line says
  `templates published`; a draft template named at another version is refused;
  one 128 bound for the onboarding check and the instantiate guards.
- `F4.194`: the onboarding chat page keeps its session in `?session=`, so a
  reload resumes the conversation and the credentials form posts to the session
  on screen.

Verified: CI green on all three; one `code-reviewer` round each, findings
fixed; 18 new specs and jsdom cases, each reddened by its own mutation (run).
Live on the rebuilt stack (`main` `7aebcd87`) with OpenRouter in PHEWB: the
reload kept the session and sent no create; `water-ro` imported with the new
line, two templated assets proposed with no point-key turn, committed with
`1 template published`. The second agent turn stopped at the 45 s turn limit
after its two writes (ADR 0090 cap, not a defect of these rows); the next turn
proposed. Test rows remain in PHEWB: location "F4192 Plant", RTU-F4192,
template `water-ro` v1, assets RO-F4192-1 and RO-F4192-2.

**Cascade:** no row lists `F4.192`, `F4.193` or `F4.194` in *Depends*.
Raised: `F4.195` (two onboarding paths still treat an all-templated draft as
one that needs point keys). No `chore(agents):` change owed.

### `F4.195` — one point-key question for the onboarding paths ✅ 2026-10-05

PR #731, squash `d2aee705`. No ADR, no migration, no contract change.

- `draftNeedsPointKeys`, exported beside `inferPhase`, is the one test for
  "this draft still has to declare point keys". `inferPhase`, the guided chat's
  rule-based turn and `excelImportFollowUp` call it, so the chat no longer adds
  `kw` to an all-templated draft, nor to a draft that chose the existing
  catalog. The chat keeps its stored-phase term, which the `F4.103` cap spec
  needs; a review removal of it was reverted after the full suite.
- `excelImportFollowUp` asks for a mapping only when a plain asset has none.
- `remove_point_key` refuses a key an authored draft template uses and the
  catalog does not hold, naming the templates; one copy of a duplicate key can
  still leave.

Verified: CI green; 10 new `it()`s, 13 mutations run, each reddening its own
`it()`; the full suite's 8 failures explained (2 specs edited mid-run, 6
file-scan time-outs that pass alone). Reviews: one Medium (duplicate key)
fixed, nothing else blocking. No live check: API only, gated by the specs.

**Cascade:** no row lists `F4.195` in *Depends* except the new `F4.196`.
Raised: `F4.196` (a draft PATCH can drop a point key a draft template uses, and
the draft still reads as ready). No `chore(agents):` change owed.

### `F4.196` — validation reads the commit's point-key rule ✅ 2026-10-05

PR #734, squash `a147ad02`. No ADR, no migration, no shared contract change.

- The template context carries the fleet point-key catalog (code → active),
  read once per request beside the templates.
- `validateDraftTemplates` applies the commit's rule to each authored template
  point: active in the catalog, or declared by the draft and absent from the
  catalog. An inactive catalog key is refused even when declared. A
  `PATCH :id/draft` that drops a template's key no longer reads ready.
- `add_template` and `remove_point_key` ask the same rule, so the tools and the
  validator agree.

Verified: CI green, and `main` green on `a147ad02` after #733; 12 new `it()`s,
13 mutations run, each reddening its target; the onboarding folder with the
integration DB, 0 skipped. Reviews: nothing blocking; two security Lows (one
`point_keys` read per request, one error per unresolved point) left as noted.

**Cascade:** no row lists `F4.196` in *Depends* except the new `F4.205`.
Raised: `F4.205` (validation does not check a stock template's point keys).
No `chore(agents):` change owed.

### `F4.197`–`F4.203` — the v1 user-guide defects ✅ 2026-10-05

Rows raised in #733 (`67dd14ac`) from the 2026-10-05 v1 user-guide pass, with
owner rulings per row. Three PRs, built in parallel in separate worktrees, no
ADR, no migration:

- #737 (`353b09b4`) — `F4.197` Asset Groups refusals read through
  `apiErrorMessage`; `F4.200` shared role labels on the Users page;
  `F4.201` asset-group grant targets and rows name their location (optional
  `locationName`, organization-checked `LEFT JOIN`); `F4.202` one
  `ConfirmDialog` before Deactivate, grant Remove and member Remove.
- #736 (`06826acb`) — `F4.203` the deactivated 401 carries
  `code: "account_deactivated"`; the sign-in and callback pages say why.
- #738 (`f8d3099c`) — `F4.198` in-house bold segments in the chat;
  `F4.199` suggested-reply buttons, and a guided script whose replies each
  reach their step (owner rulings after two review rounds).

Verified: each mutation run; reviews (code, security, compliance per PR, a
second code round on #738) all fixed or recorded; CI green on each PR. Live on
the stack rebuilt from `f8d3099c` (bundle `index-o490Fkum.js`): every row
passed in `browser-verifier` runs, `F4.203` with `wc-admin` deactivated by
SQL and restored. Not checked live: the guided chat mode (no organization runs
it; owner chose the specs).

**Cascade:** no row lists these IDs in *Depends* except the new ones. Raised:
`F4.206` (a late 401 from an old session), `F4.207` (move `GrantsDrawer`),
`F4.208` (guided MQTT topic). `F4.204` (the raw-JSON sweep) stays open. No
`chore(agents):` change owed.

### `F4.204` — every refusal reaches the screen through `apiErrorMessage` ✅ 2026-10-05

PR #740, squash `8b2f3735`. Web only; no ADR, no API or contract change.

- A parser gate (`tests/f4.204-raw-error-message-render.test.ts`) measured 35
  raw error reads in 22 files: 20 defects, 12 route-only, 3 allowlisted. All 32
  now read through `apiErrorMessage`, and the gate refuses a new raw read.
- `asset-templates-page:368` was a defect the row's grep missed;
  `duplicate-dashboard-dialog` was not a defect.
- The private `failure()` parsers in `api/escalation.ts` and
  `api/notifications.ts` use `apiErrorMessage` (owner ruling), so a Zod
  array message reads as sentences.

Verified: CI green; web and repo projects locally; four gate mutations, each
reddening its target; every jsdom defect case red before its fix. Live on the
stack (bundle `index-DmRlOqH1.js`): Point Keys shows a sentence for a
duplicate code and an invalid code where the raw bodies were envelopes.
Reviews: nothing blocking; the scanner was widened for seven missed shapes.

**Cascade:** no row lists `F4.204` in *Depends* except the new rows.
Raised: `F4.209` (Work Orders re-renders without end while its list has no
data), `F4.210` (the sign-in callback shows the IdP's `error_description`
before it checks `state`), `F4.211` (a duplicate point key answers 500). No
`chore(agents):` change owed.

### `F4.205`–`F4.211` — seven rows from the 10-05 reviews ✅ 2026-10-06

Four PRs by surface (owner ruling), all squash-merged 2026-10-06; no ADR, no
migration, no new dependency.

- **#745** (`9d53a074`) — `F4.211`: a duplicate unique key answers 409 with a
  sentence at 8 write sites in 5 services (owner ruling: all of them here).
  `F4.205`: validation applies `unresolvedPointKey` to a stock entry's
  measured, derived and formula keys.
- **#743** (`e460f5b1`) — `F4.210`: the OIDC callback checks `state` before it
  reads the IdP error, and never shows `error_description`. `F4.206`: a 401
  clears the session only when it carried the current bearer (53 sites, 24
  files, through a required parameter).
- **#742** (`276efc99`) — `F4.209` (P2, owner set): a stable empty row list
  stops the Work Orders render loop; a commit-bound Profiler makes a
  regression fail in seconds instead of hanging. `F4.207`: `GrantsDrawer`
  and its helpers move out of `users-page.tsx` (999 → 723 lines).
- **#744** (`c08acaca`) — `F4.208`: a Topic field and a guided `topic:` turn
  (owner ruling: both); the 255-character bound in `@bms/shared`.

Built with three workflows (plans on Fable, a serial build on Opus in
worktrees, nine reviewers) and two further `F4.208` fix rounds. Verified: CI
green on each PR; the four heads merged locally — `main` at `c08acaca` is
byte-identical to that tree — passed `typecheck`, `typecheck:tests` and the
full suite with the DB (1014 files; the one real failure, the Save topic
button's pending name under `F4.168` H15, was fixed in #744; 10 site-layout
seed cases fail on unchanged `main` against the local DB). Live on images
built from that tree (bundle `index-D-2Ybxsl.js`): the `F4.210` callback
shows no attacker text. Other live checks skipped by owner ruling.

**Cascade:** no row lists these seven in *Depends* except the new rows.
Raised: `F4.212` (mimic pages, effect per render), `F4.213` (`F4.205` tool
parity), `F4.214` (the `/me` residual of `F4.206`), `F4.215` (wildcard MQTT
topics), `F4.216` (migrate answers 500 on a duplicate source key), `F4.217`
(`onboarding-chat.service.ts` at 996 lines), `F4.218` (a colon-less "topic"
question appends an RTU). No `chore(agents):` change owed.

### `F4.212`–`F4.218` — seven rows from the 10-06 reviews ✅ 2026-10-06

Three PRs by surface (owner ruling), all squash-merged 2026-10-06; no ADR, no
migration, no new dependency. One additive contract value
(`source_key_already_used`, ADR 0030).

- **#747** (`0a60f2d8`) — `F4.212` (P4, owner set): the mimic pages share
  `useOrganizationChoice()` with a stable empty list. `F4.214`: a `/me`
  401 records its reason only when the store did not change during the
  request or holds the request's token, checked after the body read.
- **#748** (`e2e0b19b`) — `F4.217`: the guided onboarding mode moves to
  `onboarding-chat-rule-based.ts` (service 996 → 480 lines). `F4.218`: a
  topic question in the RTU step changes nothing; the capture needs the
  colon. `F4.215`: onboarding refuses an MQTT wildcard topic. `F4.213`: the
  template tools apply the stock point-key rule.
- **#749** (`0ecd90f6`) — `F4.216`: a migration refuses a duplicate source
  key at plan time and translates the race at write time.

Built with four workflows (seven plans on Fable, three build chains in
worktrees, nine reviewers, a fix round with re-reviews). Verified: CI green on
each PR; the three heads merged locally — `main` at `0ecd90f6` has the same
tree — passed `typecheck`, `typecheck:tests` and the light repo job; each
branch passed the full suite with the DB except 10 site-layout seed cases that
fail on unchanged `main` against the local DB (the one real failure, the
`F4.104` import gate after the `F4.217` move, was fixed in #748). Live on
images built from that tree (bundle `index-BKRLOP5D.js`): new code in both
images, `/health` 200; sign-in checks skipped by owner ruling.

**Cascade:** no row lists these seven in *Depends* except the new rows.
Raised: `F4.219` (the `F4.206` path checks before the body read), `F4.220`
(`NAMES_A_PROTOCOL` matches inside words), `F4.221` (the admin RTU route
accepts a wildcard topic), `F4.222` (a point-key race still answers 500). No
`chore(agents):` change owed.

### `F4.219`–`F4.222` — four rows from the F4.212–F4.218 reviews ✅ 2026-10-06

Two PRs, web and API (owner ruling), both squash-merged 2026-10-06; no ADR,
no migration, no new dependency. One new shared export
(`mqttTopicHasWildcard`, `@bms/shared/ingest`).

- **#751** (`a1aad868`) — `F4.219`: a 401's reason records only when the
  store is still cleared after the body parse.
- **#752** (`a0295d9b`) — `F4.220`: one whole-word protocol table for the
  guided mode and the intercept, every old spelling kept. `F4.221`: one
  wildcard predicate for ingest, onboarding and the admin RTU routes, which
  now answer 400. `F4.222`: a raced point-key collision answers 409.

Built with two workflows (four plans on Fable; build, review and fix per row
in four worktrees) and a hand-run review of `F4.220`, whose result the
workflow skipped. Verified: CI green on both PRs; one full suite on the merged
tree — `main` at `a0295d9b` has the same tree — 1022 files passed, with the
10 site-layout seed cases that fail on unchanged `main` against the local DB
and one integration case green alone. Live on images built from that tree
(bundle `index-B6Vod4_w.js`): new code in the image, `/health` 200; sign-in
checks skipped by owner ruling.

**Cascade:** no row lists these four in *Depends* except the new rows.
Raised: `F4.223` (an empty MQTT topic stored as `''` collides on the index),
`F4.224` (the intercept's question words match inside other words). No
`chore(agents):` change owed.

### Track E — `F3.27`, `F3.25`, `F3.23`, `F3.26`, `F3.24a` and two test and bug rows ✅ 2026-10-07

Seven PRs, squash-merged 2026-10-07 in the owner's build order
(`F3.27` → `F3.25` → `F3.23` → `F3.26` → `F3.24a`). One docs PR first, then one
PR per row; one migration (`0101`), no new dependency.

- **#754** (`3b4f8a7f`) — ADR 0092–0095 and ADR 0090 Amendment 2; the decision
  record for the whole track (docs).
- **#755** (`c658156a`) — `F3.27`: a provider error writes nothing; guided
  writes go through the tool registry; a spec classifies every tool as guided
  or agent-only.
- **#756** (`e59140ec`) — `F3.25`: draft checkpoints (ring of 10), hash-bound
  `POST sessions/:id/rollback`, the phrase `undo`, `suggest_replies`; migration
  `0101_onboarding_session_checkpoints`.
- **#757** (`d487e924`) — `F3.23`: one mapping predicate for the tools and the
  validator; `add_point_keys`, `map_points`, `get_asset_points`. Closes
  `F4.119`.
- **#758** (`6206d275`) — `F4.226`: the tenant-context fleet test asserts a
  superset. `main` was red after #756 because parallel integration suites add
  organizations; this PR fixes the test, not the code.
- **#759** (`85c7fba5`) — `F3.26`: `find_existing`, a tenant-only read of the
  organization's inventory; `list_point_keys` filters and `inUse`.
- **#760** (`7e1cf1e8`) — `F3.24a`: the protocol catalog in code and shared
  MQTT config schemas; fixes the empty `listCatalog` caused by the table that
  no migration ever created.

The agent tool registry went from 24 to 29 tools. Owner rulings at each PR gate
are recorded in the ADRs (0090 Amendment 2, 0092–0095). The `F3.25` ruling
corrected ADR 0094 decision 6: the chat write is not hash-bound, so a
two-tab race stays open as `F4.227`.

**Open follow-ups:** `F3.24b` (live discovery, waits for `F1.4` or `F1.5` and
its own ADR); `F4.223` and `F4.224` (the guided RTU flow; `F4.224` lands after
`F3.24a` as its own PR); `F4.225` (the unit and domain check at tool time);
`F4.227` (hash-bind the chat write).

**Owed:** a `chore(agents):` sweep PR. AGENTS.md says "24 tools" and the
registry has 29; AGENTS.md still lists `protocol_catalog` as a vocabulary
table, and it is now code in `@bms/shared/ingest`.

### `F4.223`, `F4.224`, `F4.225`, `F4.227`, `F4.229` — the Track E follow-ups ✅ 2026-10-07

Three PRs, squash-merged 2026-10-07; no migration, no new dependency, no web
change. Two ADR amendment notes, text approved at the plan gate (ADR 0092
decision 8, ADR 0094 decision 6).

- **#764** (`69053afd`) — `F4.227`: the onboarding chat write is
  hash-bound under `FOR UPDATE` and builds its messages and checkpoint ring
  on the locked row; a real-Postgres case gates the lock. `F4.224`: the
  intercept's question words match as whole words. `F4.225`: one predicate
  refuses a point key whose unit or domain contradicts the catalog at the
  tool and the validator, not only at the confirm.
- **#765** (`8c10ee6a`) — `F4.229`: the point-key catalog RLS test reads
  in one exported snapshot; it had failed #763's CI on a parallel suite's
  write.
- **#763** (`0922bfa4`) — `F4.223`: the admin RTU routes store an empty
  MQTT topic as NULL.

Live: `bms-api` and `bms-worker` rebuilt with `--no-cache` from `main` `0922bfa4` and restarted; the new code is in the image (`emptyTopicAsNull`, `pointKeyDeclarationProblems`, `GUIDED_KW_CONFLICT_REFUSAL`, the 409 sentence) and `/health` answers 200. Sign-in checks not done (owner ruling 2026-10-07).

Raised: `F4.228` (onboarding still stores an empty topic as `''`),
`F4.230` (the null-hash check has no spec), `F4.231` (the empty-ring undo
writes without a lock). No `chore(agents):` change owed.

### `F4.228`, `F4.230`, `F4.231` — the onboarding topic and the chat writes under the row lock ✅ 2026-10-08

Two PRs, squash-merged 2026-10-08; no migration, no new dependency, no web
change. One ADR amendment note, text approved at the plan gate (ADR 0094
decision 6).

- **#769** (`2216b27d`) — `F4.228`: the onboarding confirm stores an
  empty RTU topic as NULL through the helper the admin routes use, now in
  `apps/api/src/admin/rtu-topic.ts`.
- **#770** (`54487a61`) — `F4.230`: a stored draft too deep to hash
  answers 409 with a sentence that names the depth, on the chat write, the
  undo and the confirm. `F4.231`: the empty-ring undo and, by owner ruling,
  every path of the typed confirm write under `FOR UPDATE` and build on the
  locked row; a real-Postgres harness gates the lock.

Live: `bms-api` and `bms-worker` rebuilt with `--no-cache` from `main` `54487a61` and restarted; the new code is in both images (the depth sentence, `assertTurnStillBound` 4 times, `NotFoundException` 3 times, one `FOR UPDATE` in `lockSession`, `emptyTopicAsNull` in `rtu-topic`, the commit and the RTU service) and `/health` answers 200. Sign-in checks not done (owner ruling). Browser: N/A (no web file).

Raised: `F4.233` (the Excel upload and the credential route still write
without the lock), `F4.234` (the validator's required-topic check reads
the legacy key). No `chore(agents):` change owed.

### `F4.233`, `F4.234` — the upload and credential writes under the row lock; the required-topic check ✅ 2026-10-08

Two PRs, squash-merged 2026-10-08; no migration, no new dependency. One
ADR amendment note, text approved at the plan gate (ADR 0094 decision 6).

- **#772** (`8b301104`) — `F4.233`: `lockSession` and the re-checks
  move to `onboarding-locked-writes.ts` (pure move first); the Excel
  upload and the credential route write under `FOR UPDATE` and build on
  the locked row; the credential route re-checks the draft hash, so a
  password cannot bind to another RTU.
- **#773** (`207254fb`) — `F4.234`: the validator's required-topic
  check reads `rtuTopic`, so `""` beside a legacy `mqttTopic` is
  refused; the web draft summary reads the topic the same way.

Live 2026-10-08: `bms-api-1`, `bms-worker-1` and `bms-web-1` rebuilt with `--no-cache` from `main` `207254fb` and restarted; both API containers hold `onboarding-locked-writes.js` with one `.for("update")` (none left in `onboarding.service.js`, six `lockSession` call lines) and `rtuTopic(rtu) === ""` in the validator; the served web bundle's summary reads `[topic, mqttTopic]` through `topicOf`; `/health` 200. Database: no schema change. Not done: sign-in checks (owner ruling). Browser: N/A.

Raised: `F4.235` (`patchDraft` locks nothing), `F4.236` (the topic edit
field reads only `config.topic`). No `chore(agents):` change owed.

### `F4.235`, `F4.236` — the PATCH draft under the row lock; the topic edit field ✅ 2026-10-08

Two PRs, squash-merged 2026-10-08; no migration, no new dependency. One
ADR amendment note, text approved at the plan gate (ADR 0094 decision 6).

- **#775** (`0f6ec31c`) — `F4.235`: `PATCH sessions/:id/draft` takes
  `FOR UPDATE`, re-checks the status and merges on the locked draft, so
  every in-draft session write now takes the lock.
- **#776** (`4714627c`) — `F4.236`: the topic edit field reads the
  topic as the validator does, and Save drops a legacy `mqttTopic`.

Live 2026-10-08: `bms-api-1`, `bms-worker-1` and `bms-web-1` rebuilt with `--no-cache` from `main` `4714627c` and restarted; both API containers hold seven `lockSession` call lines and two `assertSessionStillDraft` calls in `onboarding.service.js`; the served web bundle reads `[topic, mqttTopic]`, deletes `mqttTopic` on Save and tests the shadowed key; `/health` 200. Database: no schema change. Not done: sign-in checks (owner ruling). Browser: N/A.

Raised: none. No `chore(agents):` change owed.

### Track B — `F2.24`–`F2.33` (`F2.10` stays open) ✅ 2026-10-09

Seven PRs, squash-merged 2026-10-09, after the ADR PR. One migration (`0102`), no new dependency.

- **#778** (`a5de22e5`) — ADR 0056 Amendment 3, ADR 0039 Amendment 1, ADR 0058 Amendment 3, ADR 0097 (owner rulings 2026-10-08/09).
- **#779** (`fc2ab4ff`) — `F2.24` the version delta sees the five metadata defaults; `F2.30` migrate refuses an override the target default inverts.
- **#780** (`1339bc04`) — `F2.26` a read-only TEMPLATES sheet; `F2.28` a tolerant MAPPINGS header.
- **#781** (`6b52f5f7`) — `F2.32` a seeded baseline per domain and role; the re-pin runs once.
- **#782** (`823e3c7d`) — `F2.25` effective metadata on the Asset Points list; `F2.27` an RTU picker; `F2.31` the dialog sends only what changed.
- **#783** (`8d79a28e`) — `F2.29` the asset stores its pattern variables (migration `0102`).
- **#784** (`065531a8`) — `F2.33` template KPIs evaluate at read time (`v1`, `v2`, `v3`); ADR 0097 Amendment 1.

Live 2026-10-09: `bms-api-1`, `bms-worker-1` and `bms-web-1` rebuilt with `--no-cache` from `main` `065531a8`; the migrate job applied `0102` and the seed re-pinned 90 ESKOM assets onto 22 role templates (`verifyHierarchySeed` passed); the API boots with `GET /api/v1/assets/:assetId/kpis` mapped (401 without a token); the web bundle carries "inherited", "unknown RTU" and `windows_unresolved` and is an OIDC build; `/health` 200. Browser (owner signed in, two fixtures reverted after): the inherited marker, both RTU selects and the KPI card (`4.56 kW`, `ok`) as ruled; two console exceptions reading `Object` on `/asset-browser` not traced.

`F2.10` stays open: the owner ruled to wait for the client's site list (C22a). Raised: `F4.237` (the dialog cannot clear `sensorCode` or `unit`), `F4.238` (the Asset Points asset filter does not narrow the list; older than Track B). A `chore(agents):` sweep is owed in its own PR: AGENTS.md still says a richer-token addition is refused because instantiation never stores the variables, and that the pre-fill substitutes only `{asset_code}` (both false since `F2.29`).

### `F2.10` — locations form a tree of any depth ✅ 2026-10-10

Four PRs, squash-merged 2026-10-09/10. One migration (`0103`), no new dependency.

- **#788** (`52c52d8e`) — ADR 0098 (16 owner rulings) and the research report.
- **#789** (`fdf92edc`) — the tree core: migration `0103`, the subtree closure, the locations write path, ADR 0098 Amendment 1.
- **#790** (`8d720039`) — the API consumers: health, calc parameters, map, sustainability grouping, schedules.
- **#791** (`0d01d646`) — the web: the Locations tree and move dialog, tree pickers, the map parent filter, the `groupDepth` control.

Live 2026-10-10: `bms-migrate-1`, `bms-api-1`, `bms-worker-1` and `bms-web-1` rebuilt with `--no-cache` from `main` `0d01d646` (only `WORKDIR` and the nginx base came from cache); the migrate job applied `0103` to the shared database (`parent_id` present, the four types seeded, every location a root) and re-seeded; the API image carries `location-tree.js`, the web bundle `parentLocationId`; `/health` 200 on api and worker; `GET /map/sites` 401 without a token. Browser (owner signed in; a fixture root `F210-CAMPUS` with `RSMOC-WC` moved under it, both reverted through the UI and the inactive fixture row deleted after): the Locations list in tree order with a Parent column; the move dialog "Users granted F210 Campus gain it. … No report schedule gains it." and on the way back "Users granted F210 Campus lose access to RSMOC Western Cape and every node under it."; the Parent select offers active nodes only and resets on an organization change; the filter bar lists "— RSMOC Western Cape" under "F210 Campus"; the map parent filter narrowed `/map` from 49 pins to 1 and the Control Room organization map from 10 to 1; the new node reached the pickers without a sign-out. Not run in the browser: the `groupDepth` control (the only template carrying `by_location` is archived; its jsdom spec gates it). Two console exceptions reading `Object` at `0:0` on each full page load, not traced (seen before Track B).

Raised: `F4.239` (asset parent/child), `F4.240` (a campus control-room view), `F4.241` (the assets composite FK), `F4.242` (suites writing into the seeded RSMOC-WC). A `chore(agents):` sweep is owed in its own PR: AGENTS.md §2 *Master data* still reads "Organization → Location → RTU → Asset".

### `F3.32` — the plant / network mimic builder (umbrella) ✅ 2026-10-10

Closed by an owner ruling. All eight children were done: `F3.32a` (#629), `F3.32b` (#632), `F3.32c` (#635), `F3.32d` (#641), `F3.32e` (#647), `F3.32f` (ADR 0086, three slices), `F3.32g` (#649) and `F3.32h` (#664). `F3.74` (ADR 0088) added the `lv_single_line` network mimic outside the umbrella.

The five items the row still held moved to their own P3 rows, each behind its own ADR: `F3.80` (network mimics beyond `lv_single_line`), `F3.81` (layouts in dashboard templates), `F3.82` (KPI overlays), `F3.83` (layouts shared across organizations) and `F3.84` (the unit-level reference preset). The other items that ADR 0081 decision 10 and ADR 0082 decision 7 left under `F3.32` (free shapes and lines, per-unit colours, the SMOC pages on a mimic, connector styles per domain, a stored symbol group, new seed data, the "Pipe mode" rename) have no row and stay out.

Verified: N/A for code, database, API and browser; this closure changes only the backlog and this file. **Cascade:** no row lists `F3.32` in *Depends*. A `chore(agents):` sweep is owed in its own PR: AGENTS.md still says `F3.32` "still stands".

### `F4.150` — the asset-template contracts move out of `admin.ts` ✅ 2026-10-10

One PR, squash-merged 2026-10-10; no migration, no new dependency, no behaviour change.

- **#799** (`e7efcb04`) — the asset-template block of `contracts/admin.ts` moves byte-identical to `contracts/asset-templates.ts` (`admin.ts` 765 → 352 lines, the new file 424); every importer repointed, no exported name changed.

Owner ruling 2026-10-10: split anyway, although `F2.24` had already cut the file, to leave room for the `F3.86` master-data body schemas. CI was red once on the timing test at `dashboard-builder-edit-page-tabs.spec.tsx:451` and green on re-run with no change. Verified: the whole suite locally and CI; database, API and browser N/A (no runtime change, so no container rebuild).

Raised: none. **Cascade:** `F3.85` is now eligible. A `chore(agents):` sweep is owed in its own PR: AGENTS.md still says `F3.85` waits on `F4.150`, and its §3 tree gives `admin.ts` as 765 lines with no `asset-templates.ts` entry.

### `F3.85` — the site-wide administrator copilot, release 1 ✅ 2026-10-12

Fourteen PRs, squash-merged 2026-10-10 to 2026-10-12, after ADR 0099 (#797) and its sweep (#798). Three migrations (`0104`, `0105`, `0106`), no new dependency. Plan: `docs/plans/f3.85-admin-copilot-release-1.md`.

- **#802** (`381bf200`) — the release-1 write body schemas move to `packages/shared/src/contracts/`; the plan.
- **#803** (`d4f8e650`) — the generic LLM core moves out of onboarding to `apps/api/src/llm/`.
- **#804** (`f4349f51`) — availability: migration `0104`, the organization switch, role switches and named-user exceptions; `GET /copilot/status`.
- **#805** (`eb85237e`) — ADR 0099 Amendment 1: two usage counter tables, `organizations.timezone`, the Q2 meaning.
- **#806** (`eb904299`) — pending changes and history: migration `0105`, `withUser`, the request context, the global interceptor that claims `X-Copilot-Change` atomically, the `via` audit mark, the web executor.
- **#807** (`aeb5b82b`) — history routes and the 30-day purge worker job.
- **#808** (`d7f0f29d`) — daily usage limits per user and per organization, at the organization's midnight: migration `0106`.
- **#809** (`b06b237b`) — read-only Q&A on the user's own read scope, key-scope binding, the dock with its organization picker.
- **#810** (`4cda8dba`) — the action catalog (`@bms/shared/copilot`), one propose tool per route, Confirm and Reject, the follow-up turn, the wizard shell.
- **#811** (`7e23f081`) — dashboard wizards, the stepper coverage gate, two shell fixes (a select-first pick was lost; click-only work did not arm the leave prompt).
- **#812** (`56c204b1`) — dashboard template create, import and save wizards.
- **#813** (`88cf64cc`) — the asset-template write schemas move to shared; `assetTemplate.update` and `.publish` join the catalog; the KPI proposal is merged over the stored content at propose time (Q10).
- **#814** (`8828d9c2`) — calc parameter and calc override wizards.
- **#815** (`32fab953`) — the dashboard template lifecycle wizards; the stepper gate's `NOT_YET` list is empty.

Each PR ran the whole suite with coverage on a cold-started scratch database before its push, and a step-6 check against its own API and web (local auth): the PR 8 live run proved a copilot-proposed create and widget save end to end (Confirm 201, the audit row carrying `via: copilot` and the change id; a rejected card writes nothing; two Confirms in one tick apply once), and each wizard PR proved its wizard-alone writes carry no `via`. Platform model `z-ai/glm-5.3` on OpenRouter (owner, 2026-10-11, after a 10-run trial).

Live 2026-10-12: `bms-migrate-1`, `bms-api-1`, `bms-worker-1` and `bms-web-1` rebuilt with `--no-cache` from `main` `32fab953` and recreated; the migrate job exited 0 (migrate and seed; it printed the two old F4.94 warnings about this local database's `0074` row, not caused by this row); the eight `bms.copilot_*` tables and `organizations.timezone` are present; `/health` 200; `GET /api/v1/copilot/status` 401 without a token; the API image carries the propose tools with the Q10 merge, and its environment the OpenRouter provider with `z-ai/glm-5.3`; the web bundle is an OIDC build and carries the wizard titles of PRs 9–11b. The browser layer ran per PR against each branch's own API (local auth); the OIDC stack's login is the owner's. The AWS demo deploys each green `main` (the `8828d9c2` deploy passed; its `.env` sets the same provider and model).

Raised: `F4.244` (the dock resumes a follow-up after a reload), `F4.245` (a fill names its record; a layout fill reaches the canvas), `F4.246` (formulas in full on the card, the asset template now, a draft check at propose), `F4.247` (`If-Match` for list PUTs), `F4.248` (describe four refinements, widen the ADR 0029 scan), `F4.249` (prompt caching), `F4.250` (the template page follows a new draft to its id — an older defect PR 10b's browser run found), `F4.251` (retire the unmounted override panel and the removed confirm labels), `F4.252` (instantiate wizard messages). A `chore(agents):` sweep is owed in its own PR: AGENTS.md still says the copilot is not built.

Post-merge (2026-10-12): a code and a security review of the five wizard PRs together. Security: nothing new (its one Low item is `F4.247`). Code: three Medium defects — a wizard page or tab kept its local rows when a dock Confirm refetched the record, reported changes the user never made, and its next Submit could revert the copilot's write (the dashboard edit page a regression from PR 9; the six other asset-template tabs; the KPIs tab after a fill-changed save). **#818** fixes them with one hook (`useFollowStoredWhenClean`): a clean page or tab follows the refetch, an edited one keeps the user's edits (Details field by field). Browser, against the fix's API with the platform key: a real dock rename on a clean edit page is followed ("No changes yet." stays); with a typed description the second rename leaves the edit in place; both audit rows carry `via: copilot`.

### `F3.86` — the site-wide administrator copilot, release 2 ✅ 2026-10-13

Ten PRs, squash-merged 2026-10-12 to 2026-10-13, after `F3.85`. One migration (`0107`), no new dependency, no ADR amendment (the owner's nine plan-gate rulings of 2026-10-12 are in the plan's §0). Plan: `docs/plans/f3.86-admin-copilot-release-2.md`.

- **#822** (`e3f537c7`) — PR 1: the seven master-data write bodies move to `packages/shared/src/contracts/`; the plan.
- **#823** (`99a2702f`) — PR 2 ⭐: `DELETE` with an exact two-route allowance, the new target and ref kinds, `modelBody`, the `clientOnly` password box on the Confirm card, the card's split of a route's own 409 from the interceptor's, the per-area catalog files.
- **#824** (`e863c5b4`) — PR 4 ⭐: users and grants as `access` entries, the access-intent gate, the local sign-in refusal, ADR 0089's checks called and not copied.
- **#825** (`7f29ca87`) — PR 3d: the Control Room view and site-layout entries and wizards (ruling Q7(b)); `e2e` run green.
- **#826** (`ba3ac9af`) — PR 3c: asset groups, members (the red member removal) and point keys; the tool-definition size gate in two claims.
- **#827** (`72a9e5e4`) — PR 5 ⭐: migration `0107_copilot_skill`, the skill routes and turn, the hash-bound commit route.
- **#828** (`2197a4b3`) — PR 3a: locations and RTUs; `e2e` run green.
- **#829** (`8fb535f1`) — PR 3b: assets and asset points; `e2e` run green.
- **#830** (`5e121568`) — PR 6: the onboarding skill in the dock and the server-made `onboarding.commit` card; `e2e` run green.
- **#831** (`3204324a`) — PR 7: the onboarding page, its chat route and the typed phrase retire (ruling Q5); `e2e` run green.
- A post-closure fix (#833) made the onboarding commit route require the draft hash (`{}` answers 400); the empty body existed only for the retired page.

The catalog holds 50 write routes (16 from release 1, 34 from release 2), every one a stepper. **Behaviour change (ruling Q4):** onboarding is now a copilot skill. An organization whose copilot switch is off (the default for a new organization, ADR 0099 ruling 15) has no onboarding until a global administrator turns the switch on; every onboarding turn counts against the organization's daily copilot limit (decision 11). The seed turns the demo organization on.

Each PR ran its touched suites, `pnpm typecheck` and `pnpm typecheck:tests` before its push, CI was green before every merge (the Playwright suite on the five `e2e`-labelled PRs), and the step-6 checks ran against each PR's own API (local auth): in #825, #826, #828 and #829 a wizard used alone audited no `via`, a Confirm audited `via: copilot` with the change id, and a tampered body answered 409; #824 ran the Confirm, tampered-409 and replay checks for grants (API only); #830 ran the hash-bound Confirm (a stale `draftHash` → 400, a fresh one → 200). No LLM key was in use, so each copilot Confirm used a pending row inserted in the shape a turn stores.

Not met, and owed: the browser flow "the agent proposes the commit, the dock shows the card, Confirm commits" (PR 6; needs an LLM key); done since — the OIDC compose run that plan §6.6 (ii) names for PR 4 ran 2026-10-13 against the compose stack rebuilt from `c191e1b8` (`AUTH_MODE=oidc`, migration `0107` applied): a `user.create` card (inserted in the shape a turn stores; no LLM key) in the global admin's dock showed the password box, Confirm with a typed temporary password answered 201 (card `applied`), the pending body has no `temporaryPassword` key, no copilot message or audit row holds the value, `master.user.create` carries `via: copilot` and the change id, and the new user's first Keycloak sign-in forced a new password (#835); the AWS demo's switches checked (ESKOM on, PHEWB turned on at the owner's word); the ADR 0099 path erratum (#835); the `chore(agents):` sweep (#834).

Raised: `F4.254` (the excluded asset-template lifecycle routes and the asset-point bulk update), `F4.255` (resume an onboarding draft).

### `F4.256` — an out-of-scope onboarding session id answers the uniform 404 ✅ 2026-10-13

One PR, squash-merged 2026-10-13; no migration, no contract change, no new dependency.

- **#836** (`95d22d47`) — `commitWith` and `loadSession` (the seven other by-id onboarding routes) answer a missing session and one outside the caller's scope with the same 404 `Onboarding session not found` (AGENTS.md §4.7, the `F4.64` rule); the role gate runs before the read; `createSession` keeps its 403.

Owner ruling 2026-10-13: the uniform 404 over a uniform 403 or a reorder only. Verified: the onboarding and copilot directories on a scratch database (94 files / 1,219 tests, none skipped); five mutations red; the branch API answered byte-identical 404s for a foreign and a random id. Raised: none.

### `F4.255` — resume an onboarding draft; erase one untouched for 30 days ✅ 2026-10-14

Four PRs, squash-merged 2026-10-13 to 2026-10-14; no migration, no new dependency.

- **#837** (`d00ead32`) — ADR 0099 Amendment 2 (owner-approved as drafted) and the plan.
- **#840** (`49785d5c`) — the organization's draft list route, the resume through the skill start, `created_by`.
- **#839** (`3f01ca8c`) — the `copilot-purge` tick deletes drafts with no update for 30 days, with their encrypted credentials.
- **#842** (`300578c9`) — the dock's draft picker; with no organization id the list answers for a scoped caller's home organization.

Owner rulings 2026-10-13: resume and expire; a list in the dock; delete after 30 days. Verified: the database suites on scratch databases, the branch API and this branch's worker (one 31-day draft deleted, a 29-day one kept), the production bundle; `e2e` green on #842. The dock list was checked in a browser on 2026-10-14 (list, Resume, End). The owner kept the home-organization default on 2026-10-14, and ADR 0099 gained a note on A1. Raised: none.

### `F4.254` — the copilot catalog takes the asset-template lifecycle ✅ 2026-10-14

Three PRs, squash-merged 2026-10-13 to 2026-10-14; no ADR amendment, no migration, no new dependency.

- **#838** (`8316dadc`) — the instantiate body moves to `@bms/shared`; `catalog/asset-templates.ts` with the permanent reasons for migrate, seeded-rules reapply, default dashboards and migration preview; the bulk update's `MULTI_TARGET` is permanent.
- **#841** (`63cd7450`) — create, draft, archive and stock import as entries with wizards; the tool-definition cap 48,000.
- **#843** (`181c4172`) — instantiate as an entry with the `assetTemplateDeploy` target kind; the instantiate wizard.

Owner rulings 2026-10-13 are in the plan's §0. Verified: the database suites on scratch databases; each entry applied through the real interceptor with a `via: copilot` audit row; a location administrator's instantiate on a site outside its grants refused 403; the wizards in a browser (#841); `e2e` green on #841 and #843. The instantiate wizard was checked in a browser on 2026-10-14. Raised: `F4.257` (the audit-mark ledger has no completeness gate).

### `F4.258` — a committed onboarding session keeps no encrypted RTU credentials ✅ 2026-10-14

One PR; one data migration (`0108`), no ADR amendment, no new dependency.

- The commit's own update strips `draft._secrets` after the RTU loop copies each blob into `rtu_connection_configs`; a draft with a credential and no loaded key is refused 503 before the transaction.
- Migration `0108` strips committed rows, except one whose blob is the only copy of a credential (kept, counted by a `NOTICE`).

Owner decision 2026-10-14: option A. Verified: a cold-started scratch database; the onboarding, copilot, security and migration suites; mutations of the strip, the 503 and the guard; the real commit route with and without the key. Raised: none.

### `F4.257` — the audit-mark ledger is complete by construction ✅ 2026-10-14

One PR, test only; no production code, no migration, no new dependency.

- `tests/f3.85-audit-via-mark.test.ts` gets `NOT_CATALOG_WRITERS`: each audit-service file in a catalog directory is in exactly one list, each NOT row is tied to its excluded route's handler and to the methods that hold its audit calls, and every controller that serves a catalog entry must lie in a scanned directory.

Owner ruling 2026-10-14: the two-list ledger. Verified: `tests/f3.85` and the `tests/` project; mutations of every new case, including a catalog writer relabelled into the NOT list; two code reviews, security and compliance. Raised: none.

### `F4.259` — the Control Room shows which sites are live ✅ 2026-10-14

One PR, web only; no API, no migration, no new dependency.

- The organization Control Room page gets a live / not-live status strip under the header, and its site cards sit in two groups, live first.
- `LocationKpiCard` leads with a Live badge and a green left edge, or a Not live badge and an amber one (amber, so red stays for alarms); the dashboard and the estate accordion share it.

Owner request and design approval 2026-10-14. Verified: the web project; 15 mutations; the rebuilt web image in the browser as the PHE organization admin. Raised: none.

### `F4.260` — the map pins and the site cards agree on which sites are live ✅ 2026-10-14

One PR; ADR 0075 Amendment 2; no migration, no new dependency.

- A site is live on the 150 s reporting window (the cards, the RTU rows, `/` Sites online and the map), so a site of 60 s devices no longer flickers; a reading's own freshness keeps 25 s.
- A map pin is green when at least one asset is fresh, the card's rule; the organization map re-reads with the site cards instead of on its own timer.

Owner report and rulings 2026-10-14. Verified: the integration suites on the dev database; 12 mutations; 159 s of card and map reads in the browser with no disagreement. Raised: none.

### `F4.261` + `F4.262` — live and not-live counts on the estate and the Sites map ✅ 2026-10-14

One PR, web only; no API, no migration, no new dependency.

- F4.261: the estate's organization cards and location accordion headers lead with green live and amber not-live chips and a live-share bar.
- F4.262: the Sites map gets the live strip, counted from the pins it draws, and a pin-colour legend built from the pins' own role table.

Owner request and design approval 2026-10-14. Verified: the web project; 14 mutations; the rebuilt web image in the browser as the global admin. Raised: none.

### `F3.80` — network mimics with switching units ✅ 2026-10-15

Three PRs, merged in order; ADR 0101 (#859, seven owner rulings); plan `docs/plans/f3.80-network-mimics.md` (owner rulings 2026-10-15: Move A, Move B, OQ1–OQ6).

- **#860** (`2eee765f`) — db and API: migration `0109` (`is_switching` and the switching CHECK), the eight position roles, the five-tone SQL CHECK, `isSwitching` in the contract, API and resolver, `BREAKER_ROLE_CODES` ten.
- **#861** (`ec9189d3`) — shared and web: flow tones `flowing` / `shut`, seed state rows for `valve_open` / `damper_open`, the layout switching rule, the inspector toggle, the editor warnings.
- **#862** (`1ebdc964`) — db and sim: fifteen `ND-` demo assets at `RSMOC-WC` (eleven electrical, three water, one HVAC; `ND-`, not `NW-`, because `NW-` is the North West province prefix), `seedNetworkDemo` (ESKOM only) with the HT/LT and flow layouts and dashboards, held simulator profiles.

Verified: build and `typecheck:tests`; full Vitest with coverage, 13380 passed and 3 failed, two suites that pass alone (24/24, 14/14), cross-suite contention on the shared local database, CI authoritative; the 19-case seed integration suite and `pnpm db:seed` twice; the stack rebuilt `--no-cache`; `GET /mimic-layouts/:flow`; the browser through `browser-verifier`, nine claims PASS. **Sim stopped past 150 s (checked 2026-10-15):** every switching pill OFFLINE, gated pipes unknown, source-outbound pipes energised (ADR 0088); no console errors on the editor page. Four reviews on #862 (code, security, migration, agents-compliance): one major and seven minors, fixed.

**Cascade:** no row lists `F3.80` in *Depends*; `F3.87` names it in prose only (its *Depends* is `F3.85`).

Owed to the owner: three standing `BREAKER_OPEN` critical alarms at `RSMOC-WC` from the held-open demo breakers (a skip list needs an ADR 0101 amendment); a read-only `asset_roles` check on the AWS demo and the PHE pilot before `0109` reaches an admin-used database (production reads were blocked for the agent); a `chore(agents):` sweep for AGENTS.md in its own PR.

### `F3.87` — the site-wide administrator copilot, release 3: plant and network mimics ✅ 2026-10-16

Nine PRs, squash-merged 2026-10-15 to 2026-10-16, as ADR 0099 Amendment 3 (#865) decides. One migration (`0110`), no new dependency. Plan: `docs/plans/f3.87-admin-copilot-release-3.md` (owner rulings Q1–Q5, 2026-10-15).

- **#869** (`48a33a42`) — PR 1: the nine mimic-layout, symbol-library and asset-role write bodies move to `packages/shared/src/contracts/`.
- **#868** (`eb5dd2da`) — PR 4: `LlmContentPart` — the OpenAI/OpenRouter and Anthropic adapters send images and PDFs as native parts.
- **#870** (`be922439`) — PR 3: migration `0110` `attachments_enabled` (default off), its access rules and the second switch.
- **#871** (`4c023925`) — PR 2 ⭐: `offeredTo`, `upload`, `cardOnly`, the role-filtered propose registries and the four read tools.
- **#873** (`49ee0095`) — PR 5: the layout entries, the role card first (ruling Q4), the baseline snapshot (Q5), the drawn card.
- **#872** (`4499ef16`) — PR 6a ⭐: the upload proposal (the parser at propose time) and the two-stage multipart Confirm.
- **#875** (`b82110e4`) — PR 6b: the six library, symbol and asset-role entries, the FormData Confirm, the symbol card, the wizards (ruling Q2).
- **#874** (`c1a43c36`) — PR 7 ⭐: attachments on the turn — magic bytes, limits, every refusal before the turn is counted, content parts, the placeholder row, the access and asset intent cuts, the binding offer.
- **#876** (`68ef02bc`) — PR 8: the dock's attach control, chips and the unscrubbed-file sentence; `e2e` run green.

**Owner rulings 2026-10-16:** the propose tool-definitions cap rises from 48,000 to 52,000 characters; the files of one turn are at most 10 MB together (the proxies' `client_max_body_size 10m` is unchanged); a failed file turn's reply stays in the dock's error banner.

**Deviations from the plan, recorded:** the symbol card draws from a `data:` URL, not a `blob:` URL (a blob URL carries the app's origin; security review); the read-from-file note reads the turn's history window (20 rows), not the whole conversation; a filename with a line separator, a bidi control or a credential shape is refused at inspection (security review).

Verified: every PR's touched suites, `pnpm typecheck:tests` and CI before its merge; mutations on every guard; a merge-skew `repo` run after the 5 ∥ 6 pair and after PR 7. **Step 6 on `main` `68ef02bc`** (API and web from source, local auth; the laptop could not hold a `--no-cache` rebuild): the API booted; the upload Confirm 201 / changed byte 409 / another library 409 / 65 KB 413 / released row re-confirms 201 / manual upload 201; the no-key file-turn refusals; with ESKOM's key (OpenRouter `z-ai/glm-5.3`) a model-proposed `mimicSymbol.upload` card from an attached `.svg` applied with 201, the dock's attach control, three chips, the fourth-file refusal and the pick-clear, the `data:` symbol card and the dock's FormData Confirm, a drawn layout card applied from the dock and the binding offer after it. The model reads no images (OpenRouter 404), so a PNG turn gave the D5 reply; a successful image turn is unverified live (`F4.264`).

**Cascade:** no row lists `F3.87` in *Depends* except its follow-up `F4.264`.

Owed: `F4.263`, `F4.264`; a `chore(agents):` sweep for AGENTS.md in its own PR.

**`F4.264` done 2026-10-17** (research report `docs/f4.264-copilot-model-research-2026-10-17.md`): the owner keeps `z-ai/glm-5.3` for the copilot and chose `nvidia/nemotron-3.5-super-vl` for turns that carry an image (open-weight models only), built as `F4.267` under ADR 0090 Amendment 3; a successful image turn is verified live. It found `F4.265` (every OpenAI model refuses the copilot's tool list, since #875) and `F4.266` (no model builds a layout from a drawing within the 8-call cap without a hint).

**`F4.267` and `F4.266` done 2026-10-17** in [#880](https://github.com/GhochangFu/EMS/pull/880) (`c352f303`): an optional second model per AI assistant setting answers a copilot turn that carries an image (ADR 0090 Amendment 3), and the layout tools state the node and pipe shape. Live on local ESKOM, three PNG turns went to Nemotron and each made a correct card in 3–4 tool calls with no hint; three PDF turns stayed on GLM-5.3 and failed, recorded as `F4.268`. The `chore(agents):` sweep merged as #882.

**`F4.265`, `F4.263` and `F4.268` done 2026-10-18** in [#883](https://github.com/GhochangFu/EMS/pull/883) (`eae30159`), [#884](https://github.com/GhochangFu/EMS/pull/884) (`8b24b196`) and [#885](https://github.com/GhochangFu/EMS/pull/885) (`e9459fbd`): the copilot's tool patterns compile without the `u` flag, so OpenAI models answer again (verified live on two); the network demo seed and migration `0112` use underscore node keys, so a seeded network layout saves again; a PDF-only turn is told it reads text only and asks for a drawing as an image (verified live, 5–7 s instead of a timeout). `F4.269` keeps the owner's two ADR-level options for drawings in a PDF. A `chore(agents):` sweep follows in its own PR.

**`F4.132` and `F4.137` done 2026-10-18** in [#890](https://github.com/GhochangFu/EMS/pull/890) (`49db7807`) under [ADR 0102](./adr/0102-asset-rtu-composite-keys.md): migration `0113` adds composite foreign keys so the database holds an asset's organization equal to its location's, an RTU's organization equal to its location's, and a wired asset's RTU at the asset's own location. The migration refuses on disagreeing data and never repairs; each key is proved to refuse as `bms_tenant`, `bms_owner` and the superuser.

### `F3.24b` — live device discovery over MQTT for the onboarding agent ✅ 2026-10-19

One PR, [#894](https://github.com/GhochangFu/EMS/pull/894) (`09836994`), under [ADR 0103](./adr/0103-mqtt-live-discovery-for-onboarding.md) (accepted 2026-10-18 in #893) and its Amendment 1. Built by workflow while the owner was away, with standing merge permission on green CI; the owner then asked for every layer against Docker before the merge.

- The API worker runs a bounded, read-only MQTT job (`mqtts` only, own client id, `<prefix>/#`, 60 s default, 120 s maximum) behind an SSRF guard that checks every resolved address; the result goes into the draft as `_discovery`.
- The copilot proposes discovery on a Confirm card bound to the RTU's host and port, or the user presses Discover; after it reads the result, code limits that turn's writes to the discovered devices, adds one RTU per device with the credentials copied by code, and stamps `source: "discovery"` on the mappings it makes.
- Start, finish and every refusal are audited; no credential reaches a job payload, a result, an audit row, a log line or a tool reply.

**Verified:** CI green; the full suite against the Docker stack; API and worker boot; the browser flow; and a live discovery against the PHE broker (8 devices, 223 keys in 60 s) through to the Discovered badge.

**Owner ruling 2026-10-19:** discovery keeps requiring RTU credentials.

**Follow-ups:** `F4.270` (a multi-device mapping turn spends its tool calls and writes nothing), `F4.271` (repo-scan test timeouts); a `chore(agents):` sweep for ADR 0016 §7 and the onboarding scope in its own PR.

**`F4.270` done 2026-10-20** in [#897](https://github.com/GhochangFu/EMS/pull/897) (`ca6e39d8`): a discovery mapping turn maps one device and offers "Map the next device" (owner ruling), and a stop with no write says nothing was written. Verified live against the PHE discovery.

**`F4.111` done 2026-10-20** in [#900](https://github.com/GhochangFu/EMS/pull/900) (`bc81dbda`) under [ADR 0104](./adr/0104-point-key-catalog-growth-quota.md): the fleet point-key catalog grows at most 200 new keys per onboarding commit and 1,000 per organization, enforced under a per-organization advisory lock; a global admin is exempt.

**`F4.185` done 2026-10-20** in [#902](https://github.com/GhochangFu/EMS/pull/902) (`0fc94066`): the onboarding draft's client and prompt views scrub short credential names in `config` and `meta`, and a `PATCH` of the redacted view keeps the stored values. Follow-up `F4.272` (discovery samples).

**`F4.116` done 2026-10-20** in [#904](https://github.com/GhochangFu/EMS/pull/904) (`86e1a6e7`): the onboarding draft's four free-form records hold at most 64 keys and 8 KB each, refused on every write path.

**`F4.272` done 2026-10-20** in [#906](https://github.com/GhochangFu/EMS/pull/906) (`d6e59bdb`): discovery samples under a short credential name (`pin`, `psk`, `pass`, `pw`, `user`, `key`) are redacted; the key is kept.

**`F4.135` done 2026-10-20** in [#908](https://github.com/GhochangFu/EMS/pull/908) (`8db60811`), ADR 0090 Amendment 4: a refused onboarding draft write gets a code-written `Not applied: <tool> (field: …)` action line, so the agent's reply cannot claim it.

**`F4.246` done 2026-10-21** in [#910](https://github.com/GhochangFu/EMS/pull/910) (`ffdff440`): the copilot card shows each formula in full and every shortened value expands, an asset-template edit card has its Now column, and a template proposal is refused at propose when the route would refuse it at Confirm.

**`F4.245` done 2026-10-21** in [#912](https://github.com/GhochangFu/EMS/pull/912) (`7218b16b`), ADR 0099 Amendment 4: a copilot fill names its record and the server checks it against the wizards open on the user's screen; layout and slug fills reach the dashboard pages.

**`F4.247` done 2026-10-21** in [#914](https://github.com/GhochangFu/EMS/pull/914) (`17afb2b1`), ADR 0099 Amendment 5 and migration 0115: a copilot Confirm of a widget-list or asset-template edit carries the record's `updated_at` as `If-Match`, and the two routes refuse a stale one with 412. Follow-up `F4.273` (the manual pages).

**`F4.244` done 2026-10-22** in [#916](https://github.com/GhochangFu/EMS/pull/916) (`b223260b`), ADR 0099 Amendment 6: the copilot dock keeps its conversation in `localStorage` (cleared on every session exit) and resumes a pending follow-up wait after a reload, a route change or in a new tab.

**`F4.136` done 2026-10-22** in [#920](https://github.com/GhochangFu/EMS/pull/920) (`3f959e1a`), ADR 0065 Amendment 2: the onboarding chat derives an asset code from the location slug, so an ordinary name yields a readable code with no hash.

**`F4.249` done 2026-10-22** in [#921](https://github.com/GhochangFu/EMS/pull/921) (`6a45f8a3`), ADR 0099 Amendment 7: the Anthropic provider marks the tool definitions and the fixed system prompt for prompt caching, and the copilot keeps that prefix byte-stable for every provider.

**`F4.269` done 2026-10-23** in [#924](https://github.com/GhochangFu/EMS/pull/924) (`47e8ecd8`), ADR 0105: the copilot dock renders a PDF's first page to an image in the browser and sends it to the vision model in place of the PDF.

**`F4.243` done 2026-10-23** in [#926](https://github.com/GhochangFu/EMS/pull/926) (`b75b74f5`), ADR 0098 Amendment 2: onboarding places the new site under an existing location (workbook `parent_code`, a guided parent step, `set_location` `parentCode`) inside the commit transaction with the location tree's guards, and the agent's inventory names each location's parent.

**`F4.274`–`F4.277` done 2026-10-23** in [#930](https://github.com/GhochangFu/EMS/pull/930) (`b86393d8`) and [#931](https://github.com/GhochangFu/EMS/pull/931), under ADR 0099 decision 1 (no ADR): the copilot reads telemetry (five tools), the energy and portfolio summaries (six), an alarm's details and knowledge-base entry (two, joined to recent readings by the new `rulePointKey`), the audit log and the system status (two) — 26 read tools in all. `list_assets` gains a name/code `search` after the live check showed it could not find most of ESKOM's 158 assets.

**`F4.278`–`F4.284` done 2026-10-25** in [#934](https://github.com/GhochangFu/EMS/pull/934) (`5aa5d16b`), copilot release 4 under ADR 0099 Amendment 8 and ADR 0106: the copilot proposes alarm-rule writes checked before the card with a 7-day backtest (F4.278), notification channels, escalation and rule channels with the webhook secret and URL typed on the card (F4.279), report schedules and report files (F4.280), maintenance schedules (F4.281), the location-type and unit-role vocabularies (F4.282), telemetry import, manual readings and asset images from a carry-only attachment (F4.283), and alarm acknowledge and enrichment, work orders and schedule convert under a fifth risk class `operational` (F4.284). Every plan question was ruled by the owner one by one. Not live-checked: the import card (attachments are off on the local stack). Raised: `F4.285` (a server-side `assignedTo` check) and `F4.286` (a reply that claims a card no tool proposed).

**`F4.285` and `F4.286` done 2026-10-26** in [#937](https://github.com/GhochangFu/EMS/pull/937), no ADR: the work-order routes refuse an assignee that is not an active user of the work order's organization, through the predicate the copilot `user` ref also uses (F4.285, ADR 0106 decision 6), and a copilot reply that claims a card while the turn stored no pending change gets "No change was proposed in this turn." appended (F4.286). Drafter choices were built as recommended; on 2026-10-26 the owner kept all of them except the F4.286 phrase list, which a follow-up PR narrows from bare words to claim phrases. The signed-in live check is owed.

**`F4.287` done 2026-10-27** in [#942](https://github.com/GhochangFu/EMS/pull/942), under ADR 0058 Amendment 4: a threshold rule can target any point its asset reports — the rule point set adds the asset's active `asset_points` keys to the hard-coded map and the template's keys, so the PHE gateways' `battery_charge_pct` and `network_strength` are offered on the Rule Engine page and accepted through the copilot. Not live-checked (the sign-in is the owner's).

**`F4.293` done 2026-10-28** in [#944](https://github.com/GhochangFu/EMS/pull/944), no ADR: a copilot reply that says a change was applied, or that a card is up, with no Confirm or proposal behind it gets a fixed note — found in the AWS demo log, where three typed "confirmed" messages got "Applied — … is live" and only 1 of 4 listed rules existed. Not live-checked (the sign-in is the owner's).

**`F4.291` done 2026-10-29** in [#945](https://github.com/GhochangFu/EMS/pull/945), [#947](https://github.com/GhochangFu/EMS/pull/947), [#949](https://github.com/GhochangFu/EMS/pull/949) and [#950](https://github.com/GhochangFu/EMS/pull/950), under ADR 0099 Amendment 9 E5: every copilot list and energy read can take a site (`locationId`, one shared location-to-readable-assets helper), the 25-capped lists page by an opaque `cursor`, `list_alarms` takes a severity and a range, and two new reads answer site-wide questions — `get_alarm_stats` and `get_point_stats` (one point over a site or up to 25 assets). Ranges are `lastDays` or `from`/`to`, at most 31 days. Not live-checked (the sign-in is the owner's).

**`F4.292` done 2026-10-29** in [#946](https://github.com/GhochangFu/EMS/pull/946), [#948](https://github.com/GhochangFu/EMS/pull/948) and [#951](https://github.com/GhochangFu/EMS/pull/951), under ADR 0099 Amendment 9 E6–E7: the copilot dock floats (resizable), maximizes, docks to the side or becomes a full-screen sheet on a narrow screen, kept per browser and cleared with the session; long threads load 50 messages at a time with *Load earlier*, day separators, collapsed action rows and *Jump to latest*; a conversation list with *New chat* and title search opens earlier chats. Not live-checked (the sign-in is the owner's).

**`F4.295` done 2026-10-29**, no ADR: a copilot reply that describes a card the turn never proposed is sent back to the model once, in the same turn, with a server check (call the matching `propose_` tool only if the user asked, or answer without the claim). Raised from the AWS demo conversation `e39203b8`, where after three real rule cards the model wrote the Bilsi cards as text and no Confirm button appeared. The correction shares the turn's deadline and call cap, is skipped while an earlier card is open, and falls back to the noted first text when its round fails.

**`F4.288` done 2026-10-29** in [#955](https://github.com/GhochangFu/EMS/pull/955), under ADR 0099 Amendment 9 E2: the copilot reads every rule-target point of a site in a few calls — `get_site_point_inventory` gives, per asset, each point's unit, 7-day min / avg / max / last, sample count and the rules already watching it, paged by cursor under the 8,000-character cut; a location outside the caller's scope is refused. Not live-checked (the sign-in is the owner's).

**`F4.290` done 2026-10-29** in [#954](https://github.com/GhochangFu/EMS/pull/954) and [#957](https://github.com/GhochangFu/EMS/pull/957), under ADR 0099 Amendment 9 E4: the on-demand energy report, its exports and the saved report file take a site filter (`locationIds`, each site with everything under it), and the copilot answers "a summary report for all locations" with one `get_location_summary` call — one row per top-level site the caller can read, with asset count, kWh, alarms raised and open by severity, and assets with no data. Not live-checked (the sign-in is the owner's).

**`F4.289` done 2026-10-30** in [#958](https://github.com/GhochangFu/EMS/pull/958) and [#959](https://github.com/GhochangFu/EMS/pull/959), under ADR 0099 Amendment 9 E3: one copilot card proposes up to 25 alarm rules on one organization's assets, each row checked before the card (the validator, arming, would-match-now and a 7-day backtest), and the user's Confirm creates and publishes the rows left ticked in one transaction, all or none, each audited `via: "copilot"`. The card is red and shows the rows as a table with a checkbox each; the Rule Engine page gains a **New batch** wizard on the same route. Not live-checked (the sign-in is the owner's).

**`F4.311` done 2026-11-04** in [#993](https://github.com/GhochangFu/EMS/pull/993), [#994](https://github.com/GhochangFu/EMS/pull/994), [#995](https://github.com/GhochangFu/EMS/pull/995), [#996](https://github.com/GhochangFu/EMS/pull/996), [#997](https://github.com/GhochangFu/EMS/pull/997), [#998](https://github.com/GhochangFu/EMS/pull/998), [#999](https://github.com/GhochangFu/EMS/pull/999), under ADR 0109 and ADR 0099 Amendment 11, `chore(agents):` last: an asset with no template can carry a calculated point with its own formula, through the extended `/admin/assets/:assetId/calc-points` routes and `POST /admin/calc-points/batch` (up to 25 assets, all or nothing); `backfillDays` (1–31) runs on the new `calc-backfill` queue on the worker (migration `0123`, `bms.calc_backfill_runs`), with progress on the asset points page; the copilot gains `calcPoint.set`, `calcPoint.createBatch` and `calcPoint.delete`, the third `DELETE` it may propose. Adopting an unpinned asset onto a template version is `F4.312`. Not live-checked: the §4.6 database, API, backfill and browser checks are owed from the owner's local session (see the BACKLOG row).

**`F4.312` and `F4.313` done 2026-11-05** in [#1017](https://github.com/GhochangFu/EMS/pull/1017), [#1023](https://github.com/GhochangFu/EMS/pull/1023), [#1028](https://github.com/GhochangFu/EMS/pull/1028) (`F4.312`) and [#1014](https://github.com/GhochangFu/EMS/pull/1014), [#1021](https://github.com/GhochangFu/EMS/pull/1021) (`F4.313`), under ADR 0109 Amendment 1 and ADR 0099 Amendment 12, `chore(agents):` last: `POST /admin/asset-templates/:id/adoption-preview` and `/:id/adopt` pin up to 25 template-less assets to a published version of their own organization and domain (all or nothing, migrate's access, no migration); the copilot gains `assetTemplate.adopt` (red); the asset page and list gain **Adopt a template**; the calculated-point pickers gain **New key** for a global administrator, domain-first with **Show all keys** and a search (`domain` on `GET /admin/assets/:id`). Release back to no template stays out (A7). Not live-checked: the §4.6 database, API and browser checks are owed from the owner's local session (see the BACKLOG rows).

**`E3.1` done 2026-11-11** in [#1225](https://github.com/GhochangFu/EMS/pull/1225), [#1234](https://github.com/GhochangFu/EMS/pull/1234), [#1236](https://github.com/GhochangFu/EMS/pull/1236), [#1237](https://github.com/GhochangFu/EMS/pull/1237), [#1242](https://github.com/GhochangFu/EMS/pull/1242), [#1244](https://github.com/GhochangFu/EMS/pull/1244) and [#1246](https://github.com/GhochangFu/EMS/pull/1246) (the admin screens), under [ADR 0122](./adr/0122-work-order-depth.md) and migrations 0140, 0144, 0145 and 0148: a work order has a readable reference (`STP-000123`), an SLA due time from a per-organization policy, a checklist copied from a template, a root cause, an event timeline, and an approve / reject / cancel step; the board gained a ticket drawer and a Cancelled filter, and administrators set domain and template prefixes, the SLA policy and the checklist templates under *Work-order settings*. `E3.4` closed with it. The `chore(agents):` AGENTS.md catch-up is the 2026-11-11 sweep that also records ADR 0123 and ADR 0125 (§3, §4.4's platform vocabulary, §4.7's `approval` class). `E3.2` still waits on `F3.20`.

**`F4.17` done 2026-11-11** in [#1224](https://github.com/GhochangFu/EMS/pull/1224), [#1232](https://github.com/GhochangFu/EMS/pull/1232), [#1235](https://github.com/GhochangFu/EMS/pull/1235), [#1238](https://github.com/GhochangFu/EMS/pull/1238) and [#1239](https://github.com/GhochangFu/EMS/pull/1239), closed in [#1240](https://github.com/GhochangFu/EMS/pull/1240), under [ADR 0125](./adr/0125-api-rate-limits-and-service-account-tokens.md) and migrations 0146 and 0147: a two-stage API rate limiter (per client IP, then per identity or per token) on Redis counters with a memory fallback, shipped in `shadow` mode; and service accounts — `kind = 'service'` users, `viewer` or `operator` only — whose `bms_sat_` tokens authenticate over HTTP and Socket.IO, managed on `/admin/service-accounts`. AGENTS.md records it in the 2026-11-11 `chore(agents):` sweep. Owed before `RATE_LIMIT_MODE=enforce`: the AWS hop-count check, WebSocket and login sizing, the SPA's 429 on socket reconnect and evaluate-now's two 429 bodies; also a browser-layer run of the service-accounts screen (BACKLOG §5).

**`E7.2` built 2026-11-11, row still open** in [#1226](https://github.com/GhochangFu/EMS/pull/1226), [#1227](https://github.com/GhochangFu/EMS/pull/1227), [#1228](https://github.com/GhochangFu/EMS/pull/1228), [#1233](https://github.com/GhochangFu/EMS/pull/1233), [#1229](https://github.com/GhochangFu/EMS/pull/1229), [#1230](https://github.com/GhochangFu/EMS/pull/1230), [#1231](https://github.com/GhochangFu/EMS/pull/1231), [#1241](https://github.com/GhochangFu/EMS/pull/1241) and [#1243](https://github.com/GhochangFu/EMS/pull/1243), under [ADR 0123](./adr/0123-edge-store-and-forward.md) with Amendments 1 and 2 (confirmed in [#1245](https://github.com/GhochangFu/EMS/pull/1245)) and migrations 0141–0143: an edge runtime (`apps/ingest/src/edge-main.ts`, `pnpm start:edge`) buffers readings through an uplink outage and posts them to the cloud ingest host's `POST /edge/v1/batches` (off unless `INGEST_UPLINK_PORT` is set, behind nginx's `/edge/`), one bearer token per gateway in `bms.edge_gateways`; only rows inside the live window are notified, and the host's aggregate repair pass refreshes backfilled windows. Gateways are managed on `/admin/edge-gateways` (global `admin`). AGENTS.md records it in the 2026-11-11 `chore(agents):` sweep. Owed (BACKLOG `E7.2`): the host checklist in `docs/edge-gateway.md`, the outage drill, a browser check of the admin page, and the follow-up rows.

**`F3.16` done 2026-11-11** in [#1270](https://github.com/GhochangFu/EMS/pull/1270) and [#1272](https://github.com/GhochangFu/EMS/pull/1272), planned in [#1263](https://github.com/GhochangFu/EMS/pull/1263), under [ADR 0127](./adr/0127-device-health.md) and migrations 0149–0151: the ingest host writes per-RTU last-seen, clock skew and 30 days of hourly drop counts that name the first dropped point, plus a heartbeat that now drives the footer's field-data light; the RTUs page shows Last seen, Online / Stale / Offline, skew and drops, and the dashboard an "N devices offline" tile. The worker's `device-health` queue raises a per-RTU "Communication lost" alarm and one "Ingest host not reporting" alarm per organization, with no rule, escalated by the organization's profile. **Amendment 1** (owner, 2026-11-12, [#1273](https://github.com/GhochangFu/EMS/pull/1273)), after flapping on AWS: "Communication lost" waits for 300 s of silence; the display keeps the window. AGENTS.md records both in the 2026-11-12 `chore(agents):` sweep. Owed (owner, on AWS): the four live checks on the BACKLOG row. Follow-up: `F3.88` (an edge-gateway alarm).

**`F4.340` done 2026-11-11** in [#1255](https://github.com/GhochangFu/EMS/pull/1255) (plan and build), under [ADR 0128](./adr/0128-organization-admin-home-organization-grant.md): creating an organization admin, or promoting a user to one, writes its home organization's grant in the same transaction with its own audit row, so the first sign-in sees that organization's sites; other scoped roles get a Review warning and a **No access** pill on the users list. No migration. AGENTS.md records it in the 2026-11-12 `chore(agents):` sweep. Owed (owner, on AWS): the §4.6 checks on the BACKLOG row, and runbook §7 once after the deploy.

**`E1.1` done 2026-11-16** in [#1344](https://github.com/GhochangFu/EMS/pull/1344), [#1346](https://github.com/GhochangFu/EMS/pull/1346), [#1349](https://github.com/GhochangFu/EMS/pull/1349), [#1350](https://github.com/GhochangFu/EMS/pull/1350) , [#1351](https://github.com/GhochangFu/EMS/pull/1351) and [#1354](https://github.com/GhochangFu/EMS/pull/1354), under [ADR 0135](./adr/0135-ml-serving-foundation.md) with Amendments 1 and 2 and migration 0157: `apps/ml`, a Python batch scorer, forecasts 48 hours ahead every hour for each real point that passes the readiness check, with Chronos-2 baked into its image, and writes `ml.forecasts`; nothing reads them yet (`E1.4`), and no anomaly score is written (`E1.2`). AGENTS.md records it in [#1352](https://github.com/GhochangFu/EMS/pull/1352). Live on the AWS demo host since 2026-11-16: the first cycle (04:05 UTC, arm64) scored the 16 READY WBLDC cold rooms in 33.9 s and wrote nothing for the VAP rooms or any simulated asset; the BACKLOG row holds the evidence.

**`E1.4` done 2026-11-16** (`E1.4a`–`c`) in [#1358](https://github.com/GhochangFu/EMS/pull/1358), [#1359](https://github.com/GhochangFu/EMS/pull/1359), [#1360](https://github.com/GhochangFu/EMS/pull/1360) and [#1361](https://github.com/GhochangFu/EMS/pull/1361), under [ADR 0135](./adr/0135-ml-serving-foundation.md) Amendment 3 and migrations 0158–0159: `bms_tenant` reads the scorer's `ml.forecasts` and `ml.model_runs` (marker 2), `GET /ml/points/:pointRef/forecast` and `GET /ml/forecasts` serve them through `withReadScope` with the asset filter on both branches, and three screens draw them advisory — the asset history chart (a p10–p90 band and a dashed p50 past a "now" line), a Forecasts page at `/forecasts`, and a `forecast` dashboard widget. `E1.4d` (more targets) stays open. Deployed to the AWS demo the same day, and the AGENTS.md catch-up landed ([#1363](https://github.com/GhochangFu/EMS/pull/1363)). The owner's checks there passed. Saving a `forecast` widget on a demo dashboard waits for the owner's OK, and the two deploy defects the checks found are fixed in [#1364](https://github.com/GhochangFu/EMS/pull/1364).

**`E1.2` done 2026-11-16** (`E1.2a`–`d`) in [#1370](https://github.com/GhochangFu/EMS/pull/1370), [#1372](https://github.com/GhochangFu/EMS/pull/1372), [#1373](https://github.com/GhochangFu/EMS/pull/1373) and [#1374](https://github.com/GhochangFu/EMS/pull/1374), planned in [#1368](https://github.com/GhochangFu/EMS/pull/1368), under [ADR 0135](./adr/0135-ml-serving-foundation.md) Amendment 5 and migrations 0160–0161: the `ml` service scores the last complete hour of each ready real asset every hour with a median/MAD baseline and, for assets with two or more points, an Isolation Forest refitted in memory (`scikit-learn`), and writes every scored hour to `ml.anomaly_scores`. Scores are advisory: an hour scoring 0.99 or above is marked on the asset history chart, listed on an Anomalies page at `/anomalies`, and drawn by an `anomaly` dashboard widget; no alarm, notification or work order follows. CI's budget gate measured a 50.8 s cycle and a 159 MiB anomaly peak at the demo host's 1 vCPU / 1 GiB. The AGENTS.md catch-up waits for the owner's yes. `E2.3` and `E1.6` are unblocked.

**`E1.2e` done 2026-11-27** in [#1384](https://github.com/GhochangFu/EMS/pull/1384), planned in [#1382](https://github.com/GhochangFu/EMS/pull/1382), under [ADR 0135](./adr/0135-ml-serving-foundation.md) Amendment 7: the water flow-meter class (`treated_water_flow_klh`, baseline only, never the totalizer) joins the anomaly targets (21 → 22). No threshold, migration, route or screen change. Each meter joins by itself once it has 28 days at 80 % coverage (about 2026-12-05).

**`E1.9` done 2026-11-17** (`E1.9a`–`f`) in [#1387](https://github.com/GhochangFu/EMS/pull/1387), [#1390](https://github.com/GhochangFu/EMS/pull/1390), [#1392](https://github.com/GhochangFu/EMS/pull/1392), [#1395](https://github.com/GhochangFu/EMS/pull/1395), [#1399](https://github.com/GhochangFu/EMS/pull/1399) and [#1400](https://github.com/GhochangFu/EMS/pull/1400), planned in [#1380](https://github.com/GhochangFu/EMS/pull/1380), under [ADR 0135](./adr/0135-ml-serving-foundation.md) Amendment 8 and migrations 0162–0163: `/forecasts` and `/anomalies` gain an organization + location filter and a *Findings — advisory* card per organization — fixed fact sentences in plain English (with crossings of a point's alarm-rule threshold) and an "AI-written · advisory" paragraph written by the LLM path from pseudonymised facts, checked by a guard, cached per organization per ML cycle and capped at 200 attempts a day; with no key, no balance, an error or the copilot switch off, the facts show alone. The same card is on the control-room organization and site pages and is a new `ml_findings` dashboard widget (not on the wall). An optional separate model (`ML_FINDINGS_LLM_PROVIDER`/`_MODEL`, e.g. a small OpenRouter model) writes the paragraph. Demo-host checks for `E1.9a`–`b` passed ([#1391](https://github.com/GhochangFu/EMS/pull/1391)); the rest are owed.

**`E1.9g` done 2026-11-17** in [#1419](https://github.com/GhochangFu/EMS/pull/1419) (API, contract, prompt) and [#1421](https://github.com/GhochangFu/EMS/pull/1421) (web), planned in [#1417](https://github.com/GhochangFu/EMS/pull/1417), under [ADR 0135](./adr/0135-ml-serving-foundation.md) Amendment 10: on every surface that shows the findings card, the AI paragraph sits in an info-tinted *AI summary · advisory* box with the bot mark, a headline and up to four points (two on the compact control-room card), split on screen from the one stored paragraph; prompt version 2 asks for that shape. Assets show as code-only chips (full label as the title) through an additive `code` field on the card's asset entries; under the box the facts sit under *Computed facts*, the first two lines and "Show N more". On the control-room organization page *Findings — advisory* now sits directly above *Asset health*. No migration, grant, dependency or `apps/ml` change; the guard, pseudonymisation, cache key parts, cap and timeout are unchanged. Owed: the plan §13 demo-host checks and the `chore(agents):` catch-up (plan §14).

**`E1.8` done 2026-11-17** (`E1.8a`–`c`) in [#1405](https://github.com/GhochangFu/EMS/pull/1405) (API), [#1407](https://github.com/GhochangFu/EMS/pull/1407) and [#1410](https://github.com/GhochangFu/EMS/pull/1410) (web), with ADR 0050 Amendment 5 and the plan in [#1398](https://github.com/GhochangFu/EMS/pull/1398). The SOW §4.3 five inputs on every asset's health card (one scored, one advisory, one fact, two shown as absent), an advisory anomaly-adjusted figure beside the unchanged rule score, a count line under the donut and a *Bad actors — advisory* card on the control-room pages. No migration and no `apps/ml` change. Parked: `E1.8d` (environment), `E1.8e` (utilisation).

**`E2.3` done 2026-11-17** in [#1383](https://github.com/GhochangFu/EMS/pull/1383) (API) and [#1385](https://github.com/GhochangFu/EMS/pull/1385) (web), with the ADR and plan in [#1379](https://github.com/GhochangFu/EMS/pull/1379), under [ADR 0136](./adr/0136-alarm-root-cause-suggestions.md) (ADR 0135 Amendment 6 for the anomaly line): `GET /api/v1/alarms/:id/root-cause-suggestions` ranks at most three advisory causes for an alarm from rows the database already holds — maintenance cover, an RTU communication-lost alarm, related alarms the caller can read, root causes operators recorded on earlier alarms of the same rule, and the class philosophy — with strength as a word and anomaly scores as a zero-weight context line. The alarm details panel shows them as *Possible causes — advisory*; an operator may press **Use as root cause** on R1–R4 to fill the enrichment form's root cause, which is saved only on Submit. No LLM, migration, grant or dependency. Owed (owner, on AWS): the plan §15 checks listed on the BACKLOG row, and the AGENTS.md catch-up (BACKLOG §5), which waits for the owner's yes.

**`E1.5` done 2026-11-18** (`E1.5a`, `E1.5b`) in [#1429](https://github.com/GhochangFu/EMS/pull/1429) (API) and [#1431](https://github.com/GhochangFu/EMS/pull/1431) (web), with the ADR and plan in [#1427](https://github.com/GhochangFu/EMS/pull/1427) and the demo-host results in [#1430](https://github.com/GhochangFu/EMS/pull/1430) and [#1432](https://github.com/GhochangFu/EMS/pull/1432), under [ADR 0138](./adr/0138-degradation-trends-and-time-to-limit.md). A read-time "Time to limit (trend)" for real assets, always advisory: the daily health score toward the `fair` band edge and ruled-point drift toward its threshold rule (28 local days from `_1h`, Theil–Sen slope with a Mann–Kendall check). `GET /degradation` (capped at 200 assets) and `GET /assets/:assetId/degradation`; a *Degradation — advisory* section on the asset history page, one line on the asset health card, a *Trending toward a limit — advisory* card on the control-room organization and site pages, and a display-only note beside a maintenance schedule. No migration, grant, dependency or `apps/ml` change, and no screen says "remaining useful life" (a learned RUL is `E1.5d`, parked). Demo-host checks: six of seven browser checks pass; the health-card line can be seen only after about 2026-11-29. Owed: that check, and the AGENTS.md catch-up (BACKLOG §5), which waits for the owner's yes.
