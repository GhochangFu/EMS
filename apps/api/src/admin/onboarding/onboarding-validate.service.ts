import { Inject, Injectable, Optional } from "@nestjs/common";

import {
  MAX_RTU_TOPIC_CHARS,
  type OnboardingDraft,
  type OnboardingDraftAssetPoint,
  type OnboardingFieldError,
  type OnboardingPhase,
  MQTT_PAYLOAD_FORMAT_CODE,
  MQTT_PAYLOAD_FORMAT_UNKNOWN_MESSAGE,
  MQTT_PLAINTEXT_NOT_ALLOWED_MESSAGE,
  mqttPlaintextDecision,
  protocolCatalogEntry,
} from "@bms/shared";

import { MQTT_PLAINTEXT_ALLOWLIST } from "../../security/mqtt-plaintext-hosts";
import { echoedItems, moreTail, quoteCell } from "../spreadsheet-guard";
import { needsMqttSetup, rtuTopic, topicHasWildcard } from "./onboarding-chat-summaries";
import { configIssueMessage } from "./onboarding-config-issues";
import { isDeviceProfileProtocol } from "./onboarding-device-profiles";
import {
  PARENT_REQUIRED_MESSAGE,
  parentChoiceOpen,
  parentChoicePending,
  parentPlacementProblem,
  type PlacementContext,
} from "./onboarding-location-parent";
import { assetPointProblems } from "./onboarding-mapping-refs";
import { pointKeyDeclarationProblems } from "./onboarding-point-key-conflict";
import {
  draftAssetPointSchema,
  draftAssetSchema,
  draftLocationSchema,
  draftPointKeySchema,
  draftRtuSchema,
  onboardingDraftSchema,
} from "./onboarding.schema";
import {
  draftTemplateCode,
  draftTemplateRef,
  heldVersions,
  isStockEntry,
  patternGrammarProblem,
  resolveTemplateForAsset,
  templateSourceKeyMessage,
  templateSourceKeyProblem,
  templateRefPointKeys,
  templateVariables,
  unresolvedPointKey,
  type TemplateRef,
  type ValidateTemplateContext,
} from "./onboarding-template-refs";

export type ValidateResult = {
  valid: boolean;
  errors: OnboardingFieldError[];
  readyToCommit: boolean;
  suggestedPhase: OnboardingPhase;
};

/**
 * `F1.2` plan PR 11 (ADR 0141 decision 23), and `F1.3` plan T11.2 (ADR 0143 decision 15): a draft names
 * a device profile on a Modbus TCP or a BACnet/IP RTU only.
 * The commit binds no other protocol's RTU (an MQTT RTU is never bound to a profile).
 */
export const ONBOARDING_PROFILE_POLL_ONLY_MESSAGE = "Only a Modbus TCP or BACnet/IP RTU can name a device profile";

/** `F4.339` (plan R9): the fixed sentence for an MQTT RTU with no broker host. */
export const MQTT_RTU_HOST_REQUIRED_MESSAGE = "An MQTT RTU needs a broker host";

/** `F4.339` (ruling Q5): the fixed sentence for an ingest-enabled MQTT RTU with no device key. */
export const MQTT_RTU_CODE_REQUIRED_MESSAGE =
  "An MQTT RTU with ingest on needs an rtuCode, the device key ingest routes by";

/**
 * The 2026-12-04 Docker-stack defect (owner ruling: refuse, as ruling Q5 does for MQTT): a Modbus
 * TCP or BACnet/IP RTU with ingest on and no `rtuCode` committed with `rtu_code` NULL, and ingest
 * skipped it (`missing-rtu-code`). The device key is `rtus.rtu_code` (ADR 0016 §3).
 */
export const POLL_RTU_CODE_REQUIRED_MESSAGE =
  "A Modbus TCP or BACnet/IP RTU with ingest on needs an rtuCode, the device key ingest routes by";

/**
 * Whether the draft still has to declare point keys: it declares none, does not
 * use the existing catalog, and holds a plain asset or no asset at all.
 *
 * F4.192: a templated asset takes its point keys from its template, so a draft
 * whose every asset is templated needs none; with no asset at all, `every` is
 * true, so the length is checked first. F4.195: `inferPhase`, the guided
 * chat's turn and `excelImportFollowUp` ask this one question, so the chat
 * cannot add a key that the phase skipped.
 *
 * F4.339 (ADR 0117 decision 4): with the catalog (code → active), a draft
 * whose mappings all name a declared key or an **active** catalog key needs
 * none — the BCPL drafts mapped catalog keys and stayed at "Add a point key".
 * At least one mapping is required, and without the catalog the old rule
 * stands (fail closed).
 */
export function draftNeedsPointKeys(draft: OnboardingDraft, catalog?: ReadonlyMap<string, boolean>): boolean {
  if ((draft.pointKeys?.length ?? 0) > 0 || draft.onboardingMeta?.useExistingPointKeys) {
    return false;
  }
  const mappings = draft.assetPoints ?? [];
  if (catalog !== undefined && mappings.length > 0) {
    const declared = new Set((draft.pointKeys ?? []).map((key) => key.code));
    if (mappings.every((mapping) => declared.has(mapping.pointKey) || catalog.get(mapping.pointKey) === true)) {
      return false;
    }
  }
  const assets = draft.assets ?? [];
  return assets.length === 0 || assets.some((asset) => !asset.template);
}

/**
 * `F4.334` / ADR 0116 decision 4: an MQTT RTU's `config.payloadFormat` must name
 * a catalog row. Only a well-formed code is checked here — a malformed one
 * carries the draft schema's own issue at the same path. `known` absent fails
 * closed (plan R10). Fixed text: the message names no code (§9.6).
 */
function validatePayloadFormats(
  d: OnboardingDraft,
  known: ReadonlySet<string> | undefined,
  errors: OnboardingFieldError[],
): void {
  (d.rtus ?? []).forEach((rtu, i) => {
    const code: unknown = (rtu.config as { payloadFormat?: unknown } | undefined)?.payloadFormat;
    if (rtu.protocol !== "mqtt" || typeof code !== "string" || !MQTT_PAYLOAD_FORMAT_CODE.test(code)) {
      return;
    }
    if (known === undefined || !known.has(code)) {
      errors.push({ path: `rtus.${i}.config.payloadFormat`, message: MQTT_PAYLOAD_FORMAT_UNKNOWN_MESSAGE });
    }
  });
}

/** Validates onboarding draft business rules. */
@Injectable()
export class OnboardingValidateService {
  /**
   * `F4.326` / ADR 0114 decision 5, plan ruling 13: the API's
   * `MQTT_PLAINTEXT_HOSTS`. `@Optional()`, so a bare `new
   * OnboardingValidateService()` has the empty set and fails closed — no
   * `tls: false` RTU validates. `AdminModule` registers the provider.
   */
  constructor(
    @Optional()
    @Inject(MQTT_PLAINTEXT_ALLOWLIST)
    private readonly plaintextHosts: ReadonlySet<string> = new Set<string>(),
  ) {}

  /**
   * Runs schema and cross-field validation on a draft.
   *
   * `F4.162` (ADR 0077 Amendment 1, plan D9, owner ruling OQ3):
   * `activeLocationTypeCodes` is the active `bms.location_types` codes, read by
   * the caller. Required, with no default: an optional parameter is invisible
   * at an adapter, and `tsc` then names every caller. A stored type that is not
   * in it counts as missing, so a type retired after it was stored is reported
   * here, and `readyToCommit` agrees with the commit's 400.
   *
   * `F3.22` (ADR 0091 decisions 2, 6 and 7): `templates` is every version the
   * organization holds and the stock catalog, read once per request by
   * `OnboardingTemplateCatalogService.context`. Required for the same reason
   * as the codes: an optional context would let a caller validate templated
   * assets against nothing, and the template rules would refuse every one.
   *
   * `F4.243` (ADR 0098 Amendment 2, B4, B5): `placement` is the organization's
   * locations, read by the caller (`listParentCandidates`). Required, and an
   * object rather than a fourth array, so it cannot be swapped with
   * `activeLocationTypeCodes` at a call site.
   */
  validate(
    draft: unknown,
    activeLocationTypeCodes: readonly string[],
    templates: ValidateTemplateContext,
    placement: PlacementContext,
  ): ValidateResult {
    const errors: OnboardingFieldError[] = [];
    const parsed = onboardingDraftSchema.safeParse(draft);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({
          path: issue.path.join("."),
          message: issue.message,
        });
      }
      return {
        valid: false,
        errors,
        readyToCommit: false,
        suggestedPhase: this.inferPhase(draft, activeLocationTypeCodes, placement, templates.pointKeys),
      };
    }

    const d = parsed.data as OnboardingDraft;
    this.validateCrossField(d, errors, activeLocationTypeCodes);
    // F4.334 (plan R10): the catalog codes travel with the template context.
    validatePayloadFormats(d, templates.payloadFormats, errors);
    validateParentPlacement(d, placement, errors);
    validateDraftTemplates(d, templates, errors);
    validateTemplatedAssets(d, templates, errors);
    validateAssetPoints(d, templates, errors);
    // F4.225: the commit's unit and domain comparison of each declared point
    // key, before the transaction, so `readyToCommit` and the commit agree.
    for (const problem of pointKeyDeclarationProblems(d.pointKeys ?? [], templates.pointKeyFields)) {
      errors.push({ path: `pointKeys.${problem.index}.${problem.field}`, message: problem.message });
    }
    const phase = this.inferPhase(d, activeLocationTypeCodes, placement, templates.pointKeys);
    const readyToCommit = errors.length === 0 && phase === "review";
    return {
      valid: errors.length === 0,
      errors,
      readyToCommit,
      suggestedPhase: phase,
    };
  }

  private validateCrossField(
    d: OnboardingDraft,
    errors: OnboardingFieldError[],
    activeLocationTypeCodes: readonly string[],
  ): void {
    if (d.location) {
      const loc = draftLocationSchema.safeParse(d.location);
      if (!loc.success) {
        for (const issue of loc.error.issues) {
          errors.push({ path: `location.${issue.path.join(".")}`, message: issue.message });
        }
      }
      // F4.157 / ADR 0077 decision 7 (owner ruling OQ2): `type` is optional in
      // the draft so the chat can store the name in one turn and ask for the
      // type in the next. It is not optional at commit.
      if (!d.location.type) {
        errors.push({ path: "location.type", message: "Location type is required" });
      } else if (!activeLocationTypeCodes.includes(d.location.type)) {
        // F4.162 (D9): the stored value is operator text and is not echoed; the
        // codes are what the operator can pick from. The list is capped (the
        // F4.105 echo bound): the vocabulary is admin-managed and can grow.
        errors.push({
          path: "location.type",
          message: inactiveLocationTypeMessage(activeLocationTypeCodes),
        });
      }
    }

    const rtuCount = d.rtus?.length ?? 0;
    if (d.rtus) {
      d.rtus.forEach((rtu, i) => {
        const r = draftRtuSchema.safeParse(rtu);
        if (!r.success) {
          for (const issue of r.error.issues) {
            errors.push({ path: `rtus.${i}.${issue.path.join(".")}`, message: issue.message });
          }
        }
        // F1.2 plan PR 11: before the schema pass, so the path carries this sentence alone.
        if (!isDeviceProfileProtocol(rtu.protocol) && rtu.config !== null && typeof rtu.config === "object" && "profileId" in rtu.config) {
          errors.push({ path: `rtus.${i}.config.profileId`, message: ONBOARDING_PROFILE_POLL_ONLY_MESSAGE });
        }
        if (rtu.protocol === "mqtt" && rtu.ingestEnabled && !rtu.credentialsSet) {
          errors.push({
            path: `rtus.${i}.credentialsSet`,
            message: "MQTT ingest requires credentials",
          });
        }
        // F4.234: read through `rtuTopic`, as the length and wildcard checks below
        // and the commit do, so `{ topic: "", mqttTopic: "a/b" }` is an empty topic,
        // not the legacy key. `rtuTopic` answers "" when neither key holds a string.
        if (rtu.protocol === "mqtt" && rtuTopic(rtu) === "") {
          errors.push({
            path: `rtus.${i}.config.topic`,
            message: "MQTT topic is required",
          });
        }
        // F4.208: `config` is a `z.record(z.unknown())`, so no schema bounds the
        // topic; without this an over-long one passes to the commit and fails
        // on the `varchar(255)` insert. `rtuTopic` reads the topic as the commit
        // does, and the commit writes it for every protocol, so this is not
        // gated on `mqtt`.
        if (rtuTopic(rtu).length > MAX_RTU_TOPIC_CHARS) {
          errors.push({
            path: `rtus.${i}.config.topic`,
            message: `MQTT topic is longer than ${MAX_RTU_TOPIC_CHARS} characters`,
          });
        }
        // F4.215 (owner ruling): ingest refuses a `#` or `+` topic
        // (`apps/ingest/src/adapters/mqtt.ts` refine) and skips the RTU, so it
        // would commit and never ingest. Gated on `mqtt`: only that protocol subscribes.
        if (rtu.protocol === "mqtt" && topicHasWildcard(rtuTopic(rtu))) {
          errors.push({
            path: `rtus.${i}.config.topic`,
            message: "MQTT topic must name one device; # and + are wildcards",
          });
        }
        // Ingest builds the device as `{ topic: head.mqtt_topic, ...device }`
        // (`apps/ingest/src/host/bindings.ts`), so a string `config.device.topic`
        // overrides the head topic and must not be a wildcard either.
        const device: unknown = rtu.config?.device;
        const nested = typeof device === "object" && device !== null ? (device as { topic?: unknown }).topic : undefined;
        if (rtu.protocol === "mqtt" && typeof nested === "string" && topicHasWildcard(nested)) {
          errors.push({
            path: `rtus.${i}.config.device.topic`,
            message: "MQTT topic must name one device; # and + are wildcards",
          });
        }
        // F4.339 (ADR 0117 decision 10, plan R9): ingest connects to `config.host`,
        // so an MQTT RTU without one would commit and never connect (F4.327).
        // Ruling Q5: ingest routes by `rtuCode` and skips an RTU without it
        // (`missing-rtu-code`), so ingest on with no device key is refused too.
        if (rtu.protocol === "mqtt") {
          const host = rtu.config?.host;
          if (typeof host !== "string" || host.trim() === "") {
            errors.push({ path: `rtus.${i}.config.host`, message: MQTT_RTU_HOST_REQUIRED_MESSAGE });
          }
          if (rtu.ingestEnabled === true && (typeof rtu.rtuCode !== "string" || rtu.rtuCode.trim() === "")) {
            errors.push({ path: `rtus.${i}.rtuCode`, message: MQTT_RTU_CODE_REQUIRED_MESSAGE });
          }
        }
        // The 2026-12-04 stack defect: a Modbus TCP or BACnet/IP RTU is routed by `rtuCode` too
        // (ADR 0016 §3), so ingest on with no device key is refused, as for MQTT above. Only with a
        // profile named: without one the commit writes ingest off (`committedIngestEnabled`).
        const noDeviceKey = typeof rtu.rtuCode !== "string" || rtu.rtuCode.trim() === "";
        const profileNamed = typeof rtu.config?.profileId === "string";
        if (isDeviceProfileProtocol(rtu.protocol) && rtu.ingestEnabled === true && profileNamed && noDeviceKey) {
          errors.push({ path: `rtus.${i}.rtuCode`, message: POLL_RTU_CODE_REQUIRED_MESSAGE });
        }
        // F4.326 / ADR 0114 decision 5: a literal `tls: false` commits only for a
        // host on `MQTT_PLAINTEXT_HOSTS` — ingest would skip it otherwise. No host
        // at all is refused too (ruling 6). Fixed text, no host (§9.6). Before the
        // schema pass, so `config.tls` carries this sentence; the string "false"
        // is not plain (`mqttPlaintextDecision`) and gets the schema issue alone.
        if (rtu.protocol === "mqtt") {
          const cfg = rtu.config ?? {};
          const host = typeof cfg.host === "string" ? cfg.host : undefined;
          if (mqttPlaintextDecision(cfg.tls, host, this.plaintextHosts) === "refused") {
            errors.push({ path: `rtus.${i}.config.tls`, message: MQTT_PLAINTEXT_NOT_ALLOWED_MESSAGE });
          }
        }
        // F3.24a (ADR 0093 decisions 5, 6): the protocol's draft schema from the
        // code catalog checks every present config field; a protocol with no
        // adapter accepts any config. Paths only: an issue at a path a
        // hand-written check above already reported is dropped, so the
        // owner-ruled sentence is the one shown. Gated on `r.success`, so the
        // catalog lookup never sees a protocol outside the enum.
        if (r.success) {
          const reported = new Set(
            errors.filter((e) => e.path.startsWith(`rtus.${i}.config`)).map((e) => e.path),
          );
          // F3.24a review L1: `rtuTopic` falls back to `mqttTopic` when `topic` is
          // not a string, so a hand-written row at `config.topic` then reports the
          // `mqttTopic` value, and its schema issue is the same fault.
          const config = rtu.config ?? {};
          if (
            reported.has(`rtus.${i}.config.topic`) &&
            typeof config.topic !== "string" &&
            typeof config.mqttTopic === "string"
          ) {
            reported.add(`rtus.${i}.config.mqttTopic`);
          }
          const parsed = protocolCatalogEntry(r.data.protocol).draftConfigSchema.safeParse(config);
          if (!parsed.success) {
            for (const issue of parsed.error.issues) {
              // A root-level issue has an empty path; joining the segments leaves no trailing dot.
              const path = [`rtus.${i}.config`, ...issue.path].join(".");
              if (!reported.has(path)) {
                // PR 11 security review L2: an unknown key is fixed text, never the key's name.
                errors.push({ path, message: configIssueMessage(issue) });
                reported.add(path);
              }
            }
          }
        }
      });
    }

    if (d.assets) {
      d.assets.forEach((asset, i) => {
        const a = draftAssetSchema.safeParse(asset);
        if (!a.success) {
          for (const issue of a.error.issues) {
            errors.push({ path: `assets.${i}.${issue.path.join(".")}`, message: issue.message });
          }
        } else if (asset.rtuIndex >= rtuCount) {
          errors.push({
            path: `assets.${i}.rtuIndex`,
            message: "rtuIndex out of range",
          });
        }
      });
    }

    if (d.pointKeys) {
      d.pointKeys.forEach((pk, i) => {
        const p = draftPointKeySchema.safeParse(pk);
        if (!p.success) {
          for (const issue of p.error.issues) {
            errors.push({ path: `pointKeys.${i}.${issue.path.join(".")}`, message: issue.message });
          }
        }
      });
    }

    if (!d.location) {
      errors.push({ path: "location", message: "Location is required before commit" });
    }
    if (!d.rtus || d.rtus.length === 0) {
      errors.push({ path: "rtus", message: "At least one RTU is required before commit" });
    }
    if (!d.assets || d.assets.length === 0) {
      errors.push({ path: "assets", message: "At least one asset is required before commit" });
    }
  }

  /**
   * Infers the current onboarding phase from draft completeness.
   *
   * `F4.162` (D9): a type that is not in `activeLocationTypeCodes` keeps the
   * phase at `location`, as a missing one does, so the chat asks for it again.
   *
   * `F4.243` (ADR 0098 Amendment 2, B5, owner ruling Q1 "ask until
   * answered"): an open parent choice keeps it there too, and so does a
   * stored parent the commit would refuse (`parentChoiceOpen`), as a retired
   * type does, so the guided step asks again and can repair it.
   */
  inferPhase(
    draft: unknown,
    activeLocationTypeCodes: readonly string[],
    placement: PlacementContext,
    /** F4.339 (ADR 0117 decision 4): the point-key catalog (code → active); absent keeps the old gate. */
    catalog?: ReadonlyMap<string, boolean>,
  ): OnboardingPhase {
    const d =
      typeof draft === "object" && draft !== null ? (draft as OnboardingDraft) : {};
    if (!d.location?.name) {
      return "location";
    }
    // F4.157: a location with no type stays here, so the chat asks for it.
    if (
      !d.location.code ||
      !d.location.type ||
      !activeLocationTypeCodes.includes(d.location.type) ||
      d.location.latitude === undefined ||
      parentChoiceOpen(d.location, placement)
    ) {
      return "location";
    }
    if (!d.rtus || d.rtus.length === 0 || !d.rtus.every((r) => r.protocol && r.code)) {
      return "rtu";
    }
    if (d.rtus.some(needsMqttSetup)) {
      return "rtu";
    }
    if (draftNeedsPointKeys(d, catalog)) {
      return "point_keys";
    }
    if (!d.assets || d.assets.length === 0) {
      return "assets";
    }
    // F3.22 V11: a templated asset takes its points from its template, so only
    // a plain asset needs a mapping. A draft whose assets are all templated
    // reaches review with none.
    if (d.assets.some((asset) => !asset.template) && (!d.assetPoints || d.assetPoints.length === 0)) {
      return "mappings";
    }
    return "review";
  }
}

/**
 * `F4.243` (ADR 0098 Amendment 2, B4, B5) — the parent of the draft location:
 * a named parent the commit would refuse is a field error with the guard's own
 * sentence, and an open choice (the organization has an active location and
 * the key is absent) is the "required" error. `null` and a valid code add
 * nothing. The commit checks again inside its transaction (B3).
 */
function validateParentPlacement(d: OnboardingDraft, placement: PlacementContext, errors: OnboardingFieldError[]): void {
  if (!d.location) {
    return;
  }
  const problem = parentPlacementProblem(d.location.parentCode, placement);
  if (problem !== null) {
    errors.push({ path: "location.parentCode", message: problem });
  } else if (parentChoicePending(d.location, placement)) {
    errors.push({ path: "location.parentCode", message: PARENT_REQUIRED_MESSAGE });
  }
}

/**
 * `F4.162` (D9) — the `location.type` message for a type that is not active.
 * Names at most {@link echoedItems}' cap of active codes, then a count; with no
 * active code at all it says so, rather than ending on "use one of: ".
 */
function inactiveLocationTypeMessage(activeLocationTypeCodes: readonly string[]): string {
  if (activeLocationTypeCodes.length === 0) {
    return "Location type is not an active code; no location type is active";
  }
  const { shown, omitted } = echoedItems(activeLocationTypeCodes);
  const list = [...shown, moreTail(omitted)].filter(Boolean).join(", ");
  return `Location type is not an active code; use one of: ${list}`;
}

/** A list for a message, bounded by the `F4.105` echo cap. */
function echoedList(items: readonly string[]): string {
  const { shown, omitted } = echoedItems(items);
  return [...shown, moreTail(omitted)].filter(Boolean).join(", ");
}

/**
 * `F3.22` V8, V9, V10 — each draft template entry on its own: a code used once
 * in the draft (V8), each authored point key once (V8), a stock code the
 * release ships with `patterns` only on its measured points (V9), and a code
 * the organization does not hold in any version (V10, decision 6), and every
 * pattern in the shared token grammar (decision 9). A stock
 * entry's code is reported at `stockCode`, the field that carries it. A
 * template no asset uses is valid (decision 11): an upload that replaced
 * `assets[]` keeps it, and the commit still publishes it.
 *
 * `F4.196` / `F4.205` — every point key a template would import must resolve
 * at commit (`unresolvedPointKey`): an authored point's key at that point,
 * and a stock entry's point and formula keys at its `stockCode`, each named
 * once.
 */
function validateDraftTemplates(d: OnboardingDraft, ctx: ValidateTemplateContext, errors: OnboardingFieldError[]): void {
  const seen = new Set<string>();
  const declared = new Set((d.pointKeys ?? []).map((key) => key.code));
  (d.templates ?? []).forEach((entry, i) => {
    const code = draftTemplateCode(entry);
    const codePath = `templates.${i}.${isStockEntry(entry) ? "stockCode" : "code"}`;
    if (seen.has(code)) {
      errors.push({ path: codePath, message: `Template ${quoteCell(code)} appears more than once in this draft` });
    }
    seen.add(code);

    if (isStockEntry(entry)) {
      const stock = draftTemplateRef(entry, ctx);
      if (stock === null) {
        errors.push({ path: codePath, message: `${quoteCell(code)} is not a stock template this release ships` });
      } else {
        const measured = new Set(stock.points.filter((p) => p.kind === "measured").map((p) => p.pointKey));
        for (const key of Object.keys(entry.patterns ?? {})) {
          if (!measured.has(key)) {
            errors.push({
              path: `templates.${i}.patterns.${key}`,
              message: `${quoteCell(key)} is not a measured point of stock template ${quoteCell(code)}`,
            });
          }
        }
        // F4.205: the import's `assertPointKeysActive` checks the points' keys
        // and the keys their formulas name; the same rule as an authored point.
        const keys = templateRefPointKeys(stock);
        for (const key of keys) {
          const unresolved = unresolvedPointKey(key, declared, ctx.pointKeys);
          if (unresolved !== null) {
            errors.push({ path: codePath, message: `${unresolved} (stock template ${quoteCell(code)} needs it)` });
          }
        }
      }
      // Decision 9 (code review): the grammar is checked here too, not only by
      // the two tools — a `PATCH :id/draft` body reaches the commit unchecked.
      for (const [key, pattern] of Object.entries(entry.patterns ?? {})) {
        const grammar = patternGrammarProblem(pattern);
        if (grammar !== null) {
          errors.push({ path: `templates.${i}.patterns.${key}`, message: grammar });
        }
      }
    } else {
      const keys = new Set<string>();
      entry.points.forEach((point, j) => {
        if (keys.has(point.pointKey)) {
          errors.push({
            path: `templates.${i}.points.${j}.pointKey`,
            message: `Point ${quoteCell(point.pointKey)} appears more than once in template ${quoteCell(code)}`,
          });
        } else {
          const unresolved = unresolvedPointKey(point.pointKey, declared, ctx.pointKeys);
          if (unresolved !== null) {
            errors.push({ path: `templates.${i}.points.${j}.pointKey`, message: unresolved });
          }
        }
        keys.add(point.pointKey);
        const grammar = point.sourceDataKeyPattern === undefined ? null : patternGrammarProblem(point.sourceDataKeyPattern);
        if (grammar !== null) {
          errors.push({ path: `templates.${i}.points.${j}.sourceDataKeyPattern`, message: grammar });
        }
      });
    }

    const held = heldVersions(ctx, code);
    if (held.length > 0) {
      errors.push({
        path: codePath,
        message:
          `This organization already holds template ${quoteCell(code)} ` +
          `(versions: ${echoedList(held.map(String))}); choose another code`,
      });
    }
  });
}

/** The points that must resolve to a source key, or the asset cannot be built. */
function requiredMeasured(ref: TemplateRef): TemplateRef["points"] {
  return ref.points.filter((point) => point.kind === "measured" && point.required);
}

/**
 * `F3.23` / ADR 0092 decision 2 (closes `F4.119`) — each mapping row is
 * schema-checked, then the parsed rows ask `assetPointProblems`, the predicate
 * `map_point` and `map_points` ask too: the asset exists and is plain (F3.22
 * V4), the point key resolves against the draft's keys and the fleet catalog,
 * and no `(asset, point key)` or `(asset, source data key)` pair repeats. A
 * draft that passes cannot fail at commit as a `23503` or a `23505`.
 */
function validateAssetPoints(d: OnboardingDraft, ctx: ValidateTemplateContext, errors: OnboardingFieldError[]): void {
  const rows: OnboardingDraftAssetPoint[] = [];
  const at: number[] = [];
  (d.assetPoints ?? []).forEach((ap, i) => {
    const p = draftAssetPointSchema.safeParse(ap);
    if (!p.success) {
      for (const issue of p.error.issues) {
        errors.push({ path: `assetPoints.${i}.${issue.path.join(".")}`, message: issue.message });
      }
      return;
    }
    rows.push(ap);
    at.push(i);
  });
  for (const problem of assetPointProblems([], rows, d, ctx.pointKeys)) {
    errors.push({ path: `assetPoints.${at[problem.index]}.${problem.field}`, message: problem.message });
  }
}

/**
 * `F3.22` V1, V2, V3, V5, V6, V7 — each templated asset against the template
 * it names: the template resolves (V1, V2, decision 6), the domains agree (V3),
 * every required measured point has a pattern (V5, owner ruling Q1-C) that
 * resolves with the asset's variables and its own code to a non-empty key, and
 * no measured point resolves over the length limit (V6), and every variable
 * is one the template asks for (V7). An organization template must name its
 * version (decision 2). V5 and V6 read `templateSourceKeyProblem`, the
 * predicate of the instantiate core's `resolveSourceDataKey` and `planAsset`,
 * so an asset this passes is one `planAsset` can build.
 */
function validateTemplatedAssets(d: OnboardingDraft, ctx: ValidateTemplateContext, errors: OnboardingFieldError[]): void {
  (d.assets ?? []).forEach((asset, i) => {
    if (!asset.template) {
      return;
    }
    const resolved = resolveTemplateForAsset(d, asset.template, ctx);
    if ("problem" in resolved) {
      errors.push({ path: `assets.${i}.template.${resolved.field}`, message: resolved.problem });
      return;
    }
    const ref = resolved.ref;
    const code = quoteCell(ref.code);
    if (resolved.source === "organization" && asset.template.version === undefined) {
      // Decision 2 (code review): an organization template is pinned, so the
      // draft hash binds one immutable version. Unpinned, a version published
      // between the proposal and the confirm would be the one the commit builds.
      errors.push({
        path: `assets.${i}.template.version`,
        message: `Template ${code} is an organization template; name the version to build from (the highest published is ${ref.version})`,
      });
    }
    if (asset.domain !== ref.domain) {
      errors.push({
        path: `assets.${i}.domain`,
        message: `Template ${code} is in domain ${quoteCell(ref.domain)}; an asset built from it must be in the same domain`,
      });
    }

    const required = requiredMeasured(ref);
    const missingPattern = required.find((point) => point.sourceDataKeyPattern === null);
    if (missingPattern !== undefined) {
      errors.push({
        path: `assets.${i}.template`,
        message:
          `Template ${code} has no source-key pattern for its required point ${quoteCell(missingPattern.pointKey)}; ` +
          "give that point a pattern before this asset can be built",
      });
    }

    const vars = asset.template.sourceDataKeyVars ?? {};
    const problem = templateSourceKeyProblem(ref, vars, asset.code);
    if (problem !== null) {
      errors.push({ path: `assets.${i}.template.sourceDataKeyVars`, message: templateSourceKeyMessage(code, problem) });
    }

    const variables = templateVariables(ref);
    for (const key of Object.keys(vars)) {
      if (!variables.includes(key)) {
        errors.push({
          path: `assets.${i}.template.sourceDataKeyVars`,
          message:
            `${quoteCell(key)} is not a variable of template ${code}; ` +
            (variables.length === 0 ? "it has no variables" : `its variables are: ${echoedList(variables)}`),
        });
      }
    }
  });
}
