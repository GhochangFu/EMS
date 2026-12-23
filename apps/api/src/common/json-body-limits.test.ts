import { describe, it } from "vitest";

import {
  aBodyOverTheLargerLimitIsRefused,
  anotherRouteKeepsTheDefaultLimit,
  mainRegistersTheParsersAfterTheRateLimit,
  onlyThePayloadFormatWritesMatch,
  theLargerLimitTakesNoCompressedBody,
  theLargestFormatReachesItsRoutes,
} from "./json-body-limits.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F4.425 — the JSON body limits (ADR 0116 Amendment 1)", () => {
  it("takes a 1,024-reading format on its create, edit and test routes", async () => theLargestFormatReachesItsRoutes());
  it("keeps the default limit on every other route", async () => anotherRouteKeepsTheDefaultLimit());
  it("refuses a body over the larger limit", async () => aBodyOverTheLargerLimitIsRefused());
  it("takes no compressed body at the larger limit", async () => theLargerLimitTakesNoCompressedBody());
  it("matches only the payload format writes", () => onlyThePayloadFormatWritesMatch());
  it("is registered in main.ts after the per-IP rate limit", () => mainRegistersTheParsersAfterTheRateLimit());
});
