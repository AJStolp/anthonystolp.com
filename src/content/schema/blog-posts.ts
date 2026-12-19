import { z } from "zod";
import { SeoDescription, Text, Updated } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^blog\/posts\.ts$/;

/**
 * A post's slug: the last part of its URL, and the name of its own file, `content/blog/<slug>.ts`.
 * Lowercase words joined by hyphens. "posts" is this list's own name, so no post may take it.
 */
export const Slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "a slug is lowercase words and numbers joined by hyphens")
  .refine((slug) => slug !== "posts", "a post cannot be called posts: content/blog/posts.ts is the list");

const Post = z.strictObject({
  slug: Slug,
  title: Text,
  /**
   * The title search results and link previews show, when it should be shorter than `title`
   * (T-278). It is the page's <title> and og:title; the H1, the /blog card, the footer and the
   * Article headline keep `title`. Leave it out and every one of them says `title`.
   */
  seoTitle: Text.optional(),
  description: SeoDescription,
  published: Updated,
  updated: Updated,
  footerLabel: Text,
});

/**
 * `content/blog/posts.ts`: every post under /blog, newest first (T-111). The /blog index, the
 * footer's "Market updates" list, the sitemap and each post's own page read a post's title,
 * search title, description and dates from here. A post's words are in its own file, `content/blog/<slug>.ts`.
 */
export const schema = z.strictObject({
  posts: z
    .array(Post)
    .min(1)
    .superRefine((posts, ctx) => {
      const seen = new Set<string>();
      posts.forEach((p, i) => {
        if (seen.has(p.slug)) ctx.addIssue({ code: "custom", path: [i, "slug"], message: `${p.slug} is listed twice` });
        seen.add(p.slug);
        if (p.updated < p.published) {
          ctx.addIssue({ code: "custom", path: [i, "updated"], message: "a post cannot be updated before it was published" });
        }
        const before = posts[i - 1];
        if (before && before.published < p.published) {
          ctx.addIssue({ code: "custom", path: [i, "published"], message: "posts are listed newest first" });
        }
      });
    }),
});

export type BlogPosts = z.input<typeof schema>;
