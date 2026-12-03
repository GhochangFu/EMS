import { expect } from "vitest";

import {
  DEVICE_PROFILE_PROTOCOLS,
  deviceProfileCodeSchema,
  deviceProfileReferenceSchema,
  deviceProfileSourceSchema,
} from "./ingest-device-profile";
import * as modbus from "./ingest-modbus";

/**
 * `F1.3` plan T5.1 (C3) / ADR 0143 decision 12 — the profile parts every
 * protocol shares: the code class, the strict `source` citation and the
 * `{ code, version }` reference a bound device carries.
 *
 * Assertions live here; `ingest-device-profile.test.ts` is the vitest entry
 * point (ADR 0014). The Modbus module re-exports the parts it held before the
 * move, by identity, so no importer of `ingest-modbus.ts` changes.
 */

const source = (over: Record<string, unknown> = {}) => ({
  document: "Site points list",
  revision: "2026-12-03",
  pages: "1-4",
  ...over,
});

export function assertTheProtocolListIsUnchanged(): void {
  expect([...DEVICE_PROFILE_PROTOCOLS]).toEqual(["modbus_tcp", "bacnet"]);
}

export function assertTheCodeIsTheCatalogClassUpTo64(): void {
  for (const code of ["bacserv-demo", "A_1", "x".repeat(64)]) {
    expect(deviceProfileCodeSchema.safeParse(code).success, code).toBe(true);
  }
  for (const code of ["", "x".repeat(65), "has space", "dot.ted", "slash/ed", "ünïcode"]) {
    expect(deviceProfileCodeSchema.safeParse(code).success, code).toBe(false);
  }
}

export function assertTheSourceIsStrictAndTrimmed(): void {
  expect(deviceProfileSourceSchema.parse(source({ document: "  Points list  " })).document).toBe("Points list");
  for (const key of ["document", "revision", "pages"]) {
    expect(deviceProfileSourceSchema.safeParse(source({ [key]: undefined })).success, `${key} missing`).toBe(false);
    expect(deviceProfileSourceSchema.safeParse(source({ [key]: "   " })).success, `${key} blank`).toBe(false);
    expect(deviceProfileSourceSchema.safeParse(source({ [key]: "x".repeat(257) })).success, `${key} long`).toBe(
      false,
    );
  }
  expect(deviceProfileSourceSchema.safeParse(source({ url: "https://x" })).success).toBe(false);
}

export function assertTheReferenceIsACodeAndAPositiveVersion(): void {
  expect(deviceProfileReferenceSchema.parse({ code: "bacserv-demo", version: 1 })).toEqual({
    code: "bacserv-demo",
    version: 1,
  });
  for (const version of [0, -1, 1.5, "1"]) {
    expect(deviceProfileReferenceSchema.safeParse({ code: "a", version }).success, String(version)).toBe(false);
  }
  expect(deviceProfileReferenceSchema.safeParse({ code: "a b", version: 1 }).success).toBe(false);
  expect(deviceProfileReferenceSchema.safeParse({ code: "a", version: 1, protocol: "bacnet" }).success).toBe(false);
}

export function assertModbusStillExportsTheThreeByIdentity(): void {
  expect(modbus.deviceProfileCodeSchema).toBe(deviceProfileCodeSchema);
  expect(modbus.modbusProfileReferenceSchema).toBe(deviceProfileReferenceSchema);
  expect(modbus.deviceProfileSchema.shape.source).toBe(deviceProfileSourceSchema);
}
