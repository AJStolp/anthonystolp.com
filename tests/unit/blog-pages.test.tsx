import { describe, expect, mock, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import BlogIndexPage from "@/app/blog/page";
import BlogPostPage, { dynamicParams, generateMetadata, generateStaticParams } from "@/app/blog/[slug]/page";
import indexRaw from "@content/pages/blog-index";
import { load } from "@/content/load";
import { schema as indexSchema } from "@/content/schema/blog-index";
import { schema as postSchema, type BlogPost as PostFile } from "@/content/schema/blog-post";
import type { Inline } from "@/content/schema/shared";

// T-209: the blog's words are marketing's. The index's own copy is in
// content/pages/blog-index.ts, each post's title, description and dates in
// content/blog/posts.ts, and its words in content/blog/<slug>.ts, drawn by the
// one /blog/[slug] page. Every expected word is read from those files, so a
// copy change cannot fail this file; what it holds is the pages' shape: which
// headings and paragraphs, in what order, which links, and structured data
// that says what the page says.
const realBlogPosts = { ...(await import("@/lib/blog-posts")) };
const { BLOG_POSTS, blogPostPath, formatPostDate, getBlogPostBody } = realBlogPosts;
const index = load(indexSchema, indexRaw, "pages/blog-index.ts");
const SITE = "https://anthonystolp.com";
const CELL_TEL = "tel:+12624837932";

function decode(s: string): string {
  return s
    .replace(/<!-- -->/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function textOf(html: string): string {
  return decode(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
}

function mainOf(html: string): string {
  const open = html.indexOf('<main id="main"');
  const close = html.indexOf("</main>");
  expect(open).toBeGreaterThan(-1);
  expect(close).toBeGreaterThan(open);
  return html.slice(open, close);
}

function links(html: string): { href: string; text: string }[] {
  return [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: decode(m[1]),
    text: textOf(m[2]),
  }));
}

function jsonLd(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => (JSON.parse(m[1]) as { "@graph": Record<string, unknown>[] })["@graph"],
  );
}

// A paragraph as a visitor reads it, and the links it makes, a phone number
// as its tel: link.
const runsText = (runs: Inline[]) => runs.map((r) => (typeof r === "string" ? r : r.text)).join("");
const runsLinks = (runs: Inline[]) =>
  runs.flatMap((r) =>
    typeof r !== "string" && r.href ? [{ href: r.href.startsWith("tel:") ? CELL_TEL : r.href, text: r.text }] : [],
  );

describe("/blog", () => {
  const html = renderToStaticMarkup(<BlogIndexPage />);
  const main = mainOf(html);

  test("one h1, the intro, then the two headings in order", () => {
    expect([...main.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => textOf(m[1]))).toEqual([index.h1]);
    const text = textOf(main);
    for (const p of index.intro) expect(text).toContain(p);
    const h2s = [...main.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => textOf(m[1]));
    expect(h2s.filter((h) => h === index.latest || h === index.question.heading)).toEqual([
      index.latest,
      index.question.heading,
    ]);
  });

  test("one card per post, in the list's order, each linking its post", () => {
    const cards = [...main.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/g)].map((m) => m[1]);
    expect(cards).toHaveLength(BLOG_POSTS.length);
    BLOG_POSTS.forEach((p, i) => {
      expect(links(cards[i])).toEqual([{ href: blogPostPath(p.slug), text: p.title }]);
      expect(cards[i]).toContain(`<time dateTime="${p.datePublished}">${formatPostDate(p.datePublished)}</time>`);
      expect(textOf(cards[i])).toContain(p.description);
    });
  });

  test("the closing paragraph says what the file says, with its links, the phone number a tel: link", () => {
    const closing = main.slice(main.lastIndexOf("<p"));
    expect(textOf(closing)).toBe(runsText(index.question.body));
    expect(links(closing)).toEqual(runsLinks(index.question.body));
  });

  test("its Blog structured data names the page and lists every post", () => {
    const blog = jsonLd(html).find((n) => n["@type"] === "Blog")!;
    expect(blog.name).toBe(index.h1);
    expect(blog.description).toBe(index.seo.description);
    expect((blog.blogPost as { headline: string; url: string }[]).map((b) => [b.headline, b.url])).toEqual(
      BLOG_POSTS.map((p) => [p.title, `${SITE}${blogPostPath(p.slug)}`]),
    );
    const crumbs = jsonLd(html).find((n) => n["@type"] === "BreadcrumbList")!;
    expect((crumbs.itemListElement as { name: string }[])[1].name).toBe(index.breadcrumb);
  });
});

async function renderPost(slug: string) {
  return renderToStaticMarkup(await BlogPostPage({ params: Promise.resolve({ slug }) }));
}

// What /blog/<slug> must show for a post: its title, every heading and
// paragraph of its file in order with their links, and an Article that says the
// same.
async function expectPost(slug: string, post: { title: string; seoTitle?: string; description: string; datePublished: string; dateModified: string }, file: ReturnType<typeof load<typeof postSchema>>) {
  const html = await renderPost(slug);
  const article = /<article\b[^>]*>([\s\S]*?)<\/article>/.exec(mainOf(html))![1];

  expect([...article.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => textOf(m[1]))).toEqual([post.title]);
  const blocks = [...article.matchAll(/<(h2|p)\b[^>]*>([\s\S]*?)<\/\1>/g)]
    .map((m) => ({ tag: m[1], html: m[2] }))
    .slice(0, file.body.length);
  expect(blocks.map((b) => (b.tag === "h2" ? { heading: textOf(b.html) } : { paragraph: textOf(b.html) }))).toEqual(
    file.body.map((b) => ("heading" in b ? { heading: b.heading } : { paragraph: runsText(b.paragraph) })),
  );
  expect(blocks.flatMap((b) => links(b.html))).toEqual(
    file.body.flatMap((b) => ("paragraph" in b ? runsLinks(b.paragraph) : [])),
  );

  const [node] = jsonLd(html);
  const url = `${SITE}${blogPostPath(slug)}`;
  expect(node).toEqual({
    "@type": "Article",
    "@id": `${url}#article`,
    headline: post.title,
    description: post.description,
    datePublished: post.datePublished,
    dateModified: post.dateModified,
    author: { "@type": "RealEstateAgent", "@id": `${SITE}/#agent` },
    ...(file.about.length > 0 && { about: file.about.map((p) => ({ "@type": p.type, name: p.name })) }),
    mainEntityOfPage: url,
  });

  // A post's seoTitle, when it has one, is its <title> and og:title; the H1
  // and the headline above say its title either way (T-278).
  const meta = await generateMetadata({ params: Promise.resolve({ slug }) });
  expect(meta.title).toBe(post.seoTitle ?? post.title);
  expect(meta.description).toBe(post.description);
  expect(meta.alternates?.canonical).toBe(blogPostPath(slug));
  expect(meta.openGraph).toMatchObject({
    title: post.seoTitle ?? post.title,
    url: blogPostPath(slug),
    publishedTime: post.datePublished,
    modifiedTime: post.dateModified,
  });
}

describe("/blog/[slug]", () => {
  test("is built for every post in the list and for nothing else", () => {
    expect(generateStaticParams()).toEqual(BLOG_POSTS.map((p) => ({ slug: p.slug })));
    expect(dynamicParams).toBe(false);
  });

  for (const post of BLOG_POSTS) {
    test(`${blogPostPath(post.slug)} draws its file and its entry`, async () => {
      await expectPost(post.slug, post, await getBlogPostBody(post.slug));
    });
  }

  test("a slug that is not in the list is a 404", async () => {
    await expect(renderPost("no-such-post")).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });

  // Adding a post is adding its entry and its file, with no code. The list and
  // the file are swapped for a fixture's here, then the real ones put back for
  // the tests that run after (Bun's module mocks last for the whole run).
  test("a post added to the list renders at its own URL", async () => {
    const fixture = {
      slug: "fixture-post",
      title: "A fixture post with a title too long for a search result",
      seoTitle: "A fixture post",
      description: "A post that is only in this test.",
      datePublished: "2099-01-02",
      dateModified: "2099-01-03",
      footerLabel: "Fixture",
    };
    const fixtureFile = {
      about: [{ type: "City", name: "Mequon, WI" }],
      body: [
        { paragraph: ["First words, then ", { text: "a link", href: "/sell" }, ", and ", { text: "{cell}", href: "tel:{cell}" }, "."] },
        { heading: "A heading" },
        { paragraph: ["Last words."] },
      ],
    } satisfies PostFile;
    const list = [fixture, ...BLOG_POSTS];
    mock.module("@/lib/blog-posts", () => ({
      ...realBlogPosts,
      BLOG_POSTS: list,
      findBlogPost: (slug: string) => list.find((p) => p.slug === slug),
      getBlogPostBody: async (slug: string) =>
        slug === fixture.slug ? load(postSchema, fixtureFile, "blog/fixture-post.ts") : getBlogPostBody(slug),
    }));
    try {
      expect(generateStaticParams()).toContainEqual({ slug: fixture.slug });
      await expectPost(fixture.slug, fixture, load(postSchema, fixtureFile, "blog/fixture-post.ts"));
      // Its /blog card keeps the full title.
      const index = mainOf(renderToStaticMarkup(<BlogIndexPage />));
      const [card] = [...index.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/g)].map((m) => m[1]);
      expect(links(card)).toEqual([{ href: blogPostPath(fixture.slug), text: fixture.title }]);
    } finally {
      mock.module("@/lib/blog-posts", () => realBlogPosts);
    }
  });
});
