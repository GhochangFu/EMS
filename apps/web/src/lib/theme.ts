/**
 * `F3.65c` — the one role resolver (ADR 0078 decision 5, plan
 * `docs/plans/f3.65c-charts-schematics-switch.md` D1).
 *
 * JSX-owned markup paints with role classes (`fill-accent`, `stroke-ink-hint`). A surface a
 * library paints — ECharts, Leaflet, the CodeMirror theme — cannot take a class, so it reads the
 * 65 roles here, as `rgb(r, g, b)` strings resolved from the `--role` custom properties on
 * `<html>`. That read happens in this file only (`tests/f3.65c-theme-gates.test.ts` G3), and the
 * role list is `index.css`'s light block exactly (G1).
 *
 * Pure apart from the two `read*FromDocument` functions; the source is injected so a spec can
 * resolve either theme from the token file without a document.
 */

import { colourProfileOrDefault, type ColourProfile } from "@bms/shared";

/** The `localStorage` key the boot script in `index.html` reads (G2). */
export const THEME_STORAGE_KEY = "bms.theme";

/**
 * `F4.310` (ADR 0110 decision 4) — the `localStorage` copy of the home organization's colour
 * profile, so the boot script paints the first frame in it. `/auth/me` is the source; this is a cache.
 */
export const PROFILE_STORAGE_KEY = "bms.profile";

/** The 65 roles of `index.css`, in its order. */
export const ROLE_NAMES = [
  "canvas",
  "surface",
  "well",
  "well-deep",
  "line",
  "line-strong",
  "ink",
  "ink-muted",
  "ink-faint",
  "ink-hint",
  "neutral-ink",
  "accent",
  "accent-strong",
  "chrome",
  "chrome-nav",
  "on-dark",
  "on-accent",
  "focus",
  "scrim",
  "critical",
  "critical-ink-soft",
  "critical-ink",
  "critical-ink-strong",
  "critical-wash",
  "critical-wash-strong",
  "critical-line",
  "critical-line-strong",
  "critical-on-dark",
  "warning",
  "warning-ink",
  "warning-wash",
  "warning-wash-strong",
  "warning-line",
  "warning-on-dark",
  "ok-ink",
  "ok-wash",
  "info",
  "info-ink",
  "info-wash",
  "info-line",
  "simulated-ink",
  "series-1",
  "series-2",
  "series-3",
  "series-4",
  "series-5",
  "series-6",
  "series-7",
  "series-8",
  "ok",
  "ok-strong",
  "accent-on-chrome",
  "scada-run",
  "scada-stop",
  "scada-trip",
  "scada-motor",
  "scada-unknown",
  "scada-process",
  "scada-process-deep",
  "scada-chlorine",
  "scada-sludge",
  "scada-decant",
  "scada-water",
  "scada-liquor",
  "scada-plate",
] as const;

export type RoleName = (typeof ROLE_NAMES)[number];

/**
 * `F4.310` (ADR 0110 decision 2, ADR 0078 Amendment 5) — the roles that keep one light and one dark
 * value in every colour profile: the alarm and state colours, `on-dark` and `scrim`.
 * `tests/f4.310-role-lists.test.ts` holds the two lists to a partition of `ROLE_NAMES`.
 */
export const FIXED_ROLES = [
  "on-dark",
  "scrim",
  "critical",
  "critical-ink-soft",
  "critical-ink",
  "critical-ink-strong",
  "critical-wash",
  "critical-wash-strong",
  "critical-line",
  "critical-line-strong",
  "critical-on-dark",
  "warning",
  "warning-ink",
  "warning-wash",
  "warning-wash-strong",
  "warning-line",
  "warning-on-dark",
  "ok-ink",
  "ok-wash",
  "info",
  "info-ink",
  "info-wash",
  "info-line",
  "simulated-ink",
  "ok",
  "ok-strong",
  "scada-run",
  "scada-stop",
  "scada-trip",
  "scada-motor",
  "scada-unknown",
  "scada-process",
  "scada-process-deep",
  "scada-chlorine",
  "scada-sludge",
  "scada-decant",
  "scada-water",
  "scada-liquor",
  "scada-plate",
] as const satisfies readonly RoleName[];

/** `F4.310` — the roles a colour profile sets: every role that is not in {@link FIXED_ROLES}. */
export const PROFILE_ROLES: readonly RoleName[] = ROLE_NAMES.filter(
  (role) => !(FIXED_ROLES as readonly RoleName[]).includes(role),
);

/** Every role as `rgb(r, g, b)`, keyed by its token name (`roles["ink-muted"]`). */
export type Roles = Readonly<Record<RoleName, string>>;

export type Theme = "light" | "dark";

const CHANNELS = /^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})$/;
const RGB = /^rgb\((\d{1,3}), (\d{1,3}), (\d{1,3})\)$/;

/**
 * Every role from `read` (which returns the custom property's `"R G B"` text). **Throws naming the
 * role** on an empty, malformed or out-of-range value — fail closed: a chart that silently fell
 * back to a library default would paint a light-theme grey on a dark card, which is the defect
 * this resolver exists to remove.
 */
export function resolveRoles(read: (role: RoleName) => string): Roles {
  const out = {} as Record<RoleName, string>;
  for (const role of ROLE_NAMES) {
    const raw = read(role).trim();
    const m = CHANNELS.exec(raw);
    const channels = m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [];
    if (channels.length !== 3 || channels.some((c) => c > 255)) {
      throw new Error(`colour role "${role}" resolved to "${raw}"; expected "R G B" (0–255 each)`);
    }
    const [r, g, b] = channels;
    out[role] = `rgb(${r}, ${g}, ${b})`;
  }
  return out;
}

/** A resolved `rgb(r, g, b)` role at `alpha`, as `rgba(r, g, b, alpha)`. Throws on any other string. */
export function withAlpha(rgb: string, alpha: number): string {
  const m = RGB.exec(rgb);
  if (!m) throw new Error(`withAlpha expects a resolved role "rgb(r, g, b)", got "${rgb}"`);
  return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${alpha})`;
}

/**
 * `<html>`'s computed style — the one reader of it (`f3.65c-theme-gates` G3). `F4.341`'s chart type
 * tokens (`lib/design.ts` `chartType()`) read through it too, so the rule stays one call site.
 */
export function rootComputedStyle(): CSSStyleDeclaration {
  return getComputedStyle(document.documentElement);
}

/** One role's custom property on `<html>`, as the browser computes it for the current theme. */
export function readRoleFromDocument(role: RoleName): string {
  return rootComputedStyle().getPropertyValue(`--${role}`);
}

/**
 * The theme `<html>` carries: `"dark"` only for exactly `data-theme="dark"`, otherwise
 * `"light"`. It never re-reads `localStorage` — the boot script is the one reader of the stored
 * value, so its "only `dark` gives dark" rule cannot drift from a second parser here.
 */
export function readDocumentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

/**
 * `F4.310` — the colour profile `<html>` carries: one of the six names, or `nexus` (the default) for
 * no attribute or any other value.
 */
export function readDocumentProfile(): ColourProfile {
  return colourProfileOrDefault(document.documentElement.dataset.profile);
}
