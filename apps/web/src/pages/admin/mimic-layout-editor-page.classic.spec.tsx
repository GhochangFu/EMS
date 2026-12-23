import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, vi } from "vitest";

import {
  MIMIC_SYMBOL_LIBRARIES,
  type MimicClassicDrawing,
  type MimicClassicEquipment,
  type MimicLayoutDto,
  type MimicSymbolLibrariesResponse,
  type OrganizationsListResponse,
  type VocabulariesResponse,
} from "@bms/shared";
import { MIMIC_LAYOUT_STALE_MESSAGE } from "@bms/shared/contracts";

import * as orgApi from "../../api/admin/organizations";
import * as pointKeyApi from "../../api/admin/point-keys";
import * as copilotApi from "../../api/copilot";
import * as api from "../../api/mimic-layouts";
import type { MimicLayoutWriteBody } from "../../api/mimic-layouts";
import * as librariesApi from "../../api/mimic-symbol-libraries";
import * as systemStatusApi from "../../api/system-status";
import * as vocabApi from "../../api/vocabularies";
import { OPERATIONAL } from "../../components/system-status-indicator.spec";
import { ApiError } from "../../lib/api-error";
import { startFromTemplate } from "../../lib/mimic-classic-editor";
import { CLASSIC_TEMPLATE } from "../../lib/mimic-classic-template";
import { emptyEditorLayout } from "../../lib/mimic-editor";
import type { AuthUser } from "../../stores/auth-store";
import { MimicLayoutEditorPage, STALE_LAYOUT_BANNER } from "./mimic-layout-editor-page";

/**
 * `F4.427` / ADR 0145 (proposed) — the layout editor page with a classic drawing: start one, save it,
 * open it again, and the version conflict. The card editor's own claims stay in
 * `mimic-layout-editor-page.spec.tsx`, unedited. Entry: `mimic-layout-editor-page.classic.test.tsx`.
 */
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const LAYOUT_ID = "11111111-1111-4111-8111-111111111111";
const USER = { id: "u1", email: "a@bms.local", displayName: "A", role: "organization_admin" } as unknown as AuthUser;
const VIEW = CLASSIC_TEMPLATE[0];

/** The first sample view as a stored layout. */
function storedDto(version: number, classic?: MimicClassicDrawing | null): MimicLayoutDto {
  if (VIEW === undefined) throw new Error("no sample view");
  const layout = startFromTemplate({ ...emptyEditorLayout(), name: "Plant", slug: "plant" }, VIEW, new Set(Object.values(VIEW.roles)));
  return {
    id: LAYOUT_ID,
    organizationId: ORG_ID,
    name: layout.name,
    slug: layout.slug,
    canvasW: layout.canvasW,
    canvasH: layout.canvasH,
    version,
    symbolLibraries: ["core"],
    nodes: [...layout.nodes],
    pipes: [],
    orgSymbols: [],
    ...(classic === null ? {} : { classic: classic ?? VIEW.drawing }),
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
  };
}

function open(path = `/admin/mimic-layouts/${LAYOUT_ID}`, stored: MimicLayoutDto = storedDto(4)) {
  vi.spyOn(systemStatusApi, "fetchSystemStatus").mockResolvedValue(OPERATIONAL);
  vi.spyOn(copilotApi, "fetchCopilotStatus").mockResolvedValue({ available: false, configured: false });
  vi.spyOn(librariesApi, "fetchMimicSymbolLibraries").mockResolvedValue({
    global: MIMIC_SYMBOL_LIBRARIES.map((l) => ({ code: l.code, label: l.label, style: l.style, licence: l.licence, active: true, enabled: true, inactiveSymbolKeys: [] })),
    organization: [],
  } satisfies MimicSymbolLibrariesResponse);
  vi.spyOn(vocabApi, "fetchVocabularies").mockResolvedValue({
    assetRoles: Object.values(VIEW?.roles ?? {}).map((code, sortOrder) => ({ code, label: code, sortOrder, active: true })),
  } as unknown as VocabulariesResponse);
  vi.spyOn(orgApi, "fetchAdminOrganizations").mockResolvedValue({ items: [{ id: ORG_ID, code: "ORG", name: "Org", active: true }] } as unknown as OrganizationsListResponse);
  vi.spyOn(pointKeyApi, "fetchAdminPointKeys").mockResolvedValue({ items: [] });
  vi.spyOn(api, "fetchMimicLayouts").mockResolvedValue({ items: [] });
  const fetchOne = vi.spyOn(api, "fetchMimicLayout").mockResolvedValue(stored);
  // The API answers what it stored: the body's drawing, or the kept one, or none.
  const answer = (body: MimicLayoutWriteBody, version: number): MimicLayoutDto =>
    storedDto(version, body.classic === undefined ? (stored.classic ?? null) : body.classic);
  const create = vi.spyOn(api, "createMimicLayout").mockImplementation((body) => Promise.resolve(answer(body, 1)));
  const replace = vi.spyOn(api, "replaceMimicLayout").mockImplementation((_id, body) => Promise.resolve(answer(body, body.version + 1)));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin/mimic-layouts/new" element={<MimicLayoutEditorPage user={USER} />} />
          <Route path="/admin/mimic-layouts/:layoutId" element={<MimicLayoutEditorPage user={USER} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { create, replace, fetchOne };
}

async function save(): Promise<void> {
  const button = await screen.findByRole("button", { name: "Save" });
  await waitFor(() => expect(button).toBeEnabled());
  await waitFor(() => expect(button).not.toHaveAttribute("aria-disabled"));
  await userEvent.click(button);
}
async function hit(key: string): Promise<HTMLElement> {
  await screen.findByTestId("classic-editor-canvas");
  const el = screen.getAllByTestId("classic-editor-hit").find((e) => e.getAttribute("data-item-key") === key);
  if (el === undefined) throw new Error(`no hit area for ${key}`);
  return el;
}
const firstPump = (): MimicClassicEquipment => VIEW?.drawing.items.find((i) => i.type === "equipment" && i.art === "submersible_pump") as MimicClassicEquipment;

/** A sample view started on a new layout is POSTed with its units, and opens as a classic drawing. */
export async function aSampleViewIsSavedAsANewLayout(): Promise<void> {
  const { create } = open("/admin/mimic-layouts/new");
  const start = await screen.findByRole("button", { name: "Start from sample view" });
  await waitFor(() => expect(start).toBeEnabled());
  await userEvent.click(start);
  await save();
  await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  const body = create.mock.calls[0]?.[0];
  expect(body).toMatchObject({ organizationId: ORG_ID, classic: VIEW?.drawing });
  expect(body?.nodes.map((n) => n.roleCode)).toEqual(Object.values(VIEW?.roles ?? {}));
  expect(await screen.findByTestId("classic-editor-canvas")).toBeInTheDocument();
}

/** Open, save, reopen: the drawing comes back exactly as it was stored. */
export async function openAndSaveLosesNothing(): Promise<void> {
  const { replace } = open();
  await screen.findByTestId("classic-editor-canvas");
  await save();
  await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
  expect(replace.mock.calls[0]?.[1]).toMatchObject({ version: 4, classic: VIEW?.drawing });
  await save();
  await waitFor(() => expect(replace).toHaveBeenCalledTimes(2));
  expect(replace.mock.calls[1]?.[1].version).toBe(5);
}

export async function anArrowKeyMovesTheSelectedItemAndIsSaved(): Promise<void> {
  const { replace } = open();
  const pump = firstPump();
  fireEvent.pointerDown(await hit(pump.key));
  fireEvent.keyDown(window, { key: "ArrowRight", shiftKey: true });
  await save();
  await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
  const sent = replace.mock.calls[0]?.[1].classic?.items.find((i) => i.key === pump.key);
  expect(sent).toMatchObject({ x: pump.x + 10, y: pump.y });
}

export async function deleteAndUndoWorkFromTheKeyboard(): Promise<void> {
  open();
  const { key } = firstPump();
  fireEvent.pointerDown(await hit(key));
  fireEvent.keyDown(window, { key: "Delete" });
  await waitFor(() => expect(document.querySelector(`[data-testid="classic-editor-hit"][data-item-key="${key}"]`)).toBeNull());
  fireEvent.keyDown(window, { key: "z", ctrlKey: true });
  expect(await hit(key)).toBeInTheDocument();
}

/** A Delete typed in a field edits the field, never the drawing. */
export async function aKeyInAFieldLeavesTheDrawingAlone(): Promise<void> {
  open();
  const { key } = firstPump();
  fireEvent.pointerDown(await hit(key));
  fireEvent.keyDown(await screen.findByLabelText("Label"), { key: "Delete" });
  expect(await hit(key)).toBeInTheDocument();
}

/** Going back to cards is saved as `null`, which clears the stored drawing; absent would keep it. */
export async function backToCardsClearsTheStoredDrawing(): Promise<void> {
  const { replace } = open();
  await userEvent.click(await screen.findByRole("button", { name: "Back to unit cards" }));
  expect(screen.queryByTestId("classic-editor-canvas")).toBeNull();
  await save();
  await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
  expect(replace.mock.calls[0]?.[1].classic).toBeNull();
}

/** A layout that never had a drawing is saved with no word about one. */
export async function aCardLayoutIsSavedAsBefore(): Promise<void> {
  const { replace } = open(undefined, storedDto(4, null));
  await screen.findByRole("button", { name: "Blank classic drawing" });
  await save();
  await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
  expect(replace.mock.calls[0]?.[1]).not.toHaveProperty("classic");
}

export async function aVersionConflictShowsTheReloadBanner(): Promise<void> {
  const { replace, fetchOne } = open();
  replace.mockRejectedValue(new ApiError(JSON.stringify({ message: MIMIC_LAYOUT_STALE_MESSAGE, statusCode: 409 }), 409));
  await screen.findByTestId("classic-editor-canvas");
  await save();
  expect(await screen.findByText(STALE_LAYOUT_BANNER)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Reload" }));
  await waitFor(() => expect(screen.queryByText(STALE_LAYOUT_BANNER)).toBeNull());
  expect(fetchOne).toHaveBeenCalledTimes(2);
  expect(await screen.findByTestId("classic-editor-canvas")).toBeInTheDocument();
}
