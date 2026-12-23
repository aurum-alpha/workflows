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

// The page that renders a file, or undefined for a file the site does not
// render. The charter is the home page. The ledger document renders like any
// standard, footnotes and all; the Enforcement page is its rows, filtered. A
// contract's page shows its schemas and corpora, so a link to one of them, or
// to the contract's directory, lands there. A catalog job lands on its row.
// The charter shares the Standards page with the table above it. A link to it
// that names no section of it lands on its text, at this anchor.
export const CHARTER_ANCHOR = "charter";

// The address a link to a whole document lands on: its page, and for the
// charter, the charter's text on that page.
export function landingFor(model, path, base) {
  const page = pageFor(model, path, base);
  return page && path === "README.md" ? `${page}#${CHARTER_ANCHOR}` : page;
}

export function pageFor(model, path, base) {
  const root = rootOf(base);
  if (path === "README.md") return `${root}standards/`;
  const standard = model.standards.find((s) => s.document === path);
  if (standard) return `${root}standards/${standard.slug}/`;
  const register = model.registers.find((r) => r.document === path);
  if (register) return `${root}solutions/${slugOf(register.document)}/`;
  if (path === "designs/README.md" || path === "designs") return `${root}designs/`;
  if (path === "solutions") return `${root}solutions/`;
  if (path === "contracts") return `${root}contracts/`;
  const design = model.designs.find((d) => d.document === path);
  if (design) return `${root}designs/${design.slug}/`;
  const contract = model.contracts.find((c) => c.directory === path);
  if (contract) return `${root}contracts/${contractName(contract)}/`;
  const holder = model.contracts.find((c) => c.schemas.includes(path) || c.corpora.some((k) => k.path === path));
  if (holder) return `${root}contracts/${contractName(holder)}/#${fileAnchor(path)}`;
  const job = model.jobs.find((j) => j.file === path);
  if (job) return `${root}ci-jobs/#${job.name}`;
  return undefined;
}

// solutions/032-secrets.md -> secrets
export function slugOf(document) {
  return document.split("/").pop().replace(/\.md$/, "").replace(/^\d+-/, "");
}

// contracts/http -> http
export function contractName(contract) {
  return contract.directory.split("/").pop();
}

// The anchor a schema or corpus carries on its contract's page.
export function fileAnchor(path) {
  return `file-${path.split("/").pop().replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;
}

// The anchor a case carries on its contract's page.
export function caseAnchor(id) {
  return `case-${id}`;
}
