// The state of a standard, measured from the model at build time. The site
// shows the distribution; it never reduces a standard to one word
// (designs/999-standards-site.md, "The states the site shows").
export const TIERS = ["gated", "mixed", "audit only", "review only"];

export function rowsOf(model, document) {
  return model.ledger.filter((row) => row.document === document);
}

export function tierCounts(rows) {
  return TIERS.map((tier) => ({ tier, count: rows.filter((row) => row.tier === tier).length }));
}

// listed: a roster row with no document. written: a document with numbered
// rules. contracted: a schema and a corpus exist.
export function definition(model, standard) {
  const contracted = model.contracts.some(
    (c) => c.standard === standard.number && c.schemas.length && c.corpora.length,
  );
  if (contracted) return "contracted";
  const numbered = model.rules.some((r) => r.document === standard.document);
  const rows = rowsOf(model, standard.document).length;
  return numbered || rows ? "written" : "listed";
}

export function firstKind(kind) {
  return kind.split(";")[0];
}
