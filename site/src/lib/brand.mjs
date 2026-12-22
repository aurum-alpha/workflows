// The brand files the built site serves, copied from the installed
// @aurum-alpha/design package into the build output. None is committed here:
// the package is the one source, and LICENSE covers none of them.
//
// brand/logo/     the logo lockups, as SVG, where the header's and footer's
//                 logoBasePath points
// brand/favicon/  the favicons every page links in its head
// brand/social/   the image every page names as its og:image
// licenses/       the fonts' OFL texts, which travel with the fonts the
//                 stylesheet bundles
import { cpSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The package's root, found through an export it publishes.
export function designRoot() {
  return dirname(fileURLToPath(import.meta.resolve("@aurum-alpha/design/styles.css")));
}

export function copyBrand(root, out) {
  cpSync(join(root, "assets/logo"), join(out, "brand/logo"), {
    recursive: true,
    filter: (source) => !/\.[a-z]+$/i.test(source) || source.endsWith(".svg"),
  });
  for (const name of ["favicon", "social"]) {
    cpSync(join(root, "assets", name), join(out, "brand", name), { recursive: true });
  }
  mkdirSync(join(out, "licenses"), { recursive: true });
  for (const name of readdirSync(join(root, "fonts")).filter((n) => n.endsWith("-OFL.txt"))) {
    cpSync(join(root, "fonts", name), join(out, "licenses", name));
  }
}

export function brandAssets() {
  return {
    name: "aurum-alpha-brand",
    hooks: {
      "astro:build:done": ({ dir }) => copyBrand(designRoot(), fileURLToPath(dir)),
    },
  };
}
