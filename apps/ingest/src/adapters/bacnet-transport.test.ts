import { describe, it } from "vitest";

import {
  assertAFailedLookupOrBindRejectsOpen,
  assertAReplyFromAnotherPeerIsDropped,
  assertASocketErrorReachesTheListener,
  assertTheLibraryClassIsFoundUnderEitherInterop,
  assertCloseClosesTheSocketOnce,
  assertCovRoundTripsInOurTerms,
  assertEachLibraryFailureMapsToItsKind,
  assertOnlyATimeoutIsRetried,
  assertTheS4CapturedValuesDecode,
  assertTheSocketBindsAnEphemeralPortAndSendsToTheResolvedAddress,
} from "./bacnet-transport.spec.js";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014). */
describe("F1.3 — the BACnet transport (plan T6.3, ADR 0143 decision 5)", () => {
  it("R1 binds an ephemeral port and sends to the resolved address", async () => {
    await assertTheSocketBindsAnEphemeralPortAndSendsToTheResolvedAddress();
  });
  it("R2 maps each library failure to its kind", async () => {
    await assertEachLibraryFailureMapsToItsKind();
  });
  it("R3 retries a timeout and nothing else", async () => {
    await assertOnlyATimeoutIsRetried();
  });
  it("R4 reports a socket error", async () => {
    await assertASocketErrorReachesTheListener();
  });
  it("R5 closes the socket once", async () => {
    await assertCloseClosesTheSocketOnce();
  });
  it("R6 rejects open() on a failed lookup or bind", async () => {
    await assertAFailedLookupOrBindRejectsOpen();
  });
  it("R7 subscribes, decodes a notification and cancels", async () => {
    await assertCovRoundTripsInOurTerms();
  });
  it("R9 drops a reply from any peer but the device (security review B1)", async () => {
    await assertAReplyFromAnotherPeerIsDropped();
  });
  it("R10 finds the library class under Node's and Vite's interop (review)", () => {
    assertTheLibraryClassIsFoundUnderEitherInterop();
  });
  it("R8 decodes the values captured from bacserv", () => {
    assertTheS4CapturedValuesDecode();
  });
});
