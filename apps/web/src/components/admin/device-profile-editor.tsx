import { useState } from "react";
import { deviceProfileCodeSchema, deviceProfileSchema } from "@bms/shared";
import type {
  BacnetPoint,
  DeviceProfileProtocol,
  ModbusRegister,
} from "@bms/shared";
import type { DeviceProfileDto } from "@bms/shared/contracts";

import {
  useCreateDeviceProfile,
  useSaveDeviceProfileVersion,
} from "../../api/admin/device-profiles";
import { ApiError } from "../../lib/api-error";
import { apiErrorMessage } from "../../lib/api-error-message";
import { SectionCard } from "../section-card";
import { DeviceProfileBacnetRows } from "./device-profile-bacnet-rows";
import { DeviceProfileModbusRows } from "./device-profile-modbus-rows";
import {
  type BacnetRowDraft,
  bacnetRowOf,
  checkBacnetRows,
  checkModbusRows,
  DEVICE_PROFILE_PROTOCOL_LABELS,
  emptyBacnetRow,
  emptyModbusRow,
  type ModbusRowDraft,
  modbusRowOf,
} from "./device-profile-row-drafts";

type DeviceProfileEditorProps = {
  /** The organization a new profile is created in; an opened profile keeps its own. */
  organizationId: string;
  /** After a save that landed, and on Cancel. */
  onClose: () => void;
  /** From the stale-save message: the page closes the editor and reads the list again. */
  onReload: () => void;
} & (
  | {
      /**
       * The row the editor was opened on — the NEWEST version of its code (the
       * page guarantees it). Save sends its `version` as `baseVersion`, and its
       * protocol, which never changes (ADR 0143 decision 13).
       */
      base: DeviceProfileDto;
      protocol?: never;
    }
  | {
      /** A new profile. */
      base: null;
      /** Chosen once, before the editor opens ("New profile" asks it); not editable here. */
      protocol: DeviceProfileProtocol;
    }
);

type Fields = {
  code: string;
  vendor: string;
  model: string;
  document: string;
  revision: string;
  pages: string;
};

/** The code rule in words; the page's Copy form says the same. */
const CODE_RULE = "A code is letters, digits, _ and -, at most 64 characters.";

const STALE_SAVE_SENTENCE =
  "Someone saved a newer version of this profile while you were editing it. Reload to open the newest version, then make your change again.";

/** The first message the shared field schema gives, or `null`. */
function fieldMessage(
  schema: {
    safeParse: (value: unknown) => {
      success: boolean;
      error?: { issues: { message: string }[] };
    };
  },
  value: string,
): string | null {
  const parsed = schema.safeParse(value);
  return parsed.success
    ? null
    : (parsed.error?.issues[0]?.message ?? "Invalid");
}

/** `rows` with the row of `key` patched and marked touched. */
function patched<R extends { key: number; touched: boolean }>(
  rows: R[],
  key: number,
  patch: Partial<R>,
): R[] {
  return rows.map((row) =>
    row.key === key ? { ...row, ...patch, touched: true } : row,
  );
}

const sourceShape = deviceProfileSchema.shape.source.shape;

/** The point list a body sends, tagged with its protocol so the body type follows. */
type Listed =
  | { protocol: "modbus_tcp"; registers: ModbusRegister[] }
  | { protocol: "bacnet"; registers: BacnetPoint[] };

/**
 * `F1.2` (ADR 0141 decision 13, plan T6.1, rulings P2 and P12b) — the device
 * profile editor: the descriptive fields and the point list, edited as rows
 * of a table (P12b: no raw JSON, no CSV paste).
 *
 * **One protocol per profile** (`F1.3`, ADR 0143 decision 13, plan T8.1). The
 * protocol is the opened row's, or the one the page asked for before a new
 * profile; it is shown, never offered. The editor dispatches on it to
 * `DeviceProfileModbusRows` (registers) or `DeviceProfileBacnetRows` (points),
 * checks the rows with that protocol's shared schemas
 * (`device-profile-row-drafts.ts`) and names it in the body.
 *
 * **Save is always a new row.** An opened profile saves through
 * `POST /admin/device-profiles/:id/versions` with the opened row's version as
 * `baseVersion` (P2); there is no PATCH. A 409 means another save landed on
 * that code since the editor opened, and the editor says so and offers a
 * reload rather than retrying on top of it. A new profile is
 * `POST /admin/device-profiles`.
 */
export function DeviceProfileEditor(props: DeviceProfileEditorProps) {
  const { organizationId, base, onClose, onReload } = props;
  const protocol: DeviceProfileProtocol =
    props.base === null ? props.protocol : props.base.protocol;
  const label = DEVICE_PROFILE_PROTOCOL_LABELS[protocol];

  const [fields, setFields] = useState<Fields>(() => ({
    code: "",
    vendor: base?.vendor ?? "",
    model: base?.model ?? "",
    document: base?.source.document ?? "",
    revision: base?.source.revision ?? "",
    pages: base?.source.pages ?? "",
  }));
  // One list per protocol; only the profile's own is ever filled, rendered or sent.
  const [modbusRows, setModbusRows] = useState<ModbusRowDraft[]>(() =>
    base?.protocol === "modbus_tcp"
      ? base.registers.map(modbusRowOf)
      : base === null && protocol === "modbus_tcp"
        ? [emptyModbusRow()]
        : [],
  );
  const [bacnetRows, setBacnetRows] = useState<BacnetRowDraft[]>(() =>
    base?.protocol === "bacnet"
      ? base.registers.map(bacnetRowOf)
      : base === null && protocol === "bacnet"
        ? [emptyBacnetRow()]
        : [],
  );
  const [submitted, setSubmitted] = useState(false);
  const [failure, setFailure] = useState<{
    stale: boolean;
    message: string;
  } | null>(null);

  const createM = useCreateDeviceProfile();
  const saveM = useSaveDeviceProfileVersion();
  const pending = createM.isPending || saveM.isPending;

  const checked =
    protocol === "bacnet"
      ? { protocol, ...checkBacnetRows(bacnetRows) }
      : { protocol, ...checkModbusRows(modbusRows) };
  const touched =
    protocol === "bacnet"
      ? bacnetRows.map((row) => row.touched)
      : modbusRows.map((row) => row.touched);
  const shownMessages = checked.rowMessages.map((messages, index) =>
    submitted || touched[index] ? messages : [],
  );

  const fieldErrors: Partial<Record<keyof Fields, string | null>> = {
    code:
      base || deviceProfileCodeSchema.safeParse(fields.code.trim()).success
        ? null
        : CODE_RULE,
    vendor: fieldMessage(deviceProfileSchema.shape.vendor, fields.vendor),
    model: fieldMessage(deviceProfileSchema.shape.model, fields.model),
    document: fieldMessage(sourceShape.document, fields.document),
    revision: fieldMessage(sourceShape.revision, fields.revision),
    pages: fieldMessage(sourceShape.pages, fields.pages),
  };
  const fieldsValid = Object.values(fieldErrors).every(
    (message) => message === null,
  );

  function setField(name: keyof Fields, value: string): void {
    setFields((current) => ({ ...current, [name]: value }));
  }

  function onFailure(error: unknown): void {
    if (base && error instanceof ApiError && error.status === 409) {
      setFailure({ stale: true, message: STALE_SAVE_SENTENCE });
      return;
    }
    setFailure({ stale: false, message: apiErrorMessage(error) });
  }

  /** The clean list in its protocol's arm, or `null` while any row or the list is refused. */
  function listed(): Listed | null {
    if (checked.protocol === "bacnet") {
      return checked.entries === null
        ? null
        : { protocol: "bacnet", registers: checked.entries };
    }
    return checked.entries === null
      ? null
      : { protocol: "modbus_tcp", registers: checked.entries };
  }

  function save(): void {
    setSubmitted(true);
    setFailure(null);
    const list = listed();
    if (!fieldsValid || list === null) return;
    const common = {
      vendor: fields.vendor.trim(),
      model: fields.model.trim(),
      source: {
        document: fields.document.trim(),
        revision: fields.revision.trim(),
        pages: fields.pages.trim(),
      },
      ...list,
    };
    if (base) {
      saveM.mutate(
        { id: base.id, body: { baseVersion: base.version, ...common } },
        { onSuccess: onClose, onError: onFailure },
      );
    } else {
      createM.mutate(
        { organizationId, code: fields.code.trim(), ...common },
        { onSuccess: onClose, onError: onFailure },
      );
    }
  }

  const textField = (name: keyof Fields, fieldLabel: string) => {
    const message = submitted ? fieldErrors[name] : null;
    const id = `device-profile-${name}`;
    return (
      <div>
        <label
          htmlFor={id}
          className="block text-xs font-semibold text-ink-muted"
        >
          {fieldLabel}
        </label>
        <input
          id={id}
          className="mt-1 w-full surface-field px-3 py-2 text-sm"
          value={fields[name]}
          aria-invalid={message ? true : undefined}
          onChange={(event) => setField(name, event.target.value)}
        />
        {message ? (
          <p className="mt-1 text-xs text-critical-ink">{message}</p>
        ) : null}
      </div>
    );
  };

  const title = base
    ? `Edit ${base.code}, ${label} (from v${base.version})`
    : `New ${label} profile`;
  const rowsInvalid = checked.rowMessages.some(
    (messages) => messages.length > 0,
  );

  return (
    <SectionCard
      title={title}
      subtitle={
        base
          ? "Saving writes a new version; the versions before it are kept unchanged."
          : "Saved as version 1."
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <span className="block text-xs font-semibold text-ink-muted">
              Protocol
            </span>
            {/* Shown, never offered: a profile's protocol is fixed when it is created (ADR 0143 decision 13). */}
            <p className="mt-1 py-2 text-sm" data-profile-protocol={protocol}>
              {label}
            </p>
          </div>
          {base ? null : textField("code", "Code")}
          {textField("vendor", "Vendor")}
          {textField("model", "Model")}
          {textField("document", "Manual")}
          {textField("revision", "Revision")}
          {textField("pages", "Pages")}
        </div>

        {protocol === "bacnet" ? (
          <DeviceProfileBacnetRows
            rows={bacnetRows}
            messages={shownMessages}
            onChange={(key, patch) =>
              setBacnetRows((current) => patched(current, key, patch))
            }
            onRemove={(key) =>
              setBacnetRows((current) =>
                current.filter((row) => row.key !== key),
              )
            }
          />
        ) : (
          <DeviceProfileModbusRows
            rows={modbusRows}
            messages={shownMessages}
            onChange={(key, patch) =>
              setModbusRows((current) => patched(current, key, patch))
            }
            onRemove={(key) =>
              setModbusRows((current) =>
                current.filter((row) => row.key !== key),
              )
            }
          />
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="surface-button px-3 py-2 text-xs font-semibold"
            onClick={() =>
              protocol === "bacnet"
                ? setBacnetRows((current) => [...current, emptyBacnetRow()])
                : setModbusRows((current) => [...current, emptyModbusRow()])
            }
          >
            {protocol === "bacnet" ? "Add point" : "Add register"}
          </button>
          <span className="flex-1" />
          <button
            type="button"
            className="surface-button px-3 py-2 text-xs font-semibold"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="surface-button-primary bg-accent px-3 py-2 text-xs font-semibold text-on-accent disabled:opacity-60"
            disabled={pending}
            aria-busy={pending}
            onClick={save}
          >
            {pending ? "Saving…" : base ? "Save new version" : "Create profile"}
          </button>
        </div>

        {submitted && (!fieldsValid || checked.entries === null) ? (
          <p role="status" className="text-xs text-critical-ink">
            {rowsInvalid
              ? "Fix the marked rows before saving."
              : (checked.listMessage ?? "Fix the marked fields before saving.")}
          </p>
        ) : null}
        {failure ? (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-2 text-sm text-critical-ink"
          >
            <span>{failure.message}</span>
            {failure.stale ? (
              <button
                type="button"
                className="surface-button px-3 py-1 text-xs font-semibold"
                onClick={onReload}
              >
                Reload
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}
