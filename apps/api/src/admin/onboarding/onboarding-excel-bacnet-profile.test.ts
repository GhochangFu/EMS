import { describe, it } from "vitest";

import {
  assertABacnetRowCarriesItsInstanceAndProfileCode,
  assertABacnetRowNeedsItsOwnHostAndAWholePort,
  assertABadDeviceInstanceIsRefusedWithoutEcho,
  assertEachPollCellStaysOnItsProtocol,
  assertTheTemplateNamesDeviceInstanceLast,
  assertTheUploadResolvesEachCodeForItsRowsProtocol,
} from "./onboarding-excel-bacnet-profile.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 PR 11 — the workbook names a BACnet profile and device instance (ADR 0143 decision 15)", () => {
  it("XB1 names device_instance after the older columns", () => assertTheTemplateNamesDeviceInstanceLast());
  it("XB2 carries a BACnet row's instance and profile code", () => assertABacnetRowCarriesItsInstanceAndProfileCode());
  it("XB3 refuses a bad device instance without echo", () => assertABadDeviceInstanceIsRefusedWithoutEcho());
  it("XB4 keeps each poll cell on its own protocol's row", () => assertEachPollCellStaysOnItsProtocol());
  it("XB5 resolves each code for its row's protocol", () => assertTheUploadResolvesEachCodeForItsRowsProtocol());
  it("XB6 refuses a blank host or a non-whole port on a BACnet row", () => assertABacnetRowNeedsItsOwnHostAndAWholePort());
});
