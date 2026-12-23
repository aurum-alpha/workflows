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

// The address is configuration. This repository's Pages site carries the
// custom domain standards.aurumalpha.com, so the site is served from the root
// of that domain (designs/999-standards-site.md, "Build and publish").
const base = process.env.SITE_BASE ?? "/";
const site = process.env.SITE_URL ?? "https://standards.aurumalpha.com";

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
