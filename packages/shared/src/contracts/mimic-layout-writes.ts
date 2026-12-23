import { z } from "zod";

import { CATALOG_CODE_MESSAGE, CATALOG_CODE_PATTERN } from "../constants";
import { isOrgLibraryKey, libraryOfSymbol, mimicSymbolLibrary } from "../mimic-symbol-libraries";
import { MIMIC_HEADLINE_POINTS } from "./mimic";
import { mimicClassicDrawingSchema, mimicClassicPointKeys } from "./mimic-classic";
import {
  MIMIC_LAYOUT_BOUNDS,
  MIMIC_LAYOUT_NODE_KEY,
  MIMIC_LAYOUT_SLUG,
  mimicLayoutNodeKindSchema,
  mimicPanelToneSchema,
  mimicSymbolLibrarySelectionSchema,
  mimicSymbolSchema,
} from "./mimic-layouts";

/**
 * `F3.32c` / ADR 0081 decisions 1–3 — the `POST` and `PUT
 * /api/v1/mimic-layouts` bodies (plan U2). `F3.87` PR 1 (ADR 0101 decision 17,
 * ADR 0030) moved them here from `apps/api/src/mimic-layouts/mimic-layouts.schema.ts`
 * unchanged, so the web editor and the copilot catalog state a write body from
 * the schema that enforces it. The vocabularies and the bounds are imported
 * from `./mimic-layouts`, never restated; migration `0088`'s
 * CHECKs restate the same literals and `tests/f3.32c-mimic-layouts-schema.test.ts`
 * compares them.
 *
 * Nodes and pipes are named by `key`, never by id (plan D5): a save replaces
 * every node, so an id would not survive it.
 *
 * What the database cannot see is checked here: containment in the layout's
 * own canvas (a CHECK cannot read the parent row), unique keys and pipe ends
 * before any row is written, so a bad body answers 400 with a path rather than
 * a constraint name.
 */

/**
 * `F3.74` (plan D3b) / `F3.80` (ADR 0101) — the database refused a fan-out, source or switching
 * flag on a panel or label. Names no node, no layout and no constraint.
 */
export const MIMIC_LAYOUT_FLAGS_MESSAGE = "Only a unit carries a fan-out, source or switching flag";

const { canvasW, canvasH, z: zBounds, maxNodes, maxPipes } = MIMIC_LAYOUT_BOUNDS;

/**
 * One node. `symbol`, `roleCode` and `tone` are optional, and the per-kind
 * rule says which a kind carries — the `_kind_fields_check` of migration
 * `0088`, stated here first so the caller gets a path.
 */
export const mimicLayoutWriteNodeSchema = z
  .object({
    key: z.string().regex(MIMIC_LAYOUT_NODE_KEY),
    kind: mimicLayoutNodeKindSchema,
    symbol: mimicSymbolSchema.nullish(),
    label: z.string().trim().min(1).max(64),
    roleCode: z.string().min(1).max(64).nullish(),
    tone: mimicPanelToneSchema.nullish(),
    x: z.number().int().min(0).max(canvasW.max - 1),
    y: z.number().int().min(0).max(canvasH.max - 1),
    w: z.number().int().min(1).max(canvasW.max),
    h: z.number().int().min(1).max(canvasH.max),
    z: z.number().int().min(zBounds.min).max(zBounds.max).optional(),
    /**
     * `F3.74` (plan D3b, ADR 0088 Amendment 1 OQ3b) — a unit that draws every member of its
     * role, and a unit the energy walk starts from. Absent is `false`: a save replaces every
     * node, so an absent flag clears a stored one. Migration `0097`'s
     * `mimic_layout_nodes_flags_units_check` restates the units-only rule.
     */
    fanOut: z.boolean().optional(),
    isSource: z.boolean().optional(),
    /**
     * `F3.80` (ADR 0101) — a unit that gates the energised walk. Absent is `false` on the same
     * replace-all rule. Migration `0109`'s `mimic_layout_nodes_switching_units_check` restates
     * the units-only rule.
     */
    isSwitching: z.boolean().optional(),
    /**
     * `F4.307` / ADR 0081 Amendment 1 (plan C1) — a roled unit's ordered point list, at most
     * `MIMIC_HEADLINE_POINTS` catalog codes, each once. Absent is `[]` on the replace-all rule:
     * an absent list clears a stored one. Whether each code is an active catalog key is the
     * service's check; migration `0124` holds units only and the `ord` bound.
     */
    pointKeys: z
      .array(z.string().min(1).max(128).regex(CATALOG_CODE_PATTERN, CATALOG_CODE_MESSAGE))
      .max(MIMIC_HEADLINE_POINTS)
      .optional(),
  })
  .strict()
  .superRefine((node, ctx) => {
    const refuse = (path: string, message: string): void => {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    };
    const listed = node.pointKeys ?? [];
    listed.forEach((code, index) => {
      if (listed.indexOf(code) !== index) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["pointKeys", index], message: "A point is listed twice" });
      }
    });
    if (listed.length > 0 && (node.kind !== "unit" || node.roleCode == null)) {
      refuse("pointKeys", node.kind === "unit" ? "A unit with no role lists no points" : `A ${node.kind} lists no points`);
    }
    if (node.kind !== "unit") {
      if (node.fanOut === true) refuse("fanOut", `A ${node.kind} carries no fan-out flag`);
      if (node.isSource === true) refuse("isSource", `A ${node.kind} carries no source flag`);
      if (node.isSwitching === true) refuse("isSwitching", `A ${node.kind} carries no switching flag`);
    }
    if (node.kind === "unit") {
      if (node.symbol == null) refuse("symbol", "A unit needs a symbol");
      if (node.tone != null) refuse("tone", "A unit carries no tone");
      return;
    }
    if (node.symbol != null) refuse("symbol", `A ${node.kind} carries no symbol`);
    if (node.roleCode != null) refuse("roleCode", `A ${node.kind} carries no role`);
    if (node.kind === "panel" && node.tone == null) refuse("tone", "A panel needs a tone");
    if (node.kind === "label" && node.tone != null) refuse("tone", "A label carries no tone");
  })
  .describe(
    "A unit needs a symbol and carries no tone; a panel needs a tone and carries no symbol " +
      "or role; a label carries none of the three. Only a unit may set fanOut, isSource or isSwitching. " +
      `Only a unit with a role may list pointKeys: at most ${MIMIC_HEADLINE_POINTS} point-key codes, each once, in display order.`,
  );

/** One pipe, between two unit keys of the same body. */
export const mimicLayoutWritePipeSchema = z
  .object({
    fromKey: z.string().regex(MIMIC_LAYOUT_NODE_KEY),
    toKey: z.string().regex(MIMIC_LAYOUT_NODE_KEY),
  })
  .strict();

/** The fields a create and a replace share. Spread into each `z.object`, not composed. */
const layoutFields = {
  name: z.string().trim().min(1).max(120),
  slug: z.string().regex(MIMIC_LAYOUT_SLUG),
  canvasW: z.number().int().min(canvasW.min).max(canvasW.max),
  canvasH: z.number().int().min(canvasH.min).max(canvasH.max),
  nodes: z.array(mimicLayoutWriteNodeSchema).max(maxNodes),
  pipes: z.array(mimicLayoutWritePipeSchema).max(maxPipes),
  /**
   * `F3.32e` / ADR 0084 decision 8 — the libraries the layout draws from. An absent list is
   * `["core"]` (plan ruling R2); `core` is not mandatory (R3). Migration `0090`'s cardinality
   * CHECK restates `.min(1)`. `F3.32f` slice 3 (ADR 0086 decision 2): a selection is a global code
   * or `org.<code>`; whether that organization library exists is the service's check.
   */
  symbolLibraries: z.array(mimicSymbolLibrarySelectionSchema).min(1).default(["core"]),
  /**
   * `F4.427` (ADR 0145, proposed) — the classic drawing. `null` clears it. An ABSENT field keeps the
   * stored one, unlike every field above: a client that does not know the field (the copilot reads
   * and writes nodes and pipes only) must not delete a drawing by saving a label.
   */
  classic: mimicClassicDrawingSchema.nullable().optional(),
};

type LayoutBody = {
  canvasW: number;
  canvasH: number;
  symbolLibraries: readonly string[];
  nodes: Array<{ key: string; kind: string; symbol?: string | null; x: number; y: number; w: number; h: number }>;
  pipes: Array<{ fromKey: string; toKey: string }>;
  classic?: z.infer<typeof mimicClassicDrawingSchema> | null;
};

/**
 * The whole-body rules: unique keys, pipe ends that are unit keys of this
 * body, no pipe from a unit to itself, no pipe twice, every node inside
 * the layout's own canvas, no library listed twice, and every unit's symbol
 * from a library the layout chose (`F3.32e`, ADR 0084 decision 8).
 */
function refineLayoutBody(body: LayoutBody, ctx: z.RefinementCtx): void {
  body.symbolLibraries.forEach((code, index) => {
    if (body.symbolLibraries.indexOf(code) !== index) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["symbolLibraries", index],
        message: `Library "${code}" is listed twice`,
      });
    }
  });
  // An empty list is already refused by `.min(1)`, and Zod still runs this refine on it: checking
  // the units against no library would add an issue on every unit for that one mistake.
  const chosen = new Set(body.symbolLibraries);
  const kinds = new Map<string, string>();
  body.nodes.forEach((node, index) => {
    if (kinds.has(node.key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["nodes", index, "key"],
        message: `Node key "${node.key}" is used twice`,
      });
    }
    kinds.set(node.key, node.kind);
    if (node.kind === "unit" && node.symbol != null && chosen.size > 0) {
      const library = libraryOfSymbol(node.symbol);
      if (!chosen.has(library)) {
        // `F3.32f` slice 3: an organization key answers `org.<code>`, which the static registry
        // does not hold; the message names it as it stands.
        const libraryName = isOrgLibraryKey(library) ? library : mimicSymbolLibrary(library).label;
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["nodes", index, "symbol"],
          message: `Symbol "${node.symbol}" belongs to the ${libraryName} library, which this layout did not choose`,
        });
      }
    }
    if (node.x + node.w > body.canvasW || node.y + node.h > body.canvasH) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["nodes", index],
        message: `Node "${node.key}" lies outside the ${body.canvasW} x ${body.canvasH} canvas`,
      });
    }
  });

  const seen = new Set<string>();
  body.pipes.forEach((pipe, index) => {
    for (const end of ["fromKey", "toKey"] as const) {
      if (kinds.get(pipe[end]) !== "unit") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pipes", index, end],
          message: `A pipe joins two units; "${pipe[end]}" is not a unit of this layout`,
        });
      }
    }
    if (pipe.fromKey === pipe.toKey) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pipes", index],
        message: "A pipe cannot join a unit to itself",
      });
    }
    const id = `${pipe.fromKey}\u0000${pipe.toKey}`;
    if (seen.has(id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pipes", index],
        message: `The pipe from "${pipe.fromKey}" to "${pipe.toKey}" is listed twice`,
      });
    }
    seen.add(id);
  });

  // `F4.427`: every unit the drawing reads is a unit of this layout. It may still wait for its role
  // (a drawing started from a sample view): it reads "no data" until it has one.
  if (body.classic == null) return;
  const units = new Set(body.nodes.flatMap((node) => (node.kind === "unit" ? [node.key] : [])));
  for (const unit of mimicClassicPointKeys(body.classic).keys()) {
    if (!units.has(unit)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["classic"],
        message: `The drawing reads "${unit}", which is not a unit of this layout`,
      });
    }
  }
}

const LAYOUT_BODY_RULES =
  "Node keys are unique; every node lies inside canvasW x canvasH; a pipe joins two " +
  "different unit keys of this body, and appears once; symbolLibraries names each library " +
  "once, and every unit's symbol belongs to one of them. A classic drawing reads only units of " +
  "this layout; an absent `classic` keeps the stored drawing and null clears it.";

/** `POST /api/v1/mimic-layouts`. `organizationId` names the owner (owner ruling OQ3). */
export const createMimicLayoutBodySchema = z
  .object({
    organizationId: z.string().uuid(),
    ...layoutFields,
  })
  .strict()
  .superRefine(refineLayoutBody)
  .describe(LAYOUT_BODY_RULES);

/** `PUT /api/v1/mimic-layouts/:id` — the whole layout, plus the version it was loaded at. */
export const putMimicLayoutBodySchema = z
  .object({
    version: z.number().int().min(1),
    ...layoutFields,
  })
  .strict()
  .superRefine(refineLayoutBody)
  .describe(LAYOUT_BODY_RULES);

export type MimicLayoutWriteNode = z.infer<typeof mimicLayoutWriteNodeSchema>;
export type MimicLayoutWritePipe = z.infer<typeof mimicLayoutWritePipeSchema>;
export type CreateMimicLayoutBody = z.infer<typeof createMimicLayoutBodySchema>;
export type PutMimicLayoutBody = z.infer<typeof putMimicLayoutBodySchema>;
