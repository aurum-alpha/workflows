// A rehype plugin that puts each table of a rendered document inside a
// scrolling box. prose.css draws a document's table at the full width of the
// measure; a table wider than that scrolls inside the box instead of pushing
// the page sideways, and keeps its own border and rows intact.
export function scrollTables() {
  return (tree) => {
    const walk = (parent) => {
      const children = parent.children ?? [];
      for (let i = 0; i < children.length; i++) {
        const node = children[i];
        if (node.type === "element" && node.tagName === "table") {
          children[i] = {
            type: "element",
            tagName: "div",
            properties: { className: ["table-scroll"] },
            children: [node],
          };
        } else if (node.children) {
          walk(node);
        }
      }
    };
    walk(tree);
  };
}
