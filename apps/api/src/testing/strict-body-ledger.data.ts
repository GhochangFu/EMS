/**
 * `E7.1f` — the strictness ledger's DATA half: the reasons, and the decision recorded for every
 * request-body object node.
 *
 * **Split out of `strict-body-ledger.spec.ts` by `F3.35` Stage B, and the reason is mechanical
 * rather than editorial.** That file sat at 999 lines. `table` is the fifth `widgetType`, so its
 * write arm and its config are two new object nodes, and ADR 0029 Amendment 3 ruling 1 requires
 * a recorded decision for each — four lines, which put the file at 1004 and over the AGENTS.md
 * §4.5 1000-line cap that `tests/repo-invariants.test.ts` enforces.
 *
 * **The data moved and the assertions stayed**, rather than the reverse. `strict-body-ledger.spec.ts`
 * keeps the walker and the four checks, which are what ADR 0014 means by a `.spec`; this file is
 * a lookup table that grows by one entry per new object node and would otherwise push that file
 * over the cap again on the next widget type, the next endpoint, and the one after.
 *
 * Nothing here changed in the move except its location — the entries, their reasons and their
 * order are as they were.
 */

/**
 * One node's recorded decision.
 *
 * The asymmetry is the point. `strict: true` carries a `why` drawn from a small
 * closed set, because the reasons repeat and repeating them in prose 73 times
 * would hide the one that does not fit. `strict: false` carries free prose,
 * because a node left open is always open for its own reason and there is no
 * set to draw from.
 */
export type LedgerEntry =
  | { readonly strict: true; readonly why: string }
  | { readonly strict: false; readonly because: string };

/**
 * **The finding this audit produced — and the exception that corrected it.**
 *
 * `E7.1f` asked whether an unknown key is a caller error *per node*. For 66 of
 * the 73 the answer is yes, and that is a property of the codebase rather than
 * a shortcut: **every schema that needs open-ended data already has a
 * `z.record` for it** — `meta` on locations, assets, RTUs, organizations and
 * template drafts; `config` on an RTU and a notification channel;
 * `credentials`; `sourceDataKeyVars`; `dashboards`. `.strict()` does not close
 * any of those, so a caller with a legitimate key always has somewhere to put
 * it.
 *
 * **The remaining seven are the onboarding draft subtree, and they stay open.**
 * The first version of this ledger recorded them as strict on the strength of
 * that same reasoning, and it was wrong — not because the `z.record` argument
 * failed, but because "is this a caller error?" assumes there is one caller.
 * Those seven objects validate three producers (see `THREE_PRODUCERS`), and
 * strictness broke two of them. The question the audit should ask first is
 * **how many producers share this schema object**, and only then whether an
 * unknown key is an error for each of them.
 *
 * That is why the `strict: false` branch is in the type and asserted. It was
 * written expecting some future schema to need it; the need was already here.
 */
const CALLER_ERROR =
  "Every field this endpoint accepts is named in the schema, and open-ended data has a " +
  "`z.record` home that `.strict()` does not close. A key outside that set is a caller " +
  "error — today it is dropped and answered 200, which reads as 'accepted'.";

const CREDENTIAL =
  "Carries credential material (§9.6, ADR 0022/ADR 0012). An unknown key silently dropped " +
  "on a credential write is the case with the least excuse for being quiet.";

/**
 * The one place the audit came out the other way — see `onboarding.schema.ts`
 * for the full reasoning, which is deliberately in the source beside the
 * schema rather than only here.
 *
 * **This entry exists because the first version of this ledger was wrong.**
 * It recorded these seven nodes as strict, justified by an `apps/web`
 * round-trip. Two independent reviews found the justification was the wrong
 * question: these schema objects validate **three** producers, and only one is
 * an HTTP caller. Making them strict deadlocked the ADR 0022 onboarding commit
 * (the stored draft carries `_secrets`) and silently discarded the LLM's draft
 * patch on any invented key. Both were live regressions, and neither was
 * visible to `pnpm test` — `_secrets` is only written when
 * `CREDENTIAL_ENCRYPTION_KEY` is set, which CI does not set.
 */
const THREE_PRODUCERS =
  "NOT strict, deliberately. These objects validate three producers, not one: the PATCH " +
  "body, the STORED draft re-parsed by OnboardingValidateService (it carries a top-level " +
  "`_secrets` once any RTU credential is set, so strict deadlocks readyToCommit forever), " +
  "and the model's `draftPatch` in onboarding-chat.service.ts, where the result is " +
  "`.data ?? {}` so one invented key would discard the operator's whole turn while the " +
  "assistant still reports success. The wrapper `patchDraftBodySchema` IS strict and " +
  "declares only `draft`, so nothing rides alongside. What is given up: a key nested " +
  "inside `draft` is still dropped with a 200. Closing that needs one schema per producer.";

const ALREADY =
  "Strict before E7.1f, for a reason recorded beside the schema. Listed so the audit is " +
  "complete rather than only the nodes this item changed.";

const WIDGET_CONFIG =
  "F3.1a (ADR 0047). The shared config schema, tightened with `.strict()` at this write " +
  "boundary. The shared export stays tolerant because §4.8 requires a RESPONSE contract to " +
  "survive a field the server has added; an authoring body has the opposite obligation, and " +
  "one schema serves both because strictness is composed here rather than forked.";

const DASHBOARD_WIDGET_WRITE_CONFIG =
  "F3.1b (ADR 0047). Same composition as WIDGET_CONFIG above, at the live-dashboard write " +
  "boundary rather than the template-authoring one: the shared config schema imported from " +
  "@bms/shared, tightened with `.strict()` here (and, for the gauge arm, restated one level " +
  "so its `thresholds[]` items are strict too — `.strict()` does not descend). The shared " +
  "export stays tolerant per §4.8's response-survives-a-new-field rule; this write body has " +
  "the opposite obligation.";

const DASHBOARD_WIDGET_ARM =
  "F3.1b (ADR 0047). A live dashboard widget is authored by hand — through F3.1d eventually, " +
  "and through this API directly today — so an unknown key is an author's typo and must be " +
  "refused rather than silently dropped. Each of the four arms is strict, and cardinality " +
  "(ADR 0047 Amendment 2) is enforced on the `points` field, not by this node's own strictness.";

const DASHBOARD_CATALOG_BINDING =
  "F3.35 (ADR 0048 decision 4). DASHBOARD_WIDGET_ARM's reason, plus: a dropped sibling of " +
  "`params` is a parameter stored misspelled. `params` is validated per catalog entry and no " +
  "entry may declare a uuid (`tests/f3.35-metric-catalog-containment.test.ts`).";
const HEALTH_SECTION =
  "E1.3 (ADR 0050 decision 7). The `health` tier `E1.7` rejected, reopened as its consumer " +
  "landed. Strict at the authoring boundary for the reason the whole section exists: the " +
  "roll-up reads `weights` and `bands` by name, so a key it does not read is not a harmless " +
  "extra — it is an author believing they configured something. A misspelled `band` would " +
  "otherwise be stored, returned, and silently ignored by every score it was meant to change.";


/**
 * `F3.36` (ADR 0049) — the section template canvas, inside `content`.
 *
 * **Left open, and the reason is that this schema is BOTH halves of the
 * contract.** `sectionTemplateContentSchema` shapes the request body AND is the
 * read contract for `bms.dashboard_templates.content`, a `jsonb` column. A
 * response contract must not refuse a row the store can hold, so strictness
 * here would turn one stored extra key into a read that throws for every
 * caller — including the instantiate path, which parses the same stored object.
 *
 * The unknown key is still refused where it is a caller error: all four
 * top-level bodies are `.strict()`, so a misspelling at the body root is a 400.
 * What stays permissive is a key nested inside an authored canvas.
 *
 * The widget `config` nodes are the shared `dashboardWidgetSpecSchema` arms,
 * which `dashboardDtoSchema` also reads;
 * `putDashboardWidgetsBodySchema` is strict there only because `apps/api`
 * declares its OWN write-side config schemas. Giving the shared arms
 * `.strict()` would reach every dashboard read in the product, which is wider
 * than this row.
 *
 * **The honest cost:** a misspelled key inside a template widget is stored and
 * ignored, which is the failure `HEALTH_SECTION` above refuses for
 * `asset_templates.content`. Closing it properly means a strict write-side
 * mirror of the widget spec, as `apps/api` already keeps for dashboards — a
 * row of its own, not a change smuggled into this one.
 */
const SECTION_TEMPLATE_CONTENT =
  "F3.36 (ADR 0049). `sectionTemplateContentSchema` is both the request shape and the read " +
  "contract for the `content` jsonb column, so strictness here would make one stored extra " +
  "key throw on every read. The four top-level bodies are strict, so a caller error at the " +
  "body root is still a 400. A strict write-side mirror of the widget spec is owed as its " +
  "own row.";

/**
 * `F3.10` (ADR 0057 decision 7) — the three escalation nodes below the body
 * roots, which need their own reason rather than `CALLER_ERROR`'s.
 *
 * The step object's decisive key is the one that is **not** declared:
 * `step_no` is the 1-based position and is assigned by the server on every
 * write, so `(profile_id, step_no)` can never be handed a gap or a duplicate.
 * A client that sends `stepNo` is stating a numbering it does not own; stripped
 * and answered 200, that reads as "my numbering was accepted" and the ladder
 * silently renumbers underneath it.
 */
const ESCALATION_STEP =
  "F3.10 (ADR 0057 decision 7). One producer, the /admin/escalation-profiles page. `stepNo` " +
  "is deliberately not a field — the server assigns it from the array position — so it is " +
  "exactly the key a caller invents, and dropping it silently would report an accepted " +
  "numbering the server never honoured.";
const ESCALATION_MAP_ITEM =
  "F3.10 (ADR 0057 decision 7). The map has two columns and both are named. A third key is a " +
  "caller error, and the obvious candidate — a per-severity override the ADR explicitly did " +
  "NOT give this row — must be a 400 rather than a field quietly dropped at 200.";
const ESCALATION_PATCH =
  "F3.10 (ADR 0057 decision 7). `updateNotificationChannelBodySchema`'s reason, one table " +
  "over: `code` and `organizationId` are absent from this body because they are the " +
  "profile's identity, so a mixed PATCH naming either would answer 200 with the identity " +
  "unchanged — the E7.1f finding verbatim. `steps` is replace-all, so a stripped sibling of " +
  "it is a ladder rewritten by accident.";

const STRICT = (why: string): LedgerEntry => ({ strict: true, why });

/**
 * `F4.365` U6 — the slab item (`tariffSlabSchema`) is shared with the response DTO and the committed
 * catalog snapshot, and every one of its seven keys is required (`notes` and `toUnits` are nullable,
 * not optional). A misspelt key therefore already fails as the missing correct one, a 400; nothing a
 * caller means can be dropped at 200, so the shared item is left open rather than forked per use.
 */
const SLAB_OPEN: LedgerEntry = {
  strict: false,
  because:
    "Every key of the slab item is required, so a misspelt key already 400s as the missing correct one; " +
    "the item is shared with the response DTO and the catalog snapshot, so it is not forked to be strict.",
};

/**
 * Every object node reachable from a registered **body** schema, with the
 * decision recorded for each. Keys are `WalkedNode.label`.
 *
 * Derived schemas appear separately even though one edit decides several:
 * `.partial()`, `.extend()` and `.omit()` all preserve `unknownKeys`, so
 * `createAssetBodySchema.partial()` is strict the moment its base is. They are
 * listed rather than collapsed because a reader auditing `updateRtuBodySchema`
 * must find it here, not deduce it.
 */
export const STRICTNESS_LEDGER: Record<string, LedgerEntry> = {
  alarmAckBodySchema: STRICT(CALLER_ERROR),
  alarmEnrichmentUpsertBodySchema: STRICT(ALREADY),
  // `F2.7` (ADR 0056 decision 8). Two nodes, one decision, and the reason is
  // the surface's own rule: the edit is applied to as many as 500 rows at once
  // and all or nothing, so a key silently dropped from the patch — `eng_max`
  // for `engMax`, or a `pointKey` the caller believes re-keys the selection —
  // would report success over a whole selection while writing something else.
  // `ids` and `patch` are the only two things the body has.
  assetPointBulkUpdateBodySchema: STRICT(CALLER_ERROR),
  "assetPointBulkUpdateBodySchema/patch": STRICT(CALLER_ERROR),
  assetPointCalcOverrideBodySchema: STRICT(
    "A PUT states the whole override and every field is required-but-nullable, where `null` " +
      "means inherit (ADR 0039 decisions 6-7). A key outside the five columns is a caller " +
      "error by construction: there is no sixth thing to override.",
  ),
  closeWorkOrderBodySchema: STRICT(CALLER_ERROR),
  convertMaintenanceBodySchema: STRICT(CALLER_ERROR),
  createAssetBodySchema: STRICT(CALLER_ERROR),
  // `F3.78` (ADR 0089) wrote these three create/add bodies as plain objects and left them open;
  // the owner ruled on 2026-10-04 (`F4.189`) that all three are strict. The only producer of each
  // is the admin web form, which sends exactly the schema's keys, so an unknown key is a caller error.
  addAssetGroupMemberBodySchema: STRICT(CALLER_ERROR),
  createAssetGroupBodySchema: STRICT(CALLER_ERROR),
  createUserBodySchema: STRICT(CALLER_ERROR),
  createAssetPointBodySchema: STRICT(CALLER_ERROR),
  createAssetTemplateBodySchema: STRICT(CALLER_ERROR),
  // `F3.40`. The field a caller most plausibly sends and this table does not
  // have is `organizationId` — `bms.asset_roles` is global vocabulary — and
  // dropping it silently would let a tenant administrator believe they had
  // scoped a fleet-wide code.
  createAssetRoleBodySchema: STRICT(CALLER_ERROR),
  "createAssetTemplateBodySchema/content": STRICT(ALREADY),
  "createAssetTemplateBodySchema/content/alarms[]": STRICT(ALREADY),
  "createAssetTemplateBodySchema/content/alarms[]/philosophy": STRICT(ALREADY),
  "createAssetTemplateBodySchema/content/dashboards{}": STRICT(ALREADY),
  "createAssetTemplateBodySchema/content/dashboards{}/widgets[]|0": STRICT(
      "F3.1a (ADR 0047). A template dashboard widget is authored by hand, so an unknown key is " +
      "an author's typo and must be refused rather than silently dropped. The four arms are " +
      "strict here, and each `config` is the SHARED schema tightened at this boundary — " +
      "`radialGaugeConfigObjectSchema.strict()` and the exported `gaugeRangeIsOrdered` " +
      "predicate for the gauge, whose shared export is a ZodEffects with no `.strict()`. The " +
      "shared contracts stay tolerant because §4.8 requires a RESPONSE to survive a field the " +
      "server adds; strictness belongs on the write side, which is this one.",
    ),
  "createAssetTemplateBodySchema/content/dashboards{}/widgets[]|0/config": STRICT(WIDGET_CONFIG),
  "createAssetTemplateBodySchema/content/dashboards{}/widgets[]|0/config/thresholds[]": STRICT(WIDGET_CONFIG),
  "createAssetTemplateBodySchema/content/dashboards{}/widgets[]|1": STRICT(
      "F3.1a (ADR 0047). A template dashboard widget is authored by hand, so an unknown key is " +
      "an author's typo and must be refused rather than silently dropped. The four arms are " +
      "strict here, and each `config` is the SHARED schema tightened at this boundary — " +
      "`radialGaugeConfigObjectSchema.strict()` and the exported `gaugeRangeIsOrdered` " +
      "predicate for the gauge, whose shared export is a ZodEffects with no `.strict()`. The " +
      "shared contracts stay tolerant because §4.8 requires a RESPONSE to survive a field the " +
      "server adds; strictness belongs on the write side, which is this one.",
    ),
  "createAssetTemplateBodySchema/content/dashboards{}/widgets[]|1/config": STRICT(WIDGET_CONFIG),
  "createAssetTemplateBodySchema/content/dashboards{}/widgets[]|2": STRICT(
      "F3.1a (ADR 0047). A template dashboard widget is authored by hand, so an unknown key is " +
      "an author's typo and must be refused rather than silently dropped. The four arms are " +
      "strict here, and each `config` is the SHARED schema tightened at this boundary — " +
      "`radialGaugeConfigObjectSchema.strict()` and the exported `gaugeRangeIsOrdered` " +
      "predicate for the gauge, whose shared export is a ZodEffects with no `.strict()`. The " +
      "shared contracts stay tolerant because §4.8 requires a RESPONSE to survive a field the " +
      "server adds; strictness belongs on the write side, which is this one.",
    ),
  "createAssetTemplateBodySchema/content/dashboards{}/widgets[]|2/config": STRICT(WIDGET_CONFIG),
  "createAssetTemplateBodySchema/content/dashboards{}/widgets[]|3": STRICT(
      "F3.1a (ADR 0047). A template dashboard widget is authored by hand, so an unknown key is " +
      "an author's typo and must be refused rather than silently dropped. The four arms are " +
      "strict here, and each `config` is the SHARED schema tightened at this boundary — " +
      "`radialGaugeConfigObjectSchema.strict()` and the exported `gaugeRangeIsOrdered` " +
      "predicate for the gauge, whose shared export is a ZodEffects with no `.strict()`. The " +
      "shared contracts stay tolerant because §4.8 requires a RESPONSE to survive a field the " +
      "server adds; strictness belongs on the write side, which is this one.",
    ),
  "createAssetTemplateBodySchema/content/dashboards{}/widgets[]|3/config": STRICT(WIDGET_CONFIG),
  "createAssetTemplateBodySchema/content/health": STRICT(HEALTH_SECTION),
  "createAssetTemplateBodySchema/content/health/bands[]": STRICT(HEALTH_SECTION),
  "createAssetTemplateBodySchema/content/kpis[]": STRICT(ALREADY),
  "createAssetTemplateBodySchema/content/maintenance[]": STRICT(ALREADY),
  "createAssetTemplateBodySchema/points[]": STRICT(CALLER_ERROR),
  "createAssetTemplateBodySchema/points[]/meta": STRICT(CALLER_ERROR),
  createDashboardBodySchema: STRICT(CALLER_ERROR),
  createDashboardTemplateBodySchema: STRICT(CALLER_ERROR),
  "createDashboardTemplateBodySchema/content": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  // `F3.73` plan D4 — a site template's tab. Part of the stored `content` like its widgets, so
  // the same decision; its widgets reuse the widget schema, which the walk has already met.
  "createDashboardTemplateBodySchema/content/tabs[]": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&left": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&left/bindings[]": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&left/sources[]": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|0": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|0/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|0/config/thresholds[]": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|1": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|1/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|2": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|2/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|3": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|3/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|4": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|4/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|5": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|5/config|0": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|5/config|1": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  // `F3.73` Task 3.2 — arms 6 to 10 are the five site widgets. Stored `content`, so the same
  // decision as the six arms above.
  "createDashboardTemplateBodySchema/content/widgets[]&right|6": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|6/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|7": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|7/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|8": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|8/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|9": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|9/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|10": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|10/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|11": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|11/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  // `F4.305` — arm 12 is the trend strip. Stored `content`, so the same decision as above.
  "createDashboardTemplateBodySchema/content/widgets[]&right|12": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|12/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  // `E1.4c` — the forecast arm, decided as its neighbours (the template walk refuses it by name).
  "createDashboardTemplateBodySchema/content/widgets[]&right|13": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|13/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  // `E1.2d` — the anomaly arm, decided as its neighbours (the template walk refuses it by name).
  "createDashboardTemplateBodySchema/content/widgets[]&right|14": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|14/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  // `E1.9f` — the ml_findings arm, decided as its neighbours (the template walk refuses it by name).
  "createDashboardTemplateBodySchema/content/widgets[]&right|15": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "createDashboardTemplateBodySchema/content/widgets[]&right|15/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  importStockTemplateBodySchema: STRICT(CALLER_ERROR),
  // `F3.73` ruling Q3a — the body became a union of two strict arms: `|0` the asset-group arm
  // (unchanged), `|1` the site arm `{ locationId, tabGroups? }`. Strict on both, so a body naming
  // both a group and a location is refused rather than read as either. `F4.317` (ADR 0112) added
  // `|2`, the organization arm `{ organizationId }`, strict for the same reason.
  "instantiateSectionTemplateBodySchema|0": STRICT(CALLER_ERROR),
  "instantiateSectionTemplateBodySchema|1": STRICT(CALLER_ERROR),
  "instantiateSectionTemplateBodySchema|2": STRICT(CALLER_ERROR),
  updateDashboardTemplateBodySchema: STRICT(CALLER_ERROR),
  "updateDashboardTemplateBodySchema/content": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/tabs[]": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&left": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&left/bindings[]": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&left/sources[]": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|0": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|0/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|0/config/thresholds[]": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|1": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|1/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|2": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|2/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|3": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|3/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|4": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|4/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|5": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|5/config|0": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|5/config|1": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|6": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|6/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|7": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|7/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|8": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|8/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|9": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|9/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|10": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|10/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|11": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|11/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|12": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|12/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  // `E1.4c` — the forecast arm, decided as its neighbours (the template walk refuses it by name).
  "updateDashboardTemplateBodySchema/content/widgets[]&right|13": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|13/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  // `E1.2d` — the anomaly arm, decided as its neighbours (the template walk refuses it by name).
  "updateDashboardTemplateBodySchema/content/widgets[]&right|14": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|14/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  // `E1.9f` — the ml_findings arm, decided as its neighbours (the template walk refuses it by name).
  "updateDashboardTemplateBodySchema/content/widgets[]&right|15": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  "updateDashboardTemplateBodySchema/content/widgets[]&right|15/config": { strict: false, because: SECTION_TEMPLATE_CONTENT },
  // `F3.10` (ADR 0057 decision 7, plan D15). One producer — the
  // `/admin/escalation-profiles` page — so Amendment 3's "how many producers
  // share this object?" has one answer, and the nested nodes carry their own
  // `.strict()` because it does not descend. `stepNo` is deliberately absent
  // from the step object (the server assigns it from the position), which is
  // exactly the key a client would try to send: stripped and answered 200, it
  // reads as "my numbering was accepted".
  createCalcParameterBodySchema: STRICT(CALLER_ERROR),
  // `F4.365` U5 (ADR 0134 decision 3): the organization and the location are the path's, and the line is
  // immutable on PATCH — an `organizationId`, `locationId` or `tariffKey` sent must be a 400, never dropped.
  createLocationTariffBodySchema: STRICT(CALLER_ERROR),
  updateLocationTariffBodySchema: STRICT(CALLER_ERROR),
  // `F4.365` U6 (ADR 0134 Amendment 1): a revision's descriptive columns are copied on the server, so a
  // `state` or `name` sent on one is a caller error; the custom arm and the PATCH are closed shapes too.
  "createTariffVersionBodySchema|0": STRICT(CALLER_ERROR),
  "createTariffVersionBodySchema|1": STRICT(CALLER_ERROR),
  updateTariffVersionBodySchema: STRICT(CALLER_ERROR),
  "createTariffVersionBodySchema|0/slabs[]": SLAB_OPEN,
  "updateTariffVersionBodySchema/slabs[]": SLAB_OPEN,
  createEscalationProfileBodySchema: STRICT(CALLER_ERROR),
  "createEscalationProfileBodySchema/steps[]": STRICT(ESCALATION_STEP),
  createLocationBodySchema: STRICT(CALLER_ERROR),
  // `F4.304`: a typo inside the area is a 400, not a stored default.
  "createLocationBodySchema/floorArea": STRICT(CALLER_ERROR),
  // `F4.162`. A global vocabulary: a caller sending `organizationId` must get a
  // 400, not believe they scoped a fleet-wide type.
  createLocationTypeBodySchema: STRICT(CALLER_ERROR),
  createMaintenanceScheduleBodySchema: STRICT(CALLER_ERROR),
  // `F3.32c` (ADR 0081 decision 3) — a layout is an authoring shape with no
  // `z.record` escape: an unknown key on the body, a node or a pipe is a typo.
  createMimicLayoutBodySchema: STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/nodes[]": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/pipes[]": STRICT(CALLER_ERROR),
  // `F4.427` (ADR 0145, proposed): the classic drawing, a closed authoring shape like the rest of the body.
  "createMimicLayoutBodySchema/classic": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/bindings[]|0": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/bindings[]|0/run": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/bindings[]|1": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/canvas": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/items[]|0": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/items[]|0/source": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/items[]|1": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/items[]|1/level": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/items[]|2": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/items[]|2/rows[]": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/items[]|2/rows[]/words": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/items[]|3": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/items[]|4": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/items[]|5": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/items[]|6": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/pipes[]": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/pipes[]/flow": STRICT(CALLER_ERROR),
  "createMimicLayoutBodySchema/classic/pipes[]/points[]": STRICT(CALLER_ERROR),
  // `F3.32f` slice 3 (ADR 0086 decisions 4, 6, 7): closed authoring shapes, no `z.record` escape.
  createMimicOrgSymbolLibraryBodySchema: STRICT(CALLER_ERROR),
  createNotificationChannelBodySchema: STRICT(CALLER_ERROR),
  createOrganizationBodySchema: STRICT(CALLER_ERROR),
  // `F3.21` (ADR 0090 Amendment 1 A5): the response fields sent back (`keyLast4`, `source`) must be a 400.
  putAiAssistantSettingsBodySchema: STRICT(CALLER_ERROR),
  testAiAssistantBodySchema: STRICT(CALLER_ERROR),
  putCopilotAccessBodySchema: STRICT(CALLER_ERROR),
  "putCopilotAccessBodySchema/roles": STRICT(CALLER_ERROR),
  "putCopilotAccessBodySchema/override": STRICT(CALLER_ERROR),
  copilotCreateConversationBodySchema: STRICT(CALLER_ERROR),
  copilotTurnBodySchema: STRICT(CALLER_ERROR),
  // `F4.245` (ADR 0099 Amendment 4): an open wizard names its catalog entry and path parameters only.
  "copilotTurnBodySchema/wizards[]": STRICT(CALLER_ERROR),
  // `F3.86` PR 5 (ADR 0099 decision 7).
  copilotStartOnboardingSkillBodySchema: STRICT(CALLER_ERROR),
  commitOnboardingBodySchema: STRICT(CALLER_ERROR),
  createPointKeyBodySchema: STRICT(CALLER_ERROR),
  // `F4.309` (ADR 0088 Amendment 3 decision 4): an `organizationId` or any other stray key is a
  // caller error; on the PATCH, a `pointKey` or a `value` is a re-key the route refuses.
  createPointKeyStateBodySchema: STRICT(CALLER_ERROR),
  updatePointKeyStateBodySchema: STRICT(CALLER_ERROR),
  createRtuBodySchema: STRICT(CALLER_ERROR),
  createSessionBodySchema: STRICT(CALLER_ERROR),
  createWorkOrderBodySchema: STRICT(CALLER_ERROR),
  // `E3.1` (ADR 0122 decision 4): a checklist item, a checklist template and each of its lines.
  createWorkOrderTaskBodySchema: STRICT(CALLER_ERROR),
  updateWorkOrderTaskBodySchema: STRICT(CALLER_ERROR),
  createWorkOrderChecklistTemplateBodySchema: STRICT(CALLER_ERROR),
  "createWorkOrderChecklistTemplateBodySchema/items[]": STRICT(CALLER_ERROR),
  updateWorkOrderChecklistTemplateBodySchema: STRICT(CALLER_ERROR),
  "updateWorkOrderChecklistTemplateBodySchema/items[]": STRICT(CALLER_ERROR),
  instantiateAssetsBodySchema: STRICT(CALLER_ERROR),
  "instantiateAssetsBodySchema/assets[]": STRICT(CALLER_ERROR),
  loginBodySchema: STRICT(CREDENTIAL),
  manualReadingsBodySchema: STRICT(ALREADY),
  "manualReadingsBodySchema/rows[]": STRICT(ALREADY),
  migrateAssetsBodySchema: STRICT(CALLER_ERROR),
  // `F4.312` (ADR 0109 Amendment 1): the adoption body, migrate's shape.
  adoptAssetsBodySchema: STRICT(CALLER_ERROR),
  patchDraftBodySchema: STRICT(CALLER_ERROR),
  "patchDraftBodySchema/draft": { strict: false, because: THREE_PRODUCERS },
  "patchDraftBodySchema/draft/assetPoints[]": { strict: false, because: THREE_PRODUCERS },
  "patchDraftBodySchema/draft/assets[]": { strict: false, because: THREE_PRODUCERS },
  // F3.22 (ADR 0091 decision 2): the template nodes of the same draft, on the same terms.
  "patchDraftBodySchema/draft/assets[]/template": { strict: false, because: THREE_PRODUCERS },
  "patchDraftBodySchema/draft/templates[]|0": { strict: false, because: THREE_PRODUCERS },
  "patchDraftBodySchema/draft/templates[]|1": { strict: false, because: THREE_PRODUCERS },
  "patchDraftBodySchema/draft/templates[]|1/points[]": { strict: false, because: THREE_PRODUCERS },
  "patchDraftBodySchema/draft/location": { strict: false, because: THREE_PRODUCERS },
  // `F4.304` (plan C8, owner 2026-11-02): open on its parent's terms.
  "patchDraftBodySchema/draft/location/floorArea": { strict: false, because: THREE_PRODUCERS },
  "patchDraftBodySchema/draft/onboardingMeta": { strict: false, because: THREE_PRODUCERS },
  "patchDraftBodySchema/draft/pointKeys[]": { strict: false, because: THREE_PRODUCERS },
  "patchDraftBodySchema/draft/rtus[]": { strict: false, because: THREE_PRODUCERS },
  putDashboardWidgetsBodySchema: STRICT(CALLER_ERROR),
  // `F3.73` (plan D2). A tab is an authoring shape with no `z.record` escape, and the key a
  // client would try is `locationId`, which the service stamps from the dashboard: stripped
  // and answered 200, it would read as accepted.
  "putDashboardWidgetsBodySchema/tabs[]": STRICT(CALLER_ERROR),
  "putDashboardWidgetsBodySchema/widgets[]|0": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|0/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  "putDashboardWidgetsBodySchema/widgets[]|0/config/thresholds[]": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  "putDashboardWidgetsBodySchema/widgets[]|0/points[]": STRICT(CALLER_ERROR),
  "putDashboardWidgetsBodySchema/widgets[]|0/sources[]": STRICT(DASHBOARD_CATALOG_BINDING),
  "putDashboardWidgetsBodySchema/widgets[]|1": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|1/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  "putDashboardWidgetsBodySchema/widgets[]|2": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|2/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  "putDashboardWidgetsBodySchema/widgets[]|3": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|3/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  // Arm 4 is `table` (`F3.35` Stage B, ADR 0048 decision 5). Same ruling as the four arms
  // above and for the same reason — a widget arm and its config are both authoring shapes,
  // where an unknown key is an author's typo rather than a field a newer client added.
  "putDashboardWidgetsBodySchema/widgets[]|4": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|4/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  "putDashboardWidgetsBodySchema/widgets[]|5": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|5/config|0": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  "putDashboardWidgetsBodySchema/widgets[]|5/config|1": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  // `F3.73` Task 3.2 — arms 6 to 10 are the five site widgets, the same ruling as the arms above.
  // Each binds nothing, so neither `points[]` nor `sources[]` holds an object node to decide.
  "putDashboardWidgetsBodySchema/widgets[]|6": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|6/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  "putDashboardWidgetsBodySchema/widgets[]|7": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|7/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  "putDashboardWidgetsBodySchema/widgets[]|8": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|8/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  "putDashboardWidgetsBodySchema/widgets[]|9": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|9/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  "putDashboardWidgetsBodySchema/widgets[]|10": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|10/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  "putDashboardWidgetsBodySchema/widgets[]|11": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|11/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  // `F4.305` — arm 12 is the trend strip; it binds nothing, the same ruling as arms 6 to 11.
  "putDashboardWidgetsBodySchema/widgets[]|12": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|12/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  // `E1.4c` — the forecast arm: `.strict()` like its neighbours, its config `{}` strict.
  "putDashboardWidgetsBodySchema/widgets[]|13": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|13/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  // `E1.2d` — the anomaly arm: `.strict()` like its neighbours, its config `{}` strict.
  "putDashboardWidgetsBodySchema/widgets[]|14": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|14/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  // `E1.9f` — the ml_findings arm: binds nothing, `.strict()` like its neighbours, its config strict.
  "putDashboardWidgetsBodySchema/widgets[]|15": STRICT(DASHBOARD_WIDGET_ARM),
  "putDashboardWidgetsBodySchema/widgets[]|15/config": STRICT(DASHBOARD_WIDGET_WRITE_CONFIG),
  // `F3.67` U4 (ADR 0076 decision 5, plan D4). `kind` and `builtinKey` are
  // vocabularies with no `z.record` escape hatch, and `dashboardId` is a
  // single id — an unknown key here has nowhere legitimate to land, and
  // silently dropping one from a PUT that "states the whole kind" would read
  // as accepted while the pair rule it was meant to satisfy went unchecked.
  putSiteControlRoomViewBodySchema: STRICT(CALLER_ERROR),
  // `F4.300` (ADR 0108 decision 3.7) — one key, a replace-all list with no `z.record`
  // escape. An unknown key beside `pointKeys` has nowhere to land, and dropping it
  // silently would hide a caller's typo behind a 200.
  putOrgTrendPointsBodySchema: STRICT(CALLER_ERROR),
  // `E3.1` (ADR 0122 decision 5): the findings replace-all; a stray snapshot key must not be dropped at 200.
  putWorkOrderRootCauseBodySchema: STRICT(CALLER_ERROR),
  // `E3.1` (ADR 0122 decisions 6.4 and 6.8): a reason and nothing else; a stray `status` must not be dropped at 200.
  rejectWorkOrderBodySchema: STRICT(CALLER_ERROR),
  cancelWorkOrderBodySchema: STRICT(CALLER_ERROR),
  // `E3.1` (ADR 0122 decision 3.2, plan D8): the replace-all SLA set and each of its rows.
  putWorkOrderSlaPoliciesBodySchema: STRICT(CALLER_ERROR),
  "putWorkOrderSlaPoliciesBodySchema/policies[]": STRICT(CALLER_ERROR),
  // `E7.2` (ADR 0123 decision 12): every field named, no `z.record` escape. An unknown key beside
  // them — a `status`, a `tokenHash` — has nowhere legitimate to land; dropped silently it would
  // read as a revoke or a token set that never happened.
  createEdgeGatewayBodySchema: STRICT(CALLER_ERROR),
  updateEdgeGatewayBodySchema: STRICT(CALLER_ERROR),
  putEdgeGatewayRtusBodySchema: STRICT(CALLER_ERROR),
  // `F1.2` (ADR 0141 decisions 12-14, plan C12): every field named, no `z.record` escape. The keys a
  // client would try — `version`, `verified`, `createdBy`, `stockCode` — are the server's (plan P2);
  // dropped at 201 they would read as a verified profile that is not. `source` is the manual's
  // three fields, and a register is ADR 0141 decision 7's closed shape (`modbusRegisterSchema`).
  // `F1.3` (ADR 0143 decision 12, plan C18): both bodies became a union discriminated on
  // `protocol`, `|0` the Modbus arm (F1.2's fields, unchanged) and `|1` the BACnet arm, strict on
  // both for the same reason; a BACnet point is decision 7's closed shape (`bacnetPointSchema`), so
  // a Modbus field on one is a 400 rather than a key dropped from a point the editor showed. Both
  // arms share one `source` schema instance, which the walk meets (and this ledger decides) on `|0`.
  "createDeviceProfileBodySchema|0": STRICT(CALLER_ERROR),
  "createDeviceProfileBodySchema|0/source": STRICT(CALLER_ERROR),
  "createDeviceProfileBodySchema|0/registers[]": STRICT(CALLER_ERROR),
  "createDeviceProfileBodySchema|1": STRICT(CALLER_ERROR),
  "createDeviceProfileBodySchema|1/registers[]": STRICT(CALLER_ERROR),
  "saveDeviceProfileVersionBodySchema|0": STRICT(CALLER_ERROR),
  "saveDeviceProfileVersionBodySchema|0/source": STRICT(CALLER_ERROR),
  "saveDeviceProfileVersionBodySchema|0/registers[]": STRICT(CALLER_ERROR),
  "saveDeviceProfileVersionBodySchema|1": STRICT(CALLER_ERROR),
  "saveDeviceProfileVersionBodySchema|1/registers[]": STRICT(CALLER_ERROR),
  copyDeviceProfileBodySchema: STRICT(CALLER_ERROR),
  importStockDeviceProfileBodySchema: STRICT(CALLER_ERROR),
  // `F1.2` (ADR 0141 decision 15): the registers come from the profile row, so a `registers` or
  // `device` key must be a 400, never a list silently dropped and answered 200.
  setRtuModbusBodySchema: STRICT(CALLER_ERROR),
  // `F1.3` (ADR 0143 decision 15, plan C19): the points come from the profile row, so a `points`,
  // `registers` or `device` key must be a 400, never a list silently dropped and answered 200.
  setRtuBacnetBodySchema: STRICT(CALLER_ERROR),
  // `F1.2` (ADR 0141 decision 10): one key; a stray key (an organization id) is a caller error.
  setOrganizationPollIntervalBodySchema: STRICT(CALLER_ERROR),
  // `F4.359` (ADR 0131, plan D1): the window's organization is its targets'; an `organizationId`, a
  // `createdBy` or a second id on a target arm has nowhere to land and must be a 400, never dropped.
  createMaintenanceWindowBodySchema: STRICT(CALLER_ERROR),
  "createMaintenanceWindowBodySchema/targets[]|0": STRICT(CALLER_ERROR),
  "createMaintenanceWindowBodySchema/targets[]|1": STRICT(CALLER_ERROR),
  "createMaintenanceWindowBodySchema/targets[]|2": STRICT(CALLER_ERROR),
  extendMaintenanceWindowBodySchema: STRICT(CALLER_ERROR),
  closeMaintenanceWindowBodySchema: STRICT(CALLER_ERROR),
  // `F3.73` plan D6 — the "Make site layout" body. Both keys are optional, so an unknown key
  // dropped silently (a misspelt `tabGroup`) would run the copy with no choice at all. The
  // `tabGroups` record is the one open map, and its keys and values are each bounded.
  siteLayoutBodySchema: STRICT(CALLER_ERROR),
  // `F4.317` task 4.2 (ADR 0112 decision 4) — "Make organization layout". One optional key, so an
  // unknown key dropped silently (a misspelt `templateID`) would copy a template the caller did not name.
  putOrganizationControlRoomViewBodySchema: STRICT(CALLER_ERROR),
  // `F3.32c` (ADR 0081 decision 3) — a layout is an authoring shape with no
  // `z.record` escape: an unknown key on the body, a node or a pipe is a typo.
  putMimicLayoutBodySchema: STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/nodes[]": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/pipes[]": STRICT(CALLER_ERROR),
  // `F4.427` (ADR 0145, proposed): the classic drawing, a closed authoring shape like the rest of the body.
  "putMimicLayoutBodySchema/classic": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/bindings[]|0": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/bindings[]|0/run": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/bindings[]|1": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/canvas": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/items[]|0": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/items[]|0/source": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/items[]|1": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/items[]|1/level": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/items[]|2": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/items[]|2/rows[]": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/items[]|2/rows[]/words": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/items[]|3": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/items[]|4": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/items[]|5": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/items[]|6": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/pipes[]": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/pipes[]/flow": STRICT(CALLER_ERROR),
  "putMimicLayoutBodySchema/classic/pipes[]/points[]": STRICT(CALLER_ERROR),
  putMimicLibrarySettingBodySchema: STRICT(CALLER_ERROR),
  // `E2.4` (ADR 0058 decision 8) — the body names rule ids and nothing else.
  reapplySeededRulesBodySchema: STRICT(CALLER_ERROR),
  reorderWorkOrdersBodySchema: STRICT(CALLER_ERROR),
  "reorderWorkOrdersBodySchema/items[]": STRICT(CALLER_ERROR),
  // `F4.289` (ADR 0099 Amendment 9 E3) — `rules` and `excludedRows` only; each
  // row is `ruleDraftBodySchema` by reference, so it carries that body's decisions.
  ruleBatchBodySchema: STRICT(CALLER_ERROR),
  "ruleBatchBodySchema/rules[]": STRICT(CALLER_ERROR),
  "ruleBatchBodySchema/rules[]/action": STRICT(CALLER_ERROR),
  "ruleBatchBodySchema/rules[]/condition|0": STRICT(CALLER_ERROR),
  "ruleBatchBodySchema/rules[]/condition|1": STRICT(CALLER_ERROR),
  ruleDraftBodySchema: STRICT(CALLER_ERROR),
  // `F3.5a` (ADR 0071 decision 11; Amendment 1 item 1). One producer — the
  // Reports panel's Save to history — and five named fields (`F4.290` added
  // `locationIds`, the site filter). The key a client would try is
  // `scheduleId`, which the server fixes to NULL for an on-demand save:
  // stripped and answered 201, it would read as accepted.
  saveEnergyReportFileBodySchema: STRICT(CALLER_ERROR),
  // `F3.5b` (ADR 0071 decision 11; plan R-12). One producer — the Reports
  // panel's Schedules section. The key a client would try is `nextRunAt`,
  // which the server computes from the cadence, the clock and the zone
  // (R-8): stripped and answered 201, it would read as accepted, and the
  // schedule would run at a different instant than the one the client sent.
  createReportScheduleBodySchema: STRICT(CALLER_ERROR),
  // `F4.303` U10 (Amendment 6 item 6): the two `params` arms. Strict so `{ compare, points }`
  // parses as the trend arm only and `{ compare, note }` is a 400, not an energy schedule.
  "createReportScheduleBodySchema/params|0": STRICT(CALLER_ERROR),
  "createReportScheduleBodySchema/params|1": STRICT(CALLER_ERROR),
  "createReportScheduleBodySchema/params|1/points[]": STRICT(CALLER_ERROR),
  // `F4.303` U10 (Amendment 6 item 5): the append body. One producer (the Pin dialog); the key a
  // client would try is `widgetType` or `gridX`/`gridY`, which the server fixes: dropped and
  // answered 201, it would read as accepted. `F4.306` U6 (Amendment 7): the body is now the union
  // `appendWidgetBodySchema`; arm 0 is the chart body above, arm 1 the `trend_strip` body. Arm 1
  // is strict for the same reason and one more: `widgetType` plus a chart key must parse as
  // neither arm, and a strip's config key the server does not read (`series`) must be a 400,
  // not a stored widget that silently draws today's strip.
  "appendWidgetBodySchema|0": STRICT(CALLER_ERROR),
  "appendWidgetBodySchema|0/config": STRICT(CALLER_ERROR),
  "appendWidgetBodySchema|0/points[]": STRICT(CALLER_ERROR),
  "appendWidgetBodySchema|1": STRICT(CALLER_ERROR),
  "appendWidgetBodySchema|1/strips[]": STRICT(CALLER_ERROR),
  "appendWidgetBodySchema|1/strips[]/config": STRICT(CALLER_ERROR),
  // The same producer and the same key; a PATCH that names `nextRunAt` is a
  // client trying to move a run by hand, which only the three period fields
  // and a re-enable can do (Q-3). `{}` is refused by the schema's own refine.
  updateReportScheduleBodySchema: STRICT(CALLER_ERROR),
  "ruleDraftBodySchema/action": STRICT(CALLER_ERROR),
  "ruleDraftBodySchema/condition|0": STRICT(CALLER_ERROR),
  "ruleDraftBodySchema/condition|1": STRICT(CALLER_ERROR),
  ruleLifecycleBodySchema: STRICT(CALLER_ERROR),
  rulePreviewBodySchema: STRICT(CALLER_ERROR),
  "rulePreviewBodySchema/action": STRICT(CALLER_ERROR),
  "rulePreviewBodySchema/condition|0": STRICT(CALLER_ERROR),
  "rulePreviewBodySchema/condition|1": STRICT(CALLER_ERROR),
  ruleToggleBodySchema: STRICT(CALLER_ERROR),
  ruleUpdateBodySchema: STRICT(CALLER_ERROR),
  "ruleUpdateBodySchema/action": STRICT(CALLER_ERROR),
  "ruleUpdateBodySchema/condition|0": STRICT(CALLER_ERROR),
  "ruleUpdateBodySchema/condition|1": STRICT(CALLER_ERROR),
  setAssetGroupMemberRoleBodySchema: STRICT(
    "The body has exactly one field, so there is no second thing to set and an unknown key " +
      "is a caller error by construction. The mistake it catches is silent rather than " +
      'noisy: `{"role":null,"roleCode":"chiller"}` from a caller who meant to SET `chiller` ' +
      "would have `roleCode` stripped, CLEAR the role instead, and answer 200 — a " +
      "destructive read of an additive intent (`F3.37`, ADR 0049 decision 5).",
  ),
  rollbackBodySchema: STRICT(CALLER_ERROR),
  // `F4.333` (ADR 0129 decision 2): a `host`/`config` key must be a 400, never ignored.
  replaceRtuCredentialsBodySchema: STRICT(ALREADY),
  setCredentialsBodySchema: STRICT(ALREADY),
  setEscalationDefaultsBodySchema: STRICT(CALLER_ERROR),
  "setEscalationDefaultsBodySchema/items[]": STRICT(ESCALATION_MAP_ITEM),
  setRuleNotificationsBodySchema: STRICT(CALLER_ERROR),
  updateAssetBodySchema: STRICT(CALLER_ERROR),
  // `F3.78` (ADR 0089). No `code` on the group PATCH: a client that sends one must be told.
  updateAssetGroupBodySchema: STRICT(CALLER_ERROR),
  updateUserBodySchema: STRICT(CALLER_ERROR),
  temporaryPasswordBodySchema: STRICT(CALLER_ERROR),
  addUserGrantBodySchema: STRICT(CALLER_ERROR),
  updateAssetPointBodySchema: STRICT(CALLER_ERROR),
  updateAssetTemplateBodySchema: STRICT(CALLER_ERROR),
  updateDashboardBodySchema: STRICT(CALLER_ERROR),
  "updateAssetTemplateBodySchema/content": STRICT(ALREADY),
  "updateAssetTemplateBodySchema/content/alarms[]": STRICT(ALREADY),
  "updateAssetTemplateBodySchema/content/alarms[]/philosophy": STRICT(ALREADY),
  "updateAssetTemplateBodySchema/content/dashboards{}": STRICT(ALREADY),
  "updateAssetTemplateBodySchema/content/dashboards{}/widgets[]|0": STRICT(
      "F3.1a (ADR 0047). A template dashboard widget is authored by hand, so an unknown key is " +
      "an author's typo and must be refused rather than silently dropped. The four arms are " +
      "strict here, and each `config` is the SHARED schema tightened at this boundary — " +
      "`radialGaugeConfigObjectSchema.strict()` and the exported `gaugeRangeIsOrdered` " +
      "predicate for the gauge, whose shared export is a ZodEffects with no `.strict()`. The " +
      "shared contracts stay tolerant because §4.8 requires a RESPONSE to survive a field the " +
      "server adds; strictness belongs on the write side, which is this one.",
    ),
  "updateAssetTemplateBodySchema/content/dashboards{}/widgets[]|0/config": STRICT(WIDGET_CONFIG),
  "updateAssetTemplateBodySchema/content/dashboards{}/widgets[]|0/config/thresholds[]": STRICT(WIDGET_CONFIG),
  "updateAssetTemplateBodySchema/content/dashboards{}/widgets[]|1": STRICT(
      "F3.1a (ADR 0047). A template dashboard widget is authored by hand, so an unknown key is " +
      "an author's typo and must be refused rather than silently dropped. The four arms are " +
      "strict here, and each `config` is the SHARED schema tightened at this boundary — " +
      "`radialGaugeConfigObjectSchema.strict()` and the exported `gaugeRangeIsOrdered` " +
      "predicate for the gauge, whose shared export is a ZodEffects with no `.strict()`. The " +
      "shared contracts stay tolerant because §4.8 requires a RESPONSE to survive a field the " +
      "server adds; strictness belongs on the write side, which is this one.",
    ),
  "updateAssetTemplateBodySchema/content/dashboards{}/widgets[]|1/config": STRICT(WIDGET_CONFIG),
  "updateAssetTemplateBodySchema/content/dashboards{}/widgets[]|2": STRICT(
      "F3.1a (ADR 0047). A template dashboard widget is authored by hand, so an unknown key is " +
      "an author's typo and must be refused rather than silently dropped. The four arms are " +
      "strict here, and each `config` is the SHARED schema tightened at this boundary — " +
      "`radialGaugeConfigObjectSchema.strict()` and the exported `gaugeRangeIsOrdered` " +
      "predicate for the gauge, whose shared export is a ZodEffects with no `.strict()`. The " +
      "shared contracts stay tolerant because §4.8 requires a RESPONSE to survive a field the " +
      "server adds; strictness belongs on the write side, which is this one.",
    ),
  "updateAssetTemplateBodySchema/content/dashboards{}/widgets[]|2/config": STRICT(WIDGET_CONFIG),
  "updateAssetTemplateBodySchema/content/dashboards{}/widgets[]|3": STRICT(
      "F3.1a (ADR 0047). A template dashboard widget is authored by hand, so an unknown key is " +
      "an author's typo and must be refused rather than silently dropped. The four arms are " +
      "strict here, and each `config` is the SHARED schema tightened at this boundary — " +
      "`radialGaugeConfigObjectSchema.strict()` and the exported `gaugeRangeIsOrdered` " +
      "predicate for the gauge, whose shared export is a ZodEffects with no `.strict()`. The " +
      "shared contracts stay tolerant because §4.8 requires a RESPONSE to survive a field the " +
      "server adds; strictness belongs on the write side, which is this one.",
    ),
  "updateAssetTemplateBodySchema/content/dashboards{}/widgets[]|3/config": STRICT(WIDGET_CONFIG),
  "updateAssetTemplateBodySchema/content/health": STRICT(HEALTH_SECTION),
  "updateAssetTemplateBodySchema/content/health/bands[]": STRICT(HEALTH_SECTION),
  "updateAssetTemplateBodySchema/content/kpis[]": STRICT(ALREADY),
  "updateAssetTemplateBodySchema/content/maintenance[]": STRICT(ALREADY),
  "updateAssetTemplateBodySchema/points[]": STRICT(CALLER_ERROR),
  "updateAssetTemplateBodySchema/points[]/meta": STRICT(CALLER_ERROR),
  updateEscalationProfileBodySchema: STRICT(ESCALATION_PATCH),
  "updateEscalationProfileBodySchema/steps[]": STRICT(ESCALATION_STEP),
  updateLocationBodySchema: STRICT(CALLER_ERROR),
  "updateLocationBodySchema/floorArea": STRICT(CALLER_ERROR),
  // `F4.162`. `code` is the primary key; a PATCH naming it is a 400.
  updateLocationTypeBodySchema: STRICT(CALLER_ERROR),
  // `E3.1` (ADR 0122 ruling P8): the prefix only; a `label` or `active` beside it must not be dropped at 200.
  updateAssetDomainBodySchema: STRICT(CALLER_ERROR),
  updateMaintenanceScheduleBodySchema: STRICT(CALLER_ERROR),
  updateMimicOrgSymbolBodySchema: STRICT(CALLER_ERROR),
  updateMimicOrgSymbolLibraryBodySchema: STRICT(CALLER_ERROR),
  updateNotificationChannelBodySchema: STRICT(
    "The node E7.1f was raised for. `PATCH {\"name\":\"x\",\"organizationId\":\"<other>\"}` " +
      "answered 200 with the tenancy unchanged. Containment was never in doubt — " +
      "`ChannelsService.update` reads the organization from `loadExistingForWrite(id)` and " +
      "never from the body — but a caller that is not apps/web reads 200 as 'the move " +
      "succeeded'. Note the gap was only ever the mixed body: `{\"organizationId\":\"…\"}` " +
      "alone already 400d, because the non-empty `.refine()` runs after stripping.",
  ),
  updateCalcParameterBodySchema: STRICT(CALLER_ERROR),
  updateOrganizationBodySchema: STRICT(CALLER_ERROR),
  // `F4.310` (ADR 0110 decision 7): one key, `colourProfile`; a stray key is a caller error.
  setOrganizationColourProfileBodySchema: STRICT(CALLER_ERROR),
  // `F4.341` (ADR 0118 decision 10): the three appearance bodies, two keys each; a stray key
  // (`organizationId`, `userId`) is a caller error, never a write to another row.
  setPortalAppearanceBodySchema: STRICT(CALLER_ERROR),
  setOrganizationAppearanceBodySchema: STRICT(CALLER_ERROR),
  setMyAppearanceBodySchema: STRICT(CALLER_ERROR),
  // `F4.375` (ADR 0133 Amendment 2 ruling 3): both keys required; a stray key (an organization id,
  // a name) is a caller error, never a write to another field.
  setOrganizationEnergySettingsBodySchema: STRICT(CALLER_ERROR),
  updatePointKeyBodySchema: STRICT(CALLER_ERROR),
  // `F3.40`. `code` is deliberately absent from this body — it is the primary
  // key and the target of `asset_group_members_role_fkey` — so a caller sending
  // one is asking for a rename the route does not do. Open, that read as
  // success and renamed nothing.
  updateAssetRoleBodySchema: STRICT(CALLER_ERROR),
  updateRtuBodySchema: STRICT(CALLER_ERROR),
  updateWorkOrderStatusBodySchema: STRICT(CALLER_ERROR),
};
