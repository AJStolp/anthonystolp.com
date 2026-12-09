import { test, expect, type APIRequestContext } from "@playwright/test";
import raw from "../../content/blog/cedarburg-market-nov-2026";
import { load } from "../../src/content/load";
import { schema } from "../../src/content/schema/blog-post";
import { blogPostPath, getBlogPost } from "../../src/lib/blog-posts";

// T-105: the Cedarburg November 2026 market update was written as a draft but
// had no page, so /blog/cedarburg-market-nov-2026 was a 404. Every check reads
// the raw server HTML through the request fixture, which is what a crawler and
// the ticket's curl checks read. No browser runs and no JavaScript executes,
// so nothing here can reach /api/lead or /api/track.
//
// The post's words are marketing's (T-209): its title, description and dates
// in content/blog/posts.ts, and its body in content/blog/<slug>.ts. The
// expected text is read from there, so a copy change must not fail this file;
// what it holds is that the page draws every heading and paragraph of the
// file, word for word, in order, with its links.

const SLUG = "cedarburg-market-nov-2026";
const POST = getBlogPost(SLUG);
const BODY = load(schema, raw, `blog/${SLUG}.ts`);
const SITE_URL = "https://anthonystolp.com";
const AGENT_ID = `${SITE_URL}/#agent`;
const PATH = blogPostPath(SLUG);
const URL = `${SITE_URL}${PATH}`;
const TITLE = POST.title;
const DESCRIPTION = POST.description;
const CELL_TEL = "tel:+12624837932";

const HEADINGS = BODY.body.flatMap((b) => ("heading" in b ? [b.heading] : []));
const PARAGRAPHS = BODY.body.flatMap((b) =>
  "paragraph" in b ? [b.paragraph.map((run) => (typeof run === "string" ? run : run.text)).join("")] : [],
);
// Every link the body's paragraphs make, in order, a phone number as its tel: link.
const LINKS = BODY.body.flatMap((b) =>
  "paragraph" in b
    ? b.paragraph.flatMap((run) =>
        typeof run !== "string" && run.href ? [run.href.startsWith("tel:") ? CELL_TEL : run.href] : [],
      )
    : [],
);

async function html(request: APIRequestContext, path: string): Promise<string> {
  const res = await request.get(path, { maxRedirects: 0 });
  expect(res.status(), `GET ${path}`).toBe(200);
  return res.text();
}

// Next escapes attribute values and text, so compare against the decoded text.
function decode(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

// The visible text of the <article>, tags and React's text separators removed.
function articleText(doc: string): string {
  const m = /<article\b[^>]*>([\s\S]*?)<\/article>/.exec(doc);
  expect(m, "the page has an <article>").not.toBeNull();
  return decode(m![1].replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ");
}

function articleHrefs(doc: string): string[] {
  const m = /<article\b[^>]*>([\s\S]*?)<\/article>/.exec(doc);
  return [...(m?.[1] ?? "").matchAll(/<a\b[^>]*\shref="([^"]+)"/g)].map((x) => x[1]);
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

test.describe("Cedarburg November 2026 market update", () => {
  test("renders every heading and paragraph of the post, in order, and none of the draft's notes", async ({
    request,
  }) => {
    const doc = await html(request, PATH);
    expect(doc).not.toContain("Notes for Claude");
    expect(doc).not.toContain("CONFIRM");
    expect(doc).not.toContain("target_path");
    expect(doc).not.toContain("Suggested internal links");

    const text = articleText(doc);
    let from = 0;
    for (const p of PARAGRAPHS) {
      const at = text.indexOf(p.replace(/\s+/g, " "), from);
      expect(at, p).toBeGreaterThan(-1);
      from = at + p.length;
    }

    const h2s = [...doc.matchAll(/<h2\b[^>]*>([^<]*)<\/h2>/g)].map((m) => decode(m[1]));
    expect(h2s.filter((h) => HEADINGS.includes(h))).toEqual(HEADINGS);
  });

  test("has one h1, the title, and no en or em dashes", async ({ request }) => {
    const doc = await html(request, PATH);
    const h1s = [...doc.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => decode(m[1]));
    expect(h1s).toEqual([TITLE]);
    const titles = [...doc.matchAll(/<title>([^<]*)<\/title>/g)].map((m) => decode(m[1]));
    expect(titles).toEqual([`${TITLE} · Anthony Stolp`]);
    expect(doc).not.toMatch(/[–—]/);
  });

  test("description, canonical and social image", async ({ request }) => {
    const doc = await html(request, PATH);
    expect(meta(doc, "name", "description")).toEqual([DESCRIPTION]);
    expect(meta(doc, "property", "og:description")).toEqual([DESCRIPTION]);
    expect(meta(doc, "property", "og:url")).toEqual([URL]);
    const canonical = [...doc.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);
    expect(canonical).toEqual([URL]);
    const [image] = meta(doc, "property", "og:image");
    expect(image, "og:image").toMatch(/^https:\/\/anthonystolp\.com\/opengraph-image/);
  });

  test("every link in the post is a real link, in order, and each page it links to is there", async ({
    request,
  }) => {
    const doc = await html(request, PATH);
    const hrefs = articleHrefs(doc);
    expect(hrefs.slice(0, LINKS.length)).toEqual(LINKS);
    for (const path of LINKS.filter((h) => h.startsWith("/"))) {
      await html(request, path);
    }
  });

  test("JSON-LD is an Article whose author is the #agent reference, with no reviews", async ({
    request,
  }) => {
    const doc = await html(request, PATH);
    const nodes = graph(doc);
    const articles = nodes.filter((n) => n["@type"] === "Article");
    expect(articles).toHaveLength(1);
    const [a] = articles;
    expect(a.headline).toBe(TITLE);
    expect(a.datePublished).toBe(POST.datePublished);
    expect(a.dateModified).toBe(POST.dateModified);
    expect(a.mainEntityOfPage).toBe(URL);
    expect(a.author).toEqual({ "@type": "RealEstateAgent", "@id": AGENT_ID });
    expect(a.about).toEqual(BODY.about.map((p) => ({ "@type": p.type, name: p.name })));

    const all = JSON.stringify(nodes);
    expect(all).not.toContain('"Review"');
    expect(all).not.toContain("aggregateRating");
  });

  test("the sitemap lists the page once, with its content date", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const xml = await res.text();
    const found = [
      ...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g),
    ].filter((m) => m[1] === URL);
    expect(found).toHaveLength(1);
    expect(found[0][2]).toBe(POST.dateModified);
  });
});
