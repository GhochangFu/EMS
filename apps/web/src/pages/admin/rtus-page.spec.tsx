import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, vi } from "vitest";

import type { AdminRtuDto } from "@bms/shared";

import * as locationsApi from "../../api/admin/locations";
import * as organizationsApi from "../../api/admin/organizations";
import * as rtusApi from "../../api/admin/rtus";
import * as deviceHealthApi from "../../api/device-health";
import * as systemStatusApi from "../../api/system-status";
import { OPERATIONAL } from "../../components/system-status-indicator.spec";
import { ApiError } from "../../lib/api-error";
import type { AuthUser } from "../../stores/auth-store";
import { RtusAdminPage } from "./rtus-page";
import * as copilotApi from "../../api/copilot";

/**
 * `F4.182` — the RTUs admin screen sets `rtus.rtu_code`, the device key the
 * ingest host matches each MQTT payload's `dev_id` against
 * (`apps/ingest/src/host/bindings.ts`, ADR 0016 §3). Before this row no screen
 * wrote it, so an RTU made from the UI or the onboarding workbook never
 * ingested (v1 user guide item PO-1). Assertions live here;
 * `rtus-page.test.tsx` is the Vitest entry point and carries the jsdom
 * docblock (ADR 0042 decision 2).
 *
 * Every read the page and its chrome issue is stubbed: `fetchSystemStatus`
 * (AppShell, `F4.160`), the hierarchy bar's organization and location reads,
 * and the RTU list. An unstubbed read reaches a local API on `:4000`.
 */

const admin: AuthUser = {
  id: "u1",
  email: "admin@bms.local",
  displayName: "Admin",
  role: "admin",
} as unknown as AuthUser;

const LOCATION_ID = "11111111-1111-4111-8111-111111111111";

function rtu(overrides: Partial<AdminRtuDto>): AdminRtuDto {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    locationId: LOCATION_ID,
    locationName: "Spec site",
    organizationCode: "SPEC",
    code: "F4182-A",
    displayName: "Spec gateway A",
    sourceType: "mqtt",
    domain: null,
    externalRtuId: null,
    rtuCode: null,
    mqttTopic: null,
    releasedMqttTopic: null,
    expectedIntervalSeconds: null,
    stationCode: null,
    stationName: null,
    ingestEnabled: true,
    organizationIngestEnabled: true,
    active: true,
    meta: null,
    createdAt: new Date(0).toISOString(),
    tls: true,
    payloadFormat: null,
    credentialsSet: null,
    modbus: null,
    bacnet: null,
    organizationDefaultPollIntervalMs: null,
    ...overrides,
  };
}

/** A gateway that already routes, and one that has no device key yet — the NULL the seed leaves on 44 RTUs. */
const ROUTED = rtu({ rtuCode: "861736076081915" });
const UNROUTED = rtu({
  id: "33333333-3333-4333-8333-333333333333",
  code: "F4182-B",
  displayName: "Spec gateway B",
  rtuCode: null,
});

function stubAll(items: AdminRtuDto[] = [ROUTED, UNROUTED]): void {
  vi.spyOn(systemStatusApi, "fetchSystemStatus").mockResolvedValue(OPERATIONAL);
  vi.spyOn(organizationsApi, "fetchAdminOrganizations").mockResolvedValue({ items: [] } as never);
  vi.spyOn(locationsApi, "fetchAdminLocations").mockResolvedValue({
    items: [{ id: LOCATION_ID, name: "Spec site" }],
  } as never);
  vi.spyOn(locationsApi, "fetchAdminLocationSummary").mockResolvedValue({} as never);
  vi.spyOn(rtusApi, "fetchAdminRtus").mockResolvedValue({ items } as never);
  // `F3.16` — the device-health read is not under test here; refused, so the health cells read "—".
  vi.spyOn(deviceHealthApi, "fetchDeviceHealth").mockRejectedValue(new Error("not under test"));
  vi.spyOn(rtusApi, "createAdminRtu").mockResolvedValue(ROUTED);
  vi.spyOn(rtusApi, "updateAdminRtu").mockResolvedValue(ROUTED);
}

function renderPage(items?: AdminRtuDto[]): void {
  stubAll(items);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  vi.spyOn(copilotApi, "fetchCopilotStatus").mockResolvedValue({ available: false, configured: false });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/admin/rtus"]}>
        <RtusAdminPage user={admin} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** The `<tr>` that carries `code` in its Code cell. */
async function rowOf(code: string): Promise<HTMLElement> {
  const cell = await screen.findByText(code);
  const row = cell.closest("tr");
  if (!row) throw new Error(`no row for ${code}`);
  return row;
}

const DEVICE_ID_LABEL = "Device ID (dev_id)";

/** The single argument of the only call to `fn`. */
function onlyBody(fn: unknown): Record<string, unknown> {
  const mock = vi.mocked(fn as (...args: unknown[]) => unknown);
  expect(mock).toHaveBeenCalledTimes(1);
  const args = mock.mock.calls[0] ?? [];
  return args[args.length - 1] as Record<string, unknown>;
}

/**
 * `F3.86` PR 3a — the form is the `rtu.create` / `rtu.update` wizard: the device ID is on
 * the Source step, after Basics; Next through the steps, then Submit on Review.
 */
async function toSourceStep(): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByRole("region", { name: "Source" });
}

async function submitWizard(): Promise<void> {
  for (let step = 0; step < 5 && !screen.queryByRole("button", { name: "Submit" }); step += 1) {
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
  }
  await userEvent.click(screen.getByRole("button", { name: "Submit" }));
}

async function openEdit(code: string): Promise<void> {
  const row = await rowOf(code);
  await userEvent.click(within(row).getByRole("button", { name: "Edit" }));
}

/** R1 — the list shows each RTU's device ID, and a dash where it has none. */
export async function listShowsTheDeviceIdAndADashWhenUnset(): Promise<void> {
  renderPage();
  const header = await screen.findByRole("columnheader", { name: "Device ID" });
  expect(header).toBeInTheDocument();
  const routed = await rowOf(ROUTED.code);
  expect(within(routed).getByText("861736076081915")).toBeInTheDocument();
  const unrouted = await rowOf(UNROUTED.code);
  // `F3.16` added health cells that also read "—" without a health answer: read the Device ID cell itself.
  const column = Array.from(header.parentElement?.children ?? []).indexOf(header);
  expect((unrouted as HTMLTableRowElement).cells[column]?.textContent).toBe("—");
}

/** R2 — create sends the typed device ID, trimmed: a pasted space never matches a `dev_id`. */
export async function createSendsTheTrimmedDeviceId(): Promise<void> {
  const user = userEvent.setup();
  renderPage();
  await rowOf(ROUTED.code);
  await user.click(screen.getByRole("button", { name: "Add RTU" }));
  await user.selectOptions(await screen.findByLabelText("Location"), LOCATION_ID);
  await user.type(screen.getByLabelText("Code"), "F4182-NEW");
  await user.type(screen.getByLabelText("Display name"), "Spec new");
  await toSourceStep();
  await user.type(screen.getByLabelText(DEVICE_ID_LABEL), "  861736076128260 ");
  await submitWizard();
  await waitFor(() => expect(rtusApi.createAdminRtu).toHaveBeenCalledTimes(1));
  const body = onlyBody(rtusApi.createAdminRtu);
  expect(body.rtuCode).toBe("861736076128260");
  expect(body.code).toBe("F4182-NEW");
}

/** R3 — create with the field left blank sends no `rtuCode` key, so the column stays NULL, not `''` (`F4.143`). */
export async function createWithABlankDeviceIdOmitsTheKey(): Promise<void> {
  const user = userEvent.setup();
  renderPage();
  await rowOf(ROUTED.code);
  await user.click(screen.getByRole("button", { name: "Add RTU" }));
  await user.selectOptions(await screen.findByLabelText("Location"), LOCATION_ID);
  await user.type(screen.getByLabelText("Code"), "F4182-NEW");
  await user.type(screen.getByLabelText("Display name"), "Spec new");
  await toSourceStep();
  await user.type(screen.getByLabelText(DEVICE_ID_LABEL), "   ");
  await submitWizard();
  await waitFor(() => expect(rtusApi.createAdminRtu).toHaveBeenCalledTimes(1));
  const body = onlyBody(rtusApi.createAdminRtu);
  expect(body.code).toBe("F4182-NEW");
  expect("rtuCode" in body).toBe(false);
}

/** R4 — an edit that leaves the device ID alone sends no `rtuCode` key, so a NULL is never flipped to `''`. */
export async function editWithTheDeviceIdUntouchedOmitsTheKey(): Promise<void> {
  const user = userEvent.setup();
  renderPage();
  await openEdit(UNROUTED.code);
  const name = await screen.findByLabelText("Display name");
  await user.clear(name);
  await user.type(name, "Renamed B");
  await toSourceStep();
  expect(screen.getByLabelText(DEVICE_ID_LABEL)).toHaveValue("");
  await submitWizard();
  await waitFor(() => expect(rtusApi.updateAdminRtu).toHaveBeenCalledTimes(1));
  const body = onlyBody(rtusApi.updateAdminRtu);
  expect(body.displayName).toBe("Renamed B");
  expect("rtuCode" in body).toBe(false);
}

/** R5 — the edit form shows the stored device ID and sends a changed one, trimmed, for that RTU. */
export async function editSendsAChangedDeviceId(): Promise<void> {
  const user = userEvent.setup();
  renderPage();
  await openEdit(ROUTED.code);
  await toSourceStep();
  const field = screen.getByLabelText(DEVICE_ID_LABEL);
  expect(field).toHaveValue("861736076081915");
  await user.clear(field);
  await user.type(field, "861736076128245 ");
  await submitWizard();
  await waitFor(() => expect(rtusApi.updateAdminRtu).toHaveBeenCalledTimes(1));
  expect(vi.mocked(rtusApi.updateAdminRtu).mock.calls[0]?.[0]).toBe(ROUTED.id);
  expect(onlyBody(rtusApi.updateAdminRtu).rtuCode).toBe("861736076128245");
}

/** R6 — clearing a stored device ID sends `''`, the only value that clears the column (`rtu-writes.ts`, `F4.60`). */
export async function editClearingTheDeviceIdSendsEmpty(): Promise<void> {
  const user = userEvent.setup();
  renderPage();
  await openEdit(ROUTED.code);
  await toSourceStep();
  await user.clear(screen.getByLabelText(DEVICE_ID_LABEL));
  await submitWizard();
  await waitFor(() => expect(rtusApi.updateAdminRtu).toHaveBeenCalledTimes(1));
  expect(onlyBody(rtusApi.updateAdminRtu).rtuCode).toBe("");
}

/** The owner-ruled `F4.60` refusal body, as the API sends it. */
const TAKEN_MESSAGE =
  "That rtuCode is already taken. It is the device key the ingest host routes by, " +
  "so two RTUs cannot share one. Choose a different rtuCode.";

/** R7 — a taken device ID shows the API's sentence in the dialog, not the raw JSON envelope. */
export async function aTakenDeviceIdShowsTheApiSentence(): Promise<void> {
  const user = userEvent.setup();
  renderPage();
  vi.mocked(rtusApi.updateAdminRtu).mockRejectedValue(
    new ApiError(JSON.stringify({ message: TAKEN_MESSAGE, error: "Conflict", statusCode: 409 }), 409),
  );
  await openEdit(UNROUTED.code);
  await toSourceStep();
  await user.type(screen.getByLabelText(DEVICE_ID_LABEL), "861736076081915");
  await submitWizard();
  expect(await screen.findByText(TAKEN_MESSAGE)).toBeInTheDocument();
  expect(screen.queryByText(/"statusCode"/)).toBeNull();
  // The dialog stays open, so the admin can correct the value.
  expect(screen.getByRole("heading", { name: "Edit RTU" })).toBeInTheDocument();
}

/** `F4.326` (ADR 0114 R4, decision 6): one RTU per `tls` value the list can carry. */
const PLAIN = rtu({ id: "44444444-4444-4444-8444-444444444444", code: "F4326-PLAIN", displayName: "Plain gateway", tls: false });
const TLS_ON = rtu({ id: "55555555-5555-4555-8555-555555555555", code: "F4326-TLS", displayName: "TLS gateway", tls: true });
const NO_ROW = rtu({ id: "66666666-6666-4666-8666-666666666666", code: "F4326-NONE", displayName: "No config gateway", tls: null });

function renderTlsPage(): void {
  renderPage([PLAIN, TLS_ON, NO_ROW]);
}

/** R8 — the Status cell shows "Plain MQTT" for `tls: false` only; `true` and `null` show none. */
export async function onlyAPlainRtuShowsThePlainMqttPill(): Promise<void> {
  renderTlsPage();
  expect(within(await rowOf(PLAIN.code)).getByText("Plain MQTT")).toBeInTheDocument();
  expect(within(await rowOf(TLS_ON.code)).queryByText("Plain MQTT")).toBeNull();
  expect(within(await rowOf(NO_ROW.code)).queryByText("Plain MQTT")).toBeNull();
}

export const PLAIN_EDIT_LINE = "Connection: plain MQTT (TLS off) — set at onboarding; not editable here.";

/** R9 — editing a plain RTU shows a read-only TLS line on the Source step, and no TLS input exists. */
export async function editingAPlainRtuShowsAReadOnlyTlsLine(): Promise<void> {
  renderTlsPage();
  await openEdit(PLAIN.code);
  await screen.findByLabelText("Display name");
  await toSourceStep();
  expect(screen.getByText(PLAIN_EDIT_LINE)).toBeInTheDocument();
  expect(screen.queryByLabelText(/TLS/i)).toBeNull();
}

/** R9 twin — a TLS RTU's edit form shows no such line. */
export async function editingATlsRtuShowsNoTlsLine(): Promise<void> {
  renderTlsPage();
  await openEdit(TLS_ON.code);
  await screen.findByLabelText("Display name");
  await toSourceStep();
  expect(screen.queryByText(PLAIN_EDIT_LINE)).toBeNull();
}

/** F4.339 (ADR 0117 decision 8): an inactive RTU names the topic it released; a reactivated one names a topic another RTU holds. */
export async function aReleasedTopicIsNamedOnTheRow(): Promise<void> {
  const inactive = rtu({ id: "44444444-4444-4444-8444-444444444444", code: "F4339-T1", active: false, mqttTopic: null, releasedMqttTopic: "f4339/t1" });
  const held = rtu({ id: "55555555-5555-4555-8555-555555555555", code: "F4339-T2", active: true, mqttTopic: null, releasedMqttTopic: "f4339/t2" });
  renderPage([inactive, held, ROUTED]);
  expect(within(await rowOf("F4339-T1")).getByText("Topic released on deactivate: f4339/t1")).toBeTruthy();
  expect(within(await rowOf("F4339-T2")).getByText("Topic f4339/t2 is held by another RTU; this RTU has no topic")).toBeTruthy();
  expect(within(await rowOf(ROUTED.code)).queryByText(/^Topic /)).toBeNull();
}

/**
 * RM1 (`F1.2`, ADR 0141 decision 15, plan T7.4) — **Modbus settings** is a row action on an RTU
 * with no connection row and on a Modbus one, never on an MQTT one (the API's 409), and it opens
 * that RTU's dialog; a bound RTU names its profile version in a pill.
 */
export async function theModbusActionFollowsTheConnection(): Promise<void> {
  const mqtt = rtu({ code: "RM1-MQTT", tls: true, credentialsSet: false });
  const bare = rtu({ id: "44444444-4444-4444-8444-444444444441", code: "RM1-BARE", sourceType: "catalog", tls: null, credentialsSet: null });
  const modbus = rtu({
    id: "44444444-4444-4444-8444-444444444442",
    code: "RM1-MB",
    displayName: "Spec meter",
    sourceType: "catalog",
    tls: null,
    credentialsSet: false,
    modbus: {
      host: "10.0.0.5",
      port: 502,
      unitId: 1,
      timeoutMs: null,
      interRequestDelayMs: null,
      pollIntervalMs: null,
      profile: { code: "selec-mfm384", version: 2 },
      registerCount: 4,
    },
  });
  // Review H1: a live MQTT RTU with no connection row (source type `mqtt`, `tls` null) is MQTT to the host.
  const liveMqtt = rtu({ id: "44444444-4444-4444-8444-444444444443", code: "RM1-LIVE", sourceType: "mqtt", tls: null, credentialsSet: null });
  renderPage([mqtt, bare, modbus, liveMqtt]);
  vi.spyOn(rtusApi, "fetchAdminRtuSummary").mockReturnValue(new Promise(() => undefined));
  expect(within(await rowOf("RM1-MQTT")).queryByRole("button", { name: "Modbus settings" })).toBeNull();
  expect(within(await rowOf("RM1-LIVE")).queryByRole("button", { name: "Modbus settings" })).toBeNull();
  expect(within(await rowOf("RM1-BARE")).getByRole("button", { name: "Modbus settings" })).toBeInTheDocument();
  const row = await rowOf("RM1-MB");
  expect(within(row).getByText("Modbus: selec-mfm384 v2")).toBeInTheDocument();
  await userEvent.click(within(row).getByRole("button", { name: "Modbus settings" }));
  screen.getByRole("dialog", { name: "Modbus settings — Spec meter" });
  expect((screen.getByLabelText("Host") as HTMLInputElement).value).toBe("10.0.0.5");
}

/**
 * RM2 (`F1.2` PR 7 review L3) — a role outside master data (here `operator`) sees no **Modbus
 * settings** action, even on an RTU it would otherwise show on; the API would refuse it.
 */
export async function theModbusActionNeedsAMasterDataRole(): Promise<void> {
  const bare = rtu({ id: "44444444-4444-4444-8444-444444444451", code: "RM2-BARE", sourceType: "catalog", tls: null, credentialsSet: null });
  stubAll([bare]);
  vi.spyOn(copilotApi, "fetchCopilotStatus").mockResolvedValue({ available: false, configured: false });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/admin/rtus"]}>
        <RtusAdminPage user={{ ...admin, role: "operator" } as AuthUser} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const row = await rowOf("RM2-BARE");
  expect(within(row).getByRole("button", { name: "Edit" })).toBeInTheDocument();
  expect(within(row).queryByRole("button", { name: "Modbus settings" })).toBeNull();
  // `F1.3`: nor the BACnet one.
  expect(within(row).queryByRole("button", { name: "BACnet settings" })).toBeNull();
}

/**
 * RB1 (`F1.3`, ADR 0143 decision 15, plan T9.4) — **BACnet settings** is a row action on an RTU with
 * no connection row and on a BACnet one, never on an MQTT or a Modbus one (the API's 409), and it
 * opens that RTU's dialog; a bound RTU names its profile version in a `BACnet:` pill.
 */
export async function theBacnetActionFollowsTheConnection(): Promise<void> {
  const mqtt = rtu({ code: "RB1-MQTT", tls: true, credentialsSet: false });
  const liveMqtt = rtu({ id: "44444444-4444-4444-8444-444444444461", code: "RB1-LIVE", sourceType: "mqtt", tls: null, credentialsSet: null });
  const bare = rtu({ id: "44444444-4444-4444-8444-444444444462", code: "RB1-BARE", sourceType: "catalog", tls: null, credentialsSet: null });
  const modbus = rtu({
    id: "44444444-4444-4444-8444-444444444463",
    code: "RB1-MB",
    sourceType: "catalog",
    tls: null,
    credentialsSet: false,
    modbus: { host: "10.0.0.5", port: 502, unitId: 1, timeoutMs: null, interRequestDelayMs: null, pollIntervalMs: null, profile: null, registerCount: 0 },
  });
  const bacnet = rtu({
    id: "44444444-4444-4444-8444-444444444464",
    code: "RB1-BAC",
    displayName: "Spec air handler",
    sourceType: "catalog",
    tls: null,
    credentialsSet: false,
    bacnet: {
      host: "10.0.0.9",
      port: 47808,
      deviceInstance: 1234,
      timeoutMs: null,
      retries: null,
      covLifetimeSeconds: null,
      covMaxSubscriptions: 32,
      pollIntervalMs: null,
      profile: { code: "ahu-9", version: 3 },
      pointCount: 6,
    },
  });
  renderPage([mqtt, liveMqtt, bare, modbus, bacnet]);
  vi.spyOn(rtusApi, "fetchAdminRtuSummary").mockReturnValue(new Promise(() => undefined));
  for (const code of ["RB1-MQTT", "RB1-LIVE", "RB1-MB"]) {
    expect(within(await rowOf(code)).queryByRole("button", { name: "BACnet settings" }), code).toBeNull();
  }
  expect(within(await rowOf("RB1-BARE")).getByRole("button", { name: "BACnet settings" })).toBeInTheDocument();
  const row = await rowOf("RB1-BAC");
  expect(within(row).getByText("BACnet: ahu-9 v3")).toBeInTheDocument();
  // A BACnet RTU is not offered the Modbus dialog: its row is another protocol.
  expect(within(row).queryByRole("button", { name: "Modbus settings" })).toBeNull();
  await userEvent.click(within(row).getByRole("button", { name: "BACnet settings" }));
  screen.getByRole("dialog", { name: "BACnet settings — Spec air handler" });
  expect((screen.getByLabelText("Device instance") as HTMLInputElement).value).toBe("1234");
}
