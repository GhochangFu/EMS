// @vitest-environment jsdom
import { cleanup } from "@testing-library/react";
import { afterEach, describe, it } from "vitest";

import { useAuthStore } from "../../stores/auth-store";
import {
  aStoredDrawingReplacesTheCardsWithLiveStates,
  noDrawingKeepsTheCards,
  theExpandDialogDrawsItToo,
} from "./mimic-widget-live.classic.spec";

/** Vitest entry point — assertions live in the sibling `.spec` (ADR 0014); jsdom opts in here (ADR 0042). */
describe("F4.427 — a stored classic drawing on the live widget (ADR 0145, proposed)", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ accessToken: null });
  });

  it("replaces the cards with live states", async () => {
    await aStoredDrawingReplacesTheCardsWithLiveStates();
  });
  it("keeps the cards when the widget stores no drawing", async () => {
    await noDrawingKeepsTheCards();
  });
  it("draws it in the Expand dialog too", async () => {
    await theExpandDialogDrawsItToo();
  });
});
