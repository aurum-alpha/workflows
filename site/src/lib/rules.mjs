// A rehype plugin that puts each rule's state under its heading: the rule's
// kind, and each of its ledger rows with the row's tier and mechanism
// (designs/999-standards-site.md, "The pages").
import { relative, sep } from "node:path";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Badge, Callout } from "@aurum-alpha/design/website";
import { repoRoot, rootOf, slugOf } from "./model.mjs";
import { inlineHtml } from "./inline.mjs";
import { kindMark, tierMark } from "./marks.mjs";

// A numbered rule's heading, as tools/check-rule-kinds reads it.
const HEADING = /^([A-Z]{2}\d+|\d+)(?:\.| —) /;

function text(node) {
  if (node.type === "text") return node.value;
  return (node.children ?? []).map(text).join("");
}

// The ledger id of the rule a heading numbers in this document, or undefined.
function ruleId(document, heading) {
  const match = HEADING.exec(heading);
  if (!match) return undefined;
  const id = match[1];
  if (document === "AGENTS.md") return /^\d+$/.test(id) ? `A${id}` : undefined;
  if (/^\d+$/.test(id)) return document === "standards/010-ci.md" ? id : undefined;
  return id;
}

// The registers that cite a rule (designs/999-standards-site.md: each register
// is linked from the rules it cites).
function registersFor(model, id) {
  return model.registers.filter((register) => register.rules.includes(id));
}

// A rule's state as the design system's Callout, rendered to HTML at build
// time. rehype-raw, which the Markdown pipeline runs after this plugin,
// parses it into the tree.
function ruleState({ kind, rows, registers, ledgerPage, solutionsPage }) {
  const callout = h(
    Callout,
    { tone: "data", label: "Rule state", style: { margin: "var(--space-3) 0 var(--space-7)" } },
    h("div", { className: "rule-state" }, [
      h("p", { key: "kind", className: "rule-kind" }, h(Badge, kindMark(kind), kind)),
      ...rows.map((row) =>
        h("p", { key: row.id, className: "rule-row" }, [
          h("a", { key: "tier", href: `${ledgerPage}#${row.id}`, className: "mark-link" },
            h(Badge, tierMark(row.tier), `${row.id} · ${row.tier}${row.footnotes}`)),
          " ",
          h("span", { key: "mechanism", className: "mechanism", dangerouslySetInnerHTML: { __html: inlineHtml(row.mechanism) } }),
        ]),
      ),
      ...registers.map((register) =>
        h("p", { key: register.document, className: "rule-register" }, [
          "Acceptable solutions: ",
          h("a", { key: "link", href: `${solutionsPage}${slugOf(register.document)}/` },
            register.title.replace(/^Acceptable solutions: /i, "")),
        ]),
      ),
    ]),
  );
  return { type: "raw", value: renderToStaticMarkup(callout) };
}

export function annotateRules({ model, base }) {
  const ledgerPage = `${rootOf(base)}enforcement/`;
  return (tree, file) => {
    const document = relative(repoRoot, file.path).split(sep).join("/");
    if (document !== "AGENTS.md" && !document.startsWith("standards/")) return;
    const walk = (parent) => {
      const children = parent.children ?? [];
      for (let i = 0; i < children.length; i++) {
        const node = children[i];
        if (node.type === "element" && node.tagName === "h3") {
          const id = ruleId(document, text(node));
          const rows = id ? model.ledger.filter((r) => r.rule === id && r.document === document) : [];
          if (!rows.length) continue;
          const rule = model.rules.find((r) => r.id === id);
          const kind = rule ? rule.kind : rows[0].kind;
          const state = ruleState({
            kind,
            rows,
            registers: registersFor(model, id),
            ledgerPage,
            solutionsPage: `${rootOf(base)}solutions/`,
          });
          children.splice(i + 1, 0, state);
          i++;
        } else if (node.children) {
          walk(node);
        }
      }
    };
    walk(tree);
  };
}
