import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import RiverReportDecember2026Page from "@/app/newsletter/2026-12/page";
import { getNewsletterIssue } from "@/lib/newsletter-issues";

// T-179: Issue 1 of The River Report carries the approved review note between
// the selling and buying paragraphs, and its "One thing to do this month"
// paragraph links /sell as well as /home-value. The later issues get the same
// two pieces as reusable blocks in docs/newsletter/standing-blocks.md.
//
// Every expected string is the copy Anthony approved on Dec 2, 2026, written
// out here rather than imported, so a word changed in the page cannot also
// change what is expected.

const SELLING =
  "What it means if you're selling. You have more competition than you did a year ago, especially in Cedarburg. Price your home to what actually sold nearby, not to what a neighbor got last spring. A well priced, well prepped home still sells in a few weeks.";
const REVIEW_NOTE = [
  "A note from a recent seller. After we closed 521 Alta Loma Dr in Thiensville, Mark Mrozinski wrote this on RealSatisfied, September 29, 2026:",
  '"I would highly recommend Anthony to anyone looking for a professional, knowledgeable, and reliable real estate agent. He made the entire experience smooth and stress-free."',
  "You can read the whole review on my site: anthonystolp.com/reviews",
];
const BUYING_LEAD = "What it means if you're buying.";

const ONE_THING =
  "If you're thinking about selling in the spring, December is the easy month to get your number. There are no showings to schedule and no rush. I'll walk through your home, tell you what buyers will care about, and what's worth fixing (and what isn't) before the spring market starts. If you want to see how a sale with me actually runs, I put that on one page: selling with me. Start with a free home value, personally prepared within 24 hours.";

const REVIEWS_LINK = {
  href: "/reviews?utm_source=river-report&utm_medium=web&utm_campaign=river-report-launch&utm_content=review",
  text: "anthonystolp.com/reviews",
};
const SELL_LINK = {
  href: "/sell?utm_source=river-report&utm_medium=web&utm_campaign=river-report-launch&utm_content=sell",
  text: "selling with me",
};
const HOME_VALUE_LINK = {
  href: "/home-value?utm_source=river-report&utm_medium=web&utm_campaign=river-report-launch&utm_content=home-value",
  text: "free home value",
};

// The Firemen's Park item after the Dec 2 County Board vote, in the wording
// Anthony approved (T-133).
const FIREMENS_PARK_LEAD = "Firemen's Park is heading into county hands.";
const FIREMENS_PARK = [
  "Firemen's Park is heading into county hands. On Wednesday, Dec. 2, the Ozaukee County Board voted 23 to 1 to approve a $2 million purchase of Firemen's Park north of downtown Cedarburg, matching the Cedarburg Firemen's Association's asking price. That's about 16 acres, including the old concrete grandstand. Put together with the county's land next door, it forms the 39 acre site for the free county fair every August. The approval is subject to a final offer to purchase, so a vote is not the same as a closing, and I haven't seen a closing date announced. A county memo puts the cost of tearing down the grandstand and improving the site at about another $3 million. County Board Chairman Lee Schlenvogt has said the focus is getting the land in the county's name first, then talking about that work. The fire department told the county the land would likely be worth more to a developer, but it would rather keep the fair where it is. (Ozaukee County Board meeting video, Dec. 2, 2026; Ozaukee Press, Nov. 24, 2026)",
  "My take: the fair, Maxwell Street Days and a walkable downtown are a big part of why people pay up to live in Cedarburg. Keeping that land in public hands is good news for the neighborhoods around it. I'll pass along the next step when there is one.",
];
const VIDEO_SOURCE = {
  href: "https://cpmedia.azureedge.net/ozaukeecowi/74744f77f7.mp4",
  text: "Ozaukee County Board meeting video, Dec. 2, 2026",
};
const PRESS_SOURCE_HREF =
  "https://www.ozaukeepress.com/content/officials-back-plan-buy-park-add-fairgrounds";
const PREHEADER =
  "Plus the county's $2 million Firemen's Park purchase, and what Cedarburg looks like heading into winter.";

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

// Only the issue itself is read. The site footer is outside <article> and has
// links and copy of its own.
const html = renderToStaticMarkup(<RiverReportDecember2026Page />);
const open = html.indexOf("<article");
const close = html.indexOf("</article>");
const article = html.slice(open, close);

// Every paragraph in the issue, in reading order, as raw HTML and as text.
const paragraphs = [...article.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => ({
  html: m[1],
  text: text(m[1]),
}));
const texts = paragraphs.map((p) => p.text);

describe("/newsletter/2026-12", () => {
  test("the issue is an article, so the slice holds the body", () => {
    expect(open).toBeGreaterThan(-1);
    expect(close).toBeGreaterThan(open);
    expect(texts).toContain(SELLING);
  });

  test("the review note sits right after the selling paragraph and right before the buying one", () => {
    const at = texts.indexOf(SELLING);
    expect(at).toBeGreaterThan(-1);
    expect(texts.slice(at + 1, at + 1 + REVIEW_NOTE.length)).toEqual(REVIEW_NOTE);
    expect(texts[at + 1 + REVIEW_NOTE.length].startsWith(BUYING_LEAD)).toBe(true);
  });

  test("the review note is printed once and links to /reviews with the web UTM tags", () => {
    expect(texts.filter((t) => t.includes("Mark Mrozinski"))).toHaveLength(1);
    const note = paragraphs.find((p) => p.text === REVIEW_NOTE[2]);
    expect(note).toBeDefined();
    expect(links(note!.html)).toEqual([REVIEWS_LINK]);
  });

  test("One thing to do this month is the approved paragraph, linking /sell then /home-value", () => {
    const one = paragraphs.find((p) => p.text.startsWith("If you're thinking about selling"));
    expect(one?.text).toBe(ONE_THING);
    expect(links(one!.html)).toEqual([SELL_LINK, HOME_VALUE_LINK]);
  });

  test("no other link carries a River Report UTM tag", () => {
    const tagged = links(article).filter((l) => l.href.includes("utm_"));
    expect(tagged).toEqual([REVIEWS_LINK, SELL_LINK, HOME_VALUE_LINK]);
  });

  test("the Firemen's Park item reports the Dec 2 vote in the approved wording", () => {
    const at = texts.findIndex((t) => t.startsWith(FIREMENS_PARK_LEAD));
    expect(at).toBeGreaterThan(-1);
    expect(texts.slice(at, at + FIREMENS_PARK.length)).toEqual(FIREMENS_PARK);
  });

  test("only the Firemen's Park lead sentence is bold", () => {
    const at = texts.findIndex((t) => t.startsWith("Firemen's Park"));
    const bold = paragraphs
      .slice(at, at + FIREMENS_PARK.length)
      .flatMap((p) => [...p.html.matchAll(/<strong\b[^>]*>([\s\S]*?)<\/strong>/g)].map((m) => text(m[1])));
    expect(bold).toEqual([FIREMENS_PARK_LEAD]);
  });

  test("nothing in the issue still waits for the vote", () => {
    const words = text(article);
    expect(words).not.toContain("expected to vote");
    expect(words).not.toContain("share the result next month");
  });

  test("the meeting video is listed right before the Ozaukee Press in the sources", () => {
    const all = links(article);
    const press = all.findIndex((l) => l.href === PRESS_SOURCE_HREF);
    expect(press).toBeGreaterThan(0);
    expect(all[press - 1]).toEqual(VIDEO_SOURCE);
  });

  test("the preheader names the purchase, and the issue is dated the day of the change", () => {
    const issue = getNewsletterIssue("2026-12");
    expect(issue.preheader).toBe(PREHEADER);
    expect(issue.dateModified).toBe("2026-12-02");
    expect(html).toContain('"dateModified":"2026-12-02"');
  });

  test("has no em dash and keeps the brokerage name", () => {
    const words = text(article);
    expect(words).not.toContain("\u2014");
    expect(article).not.toMatch(/&mdash;|&#8212;|&#x2014;/i);
    expect(words).toContain("ExSell Experts | Epique Realty");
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
