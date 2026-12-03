// @vitest-environment jsdom
import { afterEach, describe, it, vi } from "vitest";
import { cleanup } from "@testing-library/react";

import {
  aNewBacnetProfilePostsVersionOne,
  addsEditsAndRemovesAPointRow,
  savePostsABacnetVersionAndNeverAPatch,
  showsTheSharedSchemasMessageOnTheFailingPoint,
  theProtocolCannotBeChangedOnAnExistingProfile,
  twoPointsOnOneObjectMarkTheSecond,
} from "./device-profile-editor-bacnet.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014, ADR 0042 decision 2). */
describe("F1.3 device profile editor, BACnet profile", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("B1 adds, edits and removes a point row, and Save sends the points in order as a BACnet body", () =>
    addsEditsAndRemovesAPointRow());
  it("B2 shows the shared schema's message on the failing point only, and sends nothing", () =>
    showsTheSharedSchemasMessageOnTheFailingPoint());
  it("B3 two points on one object mark the second row", () => twoPointsOnOneObjectMarkTheSecond());
  it("B4 Save posts /:id/versions with protocol bacnet, never a PATCH", () =>
    savePostsABacnetVersionAndNeverAPatch());
  it("B5 a new BACnet profile posts /admin/device-profiles with protocol bacnet", () =>
    aNewBacnetProfilePostsVersionOne());
  it("B6 the protocol is shown and cannot be changed on an existing profile", () =>
    theProtocolCannotBeChangedOnAnExistingProfile());
});
