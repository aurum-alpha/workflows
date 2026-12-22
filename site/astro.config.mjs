// The standards site (designs/999-standards-site.md). Plain Astro, one layout,
// and no client script: the design system's React components are rendered to
// HTML at build time and never hydrated. The model is derived from the repository before
// anything is rendered, so a document the model tool cannot read fails the
// build here, with the tool's findings as the message.
import { unified } from "@astrojs/markdown-remark";
import react from "@astrojs/react";
import { defineConfig } from "astro/config";
import { brandAssets } from "./src/lib/brand.mjs";
import { pruneUnloadedScripts } from "./src/lib/prune.mjs";
import { renderModel } from "./src/lib/model.mjs";
import { rewriteLinks } from "./src/lib/links.mjs";
import { annotateRules } from "./src/lib/rules.mjs";
import { scrollTables } from "./src/lib/tables.mjs";

// The base path is configuration: /workflows at the GitHub Pages address, and
// / under a custom domain.
const base = process.env.SITE_BASE ?? "/workflows";
const site = process.env.SITE_URL ?? "https://aurum-alpha.github.io";

const model = renderModel();

export default defineConfig({
  site,
  base,
  trailingSlash: "always",
  outDir: "dist",
  integrations: [react(), brandAssets(), pruneUnloadedScripts()],
  markdown: {
    processor: unified({
      remarkPlugins: [[rewriteLinks, { model, base }]],
      rehypePlugins: [[annotateRules, { model, base }], scrollTables],
    }),
  },
});
