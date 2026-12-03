import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, vi } from "vitest";

import { BACNET_INSTANCE_MAX, bacnetPointSchema, bacnetPointsSchema } from "@bms/shared";
import type { BacnetDeviceProfileDto, DeviceProfileDto } from "@bms/shared/contracts";

import { DeviceProfileEditor } from "./device-profile-editor";
import { bacnetProfile, ORG_ID, point, profile, register, stubWire, type WireCall } from "./device-profile-test-fixtures";

/**
 * `F1.3` (ADR 0143 decisions 12–13, plan T8.1) — the device profile editor on a
 * BACnet profile, rendered. Assertions live here;
 * `device-profile-editor-bacnet.test.tsx` is the Vitest entry point with the
 * jsdom docblock (ADR 0042). The Modbus editor's cases stay in
 * `device-profile-editor.spec.tsx`, unchanged.
 *
 * Every request is read on the wire (`stubWire`). Each row message expected
 * here is read from the shared schema itself (`bacnetPointSchema`,
 * `bacnetPointsSchema`), so a reworded message cannot pass with a stale copy.
 */

const PROFILE_ID = "55555555-5555-4555-8555-555555555555";

const BASE: BacnetDeviceProfileDto = bacnetProfile({
  id: PROFILE_ID,
  code: "ahu_controller",
  version: 2,
  registers: [
    point({ sourceKey: "supply_temp", objectInstance: 1, unit: "degC" }),
    point({ sourceKey: "fan_status", objectType: "binary-input", objectInstance: 4 }),
  ],
});

/** The shared point schema's own message for an instance above the 22-bit bound. */
function instanceTooHighMessage(): string {
  const parsed = bacnetPointSchema.shape.objectInstance.safeParse(BACNET_INSTANCE_MAX + 1);
  if (parsed.success) throw new Error("the shared schema admits an instance above the bound");
  return parsed.error.issues[0]?.message ?? "";
}

/** The shared list schema's own message for two points on one object. */
function sameObjectMessage(): string {
  const parsed = bacnetPointsSchema.safeParse([
    { sourceKey: "a", objectType: "analog-input", objectInstance: 1 },
    { sourceKey: "b", objectType: "analog-input", objectInstance: 1 },
  ]);
  if (parsed.success) throw new Error("the shared schema admits two points on one object");
  return parsed.error.issues[0]?.message ?? "";
}

type EditorTarget = { base: DeviceProfileDto } | { base: null; protocol: "modbus_tcp" | "bacnet" };

function renderEditor(target: EditorTarget, handlers: { onClose?: () => void } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DeviceProfileEditor
        organizationId={ORG_ID}
        {...target}
        onClose={handlers.onClose ?? (() => undefined)}
        onReload={() => undefined}
      />
    </QueryClientProvider>,
  );
}

/** The `<tbody>` of one point row, 1-based as on screen. */
function row(n: number): HTMLElement {
  const found = document.querySelector<HTMLElement>(`[data-point-row="${n}"]`);
  if (!found) throw new Error(`no point row ${n}`);
  return found;
}

function rowCount(): number {
  return document.querySelectorAll("[data-point-row]").length;
}

function writes(calls: readonly WireCall[]): WireCall[] {
  return calls.filter((call) => call.method !== "GET");
}

function savedReply(call: WireCall) {
  return call.method === "POST"
    ? { status: 201, body: { ...BASE, id: "66666666-6666-4666-8666-666666666666", version: 3 } }
    : undefined;
}

/** B1 — Add, edit and Remove change the point list Save sends, in order, as a BACnet body. */
export async function addsEditsAndRemovesAPointRow(): Promise<void> {
  const calls = stubWire(savedReply);
  const onClose = vi.fn();
  const user = userEvent.setup();
  renderEditor({ base: BASE }, { onClose });
  expect(rowCount()).toBe(2);
  expect(document.querySelectorAll("[data-register-row]")).toHaveLength(0);

  await user.click(screen.getByRole("button", { name: "Add point" }));
  expect(rowCount()).toBe(3);
  await user.type(within(row(3)).getByRole("textbox", { name: "Source key, row 3" }), "valve_pos");
  await user.selectOptions(within(row(3)).getByRole("combobox", { name: "Object type, row 3" }), "analog-output");
  await user.type(within(row(3)).getByRole("spinbutton", { name: "Instance, row 3" }), "7");
  const scale = within(row(3)).getByRole("spinbutton", { name: "Scale, row 3" });
  await user.clear(scale);
  await user.type(scale, "0.5");
  const offset = within(row(3)).getByRole("spinbutton", { name: "Offset, row 3" });
  await user.clear(offset);
  await user.type(offset, "-2");
  await user.type(within(row(3)).getByRole("textbox", { name: "Unit, row 3" }), "%");

  // Edit row 2 in place, then remove row 1.
  await user.selectOptions(within(row(2)).getByRole("combobox", { name: "Object type, row 2" }), "binary-value");
  await user.click(within(row(1)).getByRole("button", { name: "Remove row 1" }));
  expect(rowCount()).toBe(2);

  await user.click(screen.getByRole("button", { name: "Save new version" }));
  await waitFor(() => expect(writes(calls)).toHaveLength(1));
  const [save] = writes(calls) as [WireCall];
  expect(save.path).toBe(`/admin/device-profiles/${PROFILE_ID}/versions`);
  expect(save.body).toEqual({
    protocol: "bacnet",
    baseVersion: 2,
    vendor: BASE.vendor,
    model: BASE.model,
    source: BASE.source,
    registers: [
      { sourceKey: "fan_status", objectType: "binary-value", objectInstance: 4, scale: 1, offset: 0 },
      { sourceKey: "valve_pos", objectType: "analog-output", objectInstance: 7, scale: 0.5, offset: -2, unit: "%" },
    ],
  });
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
}

/** B2 — a point the shared schema refuses shows that schema's message on that row only; nothing is sent. */
export async function showsTheSharedSchemasMessageOnTheFailingPoint(): Promise<void> {
  const calls = stubWire(savedReply);
  const user = userEvent.setup();
  renderEditor({ base: BASE });
  const instance = within(row(2)).getByRole("spinbutton", { name: "Instance, row 2" });
  await user.clear(instance);
  await user.type(instance, String(BACNET_INSTANCE_MAX + 1));

  const message = `Instance: ${instanceTooHighMessage()}`;
  expect(await within(row(2)).findByText(message)).toBeInTheDocument();
  expect(row(2)).toHaveAttribute("data-invalid", "true");
  expect(row(1)).not.toHaveAttribute("data-invalid");

  await user.click(screen.getByRole("button", { name: "Save new version" }));
  expect(await screen.findByText("Fix the marked rows before saving.")).toBeInTheDocument();
  expect(writes(calls)).toHaveLength(0);
}

/** B3 — two points on one object (type and instance) mark the SECOND row with the list schema's message. */
export async function twoPointsOnOneObjectMarkTheSecond(): Promise<void> {
  const calls = stubWire(savedReply);
  const user = userEvent.setup();
  renderEditor({ base: BASE });
  await user.selectOptions(within(row(2)).getByRole("combobox", { name: "Object type, row 2" }), "analog-input");
  const instance = within(row(2)).getByRole("spinbutton", { name: "Instance, row 2" });
  await user.clear(instance);
  await user.type(instance, "1");

  const message = `Instance: ${sameObjectMessage()}`;
  expect(await within(row(2)).findByText(message)).toBeInTheDocument();
  expect(row(2)).toHaveAttribute("data-invalid", "true");
  expect(within(row(1)).queryByText(message)).toBeNull();
  expect(row(1)).not.toHaveAttribute("data-invalid");

  await user.click(screen.getByRole("button", { name: "Save new version" }));
  expect(await screen.findByText("Fix the marked rows before saving.")).toBeInTheDocument();
  expect(writes(calls)).toHaveLength(0);
}

/**
 * B4 — Save on an opened BACnet profile is one `POST …/:id/versions` naming
 * `protocol: "bacnet"`: never a PATCH, PUT or DELETE, no server-owned field.
 */
export async function savePostsABacnetVersionAndNeverAPatch(): Promise<void> {
  const calls = stubWire(savedReply);
  const user = userEvent.setup();
  renderEditor({ base: BASE });
  await user.click(screen.getByRole("button", { name: "Save new version" }));

  await waitFor(() => expect(writes(calls)).toHaveLength(1));
  const [save] = writes(calls) as [WireCall];
  expect(save.method).toBe("POST");
  expect(save.path).toBe(`/admin/device-profiles/${PROFILE_ID}/versions`);
  expect(calls.some((call) => ["PATCH", "PUT", "DELETE"].includes(call.method))).toBe(false);
  const body = save.body as Record<string, unknown>;
  expect(body.protocol).toBe("bacnet");
  expect(body.baseVersion).toBe(2);
  for (const owned of ["version", "verified", "code", "organizationId", "stockCode", "createdBy"]) {
    expect(body, owned).not.toHaveProperty(owned);
  }
}

/** B5 — a new BACnet profile starts with one point row and posts `/admin/device-profiles` with `protocol: "bacnet"`. */
export async function aNewBacnetProfilePostsVersionOne(): Promise<void> {
  const calls = stubWire(savedReply);
  const user = userEvent.setup();
  renderEditor({ base: null, protocol: "bacnet" });
  expect(screen.getByRole("heading", { name: "New BACnet/IP profile" })).toBeInTheDocument();
  await user.type(screen.getByRole("textbox", { name: "Code" }), "ahu_new");
  await user.type(screen.getByRole("textbox", { name: "Vendor" }), "Acme Controls");
  await user.type(screen.getByRole("textbox", { name: "Model" }), "AC-9");
  await user.type(screen.getByRole("textbox", { name: "Manual" }), "Points list");
  await user.type(screen.getByRole("textbox", { name: "Revision" }), "2026-12-01");
  await user.type(screen.getByRole("textbox", { name: "Pages" }), "1");
  expect(rowCount()).toBe(1);
  await user.type(within(row(1)).getByRole("textbox", { name: "Source key, row 1" }), "zone_temp");
  await user.type(within(row(1)).getByRole("spinbutton", { name: "Instance, row 1" }), "0");
  await user.click(screen.getByRole("button", { name: "Create profile" }));

  await waitFor(() => expect(writes(calls)).toHaveLength(1));
  const [create] = writes(calls) as [WireCall];
  expect(create.path).toBe("/admin/device-profiles");
  expect(create.body).toEqual({
    protocol: "bacnet",
    organizationId: ORG_ID,
    code: "ahu_new",
    vendor: "Acme Controls",
    model: "AC-9",
    source: { document: "Points list", revision: "2026-12-01", pages: "1" },
    registers: [{ sourceKey: "zone_temp", objectType: "analog-input", objectInstance: 0, scale: 1, offset: 0 }],
  });
}

/**
 * B6 — the protocol is shown, never offered: an opened profile of either
 * protocol names it as text, has no control to change it, and renders only
 * its own protocol's columns.
 */
export async function theProtocolCannotBeChangedOnAnExistingProfile(): Promise<void> {
  stubWire(savedReply);
  renderEditor({ base: BASE });
  expect(screen.getByText("BACnet/IP", { selector: "[data-profile-protocol]" })).toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: /protocol/i })).toBeNull();
  expect(screen.queryByRole("radio")).toBeNull();
  expect(screen.queryByRole("columnheader", { name: "Word order" })).toBeNull();
  expect(screen.getByRole("columnheader", { name: "Object type" })).toBeInTheDocument();
  cleanup();

  renderEditor({ base: profile({ id: PROFILE_ID, code: "meter", version: 1, registers: [register({ sourceKey: "kw", address: 0 })] }) });
  expect(screen.getByText("Modbus TCP", { selector: "[data-profile-protocol]" })).toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: /protocol/i })).toBeNull();
  expect(screen.queryByRole("radio")).toBeNull();
  expect(screen.queryByRole("columnheader", { name: "Object type" })).toBeNull();
  expect(screen.getByRole("button", { name: "Add register" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Add point" })).toBeNull();
}
