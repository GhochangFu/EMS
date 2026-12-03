import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, vi, type Mock } from "vitest";

import type { AdminRtuDto } from "@bms/shared";
import type { DeviceProfileDto } from "@bms/shared/contracts";

import * as profilesApi from "../../api/admin/device-profiles";
import * as rtusApi from "../../api/admin/rtus";
import { ApiError } from "../../lib/api-error";
import { POLL_INTERVAL_SLOW_WARNING } from "../../lib/poll-interval-input";
import { RtuBacnetDialog } from "./rtu-bacnet-dialog";

/**
 * `F1.3` (ADR 0143 decisions 5, 6 and 15, Amendments 1 (b) and 2 (b); plan T9.4) — the RTU's
 * **BACnet settings** dialog: a picker of the RTU's organization's BACnet profiles, the BACnet/IP
 * connection, the device instance and the interval. Assertions live here;
 * `rtu-bacnet-dialog.test.tsx` is the Vitest entry point (ADR 0014, ADR 0042).
 */

const ORG_ID = "44444444-4444-4444-8444-444444444444";
const RTU_ID = "55555555-5555-4555-8555-555555555556";
const B1 = "77777777-7777-4777-8777-777777777771";
const B2 = "77777777-7777-4777-8777-777777777772";
const M1 = "77777777-7777-4777-8777-777777777773";

function bacnetProfile(id: string, code: string, version: number): DeviceProfileDto {
  return {
    id,
    organizationId: ORG_ID,
    protocol: "bacnet",
    code,
    version,
    vendor: "Acme",
    model: "AHU-9",
    source: { document: "points list", revision: "2026-12-01", pages: "1" },
    verified: false,
    registers: [{ sourceKey: "supply_temp", objectType: "analog-input", objectInstance: 1, scale: 1, offset: 0 }],
    stockCode: null,
    stockVersion: null,
    createdBy: null,
    createdAt: new Date(0).toISOString(),
  };
}

function modbusProfile(id: string, code: string, version: number): DeviceProfileDto {
  return {
    ...bacnetProfile(id, code, version),
    protocol: "modbus_tcp",
    vendor: "Selec",
    model: "MFM384",
    registers: [],
  } as DeviceProfileDto;
}

const BOUND: NonNullable<AdminRtuDto["bacnet"]> = {
  host: "10.0.0.9",
  port: 47808,
  deviceInstance: 1234,
  timeoutMs: null,
  retries: null,
  covLifetimeSeconds: null,
  covMaxSubscriptions: 32,
  pollIntervalMs: 30_000,
  profile: { code: "ahu-9", version: 1 },
  pointCount: 6,
};

const RTU: AdminRtuDto = {
  id: RTU_ID,
  locationId: "l1",
  locationName: "Plant",
  organizationCode: "ION",
  code: "AHU-1",
  displayName: "Air handler 1",
  sourceType: "catalog",
  domain: null,
  externalRtuId: null,
  rtuCode: "AHU1",
  mqttTopic: null,
  releasedMqttTopic: null,
  expectedIntervalSeconds: null,
  stationCode: null,
  stationName: null,
  ingestEnabled: false,
  organizationIngestEnabled: true,
  active: true,
  meta: null,
  createdAt: new Date(0).toISOString(),
  tls: null,
  payloadFormat: null,
  credentialsSet: false,
  modbus: null,
  bacnet: BOUND,
  organizationDefaultPollIntervalMs: 60_000,
};

function stub(
  profiles: DeviceProfileDto[] = [bacnetProfile(B2, "ahu-9", 2), modbusProfile(M1, "ahu-9", 1), bacnetProfile(B1, "ahu-9", 1)],
): void {
  vi.spyOn(rtusApi, "fetchAdminRtuSummary").mockResolvedValue({
    id: RTU_ID,
    code: RTU.code,
    displayName: RTU.displayName,
    locationId: RTU.locationId,
    locationName: RTU.locationName,
    organizationId: ORG_ID,
    organizationCode: RTU.organizationCode,
  });
  vi.spyOn(profilesApi, "fetchDeviceProfiles").mockResolvedValue(profiles);
}

function renderDialog(rtu: AdminRtuDto = RTU): { onDone: Mock; queryClient: QueryClient } {
  const onDone = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RtuBacnetDialog rtu={rtu} onDone={onDone} />
    </QueryClientProvider>,
  );
  return { onDone, queryClient };
}

const INTERVAL = "Poll interval (seconds)";

/**
 * BD1 — opens on the stored bind; the picker lists the BACnet profiles of the RTU's organization
 * only (a Modbus profile of the same code and version is never offered), the bound one chosen.
 */
export async function theBacnetDialogOpensOnTheStoredBind(): Promise<void> {
  stub();
  renderDialog();
  const dialog = screen.getByRole("dialog", { name: "BACnet settings — Air handler 1" });
  expect(dialog).toHaveAttribute("aria-modal", "true");
  const picker = (await screen.findByRole("option", { name: /ahu-9 v1/ })).closest("select") as HTMLSelectElement;
  expect(profilesApi.fetchDeviceProfiles).toHaveBeenCalledWith(ORG_ID);
  expect(picker.value).toBe(B1);
  expect([...picker.options].map((o) => o.value)).toEqual(["", B2, B1]);
  expect([...picker.options].map((o) => o.textContent)).toEqual(["Choose a profile", "ahu-9 v2 — Acme AHU-9", "ahu-9 v1 — Acme AHU-9"]);
  expect((screen.getByLabelText("Host") as HTMLInputElement).value).toBe("10.0.0.9");
  expect((screen.getByLabelText("Port") as HTMLInputElement).value).toBe("47808");
  expect((screen.getByLabelText("Device instance") as HTMLInputElement).value).toBe("1234");
  expect((screen.getByLabelText(INTERVAL) as HTMLInputElement).value).toBe("30");
  expect(dialog.textContent).toContain("Empty inherits the organization default: 60 s.");
  expect(dialog.textContent).toContain("Bound to ahu-9 v1 (6 points)");
  // Amendment 2 (b): the endpoint's settings are shared by every RTU on it.
  expect(dialog.textContent).toContain("RTUs on one host and port must use the same timeout, retries and COV lifetime");
}

/** BD2 — an empty interval sends `null`; the body names the profile and the instance, never points; Save refreshes and closes. */
export async function anEmptyBacnetIntervalSendsNull(): Promise<void> {
  stub();
  const write = vi.spyOn(rtusApi, "setRtuBacnet").mockResolvedValue(RTU);
  const { onDone, queryClient } = renderDialog();
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  await screen.findByRole("option", { name: /ahu-9 v2/ });
  await userEvent.selectOptions(screen.getByLabelText("Device profile"), B2);
  await userEvent.clear(screen.getByLabelText(INTERVAL));
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  expect(write.mock.calls).toEqual([
    [RTU_ID, { host: "10.0.0.9", port: 47808, covMaxSubscriptions: 32, deviceInstance: 1234, pollIntervalMs: null, profileId: B2 }],
  ]);
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["admin", "rtus"] });
}

/** BD3 — an unbound RTU with no organization default names the BACnet adapter's 60 s; over 360 s warns. */
export async function theBacnetAdapterDefaultIsNamed(): Promise<void> {
  stub();
  renderDialog({ ...RTU, bacnet: null, organizationDefaultPollIntervalMs: null });
  const dialog = screen.getByRole("dialog");
  expect(dialog.textContent).toContain("Empty inherits the adapter default, 60 s.");
  expect((screen.getByLabelText(INTERVAL) as HTMLInputElement).value).toBe("");
  expect((screen.getByLabelText("Port") as HTMLInputElement).value).toBe("47808");
  expect((screen.getByLabelText("Device instance") as HTMLInputElement).value).toBe("");
  expect(screen.queryByText(POLL_INTERVAL_SLOW_WARNING)).toBeNull();
  await userEvent.type(screen.getByLabelText(INTERVAL), "361");
  expect(screen.getByText(POLL_INTERVAL_SLOW_WARNING)).toBeInTheDocument();
}

/**
 * BD4 — no profile chosen sends nothing; an IPv6 host is refused by the shared schema with the
 * field named; the server's 409 shows inline and the dialog stays.
 */
export async function aBacnetRefusalShowsInlineAndStays(): Promise<void> {
  stub();
  const message = "This BACnet endpoint (host and port) is already used by an RTU of another organization; one endpoint serves one organization";
  const write = vi.spyOn(rtusApi, "setRtuBacnet").mockRejectedValue(new ApiError(JSON.stringify({ message, statusCode: 409 }), 409));
  const { onDone } = renderDialog({ ...RTU, bacnet: null });
  await screen.findByRole("option", { name: /ahu-9 v2/ });
  await userEvent.type(screen.getByLabelText("Host"), "fd00::9");
  await userEvent.type(screen.getByLabelText("Device instance"), "77");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.getByText("Choose a device profile.")).toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText("Device profile"), B2);
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.getByRole("alert").textContent).toMatch(/^Host: a BACnet host is an IPv4 address or a host name/);
  expect(write).not.toHaveBeenCalled();
  await userEvent.clear(screen.getByLabelText("Host"));
  await userEvent.type(screen.getByLabelText("Host"), "10.0.0.77");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(onDone).not.toHaveBeenCalled();
  expect(write.mock.calls[0]?.[1]).toEqual({ host: "10.0.0.77", port: 47808, deviceInstance: 77, pollIntervalMs: null, profileId: B2 });
}

/** BD5 — an organization with no BACnet profile (Modbus ones only) says where to make one, and Save stays off. */
export async function noBacnetProfileSaysWhereToMakeOne(): Promise<void> {
  stub([modbusProfile(M1, "selec-mfm384", 1)]);
  renderDialog();
  expect(await screen.findByText(/has no BACnet device profiles yet/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
}

/** BD6 — the stored advanced settings are prefilled and sent back on Save. */
export async function storedBacnetSettingsAreSentBack(): Promise<void> {
  stub();
  const write = vi.spyOn(rtusApi, "setRtuBacnet").mockResolvedValue(RTU);
  const { onDone } = renderDialog({
    ...RTU,
    bacnet: { ...BOUND, port: 47809, timeoutMs: 5000, retries: 2, covLifetimeSeconds: 900, covMaxSubscriptions: 0 },
  });
  await screen.findByRole("option", { name: /ahu-9 v1/ });
  expect((screen.getByLabelText("Timeout (ms)") as HTMLInputElement).value).toBe("5000");
  expect((screen.getByLabelText("Retries") as HTMLInputElement).value).toBe("2");
  expect((screen.getByLabelText("COV lifetime (s)") as HTMLInputElement).value).toBe("900");
  expect((screen.getByLabelText("COV subscriptions (max)") as HTMLInputElement).value).toBe("0");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  expect(write.mock.calls[0]?.[1]).toEqual({
    host: "10.0.0.9",
    port: 47809,
    timeoutMs: 5000,
    retries: 2,
    covLifetimeSeconds: 900,
    covMaxSubscriptions: 0,
    deviceInstance: 1234,
    pollIntervalMs: 30_000,
    profileId: B1,
  });
}
