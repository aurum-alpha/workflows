// The documents the site renders, read where they live. No file moves and no
// document gains a header for the site (designs/999-standards-site.md).
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";

export const collections = {
  documents: defineCollection({
    loader: glob({
      base: "..",
      pattern: ["README.md", "AGENTS.md", "standards/*.md", "solutions/*.md", "designs/*.md"],
      // The id is the document's path, so a page finds its document by the
      // path the model names.
      generateId: ({ entry }) => entry,
    }),
  }),
};
