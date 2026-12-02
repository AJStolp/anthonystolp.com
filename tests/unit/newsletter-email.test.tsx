import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import RiverReportDecember2026Page from "@/app/newsletter/2026-12/page";
import { getAgentProfile } from "@/lib/agent-profile";
import { unsubscribeToken } from "@/lib/email-compliance";
import { renderIssueEmail } from "@/lib/newsletter-email";
import { NEWSLETTER_ISSUES, getNewsletterIssue } from "@/lib/newsletter-issues";
import type { ZipSection } from "@/lib/newsletter-zip-sections";

// T-115: the Issue 1 email carries the same words as its archive page, with
// full links, email link tags and its own unsubscribe. The words themselves
// are pinned by newsletter-2026-12.test.tsx.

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
function pageBody(): string {
  const html = renderToStaticMarkup(<RiverReportDecember2026Page />);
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

  test("links are the page's links in the same order, in full, with utm_medium=email", () => {
    const expected = hrefs(pageBody()).map((h) => {
      const full = h.startsWith("/") ? `https://anthonystolp.com${h}` : h;
      return full.replace("utm_medium=web", "utm_medium=email");
    });
    expect(hrefs(body(render().html))).toEqual(expected);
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
    for (const copy of [html, text, pageBody()]) {
      expect(copy).not.toContain("<form");
      expect(copy).not.toContain("Send me The River Report");
      expect(copy).not.toContain("Already getting");
      expect(copy).not.toMatch(/[–—]/);
    }
    expect(words(html)).toContain("ExSell Experts | Epique Realty");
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

describe("the zip section", () => {
  test("goes in after the introduction under the zip's name, with its Redfin link", () => {
    const { html, text } = render(SECTION);
    const all = words(body(html));
    const at = all.indexOf("Your zip: Mequon / Thiensville (53092) The median was $612,000.");
    expect(at).toBeGreaterThan(all.indexOf("No sales pitch."));
    expect(at).toBeLessThan(all.indexOf("Around the two counties"));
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
