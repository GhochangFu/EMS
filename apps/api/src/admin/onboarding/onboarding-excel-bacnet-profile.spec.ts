import { bacnetDraftConfigSchema, type DeviceProfileProtocol } from "@bms/shared";

import { applyWorkbookProfiles, type OnboardingProfileRef } from "./onboarding-device-profiles";
import { OnboardingExcelService } from "./onboarding-excel.service";
import { buildWorkbookBuffer, refusalMessage, templateRows } from "./onboarding-excel.service.spec";

/**
 * `F1.3` plan T11.2 (ADR 0143 decision 15) — the workbook binds a BACnet profile the way it binds a
 * Modbus one (`onboarding-excel-modbus-profile.spec.ts`): a trailing `device_instance` column,
 * after `profile_code`, so a workbook built before it still reads; `profile_code` is accepted on a
 * `bacnet` row; the device instance is refused on any other row. Every refusal names the row and
 * the column, never the cell (§4.3, §9.6).
 */

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

const LOCATION_TYPE_CODES = ["smoc_campus", "rsmoc", "csmoc", "pump_station"] as const;
const FIRST_RTU_ROW = 6;
const PROTOCOL = 2;
const HOST = 3;
const PORT = 4;
const UNIT_ID = 9;
const PROFILE_CODE = 10;
const DEVICE_INSTANCE = 11;

/** The template with its second RTU row rewritten as `protocol` with the given cells. */
function pollRow(cells: { protocol?: string; host?: string; port?: string; unitId?: string; profile?: string; instance?: string }): (string | number)[][] {
  const rows = templateRows();
  const row = [...rows[FIRST_RTU_ROW + 1]];
  while (row.length <= DEVICE_INSTANCE) {
    row.push("");
  }
  row[PROTOCOL] = cells.protocol ?? "bacnet";
  if (cells.host !== undefined) {
    row[HOST] = cells.host;
  }
  row[PORT] = cells.port ?? "";
  row[UNIT_ID] = cells.unitId ?? "";
  row[PROFILE_CODE] = cells.profile ?? "";
  row[DEVICE_INSTANCE] = cells.instance ?? "";
  rows[FIRST_RTU_ROW + 1] = row;
  return rows;
}

function parse(rows: (string | number)[][]) {
  return new OnboardingExcelService().parseUpload(buildWorkbookBuffer(rows), LOCATION_TYPE_CODES);
}

/** XB1 — the template names `device_instance` last, after the eleven older columns. */
export function assertTheTemplateNamesDeviceInstanceLast(): void {
  const header = templateRows()[FIRST_RTU_ROW - 1].map(String);
  assert(header.length === DEVICE_INSTANCE + 1 && header[DEVICE_INSTANCE] === "device_instance", `got ${JSON.stringify(header)}`);
  assert(header[PROFILE_CODE] === "profile_code", "profile_code keeps its column");
}

/**
 * XB2 — a BACnet row carries host, port (47808 when blank) and the device instance under
 * `device`, and nothing of MQTT's; its profile code goes to `rtuProfileCodes`; ingest stays off.
 */
export function assertABacnetRowCarriesItsInstanceAndProfileCode(): void {
  const parsed = parse(pollRow({ instance: "1234", profile: "ahu-demo" }));
  const rtu = parsed.rtus[1];
  const host = (rtu.config as { host: string }).host;
  assert(
    JSON.stringify(rtu.config) === JSON.stringify({ host, port: 47808, device: { deviceInstance: 1234 } }),
    `got ${JSON.stringify(rtu.config)}`,
  );
  assert(bacnetDraftConfigSchema.safeParse(rtu.config).success, "the row passes the BACnet draft schema");
  assert(rtu.ingestEnabled === false, "ingest is switched on in the chat or the wizard, never by the sheet");
  // 2026-12-04 security review M1: with ingest off the row holds no fleet-wide device key; the
  // chat's `ingest on` writes the row's code (CP10), and the validator refuses ingest on without one.
  assert(rtu.rtuCode === undefined, `no device key while ingest is off, got ${String(rtu.rtuCode)}`);
  assert(JSON.stringify(parsed.rtuProfileCodes) === JSON.stringify([{ rtuIndex: 1, code: "ahu-demo" }]), `got ${JSON.stringify(parsed.rtuProfileCodes)}`);
  const plain = parse(pollRow({ port: "47809" }));
  assert(JSON.stringify(plain.rtus[1].config) === JSON.stringify({ host, port: 47809 }), `got ${JSON.stringify(plain.rtus[1].config)}`);
  assert(plain.rtuProfileCodes.length === 0, "no code, nothing to resolve");
}

/** XB3 — a device instance that is not a whole number in 0–4,194,302 is refused by row and column, never echoed. */
export function assertABadDeviceInstanceIsRefusedWithoutEcho(): void {
  for (const instance of ["s3ntinel", "1.5", "-1", "4194303", "12345678"]) {
    const message = refusalMessage(buildWorkbookBuffer(pollRow({ instance })), `device_instance ${instance}`);
    assert(message.startsWith("RTU row 2 ") && message.includes("device_instance"), `the row and column are named, got ${message}`);
    assert(!message.includes(instance), `no cell is echoed, got ${message}`);
  }
}

/**
 * XB4 — the device instance belongs to a BACnet row, the unit id to a Modbus one: each on the
 * other's row (or an MQTT one) is refused. A profile code on an MQTT row names both protocols.
 */
export function assertEachPollCellStaysOnItsProtocol(): void {
  for (const protocol of ["modbus_tcp", "mqtt"]) {
    const message = refusalMessage(buildWorkbookBuffer(pollRow({ protocol, instance: "7" })), `device_instance on ${protocol}`);
    assert(message.includes("RTU row 2") && message.includes("device_instance") && message.includes("BACnet/IP"), `got ${message}`);
  }
  const unit = refusalMessage(buildWorkbookBuffer(pollRow({ unitId: "7" })), "unit_id on bacnet");
  assert(unit.includes("RTU row 2") && unit.includes("unit_id") && unit.includes("Modbus TCP"), `got ${unit}`);
  const profile = refusalMessage(buildWorkbookBuffer(pollRow({ protocol: "mqtt", profile: "ahu-demo" })), "profile_code on mqtt");
  assert(profile.includes("profile_code") && profile.includes("Modbus TCP") && profile.includes("BACnet/IP"), `got ${profile}`);
}

/** XB5 — the upload resolves each row's code for that row's protocol, and writes the id on the row. */
export async function assertTheUploadResolvesEachCodeForItsRowsProtocol(): Promise<void> {
  const rows = pollRow({ instance: "1234", profile: "ahu-demo" });
  // The template's third RTU row is its Modbus example; give it a profile too.
  const modbusRow = [...rows[FIRST_RTU_ROW + 2]];
  while (modbusRow.length <= PROFILE_CODE) {
    modbusRow.push("");
  }
  modbusRow[PROFILE_CODE] = "pm5110";
  rows[FIRST_RTU_ROW + 2] = modbusRow;
  const parsed = parse(rows);
  const asked: [DeviceProfileProtocol, string[]][] = [];
  const refs: Record<string, OnboardingProfileRef> = {
    "bacnet/ahu-demo": { id: "0b9c8d7e-6f50-4a1b-8c2d-3e4f5a6b7c8d", code: "ahu-demo", version: 1 },
    "modbus_tcp/pm5110": { id: "6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b", code: "pm5110", version: 2 },
  };
  await applyWorkbookProfiles(parsed, async (protocol, codes) => {
    asked.push([protocol, [...codes]]);
    return new Map(codes.flatMap((code) => (refs[`${protocol}/${code}`] ? [[code, refs[`${protocol}/${code}`]] as const] : [])));
  });
  asked.sort(([a], [b]) => a.localeCompare(b));
  assert(JSON.stringify(asked) === JSON.stringify([["bacnet", ["ahu-demo"]], ["modbus_tcp", ["pm5110"]]]), `got ${JSON.stringify(asked)}`);
  const bacnet = parsed.rtus[1].config as Record<string, unknown>;
  assert(bacnet.profileId === refs["bacnet/ahu-demo"].id, `got ${JSON.stringify(bacnet)}`);
  assert(bacnetDraftConfigSchema.safeParse(bacnet).success, "the resolved BACnet row passes its draft schema");
  assert((parsed.rtus[2].config as Record<string, unknown>).profileId === refs["modbus_tcp/pm5110"].id, "the Modbus row too");

  // A Modbus code on a BACnet row is not found for BACnet: the row is refused.
  const crossed = parse(pollRow({ instance: "1234", profile: "pm5110" }));
  let caught: unknown;
  await applyWorkbookProfiles(crossed, async (protocol, codes) =>
    new Map(codes.flatMap((code) => (refs[`${protocol}/${code}`] ? [[code, refs[`${protocol}/${code}`]] as const] : []))),
  ).catch((err: unknown) => {
    caught = err;
  });
  assert(caught instanceof Error && caught.message.startsWith("RTU row 2 "), `got ${String(caught)}`);
}

/**
 * XB6 (PR 11 security review) — a BACnet row never falls back to another host or a guessed port:
 * a blank `host` cell would otherwise become the MQTT broker's name, and `parseInt` would read
 * `47808abc` as 47808, so a typo could poll an unrelated host. Both are refused by row and column.
 */
export function assertABacnetRowNeedsItsOwnHostAndAWholePort(): void {
  const blank = refusalMessage(buildWorkbookBuffer(pollRow({ host: "" })), "blank host on bacnet");
  assert(blank.startsWith("RTU row 2 ") && blank.includes("host"), `got ${blank}`);
  for (const port of ["47808abc", "x", "1.5"]) {
    const message = refusalMessage(buildWorkbookBuffer(pollRow({ port })), `port ${port} on bacnet`);
    assert(message.startsWith("RTU row 2 ") && message.includes("port") && !message.includes(port), `got ${message}`);
  }
  assert(templateRows()[FIRST_RTU_ROW - 1][HOST] === "host" && templateRows()[FIRST_RTU_ROW - 1][PORT] === "port", "column indexes");
}
