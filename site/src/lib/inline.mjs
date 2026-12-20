// A ledger cell's Markdown as hast: code spans, bold and emphasis kept, a link reduced to
// its text. A cell's links are relative to the ledger document, and the rule's
// own page already links what matters.
const TOKEN = /(`[^`]+`)|(\*\*[^*]+\*\*)|\[([^\]]+)\]\([^)]+\)|\*([^*\s][^*]*)\*/g;

export function inline(markdown) {
  const out = [];
  let last = 0;
  for (const match of markdown.matchAll(TOKEN)) {
    if (match.index > last) out.push({ type: "text", value: markdown.slice(last, match.index) });
    if (match[1]) {
      out.push({ type: "element", tagName: "code", properties: {}, children: [{ type: "text", value: match[1].slice(1, -1) }] });
    } else if (match[2]) {
      out.push({ type: "element", tagName: "strong", properties: {}, children: inline(match[2].slice(2, -2)) });
    } else if (match[3]) {
      out.push(...inline(match[3]));
    } else {
      out.push({ type: "element", tagName: "em", properties: {}, children: inline(match[4]) });
    }
    last = match.index + match[0].length;
  }
  if (last < markdown.length) out.push({ type: "text", value: markdown.slice(last) });
  return out;
}

// The same, as HTML, for a page that writes a cell into a table.
export function inlineHtml(markdown) {
  const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const render = (nodes) =>
    nodes
      .map((n) => (n.type === "text" ? escape(n.value) : `<${n.tagName}>${render(n.children)}</${n.tagName}>`))
      .join("");
  return render(inline(markdown));
}
