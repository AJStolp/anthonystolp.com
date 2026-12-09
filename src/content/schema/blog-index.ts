import { z } from "zod";
import { Runs, Seo, Text, Updated } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^pages\/blog-index\.ts$/;

/**
 * `content/pages/blog-index.ts`: the blog's own page, /blog (T-111). The list of posts on it is
 * `content/blog/posts.ts`; this file is the words around the list.
 */
export const schema = z.strictObject({
  updated: Updated,
  seo: Seo,
  h1: Text,
  intro: z.array(Text).min(1),
  latest: Text,
  question: z.strictObject({ heading: Text, body: Runs }),
  breadcrumb: Text,
});

export type BlogIndexPage = z.input<typeof schema>;
