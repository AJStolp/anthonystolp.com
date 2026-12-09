import { test, expect, type APIRequestContext } from "@playwright/test";
import raw from "../../content/pages/blog-index";
import { load } from "../../src/content/load";
import { schema } from "../../src/content/schema/blog-index";
import { BLOG_POSTS, blogPostPath, formatPostDate } from "../../src/lib/blog-posts";
import { chrome, escapeRegExp } from "./site-copy";

// T-111: /blog was a 404 above the one market post. Every check reads the raw
// server HTML through the request fixture, which is what a crawler and the
// ticket's curl checks read. No browser runs and no JavaScript executes, so
// nothing here can reach /api/lead or /api/track.
//
// The page's words are marketing's, in content/pages/blog-index.ts and
// content/blog/posts.ts (T-209), so the expected text is read from there: a
// copy change must not fail this file. What it holds is the page's shape.

const copy = load(schema, raw, "pages/blog-index.ts");
const SITE_URL = "https://anthonystolp.com";
const AGENT_ID = `${SITE_URL}/#agent`;
const PATH = "/blog";
const URL = `${SITE_URL}${PATH}`;
const TITLE = `${copy.seo.title} · Anthony Stolp`;
const DESCRIPTION = copy.seo.description;
const H1 = copy.h1;
const INTRO = copy.intro;
const CELL_TEL = "tel:+12624837932";
// The closing paragraph as a visitor reads it: its runs joined, the phone
// number filled in.
const CLOSING = copy.question.body
  .map((run) => (typeof run === "string" ? run : run.text))
  .join("");
const POSTS = BLOG_POSTS.map((p) => ({
  path: blogPostPath(p.slug),
  title: p.title,
  date: formatPostDate(p.datePublished),
  datePublished: p.datePublished,
  description: p.description,
  footerLabel: p.footerLabel,
}));
const [POST] = POSTS;

async function html(request: APIRequestContext, path: string): Promise<string> {
  const res = await request.get(path, { maxRedirects: 0 });
  expect(res.status(), `GET ${path}`).toBe(200);
  return res.text();
}

function decode(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

// The visible text of <main>, tags, scripts and React's text separators removed.
function mainText(doc: string): string {
  const m = /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(doc);
  expect(m, "the page has a <main>").not.toBeNull();
  return decode(
    m![1]
      .replace(/<script\b[\s\S]*?<\/script>/g, "")
      .replace(/<!-- -->/g, "")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .replace(/ ([,.])/g, "$1");
}

function meta(doc: string, attr: "name" | "property", key: string): string[] {
  const re = new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`, "g");
  return [...doc.matchAll(re)].map((m) => decode(m[1]));
}

type Node = Record<string, unknown>;

function graph(doc: string): Node[] {
  const re = /<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g;
  return [...doc.matchAll(re)].flatMap((m) => {
    const parsed = JSON.parse(m[1]) as Node;
    return Array.isArray(parsed["@graph"]) ? (parsed["@graph"] as Node[]) : [parsed];
  });
}

test.describe("/blog index", () => {
  test("title, description, canonical and social image", async ({ request }) => {
    const doc = await html(request, PATH);
    const titles = [...doc.matchAll(/<title>([^<]*)<\/title>/g)].map((m) => decode(m[1]));
    expect(titles).toEqual([TITLE]);
    expect(meta(doc, "name", "description")).toEqual([DESCRIPTION]);
    expect(meta(doc, "property", "og:description")).toEqual([DESCRIPTION]);
    expect(meta(doc, "property", "og:url")).toEqual([URL]);
    const canonical = [...doc.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);
    expect(canonical).toEqual([URL]);
    const [image] = meta(doc, "property", "og:image");
    expect(image, "og:image").toMatch(/^https:\/\/anthonystolp\.com\/opengraph-image/);
  });

  test("one h1, the intro and the closing paragraph, and none of the draft's notes", async ({
    request,
  }) => {
    const doc = await html(request, PATH);
    const h1s = [...doc.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => decode(m[1]));
    expect(h1s).toEqual([H1]);
    const h2s = [...doc.matchAll(/<h2\b[^>]*>([^<]*)<\/h2>/g)].map((m) => decode(m[1]));
    expect(h2s).toEqual(
      expect.arrayContaining([copy.latest, copy.question.heading]),
    );

    const text = mainText(doc);
    for (const p of [...INTRO, CLOSING]) expect(text).toContain(p);

    expect(doc).not.toContain("Notes for Claude");
    expect(doc).not.toContain("target_path");
    expect(doc).not.toContain("[Post list renders here]");
    expect(doc).not.toMatch(/[–—]/);
    // The footer's decorative arrows predate this page; the rule is the copy's.
    expect(text).not.toContain("→");
  });

  test("every link in the closing paragraph is a real link, the phone number a tel: link", async ({
    request,
  }) => {
    const doc = (await html(request, PATH)).replace(/<!-- -->/g, "");
    const links = [...doc.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].map((m) => [m[1], decode(m[2])]);
    const expected = copy.question.body.flatMap((run) =>
      typeof run !== "string" && run.href ? [[run.href.startsWith("tel:") ? CELL_TEL : run.href, run.text]] : [],
    );
    for (const link of expected) expect(links).toContainEqual(link);
  });

  test("each post is a card, in the list's order: its title links to it, then its date written out and its description", async ({
    request,
  }) => {
    const doc = (await html(request, PATH)).replace(/<!-- -->/g, "");
    const cards = [...doc.matchAll(/<li\b[^>]*>\s*<article\b[^>]*>([\s\S]*?)<\/article>/g)].map(
      (m) => m[1],
    );
    expect(cards).toHaveLength(POSTS.length);
    for (const [i, post] of POSTS.entries()) {
      const card = cards[i];
      const heading = /<h3\b[^>]*><a\b[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a><\/h3>/.exec(card);
      expect(heading?.slice(1).map(decode), post.path).toEqual([post.path, post.title]);
      expect(card).toContain(`<time dateTime="${post.datePublished}">${post.date}</time>`);
      expect(decode(card)).toContain(post.description);
      await html(request, post.path);
    }
  });

  test("JSON-LD is a Blog listing the post as a BlogPosting, and a breadcrumb", async ({
    request,
  }) => {
    const nodes = graph(await html(request, PATH));
    expect(nodes.map((n) => n["@type"]).sort()).toEqual(["Blog", "BreadcrumbList"]);

    const blog = nodes.find((n) => n["@type"] === "Blog")!;
    expect(blog["@id"]).toBe(`${URL}#blog`);
    expect(blog.url).toBe(URL);
    expect(blog.name).toBe(H1);
    expect(blog.description).toBe(DESCRIPTION);
    expect(blog.author).toEqual({ "@type": "RealEstateAgent", "@id": AGENT_ID });
    expect(blog.publisher).toEqual({ "@type": "RealEstateAgent", "@id": AGENT_ID });
    expect(blog.blogPost).toEqual(
      POSTS.map((p) => ({
        "@type": "BlogPosting",
        headline: p.title,
        url: `${SITE_URL}${p.path}`,
        datePublished: p.datePublished,
        description: p.description,
      })),
    );

    const crumbs = nodes.find((n) => n["@type"] === "BreadcrumbList")!;
    expect(crumbs.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: copy.breadcrumb, item: URL },
    ]);

    const all = JSON.stringify(nodes);
    expect(all).not.toContain('"Review"');
    expect(all).not.toContain("aggregateRating");
  });

  test("the sitemap lists /blog and the post once each, /blog with the later date", async ({
    request,
  }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const xml = await res.text();
    const urls = [
      ...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g),
    ];
    const index = urls.filter((m) => m[1] === URL);
    expect(index).toHaveLength(1);
    const later = [copy.updated, POST.datePublished].sort().at(-1);
    expect(index[0][2]).toBe(later);
    for (const p of BLOG_POSTS) {
      const post = urls.filter((m) => m[1] === `${SITE_URL}${blogPostPath(p.slug)}`);
      expect(post).toHaveLength(1);
      expect(post[0][2]).toBe(p.dateModified);
    }
  });

  test("the footer lists every post and ends with an All posts link to /blog", async ({
    request,
  }) => {
    for (const path of ["/", PATH, POST.path]) {
      const doc = (await html(request, path)).replace(/<!-- -->/g, "");
      // The footer's words are in content/site/chrome.ts (T-212).
      const nav = new RegExp(
        `<nav aria-label="${escapeRegExp(chrome.footer.marketUpdates.heading)}">([\\s\\S]*?)<\\/nav>`,
      ).exec(doc);
      expect(nav, `${path} has the Market updates list`).not.toBeNull();
      const links = [...nav![1].matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].map(
        (m) => [m[1], decode(m[2])],
      );
      expect(links, path).toEqual([
        ...POSTS.map((p) => [p.path, p.footerLabel]),
        [chrome.footer.marketUpdates.all.href, chrome.footer.marketUpdates.all.text],
      ]);
    }
  });
});
