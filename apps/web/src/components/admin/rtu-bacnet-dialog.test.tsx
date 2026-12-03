// @vitest-environment jsdom
import { cleanup } from "@testing-library/react";
import { afterEach, describe, it, vi } from "vitest";

import {
  aBacnetRefusalShowsInlineAndStays,
  anEmptyBacnetIntervalSendsNull,
  noBacnetProfileSaysWhereToMakeOne,
  storedBacnetSettingsAreSentBack,
  theBacnetAdapterDefaultIsNamed,
  theBacnetDialogOpensOnTheStoredBind,
} from "./rtu-bacnet-dialog.spec";

/** `F1.3` — the RTU BACnet settings dialog (ADR 0143 decisions 5, 6 and 15, plan T9.4). */
describe("F1.3 — RtuBacnetDialog", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("BD1 opens on the stored bind with the organization's BACnet profiles only", async () => {
    await theBacnetDialogOpensOnTheStoredBind();
  });

  it("BD2 an empty interval sends null and the body names the profile and instance", async () => {
    await anEmptyBacnetIntervalSendsNull();
  });

  it("BD3 names the BACnet adapter default; over 360 s warns", async () => {
    await theBacnetAdapterDefaultIsNamed();
  });

  it("BD4 no profile sends nothing; an IPv6 host is refused; a 409 shows inline", async () => {
    await aBacnetRefusalShowsInlineAndStays();
  });

  it("BD5 an organization with no BACnet profile says where to make one", async () => {
    await noBacnetProfileSaysWhereToMakeOne();
  });

  it("BD6 stored advanced settings are prefilled and sent back", async () => {
    await storedBacnetSettingsAreSentBack();
  });
});
