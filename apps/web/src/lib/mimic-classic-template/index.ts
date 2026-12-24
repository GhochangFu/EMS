import { mimicClassicPipeFlows } from "@bms/shared/contracts";

import { ANALOG } from "./analog";
import type { ClassicTemplateView } from "./build";
import { CHLORINATION } from "./chlorination";
import { ELECTRICAL } from "./electrical";
import { INLET } from "./inlet";
import { OVERVIEW } from "./overview";
import { SBR } from "./sbr";
import { SLUDGE } from "./sludge";

export type { ClassicTemplateView } from "./build";

/** `F4.427` / ADR 0145 — the sample sewage-treatment drawings, one per dashboard tab, in tab order. */
export const CLASSIC_TEMPLATE: readonly ClassicTemplateView[] = [OVERVIEW, INLET, SBR, SLUDGE, CHLORINATION, ELECTRICAL, ANALOG];

/** The items that read each role of a view, by role code, for the "no current item is lost" table. */
export function classicRoleItems(view: ClassicTemplateView): ReadonlyMap<string, readonly string[]> {
  const items = new Map<string, string[]>(Object.values(view.roles).map((role) => [role, []]));
  const add = (unit: string | undefined, name: string): void => {
    const names = unit === undefined ? undefined : items.get(view.roles[unit] ?? "");
    if (names !== undefined && !names.includes(name)) names.push(name);
  };
  for (const item of view.drawing.items) {
    if (!("source" in item)) continue;
    const said = item.type === "plate" ? item.tag : item.label;
    const what = { equipment: "symbol", vessel: "tank", plate: "plate", breaker: "breaker" }[item.type];
    add(item.source?.unit, `${what}${said === undefined ? "" : ` ${said}`}`);
  }
  for (const pipe of view.drawing.pipes) mimicClassicPipeFlows(pipe).forEach((f) => add(f.source.unit, "pipe flow"));
  return items;
}
