// The model the site renders, derived by tools/render-standards-model at the
// start of the build and read from site/.model/model.json after that.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

// The build runs in site/, as the catalog job runs it. A path from this
// module's own URL would point into the bundle Astro writes under dist/.
export const siteRoot = process.cwd();
export const repoRoot = join(siteRoot, "..");
const modelFile = join(siteRoot, ".model", "model.json");

// Runs the model tool once. Its findings are the error a broken document
// raises, so they are passed through whole.
export function renderModel() {
  mkdirSync(dirname(modelFile), { recursive: true });
  const args = [join(repoRoot, "tools", "render-standards-model"), "--out", modelFile];
  if (process.env.GITHUB_SHA) args.push("--commit", process.env.GITHUB_SHA);
  try {
    execFileSync("python3", args, { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
  } catch (error) {
    throw new Error(`tools/render-standards-model failed:\n${error.stdout ?? ""}${error.stderr ?? ""}`);
  }
  return loadModel();
}

let cached;
export function loadModel() {
  cached ??= JSON.parse(readFileSync(modelFile, "utf8"));
  return cached;
}

// Where the commit's files live on GitHub.
export function githubBase() {
  const server = process.env.GITHUB_SERVER_URL ?? "https://github.com";
  const repository = process.env.GITHUB_REPOSITORY ?? "aurum-alpha/workflows";
  return `${server}/${repository}`;
}

export function rootOf(base) {
  return base.endsWith("/") ? base : `${base}/`;
}

// The page that renders a document, or undefined for a document the site does
// not render yet. The charter is the home page. The ledger document renders
// like any standard, footnotes and all; the ledger page is the rows filtered.
export function pageFor(model, document, base) {
  const root = rootOf(base);
  if (document === "README.md") return root;
  const standard = model.standards.find((s) => s.document === document);
  return standard ? `${root}standards/${standard.slug}/` : undefined;
}
