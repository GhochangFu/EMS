import { expect } from "vitest";

import {
  BACNET_HOSTS_ENV,
  BacnetHostsConfigError,
  bacnetHostAllowed,
  canonicalBacnetHost,
  isBacnetHost,
  parseBacnetHosts,
} from "./bacnet-hosts";
import { ModbusTcpHostsConfigError, parseModbusTcpHosts } from "./modbus-tcp-hosts";

/**
 * `F1.3` plan T5.3 (C4) / ADR 0143 decision 10 — the `BACNET_HOSTS`
 * allow-list the cloud ingest host checks before it reads a BACnet endpoint,
 * and the one spelling of a BACnet host (decision 5, Amendment 1 (b)).
 *
 * Same format and parser as `MODBUS_TCP_HOSTS`; only the variable name in a
 * refusal differs. Assertions live here; `bacnet-hosts.test.ts` is the vitest
 * entry point (ADR 0014).
 */

function refusalOf(raw: string): Error {
  try {
    parseBacnetHosts(raw);
  } catch (err) {
    return err as Error;
  }
  throw new Error(`parseBacnetHosts accepted ${JSON.stringify(raw)}`);
}

export function assertUnsetAndBlankAllowNothing(): void {
  expect(BACNET_HOSTS_ENV).toBe("BACNET_HOSTS");
  for (const raw of [undefined, "", "  ", " ,, , "]) {
    const allow = parseBacnetHosts(raw);
    expect(allow.names.size, `names for ${JSON.stringify(raw)}`).toBe(0);
    expect(allow.ipv4Cidrs, `cidrs for ${JSON.stringify(raw)}`).toEqual([]);
    for (const host of ["bacnet-sim", "10.0.0.1", "0.0.0.0", "localhost"]) {
      expect(bacnetHostAllowed(host, allow), `${host} on an empty list`).toBe(false);
    }
  }
}

export function assertTheEntryFormatsAreModbus(): void {
  const raw = " Bacnet-Sim ,10.0.0.5,, 192.168.10.7/24 , FE80::1 ";
  const allow = parseBacnetHosts(raw);
  expect(allow).toEqual(parseModbusTcpHosts(raw));
  expect(bacnetHostAllowed("bacnet-sim", allow)).toBe(true);
  expect(bacnetHostAllowed("10.0.0.5", allow)).toBe(true);
  expect(bacnetHostAllowed("192.168.10.200", allow)).toBe(true);
  // Exact match on the configured string: no suffix, no neighbour, no name in a CIDR.
  expect(bacnetHostAllowed("a.bacnet-sim", allow)).toBe(false);
  expect(bacnetHostAllowed("10.0.0.6", allow)).toBe(false);
  expect(bacnetHostAllowed("192.168.11.1", allow)).toBe(false);
  expect(bacnetHostAllowed("controller.local", parseBacnetHosts("0.0.0.0/0"))).toBe(false);
}

export function assertABadEntryNamesBacnetHostsAndItsPosition(): void {
  for (const entry of ["host:47808", "10.0.0.1:47808", "*.site", "10.0.0.0/33", "999.1.1.1", "a b", "[::1]"]) {
    const err = refusalOf(`ok.site, 10.0.0.1 ,${entry}`);
    expect(err, entry).toBeInstanceOf(BacnetHostsConfigError);
    expect(err).not.toBeInstanceOf(ModbusTcpHostsConfigError);
    expect(err.name).toBe("BacnetHostsConfigError");
    expect(err.message).toBe("BACNET_HOSTS entry 3 is not a host name, an IP address or an IPv4 CIDR block");
    expect(err.message.includes(entry), `the refusal echoed ${entry}`).toBe(false);
    expect(err.message).not.toContain("MODBUS");
  }
  expect(refusalOf("a.site,,host:1").message).toContain("entry 3 ");
}

export function assertTheModbusRefusalStillNamesModbus(): void {
  expect(() => parseModbusTcpHosts("host:502")).toThrow(
    new ModbusTcpHostsConfigError(1),
  );
  expect(new ModbusTcpHostsConfigError(2).message).toBe(
    "MODBUS_TCP_HOSTS entry 2 is not a host name, an IP address or an IPv4 CIDR block",
  );
}

export function assertABacnetHostIsAnIpv4LiteralOrAName(): void {
  for (const host of ["10.0.0.5", "bacnet-sim", "controller.local", "localhost", "a1.b2.example"]) {
    expect(isBacnetHost(host), host).toBe(true);
  }
  for (const host of [
    "",
    "fe80::1",
    "::1",
    "::ffff:10.0.0.1",
    "controller:47808",
    "10.0.0.5:47808",
    "a/b",
    "10.0.0.0/24",
    "a b",
    "999.1.1.1",
    "1.2.3",
    "0x7f000001",
    "010.0.0.1",
    "*.site",
    "[::1]",
  ]) {
    expect(isBacnetHost(host), JSON.stringify(host)).toBe(false);
  }
}

export function assertTheCanonicalSpellingIsLowerCaseWithoutATrailingDot(): void {
  expect(canonicalBacnetHost("Controller.Local.")).toBe("controller.local");
  expect(canonicalBacnetHost("BACNET-SIM")).toBe("bacnet-sim");
  expect(canonicalBacnetHost("10.0.0.5")).toBe("10.0.0.5");
  expect(isBacnetHost("Controller.Local.")).toBe(true);
}

export function assertOnlyABacnetHostCanMatch(): void {
  // An IPv6 entry parses (the Modbus format) but never lets an IPv6 host through.
  const allow = parseBacnetHosts("::1, 0:0:0:0:0:0:0:1, fe80::1, ctl.local, 10.0.0.0/8");
  for (const host of ["::1", "0:0:0:0:0:0:0:1", "fe80::1", "FE80::1", "[::1]", "ctl.local:47808", "10.1.2.3/32"]) {
    expect(bacnetHostAllowed(host, allow), host).toBe(false);
  }
  // A host is matched in its canonical spelling.
  expect(bacnetHostAllowed("Ctl.Local.", allow)).toBe(true);
  expect(bacnetHostAllowed("10.1.2.3.", allow)).toBe(true);
}
