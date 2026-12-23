import type { IncomingMessage } from "node:http";

import type { NestExpressApplication } from "@nestjs/platform-express";

import { GLOBAL_PREFIX } from "../global-prefix";

/**
 * `F4.425` (ADR 0116 Amendment 1 decisions 5 and 7) — the JSON body limits.
 *
 * Every route keeps the framework's default (100 kB) but one catalog: a
 * `frames` payload format holds up to 1,024 readings, which is about 118 kB of
 * JSON before indentation, and the test route takes such a definition **and** a
 * 64 KiB sample. Raising the limit for that path alone keeps the bound the
 * other routes rely on (the onboarding draft's derived limits among them).
 *
 * It holds a plant's names, not every definition the schema could accept: 1,024
 * readings with every key, frame and path at its longest would be larger.
 *
 * The body is read before any guard runs, so an unauthenticated caller can send
 * the larger body too. So the larger parser takes no compressed body (a few
 * hundred bytes of gzip would unpack to the whole limit), and it runs after the
 * per-IP rate limit, which refuses only when `RATE_LIMIT_MODE` is `enforce`.
 */
export const PAYLOAD_FORMATS_JSON_BODY_LIMIT = "512kb";

const PAYLOAD_FORMATS_PATH = `/${GLOBAL_PREFIX}/admin/mqtt-payload-formats`;
const JSON_CONTENT_TYPE = /^application\/json(?:;|$)/i;

/** True for a JSON `POST` or `PUT` of a payload format: the create, edit and test routes. */
export function takesPayloadFormatBody(req: Pick<IncomingMessage, "method" | "url" | "headers">): boolean {
  if (req.method !== "POST" && req.method !== "PUT") {
    return false;
  }
  if (!JSON_CONTENT_TYPE.test((req.headers["content-type"] ?? "").replaceAll(" ", ""))) {
    return false;
  }
  // Express matches a path in any case, so this does too.
  const path = (req.url ?? "").split("?", 1)[0]!.toLowerCase();
  return path === PAYLOAD_FORMATS_PATH || path.startsWith(`${PAYLOAD_FORMATS_PATH}/`);
}

/**
 * Registers both JSON parsers, the larger one first: a body the first one read
 * is not read again. The second call is needed, because Nest skips its own
 * default parser once any JSON parser is registered, and every other route
 * would then receive no body.
 */
export function registerJsonBodyParsers(app: Pick<NestExpressApplication, "useBodyParser">): void {
  app.useBodyParser("json", { limit: PAYLOAD_FORMATS_JSON_BODY_LIMIT, type: takesPayloadFormatBody, inflate: false });
  app.useBodyParser("json");
}
