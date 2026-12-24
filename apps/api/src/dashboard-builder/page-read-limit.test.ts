import { describe, it } from "vitest";

import {
  everyDiagramStatementUsesTheLimitedClient,
  mimicNodesAnswers503OnATimeout,
  siteWidgetsAnswers503OnATimeout,
} from "./page-read-limit.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F4.426 — the page-read time limit in the two site-page reads", () => {
  it("W1 site-widgets answers 503 on a timeout, raw or wrapped", siteWidgetsAnswers503OnATimeout);
  it("W2 mimic-nodes answers 503 on a timeout", mimicNodesAnswers503OnATimeout);
  it("W3 every diagram statement uses the limited client", everyDiagramStatementUsesTheLimitedClient);
});
