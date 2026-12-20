// Astro builds every renderer's client entrypoint whether or not a page
// hydrates a component. This site hydrates none: the design system's React
// components are rendered to HTML at build time. So @astrojs/react's client
// bundle is emitted and loaded by nothing. This removes each script under
// _astro/ that no other built file names, so the deployed site carries only
// what a page loads. A page that one day hydrates a component names its
// scripts, and they stay.
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

export function pruneScripts(out) {
  const assets = join(out, "_astro");
  const all = files(out);
  const texts = all.filter((f) => /\.(html|js|css)$/.test(f)).map((f) => [f, readFileSync(f, "utf8")]);
  const pruned = [];
  for (const script of all.filter((f) => f.startsWith(assets) && f.endsWith(".js"))) {
    const name = relative(assets, script);
    if (!texts.some(([f, text]) => f !== script && text.includes(name))) {
      rmSync(script);
      pruned.push(name);
    }
  }
  return pruned;
}

export function pruneUnloadedScripts() {
  return {
    name: "prune-unloaded-scripts",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        for (const name of pruneScripts(fileURLToPath(dir))) logger.info(`removed _astro/${name}: no built file loads it`);
      },
    },
  };
}
