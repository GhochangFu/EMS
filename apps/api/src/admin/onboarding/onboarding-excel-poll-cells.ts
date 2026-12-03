import { BadRequestException } from "@nestjs/common";

import { BACNET_DEFAULT_PORT, BACNET_INSTANCE_MAX, deviceProfileCodeSchema } from "@bms/shared";
import type { OnboardingDraft } from "@bms/shared";

/**
 * `F1.3` plan T11.1 — the workbook's poll-protocol cells, moved out of
 * `onboarding-excel.service.ts` (near §4.5's ceiling). `F1.2` plan PR 11 (ADR 0141 decision 23)
 * wrote `unit_id` and `profile_code` for a Modbus TCP row; `F1.3` plan T11.2 (ADR 0143 decision
 * 15) adds a trailing `device_instance` for a BACnet/IP row and lets `profile_code` name a BACnet
 * profile. Each cell is checked here and refused by row and column, never repeated (§4.3); a
 * profile code is resolved for the session's organization and the row's protocol by the upload
 * (`applyWorkbookProfiles`), not here.
 */

/** `F1.2` plan PR 11: a whole number of one to three digits; the draft schema bounds it to 0–247 or 255. */
const UNIT_ID_CELL = /^\d{1,3}$/;

/** `F1.3` plan T11.2: a whole number of one to seven digits, then bounded to 0–4,194,302 here. */
const DEVICE_INSTANCE_CELL = /^\d{1,7}$/;

type DraftProtocol = NonNullable<OnboardingDraft["rtus"]>[number]["protocol"];

/** One RTU row's poll-protocol reading: its config when the row is a poll protocol's, and its profile code. */
export type PollCells = {
  /** The row's whole `config` for a poll protocol; `null` for a row the caller builds (MQTT and the rest). */
  readonly config: Record<string, unknown> | null;
  /** The `profile_code` cell, checked against the code class; `null` when blank. */
  readonly profileCode: string | null;
};

/** The cells of one row the reader needs, already bounded by the caller. */
export type PollRow = {
  /** The 1-based data-row number the refusals name. */
  readonly rowNumber: number;
  readonly protocol: DraftProtocol;
  readonly host: string;
  readonly port: number;
  /** Reads one column's cell by header name; `""` when the column is absent. */
  readonly cell: (column: string) => string;
};

/** The `device_instance` cell of a BACnet row, as a number; `null` when blank. */
function deviceInstanceOf(rowNumber: number, protocol: DraftProtocol, cell: string): number | null {
  if (cell === "") {
    return null;
  }
  if (protocol !== "bacnet") {
    throw new BadRequestException(
      `RTU row ${rowNumber} names a device_instance, which applies to a BACnet/IP RTU only; clear it or set the protocol to bacnet`,
    );
  }
  const instance = DEVICE_INSTANCE_CELL.test(cell) ? Number.parseInt(cell, 10) : Number.NaN;
  if (!(instance <= BACNET_INSTANCE_MAX)) {
    throw new BadRequestException(
      `RTU row ${rowNumber} has a device_instance that is not a whole number from 0 to 4,194,302; copy the controller's Device object instance and upload the workbook again`,
    );
  }
  return instance;
}

/** One RTU row's poll-protocol cells, checked and refused by row and column; the row's config for Modbus TCP or BACnet/IP. */
export function parsePollCells(row: PollRow): PollCells {
  const { rowNumber, protocol, host, port, cell } = row;
  const unitIdCell = cell("unit_id").trim();
  if (unitIdCell !== "" && !UNIT_ID_CELL.test(unitIdCell)) {
    throw new BadRequestException(
      `RTU row ${rowNumber} has a unit_id that is not a whole number; use 0 to 247, or 255, and upload the workbook again`,
    );
  }
  // PR 11 review L4: a unit id on another protocol's row is refused, as a profile code is.
  if (unitIdCell !== "" && protocol !== "modbus_tcp") {
    throw new BadRequestException(
      `RTU row ${rowNumber} names a unit_id, which applies to a Modbus TCP RTU only; clear it or set the protocol to modbus_tcp`,
    );
  }
  const profileCode = cell("profile_code").trim();
  if (profileCode !== "" && protocol !== "modbus_tcp" && protocol !== "bacnet") {
    throw new BadRequestException(
      `RTU row ${rowNumber} names a profile_code, which applies to a Modbus TCP or BACnet/IP RTU only; clear it or set the protocol to modbus_tcp or bacnet`,
    );
  }
  if (profileCode !== "" && !deviceProfileCodeSchema.safeParse(profileCode).success) {
    throw new BadRequestException(
      `RTU row ${rowNumber} has a profile_code that is not a device profile code (letters, digits, _ and -, at most 64); copy it from the Device profiles page and upload the workbook again`,
    );
  }
  const deviceInstance = deviceInstanceOf(rowNumber, protocol, cell("device_instance").trim());
  let config: Record<string, unknown> | null = null;
  if (protocol === "modbus_tcp") {
    // F1.2 (PR 4 code review 3): a Modbus TCP row carries only what `modbusDraftConfigSchema`
    // accepts — host and port, 502 by default, and (plan PR 11) the unit id under `device`.
    config = {
      host,
      port: Number.isFinite(port) ? port : 502,
      ...(unitIdCell === "" ? {} : { device: { unitId: Number.parseInt(unitIdCell, 10) } }),
    };
  } else if (protocol === "bacnet") {
    // PR 11 security review: a BACnet row never borrows the MQTT broker's name for a blank host,
    // nor reads `47808abc` as 47808 — a typo must not point a poller at an unrelated host.
    if (cell("host").trim() === "") {
      throw new BadRequestException(`RTU row ${rowNumber} has no host; a BACnet/IP RTU needs the device's address`);
    }
    const portCell = cell("port").trim();
    if (portCell !== "" && !/^\d{1,5}$/.test(portCell)) {
      throw new BadRequestException(
        `RTU row ${rowNumber} has a port that is not a whole number; use 1 to 65535, or leave it blank for 47808, and upload the workbook again`,
      );
    }
    // F1.3 T11.2: only what `bacnetDraftConfigSchema` accepts — host, port (47808 when the cell is
    // blank, not the MQTT default the caller reads), and the device instance under `device`.
    config = {
      host,
      port: portCell === "" ? BACNET_DEFAULT_PORT : port,
      ...(deviceInstance === null ? {} : { device: { deviceInstance } }),
    };
  }
  return { config, profileCode: profileCode === "" ? null : profileCode };
}
