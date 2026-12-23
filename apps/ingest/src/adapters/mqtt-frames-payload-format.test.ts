import { describe, it } from "vitest";

import {
  aMovedBlockIsAbsentNotWrong,
  aPlantMessageEmitsUnderTheTopic,
  sevenHundredPointsLeaveInOneBatch,
} from "./mqtt-frames-payload-format.spec.js";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F4.425 — MQTT adapter, a plant in one message (ADR 0116 Amendment 1)", () => {
  it("A6 emits the plant's readings under its topic", async () => aPlantMessageEmitsUnderTheTopic());
  it("A7 omits a block whose start address moved", async () => aMovedBlockIsAbsentNotWrong());
  it("A8 emits 700 points in one batch", async () => sevenHundredPointsLeaveInOneBatch());
});
