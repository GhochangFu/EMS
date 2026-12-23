import "./load-env";
import "./observability/tracing";

import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { type NestExpressApplication } from "@nestjs/platform-express";
import { Logger as PinoLogger } from "nestjs-pino";

import { SwaggerModule } from "@nestjs/swagger";

import { AppModule } from "./app.module";
import { registerJsonBodyParsers } from "./common/json-body-limits";
import { ZodErrorFilter } from "./common/zod-error.filter";
import { GLOBAL_PREFIX, GLOBAL_PREFIX_OPTIONS } from "./global-prefix";
import { areApiDocsEnabled } from "./openapi/api-docs-enabled";
import { buildOpenApiDocument } from "./openapi/openapi-document";
import { createClientIpLimitMiddleware } from "./rate-limit/client-ip-limit.middleware";
import { RateLimiterService } from "./rate-limit/rate-limiter.service";
import { createSocketIoAdapter } from "./realtime/redis-io.adapter";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  app.useLogger(app.get(PinoLogger));
  app.useWebSocketAdapter(await createSocketIoAdapter(app));

  // `F4.108` / ADR 0060 decision 2 — **the first exception filter this
  // application has ever registered.**
  //
  // 44 `idParamSchema.parse(id)` calls across 12 controllers sit outside a
  // `try`, so a mistyped uuid reached Nest's default handler and answered
  // `500 Internal server error`: recorded as a server fault, and unreadable to
  // the operator who pasted the link. This answers 400 with `err.flatten()`,
  // the body the 70 already-guarded sites throw and `apiErrorMessage` renders.
  //
  // **Global rather than 12 `@UseFilters()`** (decision 4): a thirteenth
  // controller added later would otherwise start unprotected. What makes the
  // blanket 400 honest is decision 1, which landed first — every stored-data
  // parse goes through `parseStoredContract` and raises a 500 this filter does
  // not catch. Do not widen `@Catch(ZodError)`.
  app.useGlobalFilters(new ZodErrorFilter());

  app.setGlobalPrefix(GLOBAL_PREFIX, GLOBAL_PREFIX_OPTIONS);
  app.enableCors({
    origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
    credentials: true,
    // The SPA is another origin, so a download's filename in
    // `Content-Disposition` is invisible to its `fetch` unless exposed — every
    // xlsx download (the onboarding template, `F2.7`'s mapping sheet) fell back
    // to its default name until the F2.7 PR 2 browser run noticed.
    exposedHeaders: ["Content-Disposition"],
  });

  // `F4.17` / ADR 0125 decision 8 — the client address behind the reverse
  // proxy. A hop count, read from the right of `X-Forwarded-For`, so a client
  // cannot choose its own bucket by prepending to the header. `0` (the
  // default) trusts no forwarded header: correct for direct local access. The
  // AWS chain (Caddy → web nginx → api) sets 2.
  //
  // Then **Stage 1** (decisions 1 and 2): per client IP, on every `/api/v1`
  // request, registered here so it runs before the Nest router and every
  // guard, pipe and multer buffer. `/health` and `/metrics` are never counted.
  // **After `enableCors`**: a refusal must carry the CORS headers, or the SPA
  // reads a CORS failure instead of a 429; and a preflight is answered by the
  // CORS middleware before it is ever counted.
  const rateLimiter = app.get(RateLimiterService);
  app.set("trust proxy", rateLimiter.config.trustProxyHops);
  app.use(createClientIpLimitMiddleware(rateLimiter));
  // `F4.425` — the payload format writes take a larger JSON body than the
  // default. After the per-IP limit, so under `enforce` a refused request's body
  // is never read.
  registerJsonBodyParsers(app);
  Logger.log(
    `Rate limits: mode ${rateLimiter.mode}, trusted proxy hops ${rateLimiter.config.trustProxyHops}`,
    "Bootstrap",
  );

  // `F4.20` / ADR 0029 **Amendment 2** — the docs are absent or open, never
  // guarded, and the whole route is registered only where they are wanted.
  //
  // The accepted decision put the document behind `JwtAuthGuard`. That was
  // implemented, deployed and then measured not to work: **Swagger UI does not
  // send an `Authorization` header when it fetches the spec**, so the shell got
  // a 401 it cannot recover from and rendered "No operations defined in spec!".
  // A guarded document is unreadable from a browser by construction. The owner
  // chose absence in production over a page that cannot work.
  //
  // So where enabled, both the UI and the document are **unauthenticated** —
  // deliberately, and `areApiDocsEnabled` is what keeps that out of production.
  // Where disabled, `SwaggerModule.setup` is never called and no route exists
  // to probe.
  if (areApiDocsEnabled(process.env)) {
    const { document } = buildOpenApiDocument(app);
    SwaggerModule.setup("docs", app, document, {
      useGlobalPrefix: true,
      customSiteTitle: "Verve EMS API",
    });
    Logger.log(
      "OpenAPI docs at /api/v1/docs (UNAUTHENTICATED — set API_DOCS_ENABLED=false to disable)",
      "Bootstrap",
    );
  }

  const port = Number(process.env.PORT) || 4000;
  await app.listen(port);
  Logger.log(`API listening on http://localhost:${port}`, "Bootstrap");
}

void bootstrap();
