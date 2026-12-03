import { ConflictException, ForbiddenException } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";

import { onboardingSessions } from "@bms/db";
import type { BmsDb } from "@bms/db";
import type { OnboardingChatMessage, OnboardingChatResponseDto, OnboardingDraft, OnboardingSessionDto } from "@bms/shared";

import { withTenant } from "../../database/tenant-context";
import { CredentialCryptoService } from "../../security/credential-crypto.service";
import type { OnboardingChatService } from "./onboarding-chat.service";
import {
  NOTHING_TO_UNDO_REPLY,
  cutRingBefore,
  readCheckpoints,
  restoreSections,
  undidActionLine,
  undoReply,
  type Checkpoint,
} from "./onboarding-checkpoints";
import { draftHash } from "./onboarding-commit-proposal";
import type { OnboardingInventoryService } from "./onboarding-inventory.service";
import {
  DRAFT_CHANGED_SINCE_LOAD,
  DRAFT_TOO_DEEP_FOR_TURN,
  SESSION_NO_LONGER_DRAFT,
  assertSessionUnlocked,
  assertTurnStillBound,
  lockSession,
} from "./onboarding-locked-writes";
import type { OnboardingTemplateCatalogService } from "./onboarding-template-catalog.service";
import type { OnboardingValidateService } from "./onboarding-validate.service";

/**
 * The chat `undo` and the rollback route's restore, moved out of
 * `onboarding.service.ts` verbatim (`F4.405`, the F1.3 plan PR 1; no
 * behaviour change). The callers, `OnboardingService.chat` and
 * `OnboardingService.rollback`, keep their own gates and hand over a session
 * they have already loaded.
 */
export type OnboardingRestoreDeps = {
  readonly tenantDb: BmsDb;
  readonly chatService: Pick<OnboardingChatService, "createMessage">;
  readonly inventory: Pick<OnboardingInventoryService, "listParentCandidates">;
  readonly templateCatalog: Pick<OnboardingTemplateCatalogService, "context">;
  readonly validateService: Pick<OnboardingValidateService, "inferPhase" | "validate">;
  activeLocationTypeCodes(): Promise<string[]>;
  mapSessionWithOrg(row: typeof onboardingSessions.$inferSelect): Promise<OnboardingSessionDto>;
};

/**
 * The chat `undo` (ADR 0094 decision 6): the newest checkpoint, or — with an
 * empty ring — the two messages and nothing else. `F4.231`: the empty-ring
 * write takes the same `FOR UPDATE` and the same re-checks as `chat`, and
 * builds `messages` on the locked row. A ring that appeared in between came
 * with a draft change, so the hash re-check answers 409 rather than a stale
 * "nothing to undo".
 */
export async function undoLastStep(
  deps: OnboardingRestoreDeps,
  session: typeof onboardingSessions.$inferSelect,
  message: string,
): Promise<OnboardingChatResponseDto> {
  const newest = readCheckpoints(session.checkpoints).at(-1);
  if (newest) {
    return restoreTo(deps, session, newest, message);
  }
  const expectedHash = draftHash(session.draft);
  const updated = await withTenant(deps.tenantDb, session.organizationId, async (tx) => {
    // Lock placement is gated by onboarding-chat-lock.integration.test.ts (real Postgres).
    const locked = await lockSession(tx, session.id);
    assertTurnStillBound(locked, expectedHash);
    const messages = [
      ...(locked.messages as OnboardingChatMessage[]),
      deps.chatService.createMessage("user", message),
      deps.chatService.createMessage("assistant", NOTHING_TO_UNDO_REPLY),
    ];
    const [row] = await tx
      .update(onboardingSessions)
      .set({ messages, updatedAt: sql`now()` })
      // Defence in depth behind the lock's status check above.
      .where(and(eq(onboardingSessions.id, session.id), eq(onboardingSessions.status, "draft")))
      .returning();
    return row;
  });
  if (!updated) {
    throw new ConflictException(SESSION_NO_LONGER_DRAFT);
  }
  return {
    assistantMessage: NOTHING_TO_UNDO_REPLY,
    session: await deps.mapSessionWithOrg(updated),
    suggestedReplies: ["View draft"],
    validationErrors: [],
    readyToCommit: false,
    autoOpenPreview: false,
  };
}

/**
 * Restores `cp` wholesale (ADR 0094 decision 5): the proposal goes, the phase
 * is re-derived, and the ring is cut to the entries before `cp` — a rollback
 * records no checkpoint, so there is no redo (plan Q4). `userMessage` is the
 * chat `undo`; the route adds no user message.
 */
export async function restoreTo(
  deps: OnboardingRestoreDeps,
  session: typeof onboardingSessions.$inferSelect,
  cp: Checkpoint,
  userMessage?: string,
): Promise<OnboardingChatResponseDto> {
  const codes = await deps.activeLocationTypeCodes();
  const templateContext = await deps.templateCatalog.context(session.organizationId);
  const placement = { candidates: await deps.inventory.listParentCandidates(session.organizationId) };
  const deriveCredentialsSet = CredentialCryptoService.isConfigured();
  const expectedHash = draftHash(session.draft);
  // Review finding (F3.25): the hash check and the write are one locked
  // step, as `commitProposed` does it. `chat` takes the same lock and the
  // same check since `F4.227`; a turn or a commit that landed after
  // `loadSession` read the row is seen here, and the restore is built from
  // the row as it now stands.
  const { updated, draft, reply } = await withTenant(deps.tenantDb, session.organizationId, async (tx) => {
    const locked = await lockSession(tx, session.id);
    if (!locked || locked.status !== "draft") {
      throw new ForbiddenException("Session is not editable");
    }
    assertSessionUnlocked(locked);
    // F4.230: two over-deep drafts both hash to `null`, so the comparison
    // below would pass. Reachable by the chat `undo` only: the route's
    // `draftHash` is 64 hex, never `null`.
    if (expectedHash === null) {
      throw new ConflictException(DRAFT_TOO_DEEP_FOR_TURN);
    }
    const ring = readCheckpoints(locked.checkpoints);
    const target = ring.find((entry) => entry.id === cp.id);
    if (draftHash(locked.draft) !== expectedHash || !target) {
      throw new ConflictException(DRAFT_CHANGED_SINCE_LOAD);
    }
    const restored = restoreSections(locked.draft as OnboardingDraft, target, { deriveCredentialsSet });
    const answer = undoReply(target.label, restored.credentialsLost);
    const messages = [
      ...(locked.messages as OnboardingChatMessage[]),
      ...(userMessage === undefined ? [] : [deps.chatService.createMessage("user", userMessage)]),
      deps.chatService.createMessage("action", undidActionLine(target.label)),
      deps.chatService.createMessage("assistant", answer),
    ];
    const [row] = await tx
      .update(onboardingSessions)
      .set({
        draft: restored.draft,
        currentPhase: deps.validateService.inferPhase(restored.draft, codes, placement, templateContext.pointKeys),
        messages,
        checkpoints: cutRingBefore(ring, target),
        updatedAt: sql`now()`,
      })
      .where(eq(onboardingSessions.id, session.id))
      .returning();
    return { updated: row, draft: restored.draft, reply: answer };
  });
  const validation = deps.validateService.validate(draft, codes, templateContext, placement);
  return {
    assistantMessage: reply,
    session: await deps.mapSessionWithOrg(updated),
    suggestedReplies: ["View draft"],
    validationErrors: validation.errors,
    readyToCommit: validation.readyToCommit,
    autoOpenPreview: false,
  };
}
