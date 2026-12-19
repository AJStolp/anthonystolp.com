import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import raw from "@content/blog/posts";
import { schema } from "@/content/schema/blog-posts";
import {
  BLOG_POSTS,
  blogPostPath,
  formatPostDate,
  getBlogPost,
  getBlogPostBody,
} from "./blog-posts";

// T-111: the /blog index, footer and sitemap list posts from BLOG_POSTS, so a
// post with no entry would be reachable only by its URL. Since T-209 a post is
// its entry in content/blog/posts.ts and its words in content/blog/<slug>.ts,
// and /blog/[slug] draws any post in the list. These compare the files on disk
// with the list.
const CONTENT_BLOG = join(import.meta.dir, "..", "..", "content", "blog");

function postFiles(): string[] {
  return readdirSync(CONTENT_BLOG)
    .filter((f) => f.endsWith(".ts") && f !== "posts.ts")
    .map((f) => f.slice(0, -".ts".length))
    .sort();
}

describe("BLOG_POSTS", () => {
  test("is the list in content/blog/posts.ts, in its order", () => {
    expect(BLOG_POSTS.map((p) => p.slug)).toEqual(raw.posts.map((p) => p.slug));
  });

  test("every post file has an entry", () => {
    const slugs = new Set(BLOG_POSTS.map((p) => p.slug));
    const missing = postFiles().filter((f) => !slugs.has(f));
    expect(missing, "post files with no entry in content/blog/posts.ts").toEqual([]);
  });

  test("every entry has a post file", () => {
    const files = new Set(postFiles());
    const orphans = BLOG_POSTS.map((p) => p.slug).filter((s) => !files.has(s));
    expect(orphans, "entries with no content/blog/<slug>.ts").toEqual([]);
  });

  test("is newest first, and no post is updated before it was published", () => {
    const dates = BLOG_POSTS.map((p) => p.datePublished);
    for (const d of dates) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dates).toEqual([...dates].sort().reverse());
    for (const p of BLOG_POSTS) expect(p.dateModified >= p.datePublished, p.slug).toBe(true);
  });

  test("getBlogPost finds an entry by slug and throws for one that is not listed", () => {
    const [first] = BLOG_POSTS;
    expect(getBlogPost(first.slug)).toEqual(first);
    expect(() => getBlogPost("no-such-post")).toThrow("No entry in content/blog/posts.ts");
  });

  test("blogPostPath is /blog/<slug>", () => {
    expect(blogPostPath("cedarburg-market-nov-2026")).toBe("/blog/cedarburg-market-nov-2026");
  });
});

// T-278: a post may carry a shorter title for search results. It is optional,
// so every post without one reads as before, and it may not be empty.
describe("a post's seoTitle", () => {
  const [first] = raw.posts;
  const listWith = (extra: Record<string, unknown>) => ({ posts: [{ ...first, ...extra }] });

  test("is optional", () => {
    const without = Object.fromEntries(Object.entries(first).filter(([key]) => key !== "seoTitle"));
    expect(schema.safeParse({ posts: [without] }).success).toBe(true);
  });

  test("is accepted when set, and refused when empty", () => {
    expect(schema.safeParse(listWith({ seoTitle: "A shorter title" })).success).toBe(true);
    expect(schema.safeParse(listWith({ seoTitle: "" })).success).toBe(false);
  });

  test("is carried onto the post only when the list sets it", () => {
    for (const p of BLOG_POSTS) {
      const entry = raw.posts.find((e) => e.slug === p.slug) as { seoTitle?: string };
      expect(p.seoTitle, p.slug).toBe(entry.seoTitle);
    }
  });
});

describe("getBlogPostBody", () => {
  test("reads every listed post's own file", async () => {
    for (const p of BLOG_POSTS) {
      const body = await getBlogPostBody(p.slug);
      expect(body.body.length, p.slug).toBeGreaterThan(0);
    }
  });

  // The list is the only way in, so a slug cannot reach the list itself or a
  // file outside content/blog/.
  test("refuses a slug that is not in the list", async () => {
    for (const slug of ["posts", "../pages/sell", "no-such-post"]) {
      await expect(getBlogPostBody(slug)).rejects.toThrow("No entry in content/blog/posts.ts");
    }
  });
});

describe("formatPostDate", () => {
  test("writes the date out", () => {
    expect(formatPostDate("2026-11-26")).toBe("November 26, 2026");
  });

  // A date read in a time zone behind UTC lands on the day before. The first
  // of a month shows it as the previous month, and of January the previous year.
  // Bun applies a TZ change at runtime, so this holds whatever zone the
  // machine running the suite is in.
  test("does not move the date in a time zone behind UTC", () => {
    const tz = process.env.TZ;
    process.env.TZ = "America/Chicago";
    try {
      expect(formatPostDate("2027-01-01")).toBe("January 1, 2027");
    } finally {
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });
});
