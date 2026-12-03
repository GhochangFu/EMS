import { vi } from "vitest";

import type { BacnetDeviceProfileDto, ModbusDeviceProfileDto, StockDeviceProfileDto } from "@bms/shared/contracts";

/**
 * `F1.2` (plan T6.1) — fixtures and the wire stub the two device-profile specs
 * share: `device-profile-editor.spec.tsx` and `device-profiles-page.spec.tsx`.
 * Not a test itself; nothing in the app imports it.
 *
 * `F1.3` (plan T7.3): every row and stock entry carries `protocol`. `profile`,
 * `register` and `stockProfile` are the Modbus arm; `bacnetProfile`, `point`
 * and `bacnetStockProfile` the BACnet arm (plan PR 8).
 */

/** The organization every fixture row belongs to. */
export const ORG_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

type Register = ModbusDeviceProfileDto["registers"][number];

/** A holding-register `uint16` entry with the defaults filled, as a response carries it. */
export function register(overrides: Partial<Register> & Pick<Register, "sourceKey" | "address">): Register {
  return {
    table: "holding",
    type: "uint16",
    wordOrder: "big",
    byteSwap: false,
    scale: 1,
    offset: 0,
    ...overrides,
  };
}

/** One unverified Modbus `bms.device_profiles` row of `ORG_ID`, as the API returns it. */
export function profile(
  overrides: Partial<ModbusDeviceProfileDto> & Pick<ModbusDeviceProfileDto, "id" | "code" | "version">,
): ModbusDeviceProfileDto {
  return {
    organizationId: ORG_ID,
    protocol: "modbus_tcp",
    vendor: "Spec Vendor",
    model: "SV-100",
    source: { document: "SV-100 manual", revision: "R2", pages: "12-14" },
    verified: false,
    registers: [register({ sourceKey: "kwh_total", address: 0 })],
    stockCode: null,
    stockVersion: null,
    createdBy: USER_ID,
    createdAt: new Date(0).toISOString(),
    ...overrides,
  };
}

type ModbusStockDto = Extract<StockDeviceProfileDto, { protocol: "modbus_tcp" }>;

/** One verified Modbus stock profile, as `GET /admin/device-profiles/stock` returns it. */
export function stockProfile(overrides: Partial<ModbusStockDto> & Pick<ModbusStockDto, "code">) {
  return {
    protocol: "modbus_tcp" as const,
    version: 1,
    vendor: "Stock Vendor",
    model: "ST-1",
    source: { document: "ST-1 manual", revision: "A", pages: "3" },
    verified: true,
    registers: [register({ sourceKey: "kwh_total", address: 0 })],
    ...overrides,
  } satisfies ModbusStockDto;
}

type Point = BacnetDeviceProfileDto["registers"][number];

/** An `analog-input` point with the defaults filled, as a response carries it. */
export function point(overrides: Partial<Point> & Pick<Point, "sourceKey" | "objectInstance">): Point {
  return { objectType: "analog-input", scale: 1, offset: 0, ...overrides };
}

/** One unverified BACnet `bms.device_profiles` row of `ORG_ID`, as the API returns it. */
export function bacnetProfile(
  overrides: Partial<BacnetDeviceProfileDto> & Pick<BacnetDeviceProfileDto, "id" | "code" | "version">,
): BacnetDeviceProfileDto {
  return {
    organizationId: ORG_ID,
    protocol: "bacnet",
    vendor: "Spec Controls",
    model: "SC-BAC",
    source: { document: "Site points list", revision: "2026-11-01", pages: "1-2" },
    verified: false,
    registers: [point({ sourceKey: "supply_temp", objectInstance: 1, unit: "degC" })],
    stockCode: null,
    stockVersion: null,
    createdBy: USER_ID,
    createdAt: new Date(0).toISOString(),
    ...overrides,
  };
}

type BacnetStockDto = Extract<StockDeviceProfileDto, { protocol: "bacnet" }>;

/** One unverified BACnet stock profile, as `GET /admin/device-profiles/stock` returns it. */
export function bacnetStockProfile(overrides: Partial<BacnetStockDto> & Pick<BacnetStockDto, "code">) {
  return {
    protocol: "bacnet" as const,
    version: 1,
    vendor: "Demo Controls",
    model: "bacserv",
    source: { document: "bacserv object list", revision: "1.7.0", pages: "1" },
    verified: false,
    registers: [point({ sourceKey: "zone_temp", objectInstance: 0 })],
    ...overrides,
  } satisfies BacnetStockDto;
}

/** One request as it left the client: the path after `/api/v1`, the method and the parsed body. */
export type WireCall = { path: string; method: string; body: unknown };

/** The status and JSON body `stubWire` answers a request with. */
export type WireReply = { status: number; body: unknown };

/**
 * Stubs `fetch` and records every request. `reply` answers each one; an
 * unanswered request is a 404, so a request the spec did not expect is visible
 * in `calls` and never reaches a local API.
 */
export function stubWire(reply: (call: WireCall) => WireReply | undefined): WireCall[] {
  const calls: WireCall[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const path = String(url).replace(/^.*\/api\/v1/, "");
    const body = typeof init.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
    const call = { path, method: (init.method ?? "GET").toUpperCase(), body };
    calls.push(call);
    const answer = reply(call) ?? { status: 404, body: { message: "not stubbed" } };
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  });
  return calls;
}
