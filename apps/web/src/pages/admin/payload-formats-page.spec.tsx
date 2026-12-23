import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, vi } from "vitest";

import type { MqttPayloadFormatDto } from "@bms/shared";

import * as api from "../../api/admin/mqtt-payload-formats";
import * as copilotApi from "../../api/copilot";
import * as systemStatusApi from "../../api/system-status";
import { OPERATIONAL } from "../../components/system-status-indicator.spec";
import type { AuthUser } from "../../stores/auth-store";
import {
  DEFINITION_NOT_JSON,
  PAYLOAD_SAMPLE_COPILOT_NOTE,
  PayloadFormatsAdminPage,
  SAMPLE_NOT_HEX,
} from "./payload-formats-page";

/**
 * `F4.334` (plan T5.2, ADR 0099 Amendment 17) — the Payload Formats page: fails closed for a
 * tenant admin, the Built-in row has no control, New opens the `mqttPayloadFormat.create`
 * wizard, invalid JSON is refused in the page's words, the test box decodes the BCPL sample,
 * and a delete refused with the in-use 409 lists the RTUs. The API is spied.
 */

const admin = { id: "u1", email: "admin@bms.local", displayName: "Admin", role: "admin" } as unknown as AuthUser;
const organizationAdmin = { id: "u2", email: "o@bms.local", displayName: "Org", role: "organization_admin" } as unknown as AuthUser;

const BUILTIN: MqttPayloadFormatDto = {
  id: "00000000-0000-4000-8000-000000000001",
  code: "thinkiot-envelope",
  name: "ThinkIoT envelope",
  description: "",
  definition: { kind: "builtin", name: "thinkiot-envelope" },
  builtin: true,
  createdAt: "2026-11-08T00:00:00.000Z",
  updatedAt: "2026-11-08T00:00:00.000Z",
  updatedBy: null,
};
const BCPL: MqttPayloadFormatDto = {
  ...BUILTIN,
  id: "00000000-0000-4000-8000-000000000002",
  code: "thinkiot-register-array",
  name: "ThinkIoT register array",
  builtin: false,
  definition: {
    kind: "declarative",
    root: "array",
    deviceKey: ["TagName"],
    wordOrder: "big",
    byteOrder: "big",
    readings: [{ key: "treated_water_flow_klh", register: { path: ["Data"], index: 0, type: "float32" } }],
  },
};

/** `F4.343` — a binary format row (ADR 0119 decision 6). */
const WBLDC: MqttPayloadFormatDto = {
  ...BUILTIN,
  id: "00000000-0000-4000-8000-000000000003",
  code: "wbldc-temp-100",
  name: "WBLDC temperature record (100 bytes)",
  builtin: false,
  definition: {
    kind: "binary",
    length: 100,
    byteOrder: "little",
    time: { fields: { year: 4, month: 6, day: 8, hour: 10, minute: 12, second: 14 }, utcOffsetMinutes: 330 },
    readings: [{ key: "temp_ch0", byte: 16, type: "int16", scale: 0.1, sentinels: [-32767, -32766] }],
  },
};
/** The GOAT frame captured 2026-11-09, hex only. */
const GOAT_HEX = "f2f01051ea070b0009000f0024000000" + "0f010301acff2a00" + "00".repeat(76);

function renderPage(as: AuthUser, formats: MqttPayloadFormatDto[] = [BUILTIN, BCPL, WBLDC]): void {
  vi.spyOn(systemStatusApi, "fetchSystemStatus").mockResolvedValue(OPERATIONAL);
  vi.spyOn(copilotApi, "fetchCopilotStatus").mockResolvedValue({ available: false, configured: false });
  vi.spyOn(api, "fetchMqttPayloadFormats").mockResolvedValue(formats);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/admin/payload-formats"]}>
        <PayloadFormatsAdminPage user={as} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function rowOf(code: string): Promise<HTMLElement> {
  const row = (await screen.findByText(code)).closest("tr");
  if (!row) throw new Error(`no row for ${code}`);
  return row;
}

/** P1 — a tenant admin sees the status line and no catalog read runs. */
export async function aTenantAdminSeesTheStatusLine(): Promise<void> {
  renderPage(organizationAdmin);
  expect(await screen.findByRole("status")).toHaveTextContent("Payload formats are managed by a global administrator.");
  expect(api.fetchMqttPayloadFormats).not.toHaveBeenCalled();
}

/** P2 — the built-in row is pilled and has no control; the other row has Edit and Delete; the copilot note shows. */
export async function theBuiltinRowHasNoControl(): Promise<void> {
  renderPage(admin);
  const builtin = await rowOf("thinkiot-envelope");
  expect(within(builtin).getByText("Built-in")).toBeInTheDocument();
  expect(within(builtin).queryByRole("button")).toBeNull();
  const bcpl = await rowOf("thinkiot-register-array");
  expect(within(bcpl).getByRole("button", { name: "Edit thinkiot-register-array" })).toBeInTheDocument();
  expect(screen.getByText(PAYLOAD_SAMPLE_COPILOT_NOTE)).toBeInTheDocument();
}

/** P3 — New format: the Definition step refuses text that is not JSON, in the page's words. */
export async function invalidJsonIsRefused(): Promise<void> {
  const user = userEvent.setup();
  renderPage(admin);
  await rowOf("thinkiot-envelope");
  await user.click(screen.getByRole("button", { name: "New format" }));
  const dialog = await screen.findByRole("dialog", { name: "New payload format" });
  await user.type(within(dialog).getByLabelText("Code"), "acme-json");
  await user.type(within(dialog).getByLabelText("Name"), "Acme");
  await user.click(within(dialog).getByRole("button", { name: "Next" }));
  const textarea = await within(dialog).findByLabelText("Definition (JSON)");
  await user.clear(textarea);
  await user.type(textarea, "not json");
  await user.click(within(dialog).getByRole("button", { name: "Next" }));
  expect(await within(dialog).findByText(DEFINITION_NOT_JSON, { exact: false })).toBeInTheDocument();
}

/** P4 — the test box sends the edited definition and renders the decoded values. */
export async function theTestBoxDecodesTheSample(): Promise<void> {
  const user = userEvent.setup();
  const test = vi.spyOn(api, "testMqttPayloadFormat").mockResolvedValue({
    ok: true,
    records: [{ deviceKey: "BCPL_LAKWA_02", at: "2026-11-07T18:59:46.000Z", values: { treated_water_flow_klh: 1.2999999523162842 } }],
  });
  renderPage(admin);
  await user.click(within(await rowOf("thinkiot-register-array")).getByRole("button", { name: "Edit thinkiot-register-array" }));
  const dialog = await screen.findByRole("dialog", { name: "Edit payload format" });
  await user.click(within(dialog).getByRole("button", { name: "Next" }));
  const sample = await within(dialog).findByLabelText("Sample message");
  await user.click(sample);
  await user.paste('[{"Data":[16294,26214],"TagName":"BCPL_LAKWA_02"}]');
  await user.click(within(dialog).getByRole("button", { name: "Decode sample" }));
  expect(await within(dialog).findByText("treated_water_flow_klh = 1.2999999523162842")).toBeInTheDocument();
  expect(test.mock.calls[0]?.[0].definition).toEqual(BCPL.definition);
  expect(test.mock.calls[0]?.[0].encoding).toBe("text");
}

/** P6 — `F4.343`: the hex toggle sends `encoding: "hex"`; bad hex disables Decode with a sentence. */
export async function theTestBoxDecodesAHexSample(): Promise<void> {
  const user = userEvent.setup();
  const test = vi.spyOn(api, "testMqttPayloadFormat").mockResolvedValue({
    ok: true,
    records: [{ deviceKey: "Haringhata_GOAT", at: "2026-11-09T10:06:00.000Z", values: { temp_ch0: 27.1 } }],
  });
  renderPage(admin);
  const row = await rowOf("wbldc-temp-100");
  expect(within(row).getByText("binary")).toBeInTheDocument();
  await user.click(within(row).getByRole("button", { name: "Edit wbldc-temp-100" }));
  const dialog = await screen.findByRole("dialog", { name: "Edit payload format" });
  await user.click(within(dialog).getByRole("button", { name: "Next" }));
  const sample = await within(dialog).findByLabelText("Sample message");
  await user.click(within(dialog).getByRole("checkbox", { name: "Sample is hex" }));
  await user.click(sample);
  await user.paste("f2f");
  const decode = within(dialog).getByRole("button", { name: "Decode sample" });
  expect(decode).toBeDisabled();
  expect(within(dialog).getByText(SAMPLE_NOT_HEX)).toBeInTheDocument();
  await user.clear(sample);
  await user.paste(GOAT_HEX);
  expect(decode).toBeEnabled();
  expect(within(dialog).queryByText(SAMPLE_NOT_HEX)).toBeNull();
  await user.type(within(dialog).getByLabelText("Sample topic"), "Haringhata_GOAT");
  await user.click(decode);
  expect(await within(dialog).findByText("temp_ch0 = 27.1")).toBeInTheDocument();
  expect(within(dialog).getByText("Haringhata_GOAT · 2026-11-09T10:06:00.000Z")).toBeInTheDocument();
  expect(test.mock.calls[0]?.[0]).toMatchObject({ encoding: "hex", sample: GOAT_HEX, topic: "Haringhata_GOAT" });
  expect(test.mock.calls[0]?.[0].definition).toEqual(WBLDC.definition);
}

/** P5 — a delete the route refuses as in use lists the RTUs (ruling Q5). */
export async function anInUseDeleteListsTheRtus(): Promise<void> {
  const user = userEvent.setup();
  vi.spyOn(api, "deleteMqttPayloadFormat").mockRejectedValue(
    new api.MqttPayloadFormatInUseError({
      message: "in use",
      rtus: [{ rtuCode: "BCPL_LAKWA_02", organizationCode: "BCPL" }],
      drafts: [],
    }),
  );
  renderPage(admin);
  await user.click(within(await rowOf("thinkiot-register-array")).getByRole("button", { name: "Delete thinkiot-register-array" }));
  const dialog = await screen.findByRole("dialog", { name: "Delete payload format" });
  await user.click(await within(dialog).findByRole("button", { name: "Submit" }));
  await waitFor(() =>
    expect(within(dialog).getByText(/used by 1 RTU\(s\) and 0 draft\(s\).*BCPL_LAKWA_02 \(BCPL\)/)).toBeInTheDocument(),
  );
}

/** P7 — `F4.425`: a 1,024-reading `frames` format opens whole in the editor and goes to the test route whole. */
export async function theLargestFormatOpensAndTests(): Promise<void> {
  const user = userEvent.setup();
  const large: MqttPayloadFormatDto = {
    ...BUILTIN,
    id: "00000000-0000-4000-8000-000000000004",
    code: "invented-plant-frames",
    name: "Invented plant",
    builtin: false,
    definition: {
      kind: "declarative",
      root: "frames",
      frames: { name: ["TagName"], start: ["addrStart"] },
      invalidNumbers: "null",
      wordOrder: "big",
      byteOrder: "big",
      readings: Array.from({ length: 1024 }, (_, i) => ({
        key: `signal_${i}`,
        frame: "INVENTED_BLOCK",
        start: 1001,
        bit: { path: ["Data"], index: i >> 4, bit: i % 16 },
      })),
    },
  };
  const test = vi.spyOn(api, "testMqttPayloadFormat").mockResolvedValue({ ok: true, records: [{ deviceKey: "t", at: null, values: { signal_0: 1 } }] });
  renderPage(admin, [BUILTIN, large]);
  await user.click(within(await rowOf(large.code)).getByRole("button", { name: `Edit ${large.code}` }));
  const dialog = await screen.findByRole("dialog", { name: "Edit payload format" });
  await user.click(within(dialog).getByRole("button", { name: "Next" }));
  await user.click(await within(dialog).findByLabelText("Sample message"));
  await user.paste('[{"TagName":"INVENTED_BLOCK","addrStart":1001,"Data":[1,-nan]}]');
  await user.click(within(dialog).getByRole("button", { name: "Decode sample" }));
  expect(await within(dialog).findByText("signal_0 = 1")).toBeInTheDocument();
  expect(test.mock.calls[0]?.[0].definition).toEqual(large.definition);
}
