import { BadRequestException } from "@nestjs/common";

import { deviceProfileCodeSchema } from "@bms/shared";
import type { OnboardingDraft } from "@bms/shared";

/**
 * `F1.3` plan T11.1 — the workbook's poll-protocol cells (`unit_id`, `profile_code`), moved out of
 * `onboarding-excel.service.ts` (near §4.5's ceiling) unchanged. `F1.2` plan PR 11 (ADR 0141
 * decision 23) wrote them for a Modbus TCP row. Each cell is checked here and refused by row and
 * column, never repeated (§4.3); a profile code is resolved for the session's organization by the
 * upload (`applyWorkbookProfiles`), not here.
 */

/** `F1.2` plan PR 11: a whole number of one to three digits; the draft schema bounds it to 0–247 or 255. */
const UNIT_ID_CELL = /^\d{1,3}$/;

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
  if (profileCode !== "" && protocol !== "modbus_tcp") {
    throw new BadRequestException(
      `RTU row ${rowNumber} names a profile_code, which applies to a Modbus TCP RTU only; clear it or set the protocol to modbus_tcp`,
    );
  }
  if (profileCode !== "" && !deviceProfileCodeSchema.safeParse(profileCode).success) {
    throw new BadRequestException(
      `RTU row ${rowNumber} has a profile_code that is not a device profile code (letters, digits, _ and -, at most 64); copy it from the Device profiles page and upload the workbook again`,
    );
  }
  // F1.2 (PR 4 code review 3): a Modbus TCP row carries only what `modbusDraftConfigSchema`
  // accepts — host and port, 502 by default, and (plan PR 11) the unit id under `device`.
  const config =
    protocol === "modbus_tcp"
      ? {
          host,
          port: Number.isFinite(port) ? port : 502,
          ...(unitIdCell === "" ? {} : { device: { unitId: Number.parseInt(unitIdCell, 10) } }),
        }
      : null;
  return { config, profileCode: profileCode === "" ? null : profileCode };
}
