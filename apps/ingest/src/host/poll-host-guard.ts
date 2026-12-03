import {
  bacnetHostAllowed,
  modbusTcpHostAllowed,
  type BacnetHostAllowList,
  type IngestProtocol,
  type ModbusTcpHostAllowList,
} from "@bms/shared/ingest";

/**
 * The cloud host's allow-lists for the protocols it dials itself (ADR 0141
 * decision 22, ADR 0143 decision 10; `F1.3` plan C17). Moved out of
 * `bindings.ts` so that file does not grow past its line cap with each new
 * poll protocol.
 *
 * The RTU's configured host string is matched, after its own schema has
 * parsed it, and never the address a name resolves to. An absent list allows
 * nothing: fail closed. The edge plans elsewhere and never reads these.
 */

/** The two lists, as `PlanOptions` carries them. */
export type PollHostLists = {
  /** `MODBUS_TCP_HOSTS`, parsed. */
  readonly modbusTcpHosts?: ModbusTcpHostAllowList;
  /** `BACNET_HOSTS`, parsed. */
  readonly bacnetHosts?: BacnetHostAllowList;
};

/** Why an RTU was skipped by the guard: one reason per protocol. */
export type PollHostRefusal = "modbus-host-not-allowed" | "bacnet-host-not-allowed";

/** Every reason the guard gives; `main.ts` logs each RTU skipped with one of these once. */
export const POLL_HOST_REFUSALS: readonly PollHostRefusal[] = ["modbus-host-not-allowed", "bacnet-host-not-allowed"];

const NO_HOSTS: ModbusTcpHostAllowList = { names: new Set(), ipv4Cidrs: [] };

/**
 * The refusal for an RTU of `protocol` whose parsed connection slice is
 * `config`, or `null` when the host may dial it (or the protocol has no list).
 * Every protocol is named (review SHOULD-FIX 4): one added to
 * `INGEST_PROTOCOLS` fails the typecheck here until it is placed on a side.
 */
export function pollHostRefusal(protocol: IngestProtocol, config: unknown, lists: PollHostLists): PollHostRefusal | null {
  const host = (config as { host?: unknown } | null)?.host;
  switch (protocol) {
    case "modbus_tcp":
      return typeof host === "string" && modbusTcpHostAllowed(host, lists.modbusTcpHosts ?? NO_HOSTS)
        ? null
        : "modbus-host-not-allowed";
    case "bacnet":
      return typeof host === "string" && bacnetHostAllowed(host, lists.bacnetHosts ?? NO_HOSTS)
        ? null
        : "bacnet-host-not-allowed";
    case "mqtt":
    case "opc_ua":
    case "snmp":
    case "rest_poller":
      // Not dialled by a host allow-list: MQTT is pushed to the broker; the
      // others have no adapter yet, and the one that adds it decides.
      return null;
    default:
      return unlisted(protocol);
  }
}

function unlisted(protocol: never): never {
  throw new Error(`no host rule for ingest protocol ${String(protocol)}`);
}
