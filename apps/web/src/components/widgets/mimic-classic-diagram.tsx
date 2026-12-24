import type { ComponentProps } from "react";

import { ClassicLegend } from "./mimic-classic-legend";
import { MimicClassicScene } from "./mimic-classic-scene";

/** `F4.427` / ADR 0145 — a classic drawing as a dashboard shows it: the scene, and its legend under it. */
export function ClassicDiagram(props: ComponentProps<typeof MimicClassicScene>) {
  return (
    <div className="flex h-full w-full flex-col">
      <div className="min-h-0 flex-1">
        <MimicClassicScene {...props} />
      </div>
      <ClassicLegend drawing={props.drawing} motion={props.motion ?? true} />
    </div>
  );
}
