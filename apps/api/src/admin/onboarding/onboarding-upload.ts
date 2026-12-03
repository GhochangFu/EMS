import { ConflictException } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";

import { onboardingSessions, organizations } from "@bms/db";
import type { BmsDb } from "@bms/db";
import type { OnboardingChatMessage, OnboardingChatResponseDto, OnboardingDraft, OnboardingSessionDto } from "@bms/shared";

import { withTenant } from "../../database/tenant-context";
import type { OnboardingCatalogService } from "./onboarding-catalog.service";
import type { OnboardingChatService } from "./onboarding-chat.service";
import { resolveWorkbookProfiles } from "./onboarding-device-profiles";
import { withDiscoveryOf } from "./onboarding-discovery-state";
import type { OnboardingExcelService } from "./onboarding-excel.service";
import type { OnboardingInventoryService } from "./onboarding-inventory.service";
import { SESSION_NO_LONGER_DRAFT, assertSessionStillDraft, lockSession } from "./onboarding-locked-writes";
import type { OnboardingTemplateCatalogService } from "./onboarding-template-catalog.service";
import type { OnboardingValidateService } from "./onboarding-validate.service";

/**
 * The workbook upload's write, moved out of `onboarding.service.ts` verbatim
 * (`F4.405`, the F1.3 plan PR 1; no behaviour change). The caller,
 * `OnboardingService.uploadExcel`, keeps the session gate — `loadSession`
 * (the ADR 0022 Amendment 1 role check) and the draft-status check — and
 * hands this function a session it has already loaded.
 */
export type OnboardingUploadDeps = {
  readonly tenantDb: BmsDb;
  readonly excelService: Pick<OnboardingExcelService, "parseUpload" | "toDraftPatch">;
  readonly catalogService: Pick<OnboardingCatalogService, "listPointKeys">;
  readonly chatService: Pick<OnboardingChatService, "mergeDraft" | "excelImportFollowUp" | "createMessage">;
  readonly inventory: Pick<OnboardingInventoryService, "listParentCandidates">;
  readonly templateCatalog: Pick<OnboardingTemplateCatalogService, "context">;
  readonly validateService: Pick<OnboardingValidateService, "inferPhase" | "validate">;
  activeLocationTypeCodes(): Promise<string[]>;
  mapSession(row: typeof onboardingSessions.$inferSelect, organizationCode: string, organizationName: string): OnboardingSessionDto;
};

/** Parses the workbook, merges it into the draft and writes it under the row lock; the caller has gated the session. */
export async function uploadExcelToSession(
  deps: OnboardingUploadDeps,
  session: typeof onboardingSessions.$inferSelect,
  sessionId: string,
  buffer: Buffer,
): Promise<OnboardingChatResponseDto> {
  const draft = session.draft as OnboardingDraft;
  // F4.157 / ADR 0077 decision 7: the parser checks the type cell against the
  // live vocabulary, read here so the parser itself stays free of the database.
  const locationTypeCodes = await deps.activeLocationTypeCodes();
  const parsed = deps.excelService.parseUpload(buffer, locationTypeCodes);
  await resolveWorkbookProfiles(deps.tenantDb, session.organizationId, parsed);
  const orgPointKeys = await deps.catalogService.listPointKeys(session.organizationId);
  const useExistingPointKeys = orgPointKeys.length > 0;
  const patch = deps.excelService.toDraftPatch(parsed, draft, { useExistingPointKeys });
  const mergedDraft = deps.chatService.mergeDraft(
    session.draft,
    patch,
    parsed.rtuCredentials.length > 0 ? parsed.rtuCredentials : undefined,
  ) as OnboardingDraft;
  const placement = { candidates: await deps.inventory.listParentCandidates(session.organizationId) };
  const templates = await deps.templateCatalog.context(session.organizationId);
  const phase = deps.validateService.inferPhase(mergedDraft, locationTypeCodes, placement, templates.pointKeys);

  const followUp = deps.chatService.excelImportFollowUp(
    mergedDraft,
    {
      locationName: parsed.location.name,
      rtuCount: parsed.rtus.length,
      assetCount: parsed.assets.length,
    },
    orgPointKeys.map((key) => key.code),
    parsed.displayNameFixes,
    templates.pointKeys,
  );
  const assistantText = followUp.assistantMessage;

  const userMsg = deps.chatService.createMessage("user", "[Uploaded Excel workbook]");
  const assistantMsg = deps.chatService.createMessage("assistant", assistantText);

  const updated = await withTenant(deps.tenantDb, session.organizationId, async (tx) => {
    // Lock placement is gated by onboarding-chat-lock.integration.test.ts (real Postgres).
    const locked = await lockSession(tx, sessionId);
    assertSessionStillDraft(locked);
    const messages = [...(locked.messages as OnboardingChatMessage[]), userMsg, assistantMsg];
    const [row] = await tx
      .update(onboardingSessions)
      .set({
        // F3.24b: as `chat` — keep the `_discovery` the worker wrote since the read.
        draft: withDiscoveryOf(locked.draft, mergedDraft),
        currentPhase: phase,
        messages,
        // F3.25 (plan Q3): as `patchDraft` — an upload is not checkpointed.
        checkpoints: null,
        updatedAt: sql`now()`,
      })
      // Defence in depth behind the lock's status check above.
      .where(and(eq(onboardingSessions.id, sessionId), eq(onboardingSessions.status, "draft")))
      .returning();
    return row;
  });
  if (!updated) {
    throw new ConflictException(SESSION_NO_LONGER_DRAFT);
  }

  const [orgFull] = await deps.tenantDb
    .select({ code: organizations.code, name: organizations.name })
    .from(organizations)
    .where(eq(organizations.id, session.organizationId))
    .limit(1);

  const validation = deps.validateService.validate(mergedDraft, locationTypeCodes, templates, placement);

  return {
    assistantMessage: assistantText,
    session: deps.mapSession(updated, orgFull?.code ?? "", orgFull?.name ?? ""),
    suggestedReplies: followUp.suggestedReplies,
    validationErrors: validation.errors,
    readyToCommit: validation.readyToCommit,
    autoOpenPreview: true,
    autoOpenReason: validation.errors.length > 0 ? "validation_errors" : "review",
  };
}
