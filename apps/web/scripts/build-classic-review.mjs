/**
 * F4.427 / ADR 0145 (proposed): builds the classic-mimic review page as one self-contained HTML
 * file. Usage: node scripts/build-classic-review.mjs <out.html> [tags.json]
 * `tags.json` is `{ "<view slug>": { "<neutral tag>": "<site tag>" } }`: it renames labels in this
 * one page, so a site's own tags never enter the repository.
 * The output is a hand-over file and is not committed.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "vite";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
if (process.argv[2] === undefined) {
  throw new Error("usage: node scripts/build-classic-review.mjs <out.html> [tags.json]");
}
const out = resolve(process.cwd(), process.argv[2]);
// The page and its tag map can carry a site's own names, and this repository is public.
const repo = resolve(web, "../..");
for (const path of process.argv.slice(2)) {
  if (!relative(repo, resolve(process.cwd(), path)).startsWith("..")) throw new Error("Keep the page and its tag map outside the repository.");
}

const tags = process.argv[3] === undefined ? {} : JSON.parse(readFileSync(resolve(process.cwd(), process.argv[3]), "utf8"));

// Tailwind looks for its config in the working directory; without it the page has no colours at all.
process.chdir(web);
const result = await build({
  root: web,
  configFile: resolve(web, "vite.config.ts"),
  logLevel: "warn",
  publicDir: false,
  define: { __CLASSIC_REVIEW_TAGS__: JSON.stringify(tags) },
  build: {
    write: false,
    cssCodeSplit: false,
    // The page needs no web font: the self-hosted files would make it several megabytes.
    assetsInlineLimit: 0,
    rollupOptions: {
      input: resolve(web, "src/review/classic-review-main.tsx"),
      output: { format: "iife", inlineDynamicImports: true },
    },
  },
});

const { output } = Array.isArray(result) ? result[0] : result;
const js = output.filter((o) => o.type === "chunk").map((o) => o.code).join("\n");
const css = output
  .filter((o) => o.type === "asset" && o.fileName.endsWith(".css"))
  .map((o) => String(o.source))
  .join("\n")
  .replace(/@font-face\s*\{[^}]*\}/g, "");

writeFileSync(
  out,
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Classic SCADA drawing style: review</title>
<style>${css.replace(/<\/style/gi, "<\\/style")}</style>
</head>
<body>
<div id="root"></div>
<script>${js.replace(/<\/script/gi, "<\\/script")}</script>
</body>
</html>
`,
);
