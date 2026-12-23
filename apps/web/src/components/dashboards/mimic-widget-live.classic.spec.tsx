import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, vi } from "vitest";

import type { DashboardMimicNodesResponseDto, DashboardWidgetDto } from "@bms/shared";

import { CLASSIC_TEMPLATE } from "../../lib/mimic-classic-template";
import { classicFixture } from "../../lib/mimic-classic-template/readings";
import { useAuthStore } from "../../stores/auth-store";
import { MimicWidgetLive } from "./mimic-widget-live";

/**
 * `F4.427` / ADR 0145 (proposed) — a stored classic drawing on the live widget, and through the
 * builder's form. The card path's own cases stay in `mimic-widget-live.spec.tsx`, unedited.
 */
const mocks = vi.hoisted(() => ({ fetchDashboardMimicNodes: vi.fn() }));
vi.mock("socket.io-client", () => ({ io: () => ({ on: vi.fn(), disconnect: vi.fn() }) }));
vi.mock("../../api/dashboard-mimic", () => ({ fetchDashboardMimicNodes: mocks.fetchDashboardMimicNodes }));

const WIDGET_ID = "11111111-1111-4111-8111-111111111111";
const LAYOUT_ID = "55555555-5555-4555-8555-555555555555";
const VIEW = CLASSIC_TEMPLATE.find((v) => v.slug === "chlorination");
type MimicWidgetDto = Extract<DashboardWidgetDto, { widgetType: "mimic" }>;

function widget(): MimicWidgetDto {
  if (VIEW === undefined) throw new Error("the template has a chlorination view");
  return {
    id: WIDGET_ID,
    dashboardId: "22222222-2222-4222-8222-222222222222",
    organizationId: "org-1",
    title: "Chlorination",
    gridX: 0,
    gridY: 0,
    gridW: 12,
    gridH: 6,
    points: [],
    sources: [],
    tabId: null,
    widgetType: "mimic",
    config: { source: "layout", layoutId: LAYOUT_ID },
  };
}

function answer(classic: boolean): DashboardMimicNodesResponseDto {
  if (VIEW === undefined) throw new Error("the template has a chlorination view");
  const now = new Date().toISOString();
  const nodes = classicFixture(VIEW).nodes.map((n) => {
    // The booster pump's trip point exists and has no sample.
    const sent = Object.entries(VIEW.sample[n.key] ?? {}).filter(([key]) => n.key !== "stp_pump_2" || key !== "pump_trip");
    const points = sent.map(([pointKey, value]) => ({
      pointKey,
      name: pointKey,
      unit: "",
      headlineRank: null,
      latest: { value, time: now },
    }));
    return { ...n, asset: n.asset === null ? null : { ...n.asset, latestTelemetryAt: now, points } };
  });
  return {
    dashboardId: "22222222-2222-4222-8222-222222222222",
    resolvedAt: now,
    stateMaps: [],
    widgets: [
      {
        source: "layout",
        widgetId: WIDGET_ID,
        layoutId: LAYOUT_ID,
        layout: {
          name: "Chlorination",
          canvasW: 80,
          canvasH: 40,
          nodes: [{ key: "stp_pump_1", kind: "unit", symbol: "pump", label: "P-1", roleCode: "stp-pump-1", tone: null, x: 2, y: 2, w: 20, h: 25, z: 0, fanOut: false, isSource: false, isSwitching: false, pointKeys: [] }],
          pipes: [],
          orgSymbols: [],
          ...(classic ? { classic: VIEW.drawing } : {}),
        },
        nodes,
      },
    ],
  };
}

function show(classic: boolean): void {
  mocks.fetchDashboardMimicNodes.mockResolvedValue(answer(classic));
  useAuthStore.setState({ accessToken: "token-classic" });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MimicWidgetLive widget={widget()} dashboardId="22222222-2222-4222-8222-222222222222" />
    </QueryClientProvider>,
  );
}

export async function aStoredDrawingReplacesTheCardsWithLiveStates(): Promise<void> {
  show(true);
  const scene = await screen.findByTestId("mimic-classic");
  expect(screen.queryAllByTestId("mimic-node")).toEqual([]);
  const state = (key: string): string | null | undefined =>
    within(scene).getAllByTestId("classic-equipment").find((e) => e.getAttribute("data-item-key") === key)?.getAttribute("data-state");
  expect(state("p_1")).toBe("running");
  expect(state("p_4")).toBe("stopped");
  expect(state("p_2"), "a stopped pump with no trip point is not shown as stopped").toBe("no-data");
}

export async function noDrawingKeepsTheCards(): Promise<void> {
  show(false);
  expect(await screen.findAllByTestId("mimic-node")).toHaveLength(1);
  expect(screen.queryByTestId("mimic-classic")).toBeNull();
}

export async function theExpandDialogDrawsItToo(): Promise<void> {
  show(true);
  await screen.findByTestId("mimic-classic");
  fireEvent.click(screen.getByRole("button", { name: /expand/i }));
  expect(within(screen.getByRole("dialog")).getByTestId("mimic-classic")).toBeDefined();
  expect(within(screen.getByRole("dialog")).getByLabelText("Legend")).toBeDefined();
}

/** The owner asked for the legend in the diagram itself: its colours are not the product's usual ones. */
export async function theDiagramExplainsItsColours(): Promise<void> {
  show(true);
  const legend = within(await screen.findByLabelText("Legend"));
  const mark = (text: string): Element | null | undefined => legend.getByText(text).querySelector("circle");
  expect(mark("Running")).toHaveClass("fill-scada-run");
  expect(mark("Stopped")).toHaveClass("fill-scada-stop");
  expect(legend.getByText("Running").querySelector("text")).toHaveTextContent("R");
}

export async function theCardStyleHasNoLegend(): Promise<void> {
  show(false);
  await screen.findAllByTestId("mimic-node");
  expect(screen.queryByLabelText("Legend")).toBeNull();
}
