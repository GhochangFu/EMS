import {
  addAssetGroupMemberBodySchema,
  addUserGrantBodySchema,
  createAssetGroupBodySchema,
  createUserBodySchema,
  temporaryPasswordBodySchema,
  updateAssetGroupBodySchema,
  updateUserBodySchema,
  assetPointCalcOverrideBodySchema,
  createDashboardTemplateBodySchema,
  importStockTemplateBodySchema,
  instantiateSectionTemplateBodySchema,
  listDashboardTemplatesQuerySchema,
  updateDashboardTemplateBodySchema,
  createCalcParameterBodySchema,
  commitOnboardingBodySchema,
  copilotCreateConversationBodySchema,
  copilotStartOnboardingSkillBodySchema,
  copilotTurnBodySchema,
  listCalcParametersQuerySchema,
  updateCalcParameterBodySchema,
  createDashboardBodySchema,
  getDashboardQuerySchema,
  listDashboardsQuerySchema,
  putDashboardWidgetsBodySchema,
  updateDashboardBodySchema,
  // `F4.303` U14 (ADR 0108 Amendment 6 item 5): the widget-append body; `F4.306` U6 (ADR 0108
  // Amendment 7) makes it the union of the `chart` arm and the `trend_strip` arm.
  appendWidgetBodySchema,
  createAssetRoleBodySchema,
  updateAssetRoleBodySchema,
  createLocationTypeBodySchema,
  updateLocationTypeBodySchema,
  updateAssetDomainBodySchema,
  createMimicLayoutBodySchema,
  createMimicOrgSymbolLibraryBodySchema,
  putMimicLayoutBodySchema,
  putMimicLibrarySettingBodySchema,
  updateMimicOrgSymbolBodySchema,
  updateMimicOrgSymbolLibraryBodySchema,
  ruleBatchBodySchema,
  ruleDraftBodySchema,
  ruleLifecycleBodySchema,
  ruleToggleBodySchema,
  ruleUpdateBodySchema,
  createEscalationProfileBodySchema,
  createNotificationChannelBodySchema,
  setEscalationDefaultsBodySchema,
  setRuleNotificationsBodySchema,
  updateEscalationProfileBodySchema,
  updateNotificationChannelBodySchema,
  // `F4.281` (ADR 0030): the maintenance schedule write bodies.
  createMaintenanceScheduleBodySchema,
  updateMaintenanceScheduleBodySchema,
  pointAggregateQuerySchema,
  pointRawQuerySchema,
  assetHistoryExportQuerySchema,
  // `F4.300` (ADR 0108 decision 3.7): the replace-all trend-point body.
  putOrgTrendPointsBodySchema,
  siteTrendStripQuerySchema,
  siteSegmentViewsQuerySchema,
  // `F4.312` (ADR 0109 Amendment 1): the adoption body, shared by preview and apply.
  adoptAssetsBodySchema,
  setOrganizationColourProfileBodySchema,
  setOrganizationAppearanceBodySchema,
  setOrganizationEnergySettingsBodySchema,
  setPortalAppearanceBodySchema,
  setMyAppearanceBodySchema,
  // `F4.309` (ADR 0088 Amendment 3): the state-label write bodies.
  createPointKeyStateBodySchema,
  updatePointKeyStateBodySchema,
  // `F4.317` task 4.2 (ADR 0112 decision 4): "Make organization layout".
  putOrganizationControlRoomViewBodySchema,
  // `E7.2` (ADR 0123 decision 12): the edge gateway write bodies.
  createEdgeGatewayBodySchema,
  putEdgeGatewayRtusBodySchema,
  updateEdgeGatewayBodySchema,
  // `F1.2` (ADR 0141 decisions 12-14): the device profile bodies and the list query.
  copyDeviceProfileBodySchema,
  createDeviceProfileBodySchema,
  importStockDeviceProfileBodySchema,
  listDeviceProfilesQuerySchema,
  saveDeviceProfileVersionBodySchema,
  // `F1.2` (ADR 0141 decisions 10, 15): the RTU Modbus bind and the organization default interval.
  setOrganizationPollIntervalBodySchema,
  setRtuModbusBodySchema,
  // `F1.3` (ADR 0143 decision 15): the RTU BACnet bind.
  setRtuBacnetBodySchema,
  // `F4.365` (ADR 0134): the tariff reads and the location mapping bodies.
  createLocationTariffBodySchema,
  createTariffVersionBodySchema,
  deleteTariffVersionQuerySchema,
  updateTariffVersionBodySchema,
  tariffCategoriesQuerySchema,
  tariffLineVersionsQuerySchema,
  updateLocationTariffBodySchema,
} from "@bms/shared";
import type { ZodTypeAny } from "zod";

import { setAssetGroupMemberRoleBodySchema } from "../admin/asset-groups/asset-groups.schema";
import {
  assetPointBulkUpdateBodySchema,
  createAssetPointBodySchema,
  mappingSheetQuerySchema,
  updateAssetPointBodySchema,
} from "../admin/asset-points/asset-points.schema";
import { migrateAssetsBodySchema } from "../admin/asset-templates/asset-templates-migrate.schema";
import {
  createAssetTemplateBodySchema,
  instantiateAssetsBodySchema,
  reapplySeededRulesBodySchema,
  templateStatusQuerySchema,
  updateAssetTemplateBodySchema,
} from "../admin/asset-templates/asset-templates.schema";
import {
  createAssetBodySchema,
  updateAssetBodySchema,
} from "../admin/assets/assets.schema";
import {
  auditExportQuerySchema,
  auditListQuerySchema,
} from "../admin/audit/audit.schema";
import {
  createLocationBodySchema,
  updateLocationBodySchema,
} from "../admin/locations/locations.schema";
import { putSiteControlRoomViewBodySchema } from "../control-room/site-control-room-view.schema";
import { locationEnergyBillQuerySchema } from "../tariffs/tariffs.schema";
import { siteLayoutBodySchema } from "../control-room/site-layout.schema";
import {
  createSessionBodySchema,
  patchDraftBodySchema,
  rollbackBodySchema,
  setCredentialsBodySchema,
} from "../admin/onboarding/onboarding.schema";
import {
  createOrganizationBodySchema,
  updateOrganizationBodySchema,
} from "../admin/organizations/organizations.schema";
import {
  putAiAssistantSettingsBodySchema,
  testAiAssistantBodySchema,
} from "../admin/ai-assistant/ai-assistant-settings.schema";
import { putCopilotAccessBodySchema } from "../copilot/copilot-access.schema";
import {
  createPointKeyBodySchema,
  updatePointKeyBodySchema,
} from "../admin/point-keys/point-keys.schema";
import {
  createRtuBodySchema,
  replaceRtuCredentialsBodySchema,
  updateRtuBodySchema,
} from "../admin/rtus/rtus.schema";
import { manualReadingsBodySchema } from "../admin/telemetry-entry/manual-readings.schema";
import {
  assetHealthQuerySchema,
  healthSummaryQuerySchema,
} from "../asset-health/asset-health.schema";
import {
  assetWindowsQuerySchema,
  pointsLatestQuerySchema,
  pointValuesAtQuerySchema,
} from "../telemetry/telemetry.schema";
import { escalationDefaultsQuerySchema } from "../notifications/escalation-profiles.schema";
import { listDeliveriesQuerySchema } from "../notifications/notifications.schema";
import { alarmListQuerySchema, alarmSummaryQuerySchema } from "../alarms/alarm-list.schema";
import { assetKpisQuerySchema, assetRoleSummaryQuerySchema } from "../assets/assets.schema";
import { loginBodySchema } from "../auth/login.schema";
import { mapSitesQuerySchema } from "../map/map.schema";
import { loadTrendQuerySchema, locationDashboardQuerySchema } from "../dashboard/dashboard.schema";
import { siteWidgetsQuerySchema } from "../dashboard-builder/site-widgets.schema";
import { mimicLayoutPreviewQuerySchema } from "../mimic-layouts/mimic-layouts.schema";
import { listMaintenanceQuerySchema } from "../maintenance/maintenance.schema";
import { maintenanceWindowListQuerySchema } from "../maintenance-windows/maintenance-windows.schema";
import { listReportFilesQuerySchema } from "../reports/report-files.schema";
import {
  anomaliesQuerySchema,
  assetAnomaliesQuerySchema,
  forecastListQuerySchema,
  mlFindingsSummaryQuerySchema,
  pastForecastQuerySchema,
} from "../ml/ml.schema";
import { findingsParagraphQuerySchema } from "../ml-findings/findings-paragraph.schema";
import { advisoriesQuerySchema } from "../advisories/advisories.schema";
import { degradationQuerySchema } from "../degradation/degradation.schema";
import { healthBadActorsQuerySchema } from "../asset-health/health-inputs.schema";
// `F4.280` (ADR 0030): the report write bodies and the energy query live in `@bms/shared`;
// `F4.284`: the alarm, work-order and convert bodies too.
import {
  alarmAckBodySchema,
  alarmEnrichmentUpsertBodySchema,
  closeWorkOrderBodySchema,
  convertMaintenanceBodySchema,
  createWorkOrderBodySchema,
  createWorkOrderChecklistTemplateBodySchema,
  createWorkOrderTaskBodySchema,
  putWorkOrderRootCauseBodySchema,
  putWorkOrderSlaPoliciesBodySchema,
  rejectWorkOrderBodySchema,
  cancelWorkOrderBodySchema,
  updateWorkOrderChecklistTemplateBodySchema,
  updateWorkOrderTaskBodySchema,
  reorderWorkOrdersBodySchema,
  updateWorkOrderStatusBodySchema,
  createReportScheduleBodySchema,
  energyReportQuerySchema,
  energyViewQuerySchema,
  saveEnergyReportFileBodySchema,
  updateReportScheduleBodySchema,
  // `F4.359` (ADR 0131): the maintenance-window write bodies.
  closeMaintenanceWindowBodySchema,
  createMaintenanceWindowBodySchema,
  extendMaintenanceWindowBodySchema,
} from "@bms/shared";
import { listRuleExecutionsQuerySchema, ruleListQuerySchema, rulePreviewBodySchema } from "../rules/rules.schema";

/**
 * `F4.20` / ADR 0029 decision 3 — the join between a route and the Zod schema
 * that validates it.
 *
 * **A registry rather than a decorator on every handler**, which is what the
 * ADR chose: 43 entries in one reviewable file, against 43 edits spread across
 * 20 controllers where a missing one is invisible.
 *
 * Keys are Nest's own `operationId` (`ControllerClass_handlerName`), so a route
 * can be re-pathed without touching this file — the binding is to the code that
 * handles the request, not to the URL it happens to live at.
 *
 * The values are the **same schema objects the handlers call `.parse()` on**,
 * imported rather than restated. That is ADR 0029 decision 1: there is exactly
 * one description of each payload and this file points at it. A renamed or
 * deleted schema is a **compile error here**, not a silently stale document.
 *
 * What this file cannot catch on its own is a handler that gains a schema and
 * is never added here — it would simply be absent from the document, which
 * reads as "no body". `tests/adr-0029-openapi-contract.test.ts` is what makes
 * that fail.
 *
 * **Multipart routes are deliberately absent.** The document generator hard-
 * codes `application/json` for every registered operation, so a `multipart/
 * form-data` route (a file upload) would be described wrong, not left
 * undescribed, if it were registered here — worse than the "no body" gap
 * above. `OnboardingController_uploadExcel` set this precedent; `Telemetry-
 * ImportController_preview`/`_commit` (`F1.9`, both `FileInterceptor` routes
 * with a `file` field the document has no way to say) follow it.
 * `AssetPointsAdminController_previewMappingSheet`/`_commitMappingSheet`
 * (`F2.7`, ADR 0056 decision 7) are the same case again — the uploaded
 * `MAPPINGS` workbook is the `file` field, and their one query parameter is
 * registered on the sibling download, `_exportMappingSheet`, which is not
 * multipart. `AssetImagesWriteController_upload` (`F3.4`, ADR 0066 decision 7)
 * is the sixth absence by the same rule — a `file` part plus an optional
 * `caption` field — and its sibling `AssetImagesWriteController_remove` is
 * absent because it takes no body and no query, the
 * `EscalationProfilesController_remove` case below. Documenting multipart
 * shape properly is a generator change, out of scope here.
 *
 * **`ReportFilesController_download` and `_remove` are absent** (`F3.5a`,
 * ADR 0071 decision 11) for the non-multipart reason: each takes one path
 * parameter and no body and no query, which Nest's own reflection describes
 * — the `EscalationProfilesController_remove` case again. Their siblings
 * `_save` (a body) and `_list` (a query) are registered below.
 * **`ReportSchedulesController_list`, `_get` and `_remove` are absent** by
 * the same rule (`F3.5b`): `_list` takes no body and no query at all, and
 * `_get`/`_remove` take one path parameter; `_create` and `_update` carry the
 * two bodies and are registered.
 */
export const REQUEST_SCHEMAS: Record<string, ZodTypeAny> = {
  AlarmsController_acknowledge: alarmAckBodySchema,
  AlarmsController_list: alarmListQuerySchema,
  AlarmsController_summary: alarmSummaryQuerySchema,
  AlarmsController_upsertEnrichment: alarmEnrichmentUpsertBodySchema,
  AssetGroupMembersAdminController_setRole: setAssetGroupMemberRoleBodySchema,
  // `F3.78` (ADR 0089 decision 7) — the three asset-group write bodies, registered for the
  // `F4.20` reason every entry here exists. `_list` and `_members` (reads) are absent: a
  // `locationId` query read and a path parameter. `AssetGroupMembersAdminController_remove` is
  // absent — one path parameter, no body, no query.
  AssetGroupsAdminController_addMember: addAssetGroupMemberBodySchema,
  AssetGroupsAdminController_create: createAssetGroupBodySchema,
  AssetGroupsAdminController_update: updateAssetGroupBodySchema,
  AssetPointCalcOverrideController_set: assetPointCalcOverrideBodySchema,
  // `F2.7` (ADR 0056 decision 8) — the bulk editor's body. Registered rather
  // than left out for the two reasons the `F3.40` note below gives: an
  // unregistered route reads as "no body" in the served document, and
  // `strict-body-ledger.spec.ts` walks only what is reachable from here, so
  // both `.strict()` objects would carry no recorded decision.
  AssetPointsAdminController_bulkUpdate: assetPointBulkUpdateBodySchema,
  AssetPointsAdminController_create: createAssetPointBodySchema,
  // `F2.7` (ADR 0056 decision 6) — the mapping sheet's only parameter, on the
  // one of its three routes the document can describe. The download is a plain
  // GET with a `.xlsx` response; the preview and commit siblings are multipart
  // and therefore absent, per the rule above.
  AssetPointsAdminController_exportMappingSheet: mappingSheetQuerySchema,
  AssetPointsAdminController_update: updateAssetPointBodySchema,
  // `F3.40` (ADR 0051 decision 5), registered for the second reason the `F3.36`
  // comment below states rather than the first: an unregistered route reads as
  // "no body" in the document, AND `strict-body-ledger.spec.ts` walks only what
  // is reachable from here, so these two `.strict()` bodies would carry no
  // recorded decision and a later reader removing `.strict()` would break no
  // gate. `AssetRolesAdminController_list` is deliberately absent, matching
  // `PointKeysAdminController_list` — the registry describes bodies, and
  // `parseActiveFilter` is not one.
  AssetRolesAdminController_create: createAssetRoleBodySchema,
  AssetRolesAdminController_update: updateAssetRoleBodySchema,
  // `F3.28` (ADR 0074, plan task 3.2) — the per-role summary's one optional
  // repeated `assetIds` parameter. A GET with no body, registered for the
  // `F4.20` reason every entry here exists: an undocumented scope parameter
  // and its `MAX_SCOPE_ASSET_IDS` bound are exactly that finding's omission.
  AssetsController_listRoleSummary: assetRoleSummaryQuerySchema,
  // `F2.33` (ADR 0097 decision 2) — the KPI read's staleness window and its 60-minute bound.
  AssetsController_listKpis: assetKpisQuerySchema,
  AssetHealthController_forAsset: assetHealthQuerySchema,
  AssetHealthController_summary: healthSummaryQuerySchema,
  // `E1.8a` (ADR 0050 Amendment 5, plan R-d): the summary's two scope keys, `.strict()`, no window.
  // `HealthInputsController_forAsset` takes no query.
  HealthInputsController_badActors: healthBadActorsQuerySchema,
  // `F2.10` (ADR 0098 decision 11, B4, B12) — the org map's optional subtree filter.
  MapController_sites: mapSitesQuerySchema,
  AssetsAdminController_create: createAssetBodySchema,
  AssetsAdminController_update: updateAssetBodySchema,
  AssetTemplatesAdminController_create: createAssetTemplateBodySchema,
  // `F2.13` (ADR 0052 decision 4) — the same body schema the dashboard import
  // takes, reused by identity, so the ledger records one decision for it.
  AssetTemplatesAdminController_importStock: importStockTemplateBodySchema,
  AssetTemplatesAdminController_instantiate: instantiateAssetsBodySchema,
  AssetTemplatesAdminController_list: templateStatusQuerySchema,
  AssetTemplatesAdminController_migrate: migrateAssetsBodySchema,
  AssetTemplatesAdminController_previewMigration: migrateAssetsBodySchema,
  // `F4.312` (ADR 0109 Amendment 1 decision 4) — one body for both routes, as migrate's.
  AssetTemplatesAdminController_adopt: adoptAssetsBodySchema,
  AssetTemplatesAdminController_previewAdoption: adoptAssetsBodySchema,
  // `E2.4` (ADR 0058 decision 8) — the per-rule re-apply body.
  AssetTemplatesAdminController_reapplySeededRules: reapplySeededRulesBodySchema,
  AssetTemplatesAdminController_update: updateAssetTemplateBodySchema,
  // `F3.36` (ADR 0049). Registered for TWO reasons, and the second is the one
  // that bites: an unregistered route reads as "no body" in the generated
  // document, AND `strict-body-ledger.spec.ts` walks only what is reachable
  // from here — so the five `.strict()` bodies below were recorded by nothing,
  // and a later reader removing `.strict()` from the PATCH body would have
  // broken no gate. That removal is exactly the `F3.37` finding the ledger
  // exists for. Found by the `F3.36` correctness and compliance reviews.
  DashboardTemplatesController_create: createDashboardTemplateBodySchema,
  DashboardTemplatesController_importStock: importStockTemplateBodySchema,
  DashboardTemplatesController_instantiateTemplate: instantiateSectionTemplateBodySchema,
  DashboardTemplatesController_list: listDashboardTemplatesQuerySchema,
  DashboardTemplatesController_update: updateDashboardTemplateBodySchema,
  AuditAdminController_export: auditExportQuerySchema,
  AuditAdminController_list: auditListQuerySchema,
  AuthController_login: loginBodySchema,
  // `F4.303` U14 (ADR 0108 Amendment 6 item 5): `POST /dashboards/:id/widgets/append`; `F4.306`
  // U6: both arms (`chart`, `trend_strip`).
  DashboardBuilderController_appendWidget: appendWidgetBodySchema,
  DashboardBuilderController_create: createDashboardBodySchema,
  DashboardBuilderController_getBySlug: getDashboardQuerySchema,
  DashboardBuilderController_list: listDashboardsQuerySchema,
  DashboardBuilderController_putWidgets: putDashboardWidgetsBodySchema,
  // `F3.73` (plan D9) — the site-widgets read's one query parameter, `tab`.
  DashboardBuilderController_siteWidgetsFor: siteWidgetsQuerySchema,
  DashboardBuilderController_update: updateDashboardBodySchema,
  DashboardController_energyTopConsumers: locationDashboardQuerySchema,
  // `F3.72` — `GET /dashboard/load-trend`: `window` plus the narrowing-only `organizationId`.
  DashboardController_loadTrend: loadTrendQuerySchema,
  // `F3.10` (ADR 0057 decision 7). Four operations across the two controllers
  // in `escalation-profiles.controller.ts`; the keys are Nest's own
  // `ControllerClass_handlerName`, copied from the classes and methods rather
  // than composed by hand — nothing fails if one is wrong, the route simply
  // reads as "no body" in the served document, which is the `F4.20` defect.
  // `EscalationProfilesController_list` and `_remove` are absent because they
  // take no body and no query.
  EscalationDefaultsController_get: escalationDefaultsQuerySchema,
  EscalationDefaultsController_set: setEscalationDefaultsBodySchema,
  EscalationProfilesController_create: createEscalationProfileBodySchema,
  EscalationProfilesController_update: updateEscalationProfileBodySchema,
  // `E7.2` (ADR 0123 decision 12, plan T6.2) — the three bodies; the service parses each. `_list`,
  // `_revoke` and `_mintToken` are absent: no body and no query, at most one path parameter.
  EdgeGatewaysAdminController_create: createEdgeGatewayBodySchema,
  EdgeGatewaysAdminController_replaceRtus: putEdgeGatewayRtusBodySchema,
  EdgeGatewaysAdminController_update: updateEdgeGatewayBodySchema,
  // `F1.2` (ADR 0141 decisions 12-14): `getById` and `listStock` carry no body and no query.
  // `F1.3` (ADR 0143 decision 12, plan C18): `create` and `saveVersion` are each a union
  // discriminated on `protocol` (a Modbus arm and a BACnet arm); the document names both arms.
  DeviceProfilesAdminController_list: listDeviceProfilesQuerySchema,
  DeviceProfilesAdminController_create: createDeviceProfileBodySchema,
  DeviceProfilesAdminController_saveVersion: saveDeviceProfileVersionBodySchema,
  DeviceProfilesAdminController_copy: copyDeviceProfileBodySchema,
  DeviceProfilesAdminController_importStock: importStockDeviceProfileBodySchema,
  LocationsAdminController_create: createLocationBodySchema,
  LocationsAdminController_update: updateLocationBodySchema,
  // `F4.162` (ADR 0077 Amendment 1, plan D1/D4) — the two `.strict()` bodies
  // of the global-admin location-type catalog, registered so the served
  // document describes them and `strict-body-ledger.spec.ts` records their
  // decision. `LocationTypesVocabularyAdminController_list`, `_deactivate`
  // and `_reactivate` are deliberately absent — no body, no query.
  LocationTypesVocabularyAdminController_create: createLocationTypeBodySchema,
  LocationTypesVocabularyAdminController_update: updateLocationTypeBodySchema,
  // `E3.1` (ADR 0122 rulings P8 and R4): a domain's work-order prefix, and nothing else.
  AssetDomainsAdminController_update: updateAssetDomainBodySchema,
  // `F3.67` U4 (ADR 0076 decision 5, plan D4). `_getControlRoomView` is absent
  // — one path parameter, no body, no query, the `EscalationProfilesController_remove`
  // rule above. `SiteViewController_view` (the resolve read) is absent for the
  // same reason.
  LocationsAdminController_putControlRoomView: putSiteControlRoomViewBodySchema,
  // `F3.73` plan D6 — the "Make site layout" body. `DashboardTemplatesController_applyToSites`
  // is absent: one path parameter, no body, no query.
  LocationsAdminController_makeSiteLayout: siteLayoutBodySchema,
  // `F4.320` PR 2 (ADR 0087 Amendment 4) — "Replace with this version" takes the Make body.
  // `DashboardTemplatesController_replaceSiteLayouts` and both previews are absent: one path
  // parameter, no body, no query.
  LocationsAdminController_replaceSiteLayout: siteLayoutBodySchema,
  MaintenanceController_convert: convertMaintenanceBodySchema,
  // `F4.317` task 4.2 (ADR 0112 decision 4) — "Make organization layout". `_view` and `_reset` are
  // absent: one path parameter, no body, no query.
  OrganizationViewController_make: putOrganizationControlRoomViewBodySchema,
  MaintenanceController_createSchedule: createMaintenanceScheduleBodySchema,
  MaintenanceController_listSchedules: listMaintenanceQuerySchema,
  MaintenanceController_updateSchedule: updateMaintenanceScheduleBodySchema,
  // `F4.359` (ADR 0131) — the window list query and the four write bodies (end and cancel share one).
  MaintenanceWindowsController_cancel: closeMaintenanceWindowBodySchema,
  MaintenanceWindowsController_create: createMaintenanceWindowBodySchema,
  MaintenanceWindowsController_end: closeMaintenanceWindowBodySchema,
  MaintenanceWindowsController_extend: extendMaintenanceWindowBodySchema,
  MaintenanceWindowsController_list: maintenanceWindowListQuerySchema,
  // `F3.32c` (ADR 0081 decision 3) — the mimic layout library's two write bodies.
  MimicLayoutsController_create: createMimicLayoutBodySchema,
  MimicLayoutsController_replace: putMimicLayoutBodySchema,
  // `F4.308` (ADR 0081 Amendment 2 decision 2) — the preview's one `.strict()` query key, `assetGroupId`.
  MimicLayoutsController_preview: mimicLayoutPreviewQuerySchema,
  // `F3.32f` slice 3 (ADR 0086 decisions 4, 6, 7) — the four JSON bodies. `_list` (a query) and
  // `_uploadSymbol` (multipart: the generator hard-codes application/json) are deliberately absent.
  MimicSymbolLibrariesController_create: createMimicOrgSymbolLibraryBodySchema,
  MimicSymbolLibrariesController_update: updateMimicOrgSymbolLibraryBodySchema,
  MimicSymbolLibrariesController_updateSymbol: updateMimicOrgSymbolBodySchema,
  MimicSymbolLibrariesController_putSetting: putMimicLibrarySettingBodySchema,
  ManualReadingsController_create: manualReadingsBodySchema,
  NotificationsController_createChannel: createNotificationChannelBodySchema,
  NotificationsController_listDeliveries: listDeliveriesQuerySchema,
  NotificationsController_updateChannel: updateNotificationChannelBodySchema,
  CalcParametersAdminController_create: createCalcParameterBodySchema,
  CalcParametersAdminController_list: listCalcParametersQuerySchema,
  CalcParametersAdminController_update: updateCalcParameterBodySchema,
  OnboardingController_createSession: createSessionBodySchema,
  OnboardingController_patchDraft: patchDraftBodySchema,
  OnboardingController_rollback: rollbackBodySchema,
  // `F3.86` PR 5 (ADR 0099 decision 7): `draftHash` is required and binds the commit to that draft.
  OnboardingController_commit: commitOnboardingBodySchema,
  OnboardingController_setCredentials: setCredentialsBodySchema,
  OrganizationsAdminController_create: createOrganizationBodySchema,
  OrganizationsAdminController_update: updateOrganizationBodySchema,
  // `F4.310` (ADR 0110 decision 7) — the colour-profile body, `.strict()`.
  OrganizationsAdminController_setColourProfile: setOrganizationColourProfileBodySchema,
  // `F4.341` (ADR 0118 decision 10) — the three appearance bodies, `.strict()`, each nullable
  // where the level may inherit. `PortalSettingsController_getAppearance` and
  // `PublicAppearanceController_getAppearance` take no body and no query.
  OrganizationsAdminController_setAppearance: setOrganizationAppearanceBodySchema,
  // `F4.375` (ADR 0133 Amendment 2 ruling 3): the energy settings' one write path, `.strict()`.
  OrganizationsAdminController_setEnergySettings: setOrganizationEnergySettingsBodySchema,
  // `F1.2` (ADR 0141 decision 10, Amendment 1 (c), plan T7.3): the organization default interval.
  OrganizationsAdminController_setPollInterval: setOrganizationPollIntervalBodySchema,
  PortalSettingsController_setAppearance: setPortalAppearanceBodySchema,
  MeController_setAppearance: setMyAppearanceBodySchema,
  // `F4.300` (ADR 0108 decision 3.7). `_forOrganization` and `SiteTrendPointsController_forSite`
  // are absent: path parameters only, no body, no query.
  OrgTrendPointsAdminController_putSegment: putOrgTrendPointsBodySchema,
  // `F4.301` (ADR 0108 Amendment 2 item 3): the trend strip's `.strict()` query.
  SiteTrendStripController_forSite: siteTrendStripQuerySchema,
  // `F4.303` (ADR 0108 Amendment 6 item 3): the strip's CSV and XLSX, on its query by identity.
  SiteTrendStripController_exportCsv: siteTrendStripQuerySchema,
  SiteTrendStripController_exportXlsx: siteTrendStripQuerySchema,
  // `F4.302` (ADR 0108 Amendment 4 item 4): the segment view's `.strict()` query.
  SiteSegmentViewsController_forSite: siteSegmentViewsQuerySchema,
  // `F4.303` (ADR 0108 Amendment 6 item 3): the segment view's CSV and XLSX, on its query by identity.
  SiteSegmentViewsController_exportCsv: siteSegmentViewsQuerySchema,
  SiteSegmentViewsController_exportXlsx: siteSegmentViewsQuerySchema,
  // `F3.21` (ADR 0090 Amendment 1 A5). `_get` and `_remove` take no body.
  AiAssistantSettingsController_put: putAiAssistantSettingsBodySchema,
  AiAssistantSettingsController_test: testAiAssistantBodySchema,
  CopilotAccessController_put: putCopilotAccessBodySchema,
  // `F3.85` PR 5 (ADR 0099 decision 8). `_list` and `_get` take no body and no
  // query (one path parameter on `_get`).
  CopilotConversationsController_create: copilotCreateConversationBodySchema,
  // `F3.85` PR 7 (ADR 0099 decisions 1, 9, 10): the message, plus one path parameter; `F4.245`
  // (Amendment 4) adds the wizards open on the user's screen, never an authorization input.
  CopilotConversationsController_turn: copilotTurnBodySchema,
  // `F3.86` PR 5 (decision 7): the organization the skill runs in. `_endOnboarding` takes no body.
  CopilotConversationsController_startOnboarding: copilotStartOnboardingSkillBodySchema,
  PointKeysAdminController_create: createPointKeyBodySchema,
  PointKeysAdminController_update: updatePointKeyBodySchema,
  // `F4.309` (ADR 0088 Amendment 3). `_list` and `_remove` take no body and no query.
  PointKeyStatesAdminController_create: createPointKeyStateBodySchema,
  PointKeyStatesAdminController_update: updatePointKeyStateBodySchema,
  // `F3.5a` (ADR 0071 decision 11). `_download` and `_remove` are absent —
  // one path parameter each, no body, no query; the docblock above says why.
  ReportFilesController_list: listReportFilesQuerySchema,
  ReportFilesController_save: saveEnergyReportFileBodySchema,
  // `F3.5b` (ADR 0071 decision 11). `_list`, `_get` and `_remove` are absent —
  // no body and no query (`_list` takes nothing at all; the cap bounds the
  // set), one path parameter for the other two; the docblock above says why.
  ReportSchedulesController_create: createReportScheduleBodySchema,
  ReportSchedulesController_update: updateReportScheduleBodySchema,
  ReportsController_energyCsv: energyReportQuerySchema,
  // `F4.299` (ADR 0108 Amendment 1, 7.1): the `energy/view` query, by identity.
  ReportsController_energyOrganizationViews: energyViewQuerySchema,
  ReportsController_energyPdf: energyReportQuerySchema,
  ReportsController_energyPreview: energyReportQuerySchema,
  // `F4.298` (ADR 0108 decision 2.2). `_energyFilterOptions` is absent — no
  // body and no query; the docblock above says why.
  ReportsController_energyView: energyViewQuerySchema,
  // `F4.303` (ADR 0108 Amendment 6 item 3): the view's CSV and XLSX, on its query by identity.
  ReportsController_energyViewCsv: energyViewQuerySchema,
  ReportsController_energyViewXlsx: energyViewQuerySchema,
  ReportsController_energyXlsx: energyReportQuerySchema,
  RtusAdminController_create: createRtuBodySchema,
  RtusAdminController_update: updateRtuBodySchema,
  // `F4.333` (ADR 0129 decision 2): the write-only credential replace.
  RtusAdminController_replaceCredentials: replaceRtuCredentialsBodySchema,
  // `F1.2` (ADR 0141 decision 15, plan T7.2): the Modbus bind; the service parses it.
  RtusAdminController_setModbus: setRtuModbusBodySchema,
  // `F1.3` (ADR 0143 decision 15, plan T9.3): the BACnet bind; the service parses it.
  RtusAdminController_setBacnet: setRtuBacnetBodySchema,
  RulesController_archiveRule: ruleLifecycleBodySchema,
  RulesController_createDraft: ruleDraftBodySchema,
  // `F4.289`: `POST /rules/batch` (excluded from the copilot catalog until PR 2).
  RulesController_createRuleBatch: ruleBatchBodySchema,
  RulesController_duplicateRule: ruleLifecycleBodySchema,
  RulesController_listExecutions: listRuleExecutionsQuerySchema,
  // `F4.361` U5 (ADR 0132 decision 4): the four `.strict()` scope filters on `GET /rules`.
  RulesController_listRules: ruleListQuerySchema,
  RulesController_previewRule: rulePreviewBodySchema,
  RulesController_publishRule: ruleLifecycleBodySchema,
  RulesController_setEnabled: ruleToggleBodySchema,
  RulesController_setRuleNotifications: setRuleNotificationsBodySchema,
  RulesController_updateRule: ruleUpdateBodySchema,
  // `F4.365` (ADR 0134, plan U5). The versions read takes the line as `?key=` (Amendment 1).
  // `LocationTariffsController_list` and `_remove` take path parameters only.
  TariffsController_categories: tariffCategoriesQuerySchema,
  TariffsController_versions: tariffLineVersionsQuerySchema,
  LocationEnergyBillController_bill: locationEnergyBillQuerySchema,
  LocationTariffsController_create: createLocationTariffBodySchema,
  LocationTariffsController_update: updateLocationTariffBodySchema,
  // `E1.4e` (ADR 0135 Amendment 4): the past forecast's `from`/`to` window, `.strict()`, no body.
  // `MlController_pointForecast` takes no body and no query.
  MlController_pastForecast: pastForecastQuerySchema,
  // `E1.2b` (ADR 0135 Amendment 5 A-e): the one-asset anomaly window (`from`/`to`, at most 31 days)
  // and the list's optional `since`, both `.strict()`, no body.
  MlController_assetAnomalies: assetAnomaliesQuerySchema,
  MlController_anomalies: anomaliesQuerySchema,
  // `E1.9a` (ADR 0135 Amendment 8 decisions 8 and 10): the forecast list's `organizationId` and
  // `locationId`, and the two findings summaries' four scope keys — each `.strict()`, no body.
  MlController_list: forecastListQuerySchema,
  MlFindingsController_forecastSummary: mlFindingsSummaryQuerySchema,
  MlFindingsController_anomalySummary: mlFindingsSummaryQuerySchema,
  // `E1.9c` (ADR 0135 Amendment 8 decision 10, plan R-c): the paragraph's required `kind` and the
  // summaries' four scope keys, `.strict()`, no body.
  FindingsParagraphController_get: findingsParagraphQuerySchema,
  // `E1.6a` (ADR 0137): the advisories' `organizationId` and `locationId`, `.strict()`, no body.
  AdvisoriesController_list: advisoriesQuerySchema,
  // `E1.5a` (ADR 0138): the degradation list's `organizationId` and `locationId`, `.strict()`, no body.
  DegradationController_list: degradationQuerySchema,
  // `F4.365` U6 (ADR 0134 Amendment 1): the organization version bodies; DELETE carries `?reason=`.
  AdminTariffVersionsController_create: createTariffVersionBodySchema,
  AdminTariffVersionsController_update: updateTariffVersionBodySchema,
  AdminTariffVersionsController_remove: deleteTariffVersionQuerySchema,
  TelemetryController_aggregate: pointAggregateQuerySchema,
  // `F3.28` (ADR 0074 decision 2 / plan decision 2) — the batched instant read
  // `TelemetryController_atInstant` implements in task 2.3. A GET with two
  // query parameters and no body, registered ahead of the controller method
  // for the `F4.20` reason every entry here exists: an undocumented `refs`
  // bound is exactly the omission that finding is about.
  TelemetryController_atInstant: pointValuesAtQuerySchema,
  // `F4.176` (ADR 0074 Amendment 2) — the batched latest-value read: bounded
  // `assetIds` and `pointKeys` arrays and a bounded `windowMinutes`, no body.
  TelemetryController_latest: pointsLatestQuerySchema,
  TelemetryController_assetWindows: assetWindowsQuerySchema,
  // `F4.297` (ADR 0108 decision 1.6) — the raw records page: a bounded `limit`
  // and an optional `before` cursor, `.strict()`, no body.
  TelemetryController_raw: pointRawQuerySchema,
  // `F4.303` (ADR 0108 Amendment 6 item 3): the asset history export's CSV and XLSX — the
  // history page's state in one `.strict()` query (`points`, the aggregate range, compare,
  // the bucket function), no body.
  TelemetryController_historyCsv: assetHistoryExportQuerySchema,
  TelemetryController_historyXlsx: assetHistoryExportQuerySchema,
  // `F3.78` (ADR 0089 decisions 1 and 3) — the user-administration bodies. `UsersAdminController_list`,
  // `_deactivate` and `_reactivate`, and `UserGrantsAdminController_list` and `_remove`, are absent:
  // no body and no query, at most path parameters.
  UserGrantsAdminController_add: addUserGrantBodySchema,
  UsersAdminController_create: createUserBodySchema,
  UsersAdminController_temporaryPassword: temporaryPasswordBodySchema,
  UsersAdminController_update: updateUserBodySchema,
  WorkOrdersController_close: closeWorkOrderBodySchema,
  WorkOrdersController_create: createWorkOrderBodySchema,
  WorkOrdersController_reorder: reorderWorkOrdersBodySchema,
  WorkOrdersController_updateStatus: updateWorkOrderStatusBodySchema,
  // `E3.1` (ADR 0122 decision 4): the checklist task bodies and the template bodies.
  WorkOrdersController_addTask: createWorkOrderTaskBodySchema,
  WorkOrdersController_updateTask: updateWorkOrderTaskBodySchema,
  // `E3.1` (ADR 0122 decision 5): the findings, replaced whole.
  WorkOrdersController_putRootCause: putWorkOrderRootCauseBodySchema,
  // `E3.1` (ADR 0122 decisions 6.4 and 6.8): the approver's reject and cancel, each with its reason.
  WorkOrdersController_reject: rejectWorkOrderBodySchema,
  WorkOrdersController_cancel: cancelWorkOrderBodySchema,
  WorkOrderChecklistTemplatesAdminController_create: createWorkOrderChecklistTemplateBodySchema,
  WorkOrderChecklistTemplatesAdminController_update: updateWorkOrderChecklistTemplateBodySchema,
  // `E3.1` (ADR 0122 decision 3.2, plan D8): the replace-all SLA policy set.
  WorkOrderSlaPoliciesAdminController_put: putWorkOrderSlaPoliciesBodySchema,
};

/** Every operationId the registry describes. */
export const REGISTERED_OPERATION_IDS = Object.keys(REQUEST_SCHEMAS);
