import {
  type HostAllowList,
  hostAllowListAllows,
  hostAllowListEntryMessage,
  isHostName,
  parseHostAllowList,
  parseIpv4,
} from "./modbus-tcp-hosts";

/**
 * `F1.3` / ADR 0143 decisions 5 and 10, Amendment 1 (b) — the BACnet hosts the
 * cloud ingest host may read (`BACNET_HOSTS`), and the one spelling of a
 * BACnet host.
 *
 * The same format and parser as `MODBUS_TCP_HOSTS` (plan C4): unset or blank
 * is the empty list, and the empty list allows nothing. The configured string
 * is matched, never the address a name resolves to. Only the refusal differs:
 * it names `BACNET_HOSTS`, so a typo here never reports the Modbus variable.
 *
 * Reachable from `./ingest`, so from the web bundle: this file imports nothing
 * from Node and never uses `Buffer`.
 */

/** The environment variable that names the BACnet hosts the cloud host may read. */
export const BACNET_HOSTS_ENV = "BACNET_HOSTS";

/**
 * A bad `BACNET_HOSTS` entry; the ingest host refuses to start. The message
 * names the entry's 1-based **position**, never its text, so a secret pasted
 * into the variable by mistake never reaches a log line.
 */
export class BacnetHostsConfigError extends Error {
  constructor(position: number) {
    super(hostAllowListEntryMessage(BACNET_HOSTS_ENV, position));
    this.name = "BacnetHostsConfigError";
  }
}

/** The parsed `BACNET_HOSTS` list. */
export type BacnetHostAllowList = HostAllowList;

/**
 * Parses `BACNET_HOSTS`: comma-separated host names, IPv4 literals, IPv6
 * literals or IPv4 CIDR blocks, as `MODBUS_TCP_HOSTS`. An IPv6 entry parses
 * but never matches: `bacnetHostAllowed` refuses any host that is not a BACnet
 * host first. A bad entry throws `BacnetHostsConfigError` with its position.
 */
export function parseBacnetHosts(raw: string | undefined): BacnetHostAllowList {
  return parseHostAllowList(raw, (position) => new BacnetHostsConfigError(position));
}

/**
 * Whether the cloud host may read `host`, the RTU's configured BACnet host. A
 * host that is not a BACnet host (`isBacnetHost`: an IPv6 literal, a port, a
 * slash) is refused before the list is read, whatever the list holds; the rest
 * is matched in its canonical spelling, as an exact match of the configured
 * string or an IPv4 literal inside a CIDR block. A host name never matches a
 * block; names are not resolved here.
 */
export function bacnetHostAllowed(host: string, allow: BacnetHostAllowList): boolean {
  return isBacnetHost(host) && hostAllowListAllows(canonicalBacnetHost(host), allow);
}

/**
 * The one spelling of a BACnet host, so the stored host, the endpoint key and
 * the allow-list agree: trimmed, lower case, one trailing dot dropped
 * (`Controller.Local.` is `controller.local`).
 */
export function canonicalBacnetHost(host: string): string {
  const lower = host.trim().toLowerCase();
  return lower.length > 1 && lower.endsWith(".") ? lower.slice(0, -1) : lower;
}

/**
 * Whether `host`, once canonical, is an IPv4 literal or a DNS host name
 * (Amendment 1 (b)). An IPv6 literal is refused, because the library opens a
 * `udp4` socket and splits an address on `:` (plan M16); so is anything with a
 * port, a slash or whitespace, and a dotted string that is not a valid IPv4
 * literal (`999.1.1.1`, `010.0.0.1`), which a resolver might read as one.
 */
export function isBacnetHost(host: string): boolean {
  if (/[\s/:]/.test(host)) {
    return false;
  }
  const canonical = canonicalBacnetHost(host);
  return canonical !== "" && (parseIpv4(canonical) !== null || isHostName(canonical));
}
