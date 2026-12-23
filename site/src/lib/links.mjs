// A remark plugin for the links in a rendered document (designs/999-standards-site.md,
// "Links"). A relative link to a document the site renders becomes a link to
// its page. A relative link to any other file becomes a link to that file on
// GitHub at the built commit. A relative link that resolves to nothing fails
// the build: charter D2 says a relative link resolves.
import { existsSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { githubBase, landingFor, pageFor, repoRoot } from "./model.mjs";

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

function walk(node, visit) {
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
}

export function rewriteLinks({ model, base }) {
  const github = githubBase();
  return (tree, file) => {
    const source = relative(repoRoot, file.path).split(sep).join("/");
    const broken = [];
    walk(tree, (node) => {
      if (!["link", "definition", "image"].includes(node.type)) return;
      const url = node.url ?? "";
      if (!url || url.startsWith("#") || url.startsWith("/") || SCHEME.test(url)) return;
      const [path, fragment] = url.split("#", 2);
      const absolute = join(repoRoot, dirname(source), decodeURIComponent(path));
      const target = relative(repoRoot, absolute).split(sep).join("/");
      if (target.startsWith("..") || !existsSync(absolute)) {
        broken.push(`${source}: the link to ${url} resolves to nothing`);
        return;
      }
      const page = fragment ? pageFor(model, target, base) : landingFor(model, target, base);
      const anchor = fragment ? `#${fragment}` : "";
      if (page && node.type !== "image") {
        // A page that already names an anchor, a schema on its contract's
        // page, keeps it: the link's own fragment points into the file.
        node.url = page.includes("#") ? page : `${page}${anchor}`;
      } else {
        const kind = node.type === "image" ? "raw" : statSync(absolute).isDirectory() ? "tree" : "blob";
        node.url = `${github}/${kind}/${model.commit}/${target}${anchor}`;
      }
    });
    if (broken.length) throw new Error(broken.join("\n"));
  };
}
