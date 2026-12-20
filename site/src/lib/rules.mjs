// A rehype plugin that puts each rule's state under its heading: the rule's
// kind, and each of its ledger rows with the row's tier and mechanism
// (designs/999-standards-site.md, "The pages").
import { relative, sep } from "node:path";
import { repoRoot, rootOf, slugOf } from "./model.mjs";
import { inline } from "./inline.mjs";

// A numbered rule's heading, as tools/check-rule-kinds reads it.
const HEADING = /^([A-Z]{2}\d+|\d+)(?:\.| —) /;

function text(node) {
  if (node.type === "text") return node.value;
  return (node.children ?? []).map(text).join("");
}

function el(tagName, properties, children) {
  return { type: "element", tagName, properties, children };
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

export function tierClass(tier) {
  return `tier tier-${tier.replace(" ", "-")}`;
}

export function annotateRules({ model, base }) {
  const ledgerPage = `${rootOf(base)}ledger/`;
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
          const state = el("div", { className: ["rule-state"] }, [
            el("p", { className: ["rule-kind"] }, [
              el("span", { className: ["kind", `kind-${kind.split(";")[0]}`] }, [{ type: "text", value: kind }]),
            ]),
            ...rows.map((row) =>
              el("p", { className: ["rule-row"] }, [
                el("a", { className: tierClass(row.tier).split(" "), href: `${ledgerPage}#${row.id}` }, [
                  { type: "text", value: `${row.id} · ${row.tier}${row.footnotes}` },
                ]),
                { type: "text", value: " " },
                el("span", { className: ["mechanism"] }, inline(row.mechanism)),
              ]),
            ),
            ...registersFor(model, id).map((register) =>
              el("p", { className: ["rule-register"] }, [
                { type: "text", value: "Acceptable solutions: " },
                el("a", { href: `${rootOf(base)}solutions/${slugOf(register.document)}/` }, [
                  { type: "text", value: register.title.replace(/^Acceptable solutions: /, "") },
                ]),
              ]),
            ),
          ]);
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
