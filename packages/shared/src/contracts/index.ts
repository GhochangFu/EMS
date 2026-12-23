/**
 * `@bms/shared/contracts` — the runtime half of this package (ADR 0030
 * decision 2).
 *
 * These schemas ARE the response contracts. Every corresponding type on the
 * root entry is `z.infer` of one of them, so there is no second description to
 * drift — ADR 0029 decision 1's thesis applied to the response side.
 *
 * **The subpath does not reach `apps/api`, and that is measured, not assumed.**
 * `apps/api` compiles with `moduleResolution: "node"` (node10), which ignores
 * the package `exports` map entirely; `tsc` reports *"There are types at
 * …/dist/contracts/index.d.ts, but this result could not be resolved under your
 * current 'moduleResolution' setting."* Node's own runtime resolution honours
 * `exports` and works, which is the dangerous half — it would have compiled
 * nowhere and run fine. `index.ts` therefore re-exports everything here, the
 * same workaround `./ingest` already uses and for the same documented reason.
 * See ADR 0030 Amendment 2.
 *
 * So: `apps/web` may import `@bms/shared/contracts` and get the contract/
 * constant separation decision 2 wanted. `apps/api` imports from `@bms/shared`
 * until its module resolution changes, which is its own decision.
 */
export * from "./admin";
export * from "./colour-profile";
export * from "./design-system";
// F4.364 (ADR 0133): the organization energy-features and card-figure vocabularies.
export * from "./energy-features";
export * from "./appearance";
export * from "./appearance-writes";
export * from "./organization-ingest";
// F4.298 (ADR 0108 decisions 2.8 and 2.11): the one AggregateLevel enum, the
// energy view contract, and the one site time-zone chain.
export * from "./aggregate-level";
export * from "./energy-organization-views";
export * from "./energy-cost-by-day";
export * from "./energy-view";
export * from "./rate-limit";
export * from "./service-accounts";
export * from "./time-zone-chain";
// F4.297 (ADR 0108 decision 1.2): the telemetry read query schemas.
export * from "./telemetry-queries";
export * from "./ai-assistant";
export * from "./asset-dashboards";
export * from "./asset-images";
export * from "./alarm-stats";
export * from "./point-stats";
export * from "./asset-kpis";
export * from "./asset-templates";
export * from "./auth";
export * from "./copilot";
export * from "./dashboard";
export * from "./dashboard-builder";
export * from "./chart-kinds";
export * from "./dashboard-dto";
export * from "./dashboard-tabs";
export * from "./dashboard-templates";
export * from "./envelopes";
export * from "./escalation";
export * from "./generated-site-view";
export * from "./health";
export * from "./if-match";
export * from "./location-types";
export * from "./location-type-writes";
export * from "./mapping-sheet";
export * from "./metric-catalog-values";
export * from "./mimic";
export * from "./mimic-classic";
export * from "./mimic-config";
export * from "./mimic-layouts";
export * from "./mimic-shapes";
export * from "./mimic-symbol-libraries";
export * from "./mimic-symbol-library-catalog";
export type * from "./schema-types";
export * from "./notifications";
export * from "./onboarding";
export * from "./onboarding-discovery";
export * from "./operations";
// `E3.1` (ADR 0122): the work-order depth response schemas.
export * from "./work-orders";
export * from "./asset-domain-writes";
export * from "./point-keys";
export * from "./point-key-states";
// `F4.334` (ADR 0116 decision 5): the MQTT payload format catalog.
export * from "./mqtt-payload-formats";
// `E7.2` (ADR 0123 decision 12): the edge gateway admin's DTO, token response and write bodies.
export * from "./edge-gateways";
export * from "./edge-gateway-writes";
// `F3.16` (ADR 0127): device-health read DTOs.
export * from "./device-health";
export * from "./point-metadata";
export * from "./point-metadata-writes";
export * from "./reports";
export * from "./seeded-rules";
export * from "./site-control-room-views";
export * from "./asset-group-writes";
export * from "./asset-role-writes";
export * from "./asset-point-writes";
export * from "./asset-writes";
export * from "./location-writes";
export * from "./mimic-layout-writes";
export * from "./mimic-symbol-library-writes";
export * from "./point-key-writes";
// `F4.309` (ADR 0088 Amendment 3): the state-label write bodies.
export * from "./point-key-state-writes";
export * from "./site-segment-views";
export * from "./trend-points";
export * from "./trend-strip";
export * from "./trend-strip-widget";
export * from "./forecast-widget";
export * from "./anomaly-widget";
export * from "./ml-findings-widget";
export * from "./rtu-writes";
export * from "./rule-writes";
export * from "./notification-writes";
export * from "./escalation-writes";
export * from "./query-values";
export * from "./report-writes";
export * from "./maintenance-writes";
// F4.284 (ADR 0106, ADR 0030): the alarm and work-order write bodies.
export * from "./operations-writes";
export * from "./site-control-room-view-writes";
export * from "./site-layout-writes";
export * from "./asset-template-content-writes";
export * from "./asset-template-writes";
export * from "./asset-template-instantiate-writes";
export * from "./calc-backfill";
export * from "./calc-override-writes";
export * from "./calc-point-writes";
export * from "./calc-parameter-writes";
export * from "./dashboard-template-writes";
export * from "./dashboard-writes";
export * from "./dashboard-widget-append";
export * from "./trend-points-report";
export * from "./site-layout";
// `F4.317` task 4.2 (ADR 0112) — the organization Control Room strip.
export * from "./organization-control-room-view";
export * from "./site-widgets";
export * from "./system-status";
export * from "./telemetry-entry";
export * from "./telemetry-import";
export * from "./template-lifecycle";
export * from "./template-migration";
// `F4.312` (ADR 0109 Amendment 1): the template-adoption body and responses.
export * from "./template-adoption";
export * from "./user-grants";
export * from "./users";
export type { Assignable, Measured, Strict } from "./equality";
// `F4.359` (ADR 0131): the maintenance-window bodies and responses.
export * from "./maintenance-windows";
// `F4.361` (ADR 0132): the filter-options response.
export * from "./filter-options";
// `F4.365` (ADR 0134): slab utility tariffs — contracts and the pure bill.
export * from "./tariffs";
export * from "../tariffs/compute-bill";
// `E1.4a` (ADR 0135 Amendment 3): the forecast read contracts and their types.
export * from "./ml-forecasts";
export * from "./ml-anomalies";
export * from "./ml-findings";
// `E1.8a` (ADR 0050 Amendment 5): the health inputs and bad-actors contracts, the penalty and the advisory figure.
export * from "./asset-health-inputs";
// `E2.3` (ADR 0136): the root-cause suggestions response and its types.
export * from "./alarm-root-cause";
// `E1.6a` (ADR 0137): the optimisation advisories response and its types.
export * from "./advisories";
// `E1.5a` (ADR 0138): the degradation-trends response and its types.
export * from "./degradation";
// `F1.2` (ADR 0141 decisions 12–14): the device profile bodies and responses and their types.
export * from "./device-profiles";
// `F1.2` (ADR 0141 decisions 10, 15): the RTU Modbus bind and the organization default poll interval.
export * from "./rtu-modbus";
// `F1.3` (ADR 0143 decisions 5, 6, 15): the RTU BACnet bind.
export * from "./rtu-bacnet";
export * from "./organization-poll-interval";
