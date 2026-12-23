import { BadRequestException, ConflictException } from "@nestjs/common";
import type pg from "pg";
import { expect } from "vitest";

import { mimicLayoutDtoSchema } from "@bms/shared";
import type { CreateMimicLayoutBody, JwtPayload, MimicClassicDrawing, MimicLayoutDto, PutMimicLayoutBody } from "@bms/shared";

import { CLASSIC_UNIT_REMOVED_MESSAGE, CLASSIC_UNREADABLE_MESSAGE, MimicLayoutsService } from "./mimic-layouts.service";

/**
 * `F4.427` / ADR 0145 (proposed) — a classic drawing on `MimicLayoutsService`'s write and read paths,
 * against a real database and real row security. `mimic-layouts.service.classic.integration.test.ts`
 * is the Vitest entry point (ADR 0014) and owns the pools and the cleanup.
 */
export type ClassicCtx = {
  service: MimicLayoutsService;
  /** Superuser pool: reads the rows behind the service's back. */
  ownerPool: pg.Pool;
  orgId: string;
  globalAdmin: JwtPayload;
  /** An organization admin of another organization. */
  otherOrgAdmin: JwtPayload;
  slug: (suffix: string) => string;
  track: (id: string) => void;
};

const DRAWING: MimicClassicDrawing = {
  canvas: { x: 0, y: 54, w: 720, h: 480 },
  palette: "customer",
  bindings: [{ kind: "drive", name: "pump", run: { point: "pump_status" }, local: { point: "remote_selected", on: 0 } }],
  items: [
    { type: "equipment", key: "p1", art: "submersible_pump", x: 10, y: 60, w: 30, h: 60, label: "P-1", source: { unit: "pump" }, state: "pump" },
    { type: "plate", key: "lt", x: 100, y: 60, w: 84, tag: "LT-1", source: { unit: "tank", member: 1 }, rows: [{ point: "level_m", unit: "m", decimals: 2 }], lamps: ["L", "HH"] },
  ],
  pipes: [{ key: "line", medium: "process", points: [{ x: 40, y: 80 }, { x: 90, y: 80 }, { x: 90, y: 200 }], arrow: true, flow: { source: { unit: "pump" }, state: "pump" } }],
};

const unit = (key: string, x: number): CreateMimicLayoutBody["nodes"][number] => ({ key, kind: "unit", symbol: "unit", label: key, roleCode: "pump", x, y: 0, w: 10, h: 10 });
const bodyOf = (ctx: ClassicCtx, slug: string, over: Partial<CreateMimicLayoutBody> = {}): CreateMimicLayoutBody => ({
  organizationId: ctx.orgId,
  name: `F4.427 ${slug}`,
  slug,
  canvasW: 120,
  canvasH: 80,
  symbolLibraries: ["core"],
  nodes: [unit("pump", 0), unit("tank", 20)],
  pipes: [],
  ...over,
});
const putOf = (body: CreateMimicLayoutBody, version: number): PutMimicLayoutBody => {
  const { organizationId: _org, ...rest } = body;
  return { ...rest, version };
};
async function create(ctx: ClassicCtx, suffix: string, classic: MimicClassicDrawing | undefined = DRAWING): Promise<MimicLayoutDto> {
  const dto = await ctx.service.create(ctx.globalAdmin, bodyOf(ctx, ctx.slug(suffix), classic === undefined ? {} : { classic }));
  ctx.track(dto.id);
  return dto;
}
const read = async (ctx: ClassicCtx, id: string): Promise<MimicLayoutDto> => mimicLayoutDtoSchema.parse(await ctx.service.get(ctx.globalAdmin, id));
const rejection = async (promise: Promise<unknown>): Promise<unknown> => {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  throw new Error("expected the call to be refused, and it succeeded");
};

/** CD1 — a create and a PUT store the whole drawing, and a GET reads it back unchanged. */
export async function assertADrawingRoundTrips(ctx: ClassicCtx): Promise<void> {
  const dto = await create(ctx, "cd1");
  expect((await read(ctx, dto.id)).classic).toEqual(DRAWING);
  const moved: MimicClassicDrawing = { ...DRAWING, palette: "product", items: DRAWING.items.slice(0, 1) };
  await ctx.service.replace(ctx.globalAdmin, dto.id, putOf(bodyOf(ctx, dto.slug, { classic: moved }), 1));
  const after = await read(ctx, dto.id);
  expect([after.classic, after.version]).toEqual([moved, 2]);
}

/** CD2 — absent keeps the stored drawing, `null` clears it, and a card layout answers no `classic` key. */
export async function assertAbsentKeepsAndNullClears(ctx: ClassicCtx): Promise<void> {
  const dto = await create(ctx, "cd2");
  await ctx.service.replace(ctx.globalAdmin, dto.id, putOf(bodyOf(ctx, dto.slug), 1));
  expect((await read(ctx, dto.id)).classic).toEqual(DRAWING);
  await ctx.service.replace(ctx.globalAdmin, dto.id, putOf(bodyOf(ctx, dto.slug, { classic: null }), 2));
  expect("classic" in (await read(ctx, dto.id))).toBe(false);
  const { rows } = await ctx.ownerPool.query("SELECT classic IS NULL AS cleared FROM bms.mimic_layouts WHERE id = $1", [dto.id]);
  expect(rows).toEqual([{ cleared: true }]);
}

/** CD3 — a save that names no drawing cannot take away a unit the stored one reads, and writes nothing. */
export async function assertAKeptDrawingKeepsItsUnits(ctx: ClassicCtx): Promise<void> {
  const dto = await create(ctx, "cd3");
  const err = await rejection(ctx.service.replace(ctx.globalAdmin, dto.id, putOf(bodyOf(ctx, dto.slug, { nodes: [unit("pump", 0)] }), 1)));
  expect(err).toBeInstanceOf(BadRequestException);
  expect((err as Error).message).toBe(CLASSIC_UNIT_REMOVED_MESSAGE);
  const after = await read(ctx, dto.id);
  expect([after.version, after.nodes.length]).toEqual([1, 2]);
}

/** CD4 — a stale version is the same 409 as on a card layout, and the stored drawing stands. */
export async function assertAStaleVersionIsAConflict(ctx: ClassicCtx): Promise<void> {
  const dto = await create(ctx, "cd4");
  await ctx.service.replace(ctx.globalAdmin, dto.id, putOf(bodyOf(ctx, dto.slug), 1));
  const err = await rejection(ctx.service.replace(ctx.globalAdmin, dto.id, putOf(bodyOf(ctx, dto.slug, { classic: null }), 1)));
  expect(err).toBeInstanceOf(ConflictException);
  expect((await read(ctx, dto.id)).classic).toEqual(DRAWING);
}

/** CD5 — another organization's admin can neither read nor write it. */
export async function assertAnotherOrganizationIsRefused(ctx: ClassicCtx): Promise<void> {
  const dto = await create(ctx, "cd5");
  await rejection(ctx.service.get(ctx.otherOrgAdmin, dto.id));
  await rejection(ctx.service.replace(ctx.otherOrgAdmin, dto.id, putOf(bodyOf(ctx, dto.slug, { classic: null }), 1)));
  expect((await read(ctx, dto.id)).classic).toEqual(DRAWING);
}

/** CD6 — the audit row counts the drawing's items, and says nothing when a save says nothing. */
export async function assertTheAuditCountsTheItems(ctx: ClassicCtx): Promise<void> {
  const dto = await create(ctx, "cd6");
  await ctx.service.replace(ctx.globalAdmin, dto.id, putOf(bodyOf(ctx, dto.slug), 1));
  await ctx.service.replace(ctx.globalAdmin, dto.id, putOf(bodyOf(ctx, dto.slug, { classic: null }), 2));
  const { rows } = await ctx.ownerPool.query<{ payload: Record<string, unknown> }>("SELECT payload FROM bms.audit_log WHERE entity_id = $1 ORDER BY created_at", [dto.id]);
  const texts = rows.map((r) => /"classicItems":\s*(\d+|null)/.exec(JSON.stringify(r.payload))?.[1] ?? "absent");
  expect(texts).toEqual(["2", "absent", "null"]);
}

/** CD7 — a stored drawing the contract refuses is never kept unseen: a save says so, and `null` removes it. */
export async function assertAnUnreadableDrawingIsNotKeptUnseen(ctx: ClassicCtx): Promise<void> {
  const dto = await create(ctx, "cd7");
  await ctx.ownerPool.query(`UPDATE bms.mimic_layouts SET classic = '{"palette":"old"}'::jsonb WHERE id = $1`, [dto.id]);
  const unread = await read(ctx, dto.id);
  expect(["classic" in unread, unread.classicUnreadable]).toEqual([false, true]);
  const err = await rejection(ctx.service.replace(ctx.globalAdmin, dto.id, putOf(bodyOf(ctx, dto.slug), 1)));
  expect((err as Error).message).toBe(CLASSIC_UNREADABLE_MESSAGE);
  expect((await ctx.service.replace(ctx.globalAdmin, dto.id, putOf(bodyOf(ctx, dto.slug, { classic: null }), 1))).version).toBe(2);
}

/** CD8 — the list answers the layout and no drawing. */
export async function assertTheListCarriesNoDrawing(ctx: ClassicCtx): Promise<void> {
  const dto = await create(ctx, "cd8");
  const row = (await ctx.service.list(ctx.globalAdmin)).items.find((item) => item.id === dto.id);
  expect([row?.name, row?.unitCount]).toEqual([dto.name, 2]);
  expect(row).not.toHaveProperty("classic");
}
