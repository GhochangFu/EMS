import { describe, it } from "vitest";

import {
  aDuplicateObjectMarksTheSecondRow,
  aDuplicateSourceKeyIsLabelled,
  anEmptyListNamesItsProtocolsNoun,
  tooManyRowsAreRefused,
} from "./device-profile-row-drafts.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 device profile row checks", () => {
  it("D1 an empty list names its protocol's noun", () => anEmptyListNamesItsProtocolsNoun());
  it("D2 one row over the bound is refused, with the protocol's bound and noun", () => tooManyRowsAreRefused());
  it("D3 a duplicate source key is labelled Source key on the second row", () => aDuplicateSourceKeyIsLabelled());
  it("D4 two points on one object mark the second row", () => aDuplicateObjectMarksTheSecondRow());
});
