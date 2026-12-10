import { test, expect, type APIRequestContext } from "@playwright/test";
import archive from "../../content/newsletter/archive";
import rawIssue from "../../content/newsletter/2026-12";
import issueList from "../../content/newsletter/issues";
import signup from "../../content/newsletter/signup";
import { fillHref } from "../../src/content/load";
import type { NewsletterIssueContent } from "../../src/content/schema/newsletter-issue";

// T-132: Issue 1 of The River Report at /newsletter/2026-12, and the archive at
// /newsletter. Every check reads the raw server HTML through the request
// fixture, which is what a crawler reads. No browser runs and no JavaScript
// executes, so nothing here can reach /api/lead or /api/track.
//
// The words are marketing's, in content/newsletter/ (T-210), so every expected
// word is read from those files: a copy change must not fail this spec. What it
// holds is the page's shape: every paragraph, figure, heading, table cell and
// link of the issue's file is on the page, and nothing the email alone says is.

const SITE_URL = "https://anthonystolp.com";
const AGENT_ID = `${SITE_URL}/#agent`;
const ISSUE = "/newsletter/2026-12";
const ISSUE_URL = `${SITE_URL}${ISSUE}`;
const ARCHIVE = "/newsletter";
const ARCHIVE_URL = `${SITE_URL}${ARCHIVE}`;
const issueFile: NewsletterIssueContent = rawIssue;
const ENTRY = issueList.issues.find((i) => i.slug === "2026-12")!;
const TITLE = ENTRY.title;
const DESCRIPTION = ENTRY.description;
const ISSUE_DATE = issueFile.updated;

type Run = Extract<NewsletterIssueContent["blocks"][number], { kind: "p" }>["content"][number];
// A paragraph as the page reads it. A paragraph with Anthony's number in it is
// checked by the street link test instead.
const paragraph = (content: Run[]): string | null =>
  content.some((c) => typeof c !== "string" && "href" in c && /^(tel|sms):/.test(c.href))
    ? null
    : content.map((c) => (typeof c === "string" ? c : "strong" in c ? c.strong : "br" in c ? " " : "text" in c ? c.text : "")).join("");
const BLOCK_TEXT = issueFile.blocks.flatMap((b) =>
  b.kind === "figure" || b.kind === "h2" ? [b.text] : b.kind === "p" ? [paragraph(b.content)].filter((t) => t !== null) : [],
);
const TABLE = issueFile.blocks.find((b) => b.kind === "table")!;
const TABLE_CELLS = TABLE.kind === "table" ? [...TABLE.columns.slice(1), ...TABLE.rows.flat()] : [];
const HEADINGS = issueFile.blocks.flatMap((b) => (b.kind === "h2" ? [b.text] : []));
// Every link the file puts in the issue, as the page writes it. The file's call and text links
// are `tel:{cell}` and `sms:{cell}?body=...`, which load() fills, so each href goes through the
// same fillHref the page's copy does.
const LINKS = issueFile.blocks.flatMap((b) =>
  b.kind === "p"
    ? b.content.flatMap((c) =>
        typeof c !== "string" && "href" in c
          ? [
              c.utm
                ? `${c.href}?utm_source=river-report&utm_medium=web&utm_campaign=${c.utm.campaign}&utm_content=${c.utm.content}`
                : fillHref(c.href),
            ]
          : [],
      )
    : b.kind === "sources"
      ? b.items.map((s) => fillHref(s.href))
      : [],
);
const INTERNAL_LINKS = [...new Set(LINKS.filter((h) => h.startsWith("/")).map((h) => h.split("?")[0]))];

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

function article(doc: string): string {
  const m = /<article\b[^>]*>([\s\S]*?)<\/article>\s*<\/main>/.exec(doc);
  expect(m, "the page has an <article>").not.toBeNull();
  return m![1];
}

function text(fragment: string): string {
  return decode(fragment.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
}

// A tag is a space in text(), so a link before a comma reads "Bend , Hartford".
const tight = (s: string) => s.replace(/\s+/g, " ").replace(/ ([.,;:)])/g, "$1").trim();

function anchors(fragment: string): { href: string; attrs: string }[] {
  return [...fragment.matchAll(/<a\b([^>]*)\shref="([^"]+)"([^>]*)>/g)].map((m) => ({
    href: decode(m[2]),
    attrs: `${m[1]} ${m[3]}`,
  }));
}

function h1s(doc: string): string[] {
  return [...doc.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => text(m[1]).trim());
}

function canonicals(doc: string): string[] {
  return [...doc.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);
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

test.describe("/newsletter/2026-12", () => {
  test("renders the draft's body and none of its email only parts or notes", async ({ request }) => {
    const doc = await html(request, ISSUE);
    for (const leftover of [
      "Notes for Claude", "target_path", "EMAIL ONLY", "Subject:", "Preheader:",
      ENTRY.subject,
      ENTRY.preheader,
    ]) {
      expect(decode(doc), leftover).not.toContain(leftover);
    }
    // The email puts a subscriber's zip section under an h2 "Your zip: ...".
    // The signup card's "Your zip (optional)" field is not one.
    const h2Text = [...doc.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => text(m[1]).trim());
    expect(h2Text.filter((h) => h.startsWith("Your zip"))).toEqual([]);
    const body = tight(text(article(doc)));
    expect(BLOCK_TEXT.length).toBeGreaterThan(10);
    for (const t of BLOCK_TEXT) expect(body, t).toContain(tight(t));
    const h2s = [...doc.matchAll(/<h2\b[^>]*>([^<]*)<\/h2>/g)].map((m) => decode(m[1]));
    expect(h2s.filter((h) => HEADINGS.includes(h))).toEqual(HEADINGS);
  });

  test("has one h1, the title, and no en or em dashes", async ({ request }) => {
    const doc = await html(request, ISSUE);
    expect(h1s(doc)).toEqual([TITLE]);
    const titles = [...doc.matchAll(/<title>([^<]*)<\/title>/g)].map((m) => decode(m[1]));
    expect(titles).toEqual([`${TITLE} · Anthony Stolp`]);
    expect(doc).not.toMatch(/[–—]/);
  });

  test("description, self canonical and social image", async ({ request }) => {
    const doc = await html(request, ISSUE);
    expect(meta(doc, "name", "description")).toEqual([DESCRIPTION]);
    expect(meta(doc, "property", "og:url")).toEqual([ISSUE_URL]);
    expect(canonicals(doc)).toEqual([ISSUE_URL]);
    const [image] = meta(doc, "property", "og:image");
    expect(image, "og:image").toMatch(/^https:\/\/anthonystolp\.com\/opengraph-image/);
  });

  test("the Ozaukee numbers are a real table with a caption", async ({ request }) => {
    const doc = article(await html(request, ISSUE));
    const m = /<table\b[^>]*>([\s\S]*?)<\/table>/.exec(doc);
    expect(m, "the page has a <table>").not.toBeNull();
    const table = m![1];
    expect(text(/<caption\b[^>]*>([\s\S]*?)<\/caption>/.exec(table)?.[1] ?? "").trim()).toBe(
      TABLE.kind === "table" ? TABLE.caption : "",
    );
    const cells = [...table.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => text(c[1]).trim());
    for (const c of TABLE_CELLS) expect(cells, c).toContain(c);
  });

  test("sources are visible links, and the internal links resolve", async ({ request }) => {
    const doc = article(await html(request, ISSUE));
    const hrefs = anchors(doc).map((a) => a.href);
    expect(hrefs).toEqual(expect.arrayContaining([...LINKS, ARCHIVE]));
    for (const path of INTERNAL_LINKS) await html(request, path);
  });

  test("the street text and call links come from the phone helpers with their placements", async ({
    request,
  }) => {
    const links = anchors(article(await html(request, ISSUE)));
    const sms = links.filter((a) => a.attrs.includes('data-placement="newsletter_street_sms"'));
    const call = links.filter((a) => a.attrs.includes('data-placement="newsletter_street_call"'));
    expect(sms.map((a) => a.href)).toEqual(["sms:+12624837932?&body=Hi%20Anthony%2C%20my%20street%20is%20"]);
    expect(call.map((a) => a.href)).toEqual(["tel:+12624837932"]);
  });

  test("JSON-LD is an Article and a breadcrumb, with no reviews", async ({ request }) => {
    const nodes = graph(await html(request, ISSUE));
    const [a, ...more] = nodes.filter((n) => n["@type"] === "Article");
    expect(more).toHaveLength(0);
    expect(a.headline).toBe(TITLE);
    expect(a.datePublished).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(a.dateModified).toBe(ISSUE_DATE);
    expect(a.mainEntityOfPage).toBe(ISSUE_URL);
    expect(a.author).toEqual({ "@type": "RealEstateAgent", "@id": AGENT_ID });
    expect((a.about as Node[]).map((p) => p.name)).toEqual(issueFile.about);

    const crumbs = nodes.find((n) => n["@type"] === "BreadcrumbList");
    expect((crumbs?.itemListElement as Node[]).map((i) => [i.name, i.item])).toEqual([
      ["Home", SITE_URL],
      [archive.breadcrumb, ARCHIVE_URL],
      [issueFile.breadcrumb, ISSUE_URL],
    ]);
    const all = JSON.stringify(nodes);
    expect(all).not.toContain('"Review"');
    expect(all).not.toContain("aggregateRating");
  });
});

test.describe("/newsletter", () => {
  test("has one h1, a self canonical, the signup card before the issues, and links the issue", async ({
    request,
  }) => {
    const doc = await html(request, ARCHIVE);
    expect(h1s(doc)).toEqual([archive.h1]);
    expect(canonicals(doc)).toEqual([ARCHIVE_URL]);
    expect(doc).not.toMatch(/[–—]/);
    const card = doc.indexOf(signup.card.button);
    const issueLink = doc.indexOf(`href="${ISSUE}"`);
    expect(card, "the signup card").toBeGreaterThan(-1);
    expect(issueLink, "a link to the December issue").toBeGreaterThan(card);
    expect(decode(doc)).toContain(TITLE);
  });
});

test("the sitemap lists /newsletter and the issue once each, and not the confirm page", async ({
  request,
}) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const locs = [
    ...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g),
  ];
  const issue = locs.filter((m) => m[1] === ISSUE_URL);
  expect(issue).toHaveLength(1);
  expect(issue[0][2]).toBe(ISSUE_DATE);
  expect(locs.filter((m) => m[1] === ARCHIVE_URL)).toHaveLength(1);
  expect(xml).not.toContain("/newsletter/confirmed");
});
