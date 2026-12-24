import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { repoRoot } from "./support/source-scan";

/**
 * `F4.427` / ADR 0145 Amendment 1 — the classic drawing's motion safety gate. jsdom computes no media
 * query, so the reduced-motion and flash-rate proofs read the stylesheet:
 *
 *  - **CM1** every `.classic-*` motion rule sits inside `prefers-reduced-motion: no-preference`;
 *  - **CM2** every cycle is 0.8 s or longer (WCAG 2.3.1), and names a keyframe that exists;
 *  - **CM3** a keyframe moves opacity, transform or a dash, never a colour.
 */
const CLASSES = ["classic-blink", "classic-spin", "classic-turn", "classic-belt", "classic-slide", "classic-bubble"];
const css = readFileSync(join(repoRoot, "apps/web/src/index.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The blocks that open with `head`, braces balanced, and the rest of the sheet. */
function split(sheet: string, head: string): { readonly inside: readonly string[]; readonly outside: string } {
  const inside: string[] = [];
  let outside = "";
  let at = 0;
  for (let start = sheet.indexOf(head); start !== -1; start = sheet.indexOf(head, at)) {
    let depth = 1;
    let i = start + head.length;
    for (; i < sheet.length && depth > 0; i += 1) depth += sheet[i] === "{" ? 1 : sheet[i] === "}" ? -1 : 0;
    outside += sheet.slice(at, start);
    inside.push(sheet.slice(start + head.length, i - 1));
    at = i;
  }
  return { inside, outside: outside + sheet.slice(at) };
}
const { inside, outside } = split(css, "@media (prefers-reduced-motion: no-preference) {");

describe("F4.427 the classic drawing's motion", () => {
  it("CM1 moves only without a reduced-motion setting", () => {
    for (const name of CLASSES) expect(inside.join("\n"), name).toMatch(new RegExp(`\\.${name}\\b[^{]*\\{`));
    expect(outside).not.toMatch(/\.classic-(?:blink|spin|turn|belt|slide|bubble)\b/);
    expect(outside).not.toMatch(/animation(?:-name)?:\s*classic-/);
  });

  it("CM2 never cycles faster than 0.8 s", () => {
    const rules = [...inside.join("\n").matchAll(/animation: (classic-[a-z]+) ([\d.]+)s [a-z-]+ infinite;/g)];
    expect(rules.map((r) => r[1]).sort()).toEqual([...CLASSES].sort());
    for (const [, name, seconds] of rules) {
      expect(Number(seconds), name).toBeGreaterThanOrEqual(0.8);
      expect(split(css, `@keyframes ${name} {`).inside, name).toHaveLength(1);
    }
  });

  it("CM3 no keyframe sets a colour", () => {
    for (const name of CLASSES) {
      const props = [...(split(css, `@keyframes ${name} {`).inside[0] ?? "").matchAll(/([a-z-]+):/g)].map((m) => m[1]);
      expect(props.length, name).toBeGreaterThan(0);
      expect(props.filter((p) => !["opacity", "transform", "stroke-dashoffset"].includes(p ?? "")), name).toEqual([]);
    }
  });
});
