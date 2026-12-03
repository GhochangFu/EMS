import { describe, it } from "vitest";

import {
  assertAnMqttPlanIsUnchangedBesideAHybridFactory,
  assertASecondOrganizationIsRefusedOnAHybridEndpoint,
  assertTheHybridPlanCarriesTheResolvedInterval,
  assertTheHybridSchemaNeverSeesTheInterval,
} from "./bindings-hybrid.spec.js";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — a hybrid endpoint in the planner (ADR 0016 Amendment 11 (b))", () => {
  it("B1 strips pollIntervalMs before the adapter's schema sees the slice", () => {
    assertTheHybridSchemaNeverSeesTheInterval();
  });
  it("B2 carries the resolved interval on the plan", () => {
    assertTheHybridPlanCarriesTheResolvedInterval();
  });
  it("B3 skips a second organization's RTU as endpoint-organization-conflict", () => {
    assertASecondOrganizationIsRefusedOnAHybridEndpoint();
  });
  it("B4 leaves an MQTT plan unchanged", () => {
    assertAnMqttPlanIsUnchangedBesideAHybridFactory();
  });
});
