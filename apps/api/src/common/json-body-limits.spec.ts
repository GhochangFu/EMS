import "reflect-metadata";

import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { Body, Controller, Module, Post, Put } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { expect } from "vitest";

import { MQTT_PAYLOAD_FORMAT_FRAMES_READINGS_CAP, createMqttPayloadFormatBodySchema } from "@bms/shared";

import { GLOBAL_PREFIX } from "../global-prefix";
import { registerJsonBodyParsers, takesPayloadFormatBody } from "./json-body-limits";

/**
 * `F4.425` — a 1,024-reading payload format fits its routes' body limit, and no
 * other route's limit moves. A real HTTP server with the application's own
 * registration; the controller has no dependency, so no metadata is needed.
 * Vitest entry point: the sibling `.test.ts` (ADR 0014).
 */

const size = (body: unknown) => ({ readings: (body as { definition?: { readings?: unknown[] } }).definition?.readings?.length ?? null });

@Controller()
class EchoController {
  @Post("admin/mqtt-payload-formats")
  create(@Body() body: unknown) {
    return size(body);
  }
  @Post("admin/mqtt-payload-formats/test")
  test(@Body() body: unknown) {
    return size(body);
  }
  @Put("admin/mqtt-payload-formats/:code")
  edit(@Body() body: unknown) {
    return size(body);
  }
  @Post("admin/other")
  other(@Body() body: unknown) {
    return size(body);
  }
}

@Module({ controllers: [EchoController] })
class EchoModule {}

/** The largest format by reading count, with the long keys and names a plant uses. */
const LARGEST = {
  code: "invented-stp-frames",
  name: "Invented plant",
  definition: {
    kind: "declarative",
    root: "frames",
    frames: { name: ["TagName"], start: ["addrStart"] },
    invalidNumbers: "null",
    readings: Array.from({ length: MQTT_PAYLOAD_FORMAT_FRAMES_READINGS_CAP }, (_, i) => ({
      key: `noc_data_bop_bool_w${i >> 4}_b${i % 16}_pump_running_status`,
      frame: "NOC_DATA_BOP_BOOL_PART1",
      start: 1001,
      bit: { path: ["Data"], index: i >> 4, bit: i % 16 },
    })),
  },
};

async function send(requests: ReadonlyArray<{ method: string; path: string; body: string | Uint8Array; encoding?: string }>) {
  const app = await NestFactory.create<NestExpressApplication>(EchoModule, { logger: false });
  app.setGlobalPrefix(GLOBAL_PREFIX);
  registerJsonBodyParsers(app);
  await app.listen(0, "127.0.0.1");
  try {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const out: Array<{ status: number; readings: unknown }> = [];
    for (const { method, path, body, encoding } of requests) {
      const res = await fetch(`http://127.0.0.1:${port}/${GLOBAL_PREFIX}/${path}`, {
        method,
        headers: { "content-type": "application/json", ...(encoding === undefined ? {} : { "content-encoding": encoding }) },
        body,
      });
      out.push({ status: res.status, readings: ((await res.json()) as { readings?: unknown }).readings });
    }
    return out;
  } finally {
    await app.close();
  }
}

/** The largest format, with a 64 KiB sample on the test route, reaches each of its three routes whole. */
export async function theLargestFormatReachesItsRoutes(): Promise<void> {
  expect(createMqttPayloadFormatBodySchema.safeParse(LARGEST).success).toBe(true);
  const body = JSON.stringify(LARGEST);
  expect(body.length).toBeGreaterThan(100 * 1024);
  const withSample = JSON.stringify({ definition: LARGEST.definition, sample: "x".repeat(64 * 1024) });
  expect(
    await send([
      { method: "POST", path: "admin/mqtt-payload-formats", body },
      { method: "PUT", path: "admin/mqtt-payload-formats/invented-stp-frames", body },
      { method: "POST", path: "admin/mqtt-payload-formats/test", body: withSample },
    ]),
  ).toEqual([
    { status: 201, readings: 1024 },
    { status: 200, readings: 1024 },
    { status: 201, readings: 1024 },
  ]);
}

/** Another route still parses a small body and still refuses one over the default. */
export async function anotherRouteKeepsTheDefaultLimit(): Promise<void> {
  const small = JSON.stringify({ definition: { readings: [1, 2] } });
  const results = await send([
    { method: "POST", path: "admin/other", body: small },
    { method: "POST", path: "admin/other", body: JSON.stringify(LARGEST) },
  ]);
  expect(results.map((r) => r.status)).toEqual([201, 413]);
  expect(results[0]!.readings).toBe(2);
}

/** The larger limit is itself a limit. */
export async function aBodyOverTheLargerLimitIsRefused(): Promise<void> {
  const body = JSON.stringify({ definition: {}, sample: "x".repeat(513 * 1024) });
  expect((await send([{ method: "POST", path: "admin/mqtt-payload-formats/test", body }])).map((r) => r.status)).toEqual([413]);
}

/** A small compressed body cannot unpack to the larger limit; the default parser still takes one. */
export async function theLargerLimitTakesNoCompressedBody(): Promise<void> {
  const body = gzipSync(JSON.stringify({ definition: { readings: [1] } }));
  const results = await send([
    { method: "POST", path: "admin/mqtt-payload-formats/test", body, encoding: "gzip" },
    { method: "POST", path: "admin/other", body, encoding: "gzip" },
  ]);
  expect(results.map((r) => r.status)).toEqual([415, 201]);
}

/** Only a JSON POST or PUT of that exact path gets it. */
export function onlyThePayloadFormatWritesMatch(): void {
  const json = { "content-type": "application/json; charset=utf-8" };
  const is = (method: string, url: string, headers: Record<string, string> = json) => takesPayloadFormatBody({ method, url, headers });
  const base = "/api/v1/admin/mqtt-payload-formats";
  for (const [method, url] of [["POST", base], ["POST", `${base}/`], ["POST", `${base}/test?x=1`], ["PUT", `${base}/a-b`], ["PUT", base.toUpperCase()]]) {
    expect(is(method!, url!), `${method} ${url}`).toBe(true);
  }
  expect(is("GET", base)).toBe(false);
  expect(is("DELETE", `${base}/a`)).toBe(false);
  expect(is("POST", `${base}-other`)).toBe(false);
  expect(is("POST", `/api/v1/onboarding?next=${base}`)).toBe(false);
  expect(is("POST", base, { "content-type": "text/plain" })).toBe(false);
  expect(is("POST", base, {})).toBe(false);
}

/** `main.ts` registers them, after the per-IP rate limit. A source scan: importing it boots the application. */
export function mainRegistersTheParsersAfterTheRateLimit(): void {
  const source = readFileSync(join(__dirname, "..", "main.ts"), "utf8");
  const limit = source.search(/^ {2}app\.use\(createClientIpLimitMiddleware\(rateLimiter\)\);$/m);
  const parsers = source.search(/^ {2}registerJsonBodyParsers\(app\);$/m);
  expect(limit, "the rate limit registration").toBeGreaterThan(-1);
  expect(parsers, "main.ts must call registerJsonBodyParsers(app) after the rate limit").toBeGreaterThan(limit);
}
