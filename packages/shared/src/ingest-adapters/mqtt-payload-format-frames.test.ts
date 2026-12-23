import { describe, it } from "vitest";

import {
  aBitOfAnUnusableValueIsNull,
  aBitReadsFromTheLeastSignificant,
  aBitWorksWithEveryDeclarativeRoot,
  aCutNumberBecomesNull,
  aFramesDefinitionHoldsA1024Readings,
  aMissingFrameOmitsOnlyItsReadings,
  aNanBecomesNull,
  aRealSyntaxErrorStaysNotJson,
  aStartMismatchOmitsTheGuardedReading,
  anOversizedArrayIsRefusedBeforeItsElements,
  parsingStaysStrictWithoutTheOption,
  textInsideAStringIsNotTouched,
  theBitShapeIsStrict,
  theEditableSchemaAppliesTheFramesRules,
  theFirstOfTwoFramesWithOneNameWins,
  theFramesPartsAreRefusedOutOfPlace,
  theFramesRootKeepsTheArrayRules,
  theOptionWorksWithEveryDeclarativeRoot,
  theOtherRootsStayAt128,
  thePlantSampleIsOneRecordKeyedByTheTopic,
  timeComesFromTheFirstElement,
} from "./mqtt-payload-format-frames.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F4.425 — the frames root (ADR 0116 Amendment 1 decisions 1, 2, 6)", () => {
  it("F1 decodes the plant sample as one record keyed by the topic", () => thePlantSampleIsOneRecordKeyedByTheTopic());
  it("F2 omits only the readings of a missing frame", () => aMissingFrameOmitsOnlyItsReadings());
  it("F3 omits a guarded reading when the start differs", () => aStartMismatchOmitsTheGuardedReading());
  it("F4 uses the first of two frames with one name", () => theFirstOfTwoFramesWithOneNameWins());
  it("F5 reads time from the first element", () => timeComesFromTheFirstElement());
  it("F6 keeps the array root's rules", () => theFramesRootKeepsTheArrayRules());
  it("F7 refuses each part outside its root", () => theFramesPartsAreRefusedOutOfPlace());
  it("F8 applies the rules in the admin's edit schema", () => theEditableSchemaAppliesTheFramesRules());
});

describe("F4.425 — the bit reading (decision 3)", () => {
  it("B1 counts bits from the least significant", () => aBitReadsFromTheLeastSignificant());
  it("B2 gives null for a value that is not a 16-bit integer", () => aBitOfAnUnusableValueIsNull());
  it("B3 works with every declarative root", () => aBitWorksWithEveryDeclarativeRoot());
  it("B4 keeps the shape strict", () => theBitShapeIsStrict());
});

describe("F4.425 — invalid numbers, opt-in (decision 4)", () => {
  it("N1 turns nan and inf tokens into null", () => aNanBecomesNull());
  it("N2 turns a cut number into null", () => aCutNumberBecomesNull());
  it("N3 leaves text inside a string alone", () => textInsideAStringIsNotTouched());
  it("N4 keeps a real syntax error as not-json", () => aRealSyntaxErrorStaysNotJson());
  it("N5 stays strict without the option", () => parsingStaysStrictWithoutTheOption());
  it("N6 works with every declarative root", () => theOptionWorksWithEveryDeclarativeRoot());
});

describe("F4.425 — the readings caps (decision 5)", () => {
  it("C1 holds 1,024 readings under frames", () => aFramesDefinitionHoldsA1024Readings());
  it("C2 keeps the other roots at 128", () => theOtherRootsStayAt128());
  it("C3 refuses an oversized array before its elements", () => anOversizedArrayIsRefusedBeforeItsElements());
});
