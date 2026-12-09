import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import NewsletterIssuePage from "@/app/newsletter/[slug]/page";
import { issueLinkHref, type Inline } from "@/lib/newsletter-content";
import { NEWSLETTER_MASTHEAD, getNewsletterIssue, getNewsletterIssueBody } from "@/lib/newsletter-issues";

// Issue 1 of The River Report on its page, /newsletter/2026-12 (T-132, T-179,
// T-133). Its words are marketing's, in content/newsletter/2026-12.ts (T-210),
// so every expected word here is read from that file: a copy change must not
// fail this test. What it holds is the page's shape: every block of the issue
// drawn in order, bold where the file says bold, each link where the file puts
// it with the web tags it names, the table, the dates and the street links.

const SLUG = "2026-12";
const issue = getNewsletterIssue(SLUG);
const body = getNewsletterIssueBody(SLUG)!;

function decode(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"');
}

function text(html: string): string {
  return decode(html.replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

function links(html: string): { href: string; text: string }[] {
  return [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: decode(m[1]),
    text: text(m[2]),
  }));
}

// What the file says a paragraph reads, as the page's text() would read it.
const words = (content: Inline[]) =>
  text(
    content
      .map((c) => (typeof c === "string" ? c : "strong" in c ? c.strong : "br" in c ? "" : c.text))
      .join(""),
  );

const html = renderToStaticMarkup(await NewsletterIssuePage({ params: Promise.resolve({ slug: SLUG }) }));
const open = html.indexOf("<article");
const close = html.indexOf("</article>");
const article = html.slice(open, close);
// The issue's own words, between the title and the signup card.
const issueHtml = article.slice(article.indexOf("</h1>"), article.indexOf('<div class="mt-16">'));

// Every paragraph in the issue, in reading order, as raw HTML and as text.
const paragraphs = [...issueHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => ({
  html: m[1],
  text: text(m[1]),
}));

describe("/newsletter/2026-12", () => {
  test("the issue is an article, with the masthead and the title above the body", () => {
    expect(open).toBeGreaterThan(-1);
    expect(close).toBeGreaterThan(open);
    const masthead = /<p\b[^>]*>([\s\S]*?)<\/p>/.exec(article)![1];
    expect(text(masthead)).toBe(`${NEWSLETTER_MASTHEAD.name}, ${NEWSLETTER_MASTHEAD.issue} ${body.number}`);
    expect(links(masthead)).toEqual([{ href: "/newsletter", text: NEWSLETTER_MASTHEAD.name }]);
    expect(text(/<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(article)![1])).toBe(issue.title);
  });

  test("every paragraph of the issue is on the page, in order, and nothing else is", () => {
    const expected = body.blocks.flatMap((b) =>
      b.kind === "figure" || b.kind === "about" ? [b.text] : b.kind === "p" ? [words(b.content)] : [],
    );
    expect(expected.length).toBeGreaterThan(10);
    expect(paragraphs.map((p) => p.text)).toEqual(expected);
  });

  test("the headings are the issue's, in order", () => {
    const h2s = [...issueHtml.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => text(m[1]));
    expect(h2s).toEqual(body.blocks.flatMap((b) => (b.kind === "h2" ? [b.text] : [])));
  });

  test("bold is where the file says, and only there", () => {
    const drawn = body.blocks.filter((b) => b.kind === "figure" || b.kind === "p" || b.kind === "about");
    expect(paragraphs).toHaveLength(drawn.length);
    drawn.forEach((b, i) => {
      const bold = [...paragraphs[i].html.matchAll(/<strong\b[^>]*>([\s\S]*?)<\/strong>/g)].map((m) => text(m[1]));
      const expected = b.kind === "p" ? b.content.flatMap((c) => (typeof c !== "string" && "strong" in c ? [c.strong] : [])) : [];
      expect(bold, paragraphs[i].text).toEqual(expected);
    });
  });

  test("every link is the file's, in order, with the web tags it names, and the sources last", () => {
    const expected = body.blocks.flatMap((b) =>
      b.kind === "p"
        ? b.content.flatMap((c) =>
            typeof c !== "string" && "href" in c ? [{ href: issueLinkHref(c, "web"), text: c.text }] : [],
          )
        : b.kind === "sources"
          ? b.items.map((s) => ({ href: s.href, text: s.label }))
          : [],
    );
    expect(links(issueHtml)).toEqual(expected);
    const tagged = links(issueHtml).filter((l) => l.href.includes("utm_"));
    expect(tagged.length).toBeGreaterThan(0);
    for (const l of tagged) expect(l.href).toContain("utm_source=river-report&utm_medium=web&");
  });

  test("the street text and call links come from the phone helpers with their placements", () => {
    const sms = [...issueHtml.matchAll(/<a\b[^>]*href="(sms:[^"]+)"[^>]*data-placement="newsletter_street_sms"/g)];
    const call = [...issueHtml.matchAll(/<a\b[^>]*href="(tel:[^"]+)"[^>]*data-placement="newsletter_street_call"/g)];
    expect(sms.map((m) => decode(m[1]))).toEqual(["sms:+12624837932?&body=Hi%20Anthony%2C%20my%20street%20is%20"]);
    expect(call.map((m) => m[1])).toEqual(["tel:+12624837932"]);
  });

  test("the table is the file's, with its caption", () => {
    const table = body.blocks.find((b) => b.kind === "table");
    expect(table?.kind).toBe("table");
    if (table?.kind !== "table") return;
    const m = /<table\b[^>]*>([\s\S]*?)<\/table>/.exec(issueHtml)!;
    expect(text(/<caption\b[^>]*>([\s\S]*?)<\/caption>/.exec(m[1])![1])).toBe(table.caption);
    const cells = [...m[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => text(c[1]));
    expect(cells).toEqual([...table.columns, ...table.rows.flat()]);
  });

  test("the issue is dated the day its copy last changed", () => {
    expect(issue.dateModified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(html).toContain(`"dateModified":"${issue.dateModified}"`);
    expect(html).toContain(`"datePublished":"${issue.datePublished}"`);
  });

  test("shows neither the email's subject nor its preheader, and has no em dash", () => {
    const words = text(article);
    expect(words).not.toContain(issue.subject);
    expect(words).not.toContain(issue.preheader);
    expect(words).not.toContain("\u2014");
    expect(article).not.toMatch(/&mdash;|&#8212;|&#x2014;/i);
  });
});

// The standing blocks are copy for later issues, after the launch campaign.
const REVIEW_BLOCK = `A note from a recent seller. After we closed 521 Alta Loma Dr in Thiensville, Mark Mrozinski wrote this on RealSatisfied, September 29, 2026:

"Tony was professional, courteous, and extremely knowledgeable throughout the entire process. He was always responsive, returned phone calls in a timely manner, and kept me well informed every step of the way. His communication was excellent, and I always felt that I was in good hands.

I would highly recommend Anthony to anyone looking for a professional, knowledgeable, and reliable real estate agent. He made the entire experience smooth and stress-free."

Read it here: https://anthonystolp.com/reviews?utm_source=river-report&utm_medium=email&utm_campaign=river-report&utm_content=review`;

const SELLING_CTA = `If you're thinking about selling, start with an honest range for your home, based on what actually sold near you, sent within 24 hours. No algorithm guess and no pressure to list. You can see how selling with me works on https://anthonystolp.com/sell?utm_source=river-report&utm_medium=email&utm_campaign=river-report&utm_content=sell, and you can request a free home value from there: https://anthonystolp.com/home-value?utm_source=river-report&utm_medium=email&utm_campaign=river-report&utm_content=home-value. Or text me your street at (262) 483-7932.`;

const WEB_LINKS = [
  "/reviews?utm_source=river-report&utm_medium=web&utm_campaign=river-report&utm_content=review",
  "/sell?utm_source=river-report&utm_medium=web&utm_campaign=river-report&utm_content=sell",
  "/home-value?utm_source=river-report&utm_medium=web&utm_campaign=river-report&utm_content=home-value",
];

const doc = await Bun.file(`${import.meta.dir}/../../docs/newsletter/standing-blocks.md`).text();

describe("docs/newsletter/standing-blocks.md", () => {
  test("holds the full review block and the selling CTA word for word", () => {
    expect(doc).toContain(REVIEW_BLOCK);
    expect(doc).toContain(SELLING_CTA);
  });

  test("gives the archive page variant of each link", () => {
    for (const href of WEB_LINKS) {
      expect(doc, href).toContain(href);
    }
  });

  test("uses the standing campaign, not the launch one, and no em dash", () => {
    expect(doc).not.toContain("river-report-launch");
    expect(doc).not.toContain("\u2014");
  });
});
