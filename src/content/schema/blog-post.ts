import { z } from "zod";
import { Runs, Text } from "./shared";

/**
 * The content files this schema reads: every file in `content/blog/` but the list, one per post,
 * named for its slug (`content:check` holds every file to exactly one schema).
 */
export const files = /^blog\/(?!posts\.ts$)[^/]+\.ts$/;

/** A heading inside the post, or a paragraph of runs (text, links, bold or italic). */
const Block = z.union([z.strictObject({ heading: Text }), z.strictObject({ paragraph: Runs })]);

/**
 * `content/blog/<slug>.ts`: one post's words, read by /blog/<slug> (T-105). Its title,
 * description and dates are its entry in `content/blog/posts.ts`.
 *
 * `about` names the places the post is about, for the page's Article structured data.
 */
export const schema = z.strictObject({
  about: z.array(z.strictObject({ type: z.enum(["City", "AdministrativeArea"]), name: Text })),
  body: z.array(Block).min(1),
});

export type BlogPost = z.input<typeof schema>;
