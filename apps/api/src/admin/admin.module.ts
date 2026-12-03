import { Module } from "@nestjs/common";

import { STOCK_BACNET_PROFILES, STOCK_MODBUS_PROFILES } from "@bms/shared";

import { CalcBackfillRunStore } from "../calc-backfill/calc-backfill-run-store";
import { CalcModule } from "../calc/calc.module";
import { ControlRoomModule } from "../control-room/control-room.module";
import { OrganizationLayoutService, organizationTemplateArmOf } from "../control-room/organization-layout.service";
import { SiteLayoutService, siteTemplateArmOf } from "../control-room/site-layout.service";
import { IdentityAdminModule } from "../identity/identity-admin.module";
import { CredentialCryptoService } from "../security/credential-crypto.service";
import { VocabulariesModule } from "../vocabularies/vocabularies.module";
import { AssetPointCalcOverrideController } from "./asset-points/asset-point-calc-override.controller";
import { AssetPointCalcOverrideService } from "./asset-points/asset-point-calc-override.service";
import { CalcBackfillRequestService } from "./asset-points/calc-backfill-request.service";
import { CalcPointBatchController } from "./asset-points/calc-point-batch.controller";
import { CalcPointStandaloneService } from "./asset-points/calc-point-standalone.service";
import { AssetPointsAdminController } from "./asset-points/asset-points.controller";
import { AssetPointsAdminService } from "./asset-points/asset-points.service";
import { MappingSheetService } from "./asset-points/mapping-sheet.service";
import { AssetDashboardsInstantiateService } from "./asset-templates/asset-dashboards-instantiate.service";
import { AssetTemplateInstantiationService } from "./asset-templates/asset-templates-instantiate.service";
import { CalcParametersAdminController } from "./calc-parameters/calc-parameters.controller";
import { CalcParametersAdminService } from "./calc-parameters/calc-parameters.service";
import { AssetTemplateMigrationService } from "./asset-templates/asset-templates-migrate.service";
import { AssetTemplateAdoptionService } from "./asset-templates/asset-templates-adopt.service";
import { AssetTemplateSeededRulesService } from "./asset-templates/asset-templates-seeded-rules.service";
import { AssetTemplatesStockService } from "./asset-templates/asset-templates-stock.service";
import { AssetTemplatesAdminController } from "./asset-templates/asset-templates.controller";
import { AssetTemplatesAdminService } from "./asset-templates/asset-templates.service";
import { STOCK_ASSET_TEMPLATE_CATALOG_TOKEN } from "./asset-templates/asset-templates.tokens";
import { STOCK_ASSET_TEMPLATE_CATALOG } from "./asset-templates/stock-catalog/stock-catalog";
import {
  DashboardTemplatesInstantiateService,
  ORGANIZATION_TEMPLATE_ARM,
  SITE_TEMPLATE_ARM,
  type OrganizationTemplateArm,
  type SiteTemplateArm,
} from "./dashboard-templates/dashboard-templates-instantiate.service";
import { DashboardTemplatesStockService } from "./dashboard-templates/dashboard-templates-stock.service";
import { DashboardTemplatesController } from "./dashboard-templates/dashboard-templates.controller";
import { DashboardTemplatesService } from "./dashboard-templates/dashboard-templates.service";
import {
  AssetGroupMembersAdminController,
  AssetGroupsAdminController,
} from "./asset-groups/asset-groups.controller";
import { AssetGroupsAdminService } from "./asset-groups/asset-groups.service";
import { AssetsAdminController } from "./assets/assets.controller";
import { AssetsAdminService } from "./assets/assets.service";
import { AuditAdminController } from "./audit/audit.controller";
import { AuditAdminService } from "./audit/audit.service";
import { LocationTypesAdminController } from "./locations/location-types.controller";
import { LocationsAdminController } from "./locations/locations.controller";
import { LocationsAdminService } from "./locations/locations.service";
import { PointKeysAdminController } from "./point-keys/point-keys.controller";
import { PointKeysAdminService } from "./point-keys/point-keys.service";
import { PointKeyStatesAdminController } from "./point-key-states/point-key-states.controller";
import { PointKeyStatesAdminService } from "./point-key-states/point-key-states.service";
import { MqttPayloadFormatsAdminController } from "./mqtt-payload-formats/mqtt-payload-formats.controller";
import { MqttPayloadFormatsAdminService } from "./mqtt-payload-formats/mqtt-payload-formats.service";
import { EdgeGatewaysAdminController } from "./edge-gateways/edge-gateways.controller";
import { EdgeGatewaysAdminService } from "./edge-gateways/edge-gateways.service";
import { DeviceProfilesAdminController } from "./device-profiles/device-profiles.controller";
import {
  DeviceProfilesAdminService,
  STOCK_DEVICE_PROFILES_TOKEN,
  tagStockProfiles,
} from "./device-profiles/device-profiles.service";
import { AssetRolesAdminController } from "./vocabularies/asset-roles/asset-roles.controller";
import { AssetRolesAdminService } from "./vocabularies/asset-roles/asset-roles.service";
import { AssetDomainsAdminController } from "./vocabularies/asset-domains.controller";
import { AssetDomainsAdminService } from "./vocabularies/asset-domains.service";
import { LocationTypesVocabularyAdminController } from "./vocabularies/location-types.controller";
import { LocationTypesVocabularyAdminService } from "./vocabularies/location-types.service";
import { MasterDataAuditService } from "./master-data-audit.service";
import { AiAssistantSettingsController } from "./ai-assistant/ai-assistant-settings.controller";
import { AiAssistantSettingsService } from "./ai-assistant/ai-assistant-settings.service";
import { OnboardingController } from "./onboarding/onboarding.controller";
import { OnboardingCatalogService } from "./onboarding/onboarding-catalog.service";
import { OnboardingInventoryService } from "./onboarding/onboarding-inventory.service";
import { OnboardingChatService } from "./onboarding/onboarding-chat.service";
import { OnboardingCommitService } from "./onboarding/onboarding-commit.service";
import { OnboardingDiscoveryService } from "./onboarding/onboarding-discovery.service";
import { OnboardingDiscoveryStore } from "./onboarding/onboarding-discovery-store";
import { OnboardingExcelService } from "./onboarding/onboarding-excel.service";
import { LlmModule } from "../llm/llm.module";
import { OnboardingProtocolService } from "./onboarding/onboarding-protocol.service";
import { OnboardingService } from "./onboarding/onboarding.service";
import { OnboardingCredentialCopyService } from "./onboarding/onboarding-credential-copy.service";
import { OnboardingSessionLockService } from "./onboarding/onboarding-session-lock.service";
import { OnboardingSessionUnlockService } from "./onboarding/onboarding-session-unlock.service";
import { OnboardingTemplateCatalogService } from "./onboarding/onboarding-template-catalog.service";
import { mqttPlaintextAllowlistProvider } from "../security/mqtt-plaintext-hosts";
import { OnboardingValidateService } from "./onboarding/onboarding-validate.service";
import { OrganizationsAdminController } from "./organizations/organizations.controller";
import { OrganizationsAdminService } from "./organizations/organizations.service";
import { RtusAdminController } from "./rtus/rtus.controller";
import { RtusCredentialsService } from "./rtus/rtus-credentials.service";
import { RtusBacnetService } from "./rtus/rtus-bacnet.service";
import { RtusModbusService } from "./rtus/rtus-modbus.service";
import { RtusAdminService } from "./rtus/rtus.service";
import { ManualReadingsController } from "./telemetry-entry/manual-readings.controller";
import { TelemetryProposalCheckService } from "./telemetry-entry/telemetry-proposal-check.service";
import { TelemetryWriteService } from "./telemetry-entry/telemetry-write.service";
import { TelemetryImportController } from "./telemetry-import/telemetry-import.controller";
import { TelemetryImportService } from "./telemetry-import/telemetry-import.service";
import { UserGrantsAdminController } from "./users/user-grants.controller";
import { UserGrantsService } from "./users/user-grants.service";
import { UsersAdminController } from "./users/users.controller";
import { UsersService } from "./users/users.service";
import { WorkOrderChecklistTemplatesAdminController } from "./work-order-checklist-templates/work-order-checklist-templates.controller";
import { WorkOrderChecklistTemplatesAdminService } from "./work-order-checklist-templates/work-order-checklist-templates.service";
import { WorkOrderSlaPoliciesAdminController } from "./work-order-sla-policies/work-order-sla-policies.controller";
import { WorkOrderSlaPoliciesAdminService } from "./work-order-sla-policies/work-order-sla-policies.service";

@Module({
  // `F2.9` — `CalcModule` is imported for the two services it exports:
  // `CalcDependencyService` and `CalcStatusRegistry`. The override author is a
  // second author for the same engine, so it must refuse the cycle the sweep
  // would refuse (ADR 0055 decision 8) rather than storing a formula that can
  // never compute — and since the PR 2 review `AssetTemplateMigrationService`
  // is a third author, refusing the same pair before it repoints an asset.
  //
  // `F3.67` U4 (ADR 0076 decision 5, plan D4) — `ControlRoomModule` is
  // imported for `SiteControlRoomViewService`, which `LocationsAdminController`
  // injects for its `GET`/`PUT :id/control-room-view` handlers. Plan D4 has
  // `ControlRoomModule` own and export the service rather than `AdminModule`
  // re-providing its own copy, so this import is what makes the injected
  // parameter resolvable.
  //
  // `F3.78` (ADR 0089 decision 5) — `IdentityAdminModule` provides `IDENTITY_ADMIN`
  // to `UsersService`; it is not global. Unconfigured, the token is the
  // `NotConfiguredIdentityAdmin`, so the module still boots and user writes answer 503.
  imports: [VocabulariesModule, CalcModule, ControlRoomModule, IdentityAdminModule, LlmModule],
  controllers: [
    OrganizationsAdminController,
    LocationsAdminController,
    // F4.157 / ADR 0077 — GET admin/location-types, the Type select's list.
    LocationTypesAdminController,
    RtusAdminController,
    AssetGroupsAdminController,
    AssetGroupMembersAdminController,
    AssetsAdminController,
    AssetPointsAdminController,
    AssetPointCalcOverrideController,
    // F4.311 / ADR 0109 decision 4 — POST admin/calc-points/batch.
    CalcPointBatchController,
    PointKeysAdminController,
    // F4.309 / ADR 0088 Amendment 3 — the state labels of switching points, global admin only.
    PointKeyStatesAdminController,
    // F4.334 / ADR 0116 decision 5 — the MQTT payload format catalog.
    MqttPayloadFormatsAdminController,
    // E7.2 / ADR 0123 decision 12 — the edge gateways, global admin only (not in the copilot catalog).
    EdgeGatewaysAdminController,
    // F1.2 / ADR 0141 decisions 12-14 — an organization's Modbus device profiles.
    DeviceProfilesAdminController,
    // E4.1a / ADR 0070 decision 2 — the calc parameter store and its vocabulary read.
    CalcParametersAdminController,
    AssetRolesAdminController,
    // F4.162 / ADR 0077 Amendment 1 — the global-admin location-type catalog.
    LocationTypesVocabularyAdminController,
    // E3.1 / ADR 0122 rulings P8 and R4 — GET and PATCH admin/vocabularies/asset-domains (the work-order prefix).
    AssetDomainsAdminController,
    AssetTemplatesAdminController,
    DashboardTemplatesController,
    AuditAdminController,
    OnboardingController,
    AiAssistantSettingsController,
    ManualReadingsController,
    TelemetryImportController,
    // F3.78 / ADR 0089 decision 1 — /admin/users.
    UsersAdminController,
    // F3.78 / ADR 0089 decision 12 — /admin/users/:id/grants.
    UserGrantsAdminController,
    // E3.1 / ADR 0122 decision 3.2 — GET and PUT admin/work-order-sla-policies.
    WorkOrderSlaPoliciesAdminController,
    // E3.1 / ADR 0122 decision 4.2 — GET, POST and PATCH admin/work-order-checklist-templates.
    WorkOrderChecklistTemplatesAdminController,
  ],
  providers: [
    MasterDataAuditService,
    WorkOrderSlaPoliciesAdminService,
    WorkOrderChecklistTemplatesAdminService,
    CredentialCryptoService,
    OnboardingValidateService,
    OnboardingProtocolService,
    OnboardingCatalogService,
    // F3.26 / ADR 0095 — the agent's find_existing read.
    OnboardingInventoryService,
    OnboardingTemplateCatalogService,
    OnboardingExcelService,
    AiAssistantSettingsService,
    OnboardingChatService,
    OnboardingCommitService,
    OnboardingService,
    // F3.24b (ADR 0103): the discovery route; QUEUE_CLIENT comes from the global QueueModule.
    OnboardingDiscoveryService,
    OnboardingSessionLockService,
    OnboardingSessionUnlockService,
    OnboardingCredentialCopyService,
    OnboardingDiscoveryStore,
    // F4.326 / ADR 0114: MQTT_PLAINTEXT_HOSTS for the validator and the discovery
    // route. A bad entry throws in the factory and refuses the API's boot.
    mqttPlaintextAllowlistProvider,
    OrganizationsAdminService,
    LocationsAdminService,
    RtusAdminService,
    RtusCredentialsService,
    RtusModbusService,
    // F1.3 / ADR 0143 decision 15 — the RTU BACnet bind.
    RtusBacnetService,
    AssetGroupsAdminService,
    AssetsAdminService,
    AssetPointsAdminService,
    MappingSheetService,
    AssetPointCalcOverrideService,
    // F4.311 / ADR 0109 decision 3 — the one write-rules service for a standalone calc point.
    CalcPointStandaloneService,
    // F4.311 PR 5 (ADR 0109 decision 7) — the API half of a backfill: the run
    // rows and the enqueue (QUEUE_CLIENT from the global QueueModule).
    CalcBackfillRunStore,
    CalcBackfillRequestService,
    PointKeysAdminService,
    PointKeyStatesAdminService,
    MqttPayloadFormatsAdminService,
    EdgeGatewaysAdminService,
    // F1.2 / ADR 0141 decision 14 — the stock list behind a token, the asset-template
    // catalog's reason: the integration suite hands the service a fixture list.
    DeviceProfilesAdminService,
    // F1.3 (plan T7.2) — both shipped lists, each entry tagged with its protocol.
    { provide: STOCK_DEVICE_PROFILES_TOKEN, useValue: tagStockProfiles(STOCK_MODBUS_PROFILES, STOCK_BACNET_PROFILES) },
    CalcParametersAdminService,
    AssetRolesAdminService,
    LocationTypesVocabularyAdminService,
    AssetDomainsAdminService,
    AssetTemplatesAdminService,
    AssetTemplateInstantiationService,
    // F3.2 / ADR 0067 decision 4 — the two triggers that write per-asset
    // default dashboards: the instantiate hook and POST :id/default-dashboards.
    AssetDashboardsInstantiateService,
    AssetTemplateMigrationService,
    // F4.312 / ADR 0109 Amendment 1 — adopting a template-less asset onto a version.
    AssetTemplateAdoptionService,
    // E2.4 / ADR 0058 decision 8 — the seeded-rules drift list and re-apply.
    AssetTemplateSeededRulesService,
    // F2.13 / ADR 0052. The catalog is repository data behind a token so the
    // integration suite can hand the service a fixture catalog instead — see
    // asset-templates.tokens.ts for the three cases that need one.
    AssetTemplatesStockService,
    { provide: STOCK_ASSET_TEMPLATE_CATALOG_TOKEN, useValue: STOCK_ASSET_TEMPLATE_CATALOG },
    DashboardTemplatesService,
    DashboardTemplatesStockService,
    DashboardTemplatesInstantiateService,
    // `F3.73` plan D6 (ruling Q3a) — the `instantiate` site arm, filled by the site-layout copy
    // action `ControlRoomModule` exports. The seam is `@Optional()`, so without this provider the
    // arm answers 501 and nothing fails at boot: `control-room-module-wiring.spec.ts` resolves it.
    // The factory is `siteTemplateArmOf`, so the integration spec's S13 drives this same arm.
    {
      provide: SITE_TEMPLATE_ARM,
      useFactory: (siteLayout: SiteLayoutService): SiteTemplateArm => siteTemplateArmOf(siteLayout),
      inject: [SiteLayoutService],
    },
    // `F4.317` task 4.2 (ADR 0112 decision 4) — the `instantiate` organization arm, filled by the
    // organization-layout copy action `ControlRoomModule` exports; `organizationTemplateArmOf` is
    // the factory, so the integration spec drives this same arm.
    {
      provide: ORGANIZATION_TEMPLATE_ARM,
      useFactory: (layout: OrganizationLayoutService): OrganizationTemplateArm => organizationTemplateArmOf(layout),
      inject: [OrganizationLayoutService],
    },
    AuditAdminService,
    TelemetryWriteService,
    TelemetryImportService,
    // F4.283 (ADR 0099 Amendment 8) — the copilot's read-only telemetry proposal check.
    TelemetryProposalCheckService,
    UsersService,
    UserGrantsService,
  ],
  // F3.86 PR 5 (ADR 0099 decision 7) — the copilot's onboarding skill calls the onboarding service itself
  // (`COPILOT_ONBOARDING_SKILL` in `CopilotModule`), never a second copy of its provider tree.
  // F4.277 — the copilot's `list_audit_log` calls `AuditAdminService.list` (the route's own read gate).
  // F4.283 — the copilot's telemetry proposals run `TelemetryProposalCheckService` (the routes' own checks, read-only).
  // F4.309 PR 3 — the copilot's `list_point_key_states` calls `PointKeyStatesAdminService.list` (the route's own gate).
  // F4.315 PR A — the copilot's `list_asset_templates` calls `AssetTemplatesAdminService.list` (the route's own gate).
  exports: [
    OnboardingService,
    AuditAdminService,
    TelemetryProposalCheckService,
    PointKeyStatesAdminService,
    AssetTemplatesAdminService,
    // `F4.334` PR 5: the copilot's list_payload_formats and decode_payload_sample.
    MqttPayloadFormatsAdminService,
  ],
})
export class AdminModule {}
