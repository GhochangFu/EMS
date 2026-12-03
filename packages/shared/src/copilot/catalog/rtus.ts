import { setRtuPayloadFormatBodySchema } from "../../contracts/mqtt-payload-formats";
import { createRtuBodySchema, updateRtuBodySchema } from "../../contracts/rtu-writes";
import { emptyBody, fieldList, quoted, text, uuidParam } from "./summary-text";
import type { CatalogEntry, ExcludedRoute } from "./types";

const RTU = { kind: "rtu", param: "id" } as const;
const SOURCE = {
  id: "source",
  title: "Source",
  fields: ["mqttTopic", "externalRtuId", "rtuCode", "stationCode", "stationName", "expectedIntervalSeconds", "ingestEnabled"],
} as const;
const METADATA = { id: "metadata", title: "Metadata", fields: ["meta"] } as const;

/**
 * `F3.86` PR 3a (ADR 0099 release 2, plan §5.1) — the RTUs. One file per
 * area, so the wizard PRs never edit the same catalog file (plan §4.5).
 *
 * A create lives at the site its body's `locationId` names, with the route's
 * own check on that site (`parent`); an update cannot move an RTU (the body
 * has no `locationId`), so the RTU's own site is the one checked.
 */
export const RTU_ENTRIES: readonly CatalogEntry[] = [
  {
    id: "rtu.create",
    title: "Create an RTU",
    method: "POST",
    path: "/admin/rtus",
    params: {},
    body: createRtuBodySchema,
    bodyName: "createRtuBodySchema",
    clientOnly: [],
    risk: "create",
    target: { kind: "parent", field: "locationId", of: "location" },
    refs: [],
    formulas: [],
    steps: [
      { id: "basics", title: "Basics", fields: ["locationId", "code", "displayName", "sourceType", "domain"] },
      SOURCE,
      METADATA,
    ],
    summary: ({ body, targetName, organizationName }) =>
      `Create the RTU ${quoted(text(body, "displayName"))} (${text(body, "code")}) at ${quoted(targetName)} in ${organizationName}.`,
  },
  {
    id: "rtu.update",
    title: "Edit an RTU",
    method: "PATCH",
    path: "/admin/rtus/:id",
    params: { id: uuidParam },
    body: updateRtuBodySchema,
    bodyName: "updateRtuBodySchema",
    clientOnly: [],
    risk: "edit",
    target: RTU,
    refs: [],
    formulas: [],
    steps: [{ id: "basics", title: "Basics", fields: ["code", "displayName", "sourceType", "domain"] }, SOURCE, METADATA],
    summary: ({ body, targetName }) => `Change ${fieldList(body)} of the RTU ${quoted(targetName)}.`,
  },
  {
    id: "rtu.deactivate",
    title: "Deactivate an RTU",
    method: "POST",
    path: "/admin/rtus/:id/deactivate",
    params: { id: uuidParam },
    body: emptyBody,
    bodyName: null,
    clientOnly: [],
    risk: "deactivate",
    target: RTU,
    refs: [],
    formulas: [],
    steps: [],
    // F4.339 (ADR 0117 decision 8): the card says what happens to the topic.
    summary: ({ targetName }) =>
      `Deactivate the RTU ${quoted(targetName)}. Its MQTT topic, if any, is released and restored on reactivate when still free.`,
  },
  {
    id: "rtu.reactivate",
    title: "Reactivate an RTU",
    method: "POST",
    path: "/admin/rtus/:id/reactivate",
    params: { id: uuidParam },
    body: emptyBody,
    bodyName: null,
    clientOnly: [],
    risk: "edit",
    target: RTU,
    refs: [],
    formulas: [],
    steps: [],
    summary: ({ targetName }) => `Reactivate the RTU ${quoted(targetName)}.`,
  },
  {
    // `F4.334` / ADR 0099 Amendment 17 decision 4: one step, since the RTU form holds no
    // payload format field. One card per RTU, as for every per-row entry.
    id: "rtu.setPayloadFormat",
    title: "Set an RTU's payload format",
    method: "PUT",
    path: "/admin/rtus/:id/payload-format",
    params: { id: uuidParam },
    body: setRtuPayloadFormatBodySchema,
    bodyName: "setRtuPayloadFormatBodySchema",
    clientOnly: [],
    risk: "edit",
    target: RTU,
    refs: [],
    formulas: [],
    steps: [{ id: "format", title: "Payload format", fields: ["payloadFormat"] }],
    summary: ({ body, targetName, payloadFormat }) => {
      const to = typeof body.payloadFormat === "string" ? body.payloadFormat : "the built-in ThinkIoT envelope";
      const from = typeof payloadFormat === "string" ? payloadFormat : "the built-in ThinkIoT envelope";
      return (
        `Set the payload format of the RTU ${quoted(targetName)} from ${quoted(from)} to ${quoted(to)}. ` +
        "Ingest decodes its messages with the new format from its next reload."
      );
    },
  },
];

/**
 * The area's write routes that are not entries. `F4.333` (ADR 0129 decision 2):
 * a credential is typed on a form, never through chat (ADR 0022). `F1.2`: the
 * Modbus bind (plan §1 puts a catalog entry for any new route out of scope). `F1.3`: the BACnet
 * bind, for the same reason (its plan §1).
 */
export const RTU_PENDING: readonly ExcludedRoute[] = [
  { method: "PUT", path: "/admin/rtus/:id/credentials", reason: "a credential route (ADR 0022, ADR 0129)" },
  // `F1.2` (ADR 0141 decision 15, plan M18): the Modbus bind copies a profile's registers; the plan
  // ships no copilot entry for any of its routes.
  { method: "PUT", path: "/admin/rtus/:id/modbus", reason: "the Modbus bind has no catalog entry in F1.2 (ADR 0141)" },
  // `F1.3` (ADR 0143 decision 15, plan C19): the BACnet bind copies a profile's points; the plan
  // ships no copilot entry for any new route.
  { method: "PUT", path: "/admin/rtus/:id/bacnet", reason: "the BACnet bind has no catalog entry in F1.3 (ADR 0143)" },
];
