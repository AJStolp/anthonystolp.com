import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import rawSignup from "@content/newsletter/signup";
import NewsletterIssuePage from "@/app/newsletter/[slug]/page";
import { load } from "@/content/load";
import { schema as signupSchema } from "@/content/schema/newsletter-signup";
import { getAgentProfile } from "@/lib/agent-profile";
import { unsubscribeToken } from "@/lib/email-compliance";
import { renderIssueEmail } from "@/lib/newsletter-email";
import { NEWSLETTER_ISSUES, getNewsletterIssue, getNewsletterIssueBody } from "@/lib/newsletter-issues";
import type { ZipSection } from "@/lib/newsletter-zip-sections";

// T-115: the Issue 1 email carries the same words as its archive page, with
// full links, email link tags and its own unsubscribe. The words themselves
// are marketing's, in content/newsletter/ (T-210), so every expected word here
// is read from there or from the page: a copy change must not fail this file.

const env = { ...process.env };
beforeAll(() => {
  process.env.UNSUBSCRIBE_SECRET = "test-secret";
});
afterAll(() => {
  process.env = env;
});

const LID = "11111111-1111-4111-8111-111111111111";
const issue = getNewsletterIssue("2026-12");
const render = (zipSection?: ZipSection) =>
  renderIssueEmail({ issue, agent: getAgentProfile(), leadId: LID, zipSection });

const decode = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
// Every tag is a space, so words never run together and both sides read alike.
const words = (html: string) =>
  decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").replace(/ ([.,])/g, "$1").trim();
const hrefs = (html: string) => [...html.matchAll(/\shref="([^"]+)"/g)].map((m) => decode(m[1]));

const FOOTER = '<hr style="border:none';
// The email from its first visible word to its last, without the compliance footer.
function body(html: string): string {
  const start = html.indexOf('<div lang="en"');
  const end = html.indexOf(FOOTER);
  expect(start).toBeGreaterThan(0);
  expect(end).toBeGreaterThan(start);
  return html.slice(start, end);
}
// The page's article, up to the signup card.
const pageHtml = renderToStaticMarkup(
  await NewsletterIssuePage({ params: Promise.resolve({ slug: "2026-12" }) }),
);
function pageBody(): string {
  const html = pageHtml;
  const start = html.indexOf("<article");
  const end = html.indexOf('<div class="mt-16">', start);
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return html.slice(start, end);
}

const SECTION: ZipSection = {
  zip: "53092",
  bodyHtml: "<p>The median was <strong>$612,000</strong>.</p><p>Data from Redfin Data Center.</p>",
  bodyText: "The median was $612,000.\n\nData from Redfin Data Center.",
};

describe("the Issue 1 email", () => {
  test("has the same words as the page, in the same order", () => {
    const page = words(pageBody());
    expect(page.length).toBeGreaterThan(4000);
    expect(words(body(render().html))).toBe(page);
  });

  test("the plain text half has the same words too", () => {
    const { text } = render();
    const plain = (s: string) => s.replace(/\(?https?:[^\s)]+\)?/g, "").replace(/[^\w$%]+/g, " ").trim();
    expect(plain(text.slice(0, text.indexOf("You are receiving this")))).toBe(plain(words(pageBody())));
  });

  test("takes its subject and hidden preview line from the issue list", () => {
    const email = render();
    expect(email.subject).toBe(issue.subject);
    const hidden = /<div style="display:none[^"]*">([\s\S]*?)<\/div>/.exec(email.html);
    expect(decode(hidden![1])).toBe(issue.preheader);
  });

  // The page's links carry no tags (T-240); the email adds them to the tagged ones.
  test("links are the page's links in the same order, in full, plus the email's tags", () => {
    const expected = hrefs(pageBody()).map((h) => (h.startsWith("/") ? `https://anthonystolp.com${h}` : h));
    const untagged = hrefs(body(render().html)).map((h) => h.replace(/\?utm_source=river-report&utm_medium=email&[^"]*$/, ""));
    expect(untagged).toEqual(expected);
    expect(hrefs(pageBody()).filter((h) => h.includes("utm_"))).toEqual([]);
  });

  test("exactly three links are tagged, and none is relative or tagged web", () => {
    const { html, text } = render();
    const base = "utm_source=river-report&utm_medium=email&utm_campaign=river-report-launch&utm_content=";
    expect(hrefs(html).filter((h) => h.includes("utm_"))).toEqual([
      `https://anthonystolp.com/reviews?${base}review`,
      `https://anthonystolp.com/sell?${base}sell`,
      `https://anthonystolp.com/home-value?${base}home-value`,
    ]);
    expect(html + text).not.toContain("utm_medium=web");
    for (const h of hrefs(html)) expect(h).toMatch(/^(https:\/\/|tel:|sms:)/);
  });

  test("has no signup card, no dropped paragraph and no long dashes", () => {
    const { html, text } = render();
    const signup = load(signupSchema, rawSignup, "newsletter/signup.ts");
    for (const copy of [html, text, pageBody()]) {
      expect(copy).not.toContain("<form");
      expect(copy).not.toContain(signup.card.button);
      expect(copy).not.toContain("Already getting");
      expect(copy).not.toMatch(/[–—]/);
    }
    const about = body2026.blocks.find((b) => b.kind === "about");
    expect(about && words(html)).toContain(about!.text);
  });

  test("styles are inline: no classes, style blocks or scripts", () => {
    expect(render().html).not.toMatch(/class=|<style|<script/);
  });

  test("carries its own unsubscribe link and headers, and the postal address", () => {
    const { html, text, headers } = render();
    const query = `?lid=${LID}&t=${unsubscribeToken(LID)}`;
    const url = `https://anthonystolp.com/unsubscribe${query}`;
    expect(hrefs(html)).toContain(url);
    expect(text).toContain(url);
    expect(headers).toEqual({
      "List-Unsubscribe": `<https://anthonystolp.com/api/unsubscribe${query}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
    expect(text).toContain(getAgentProfile().mailingAddress);
    expect(html).toContain(getAgentProfile().mailingAddress);
  });

  test("every listed issue has an email body", () => {
    for (const i of NEWSLETTER_ISSUES) {
      expect(() =>
        renderIssueEmail({ issue: i, agent: getAgentProfile(), leadId: LID }),
      ).not.toThrow();
    }
    expect(() =>
      renderIssueEmail({ issue: { ...issue, slug: "1999-01" }, agent: getAgentProfile(), leadId: LID }),
    ).toThrow("No email body for issue 1999-01");
  });
});

// The words either side of the zip section's place in the issue: the end of
// the paragraph before it and the heading after it.
const body2026 = getNewsletterIssueBody("2026-12")!;
const zipAt = body2026.blocks.findIndex((b) => b.kind === "zip");
const before = body2026.blocks[zipAt - 1];
const after = body2026.blocks.slice(zipAt).find((b) => b.kind === "h2");
const lastWords = before?.kind === "p" && typeof before.content.at(-1) === "string" ? (before.content.at(-1) as string).slice(-20) : "";

describe("the zip section", () => {
  test("goes in after the introduction under the zip's name, with its Redfin link", () => {
    expect(lastWords).not.toBe("");
    expect(after?.kind).toBe("h2");
    const { html, text } = render(SECTION);
    const all = words(body(html));
    const at = all.indexOf("Your zip: Mequon / Thiensville (53092) The median was $612,000.");
    expect(at).toBeGreaterThan(all.indexOf(lastWords));
    expect(all.indexOf(lastWords)).toBeGreaterThan(-1);
    expect(at).toBeLessThan(all.indexOf(after?.kind === "h2" ? after.text : "(no heading)"));
    expect(hrefs(html)).toContain("https://www.redfin.com/news/data-center/");
    expect(text).toContain("Your zip: Mequon / Thiensville (53092)\n\nThe median was $612,000.");
  });

  test("adds nothing but the section, and is left out with no section", () => {
    const heading = "Your zip: Mequon / Thiensville (53092) ";
    const added = `${heading}${words(SECTION.bodyHtml)} `;
    expect(words(body(render(SECTION).html)).replace(added, "")).toBe(words(body(render().html)));
    expect(render().html + render().text).not.toContain("Your zip");
  });
});
