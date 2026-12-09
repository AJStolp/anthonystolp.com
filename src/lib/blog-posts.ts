// Every post under /blog, newest first, read from content/blog/posts.ts
// (T-209). The /blog index, the footer, the sitemap and each post's own page
// read a post's title, description and dates from there, and a post's words
// from content/blog/<slug>.ts. What stays here is code: how a post's URL is
// built, how a date is written out, and finding a post by its slug.

import raw from "@content/blog/posts";
import { load } from "@/content/load";
import type { Inline } from "@/content/schema/shared";
import { schema as postSchema } from "@/content/schema/blog-post";
import { schema as listSchema } from "@/content/schema/blog-posts";
import { fillTokens } from "@/content/tokens";
import { telHref } from "@/lib/phone";

export type BlogPost = {
  // The post's file under content/blog/, and the last part of the URL.
  slug: string;
  title: string;
  description: string;
  datePublished: string;
  // The day the post's words last changed: its `updated` in the list.
  dateModified: string;
  // The link text in the footer's "Market updates" list.
  footerLabel: string;
};

export const BLOG_POSTS: BlogPost[] = load(listSchema, raw, "blog/posts.ts").posts.map((p) => ({
  slug: p.slug,
  title: p.title,
  description: p.description,
  datePublished: p.published,
  dateModified: p.updated,
  footerLabel: p.footerLabel,
}));

export const blogPostPath = (slug: string) => `/blog/${slug}`;

export function findBlogPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((p) => p.slug === slug);
}

export function getBlogPost(slug: string): BlogPost {
  const post = findBlogPost(slug);
  if (!post) throw new Error(`No entry in content/blog/posts.ts for /blog/${slug}`);
  return post;
}

// A post's own words, from content/blog/<slug>.ts. Only a slug in the list is
// read, so a URL can never name some other file.
export async function getBlogPostBody(slug: string) {
  getBlogPost(slug);
  const mod = (await import(`@content/blog/${slug}`)) as { default: unknown };
  return load(postSchema, mod.default, `blog/${slug}.ts`);
}

// A run linking "tel:{cell}" in the copy becomes a real phone link,
// "tel:+12624837932". The loader fills tokens in words and leaves every href
// as written, so the number is filled here, from the agent profile, the way
// the page used to fill it. A number already written "+1..." is kept as it is.
export function withPhoneLinks(runs: Inline[]): Inline[] {
  return runs.map((run) => {
    if (typeof run === "string" || !run.href?.startsWith("tel:")) return run;
    const number = fillTokens(run.href.slice("tel:".length));
    return { ...run, href: number.startsWith("+") ? `tel:${number}` : telHref(number) };
  });
}

// "2026-11-26" → "November 26, 2026". Read as UTC so a reader's time zone
// cannot move the date back a day.
export function formatPostDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
