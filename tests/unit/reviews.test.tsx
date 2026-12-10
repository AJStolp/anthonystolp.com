import { describe, expect, mock, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { PropertyRow } from "@/lib/properties";
import sellRaw from "@content/pages/sell";
import { load } from "@/content/load";
import { schema as sellSchema } from "@/content/schema/sell";

const sell = load(sellSchema, sellRaw, "pages/sell.ts");
/** Text as React writes it into markup. */
const asHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

// T-147: the verified RealSatisfied review from the 521 Alta Loma sale gets a
// /reviews page, and an attributed excerpt on the homepage, /about and the 521
// Alta Loma property page, each linking to the whole review.
//
// No database, as at build time, so the homepage's sold listings read empty
// and nothing here can reach production. Set here as well as in the shell
// test because bun shares a module mock across files and some set fakes.
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    throw new Error("no Supabase in the review tests");
  },
}));

// The property page reads its listing through getPublicBySlug. These two slugs
// get a sold listing each; every other slug goes to whatever was there before,
// so this composes with the shell test's mock in either file order. Never a
// fixture in src/lib/property-fixtures.ts: that would shadow the live row.
const sold = (slug: string, address: string): PropertyRow => ({
  slug,
  status: "sold",
  address,
  city: "Thiensville",
  state: "WI",
  postal_code: "53092",
  price: 500000,
  beds: 4,
  baths: 3,
  sqft: 2600,
  description: "Went live on a Thursday and had an accepted offer by Sunday.",
  photo_url: null,
  open_house_at: null,
  open_house_end: null,
  lender_name: null,
  lender_photo_url: null,
  lender_contact: null,
  agent_id: null,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
});
const LISTINGS: Record<string, PropertyRow> = {
  "521-alta-loma": sold("521-alta-loma", "521 Alta Loma Dr"),
  "reviews-test-other-sale": sold("reviews-test-other-sale", "9 Other Sale Ct"),
};
const properties = await import("@/lib/properties");
const before = properties.getPublicBySlug;
mock.module("@/lib/properties", () => ({
  ...properties,
  getPublicBySlug: async (slug: string) => LISTINGS[slug] ?? before(slug),
}));

const { REVIEWS, reviewDate, reviewForProperty } = await import("@/lib/reviews");
const { default: ReviewsPage } = await import("@/app/reviews/page");
const { default: AboutPage } = await import("@/app/about/page");
const { default: Home } = await import("@/app/page");
const { default: PropertyPage } = await import("@/app/property/[slug]/page");
const { default: SellPage } = await import("@/app/sell/page");

// Copied from https://www.realsatisfied.com/real-estate-agent/anthony-stolp on
// 2026-12-01 and written out, not imported, so a word changed in
// src/content/locked/reviews.ts cannot also change what is expected. Reviews
// are the client's words, never copy, so this file holds them byte for byte.
const PROFILE = "https://www.realsatisfied.com/real-estate-agent/anthony-stolp";
const FIRST =
  "Tony was professional, courteous, and extremely knowledgeable throughout the entire process. He was always responsive, returned phone calls in a timely manner, and kept me well informed every step of the way. His communication was excellent, and I always felt that I was in good hands.";
const SECOND =
  "I would highly recommend Anthony to anyone looking for a professional, knowledgeable, and reliable real estate agent. He made the entire experience smooth and stress-free.";
const WHOLE = `${FIRST} ${SECOND}`;
const LINK = 'href="/reviews#521-alta-loma"';

function main(html: string): string {
  const open = html.indexOf('<main id="main"');
  const close = html.indexOf("</main>");
  expect(open, "the page has a main").toBeGreaterThan(-1);
  expect(html.indexOf("<footer"), "the footer is after main").toBeGreaterThan(close);
  return html.slice(open, close);
}

function text(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

// The words inside each blockquote, paragraphs joined by a space, without the
// curly quotes around them.
function quotes(html: string): string[] {
  return [...html.matchAll(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/g)].map((m) =>
    text(m[1].replace(/<\/p>/g, " ")).replace(/^“|”$/g, ""),
  );
}

describe("the review list", () => {
  test("holds the one verified review, word for word, and nothing else", () => {
    expect(REVIEWS).toHaveLength(1);
    const [r] = REVIEWS;
    expect(r.paragraphs).toEqual([FIRST, SECOND]);
    expect(r.name).toBe("Mark Mrozinski");
    expect(r.role).toBe("Seller");
    expect(r.property).toBe("521 Alta Loma Dr, Thiensville, WI 53092");
    expect(r.date).toBe("2026-09-29");
    expect(r.source).toEqual({ name: "RealSatisfied", url: PROFILE });
    expect(r.propertySlug).toBe("521-alta-loma");
  });

  test("every excerpt is a run of its own review's words", () => {
    for (const r of REVIEWS) {
      expect(r.excerpt.length, r.id).toBeGreaterThan(0);
      expect(r.paragraphs.join(" "), r.id).toContain(r.excerpt);
    }
  });

  test("a review is found for the home it is about and for no other", () => {
    expect(reviewForProperty("521-alta-loma")?.name).toBe("Mark Mrozinski");
    expect(reviewForProperty("reviews-test-other-sale")).toBeNull();
    expect(reviewForProperty("")).toBeNull();
    expect(reviewForProperty("521-alta-loma", [])).toBeNull();
  });

  test("the date reads as the calendar day it was written, in any time zone", () => {
    expect(reviewDate("2026-09-29")).toBe("September 29, 2026");
    expect(reviewDate("2026-01-01")).toBe("January 1, 2026");
  });
});

describe("/reviews", () => {
  const html = renderToStaticMarkup(<ReviewsPage />);
  const body = main(html);

  test("shows the whole review as two paragraphs, with who wrote it and when", () => {
    expect(quotes(body)).toEqual([WHOLE]);
    const paragraphs = [...body.matchAll(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/g)][0][1]
      .match(/<p\b[^>]*>[\s\S]*?<\/p>/g)!
      .map(text);
    expect(paragraphs).toEqual([FIRST, SECOND]);
    const words = text(body);
    expect(words).toContain("Mark Mrozinski, Seller");
    expect(words).toContain("521 Alta Loma Dr, Thiensville, WI 53092");
    expect(words).toContain("September 29, 2026");
  });

  test("links the verified profile in a new tab, and the sale it is about", () => {
    const tags = body.match(/<a\b[^>]*>/g) ?? [];
    const source = tags.filter((t) => t.includes(`href="${PROFILE}"`));
    expect(source).toHaveLength(1);
    expect(source[0]).toContain('target="_blank"');
    expect(source[0]).toContain('rel="noopener noreferrer"');
    expect(body).toContain('href="/property/521-alta-loma"');
  });

  test("the review carries the id the other pages link to", () => {
    expect(body).toMatch(/<article\b[^>]*\sid="521-alta-loma"/);
  });

  test("invents no rating, score or count, on the page or in its JSON-LD", () => {
    expect(text(body)).not.toMatch(/★|\bstars?\b|\d(\.\d)? ?(out of|\/) ?5|\breviews? from \d/i);
    const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1];
    expect(ld).not.toMatch(/"(Review|AggregateRating|Rating)"|aggregateRating|ratingValue|reviewCount|reviewRating/);
    expect(JSON.parse(ld)["@graph"][0].sameAs).toContain(PROFILE);
  });
});

// The excerpt on each page is the client's words and links to the review. Read
// inside main only, because the footer links /reviews from every page.
function expectExcerpt(body: string) {
  const [excerpt, ...more] = quotes(body);
  expect(more).toEqual([]);
  expect(excerpt.length).toBeGreaterThan(40);
  expect(WHOLE).toContain(excerpt);
  expect(text(body)).toContain("Mark Mrozinski, Seller");
  expect(body).toContain(LINK);
}

describe("the excerpt on other pages", () => {
  test("the homepage", async () => {
    expectExcerpt(main(renderToStaticMarkup(await Home())));
  });

  test("/about", () => {
    expectExcerpt(main(renderToStaticMarkup(<AboutPage />)));
  });

  test("/property/521-alta-loma, after the story of the sale", async () => {
    const body = main(
      renderToStaticMarkup(
        await PropertyPage({ params: Promise.resolve({ slug: "521-alta-loma" }) }),
      ),
    );
    expectExcerpt(body);
    expect(body.indexOf("<blockquote")).toBeGreaterThan(body.indexOf("accepted offer by Sunday"));
  });

  // T-176: /sell is the main seller page, so the seller's review sits under
  // the 521 Alta Loma sale it is about, below the two buttons. Those buttons
  // staying the first two links is held by tests/unit/sell-page.test.tsx.
  describe("/sell", () => {
    const html = renderToStaticMarkup(<SellPage />);
    const body = main(html);

    test("under the 521 Alta Loma sale, linking the full review", () => {
      expectExcerpt(body);
      // The sale's words are marketing's, in content/pages/sell.ts (T-221).
      const sale = body.indexOf(asHtml(sell.sale.body));
      expect(sale).toBeGreaterThanOrEqual(0);
      expect(body.indexOf("<blockquote")).toBeGreaterThan(sale);
    });

    test("the same words the homepage shows, credited to the sale and the date", async () => {
      expect(quotes(body)).toEqual(quotes(main(renderToStaticMarkup(await Home()))));
      const caption = text(body.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)![1]);
      expect(caption).toContain("Mark Mrozinski");
      expect(caption).toContain("521 Alta Loma Dr");
      expect(caption).toContain("September 29, 2026");
      expect(text(body)).not.toContain("—");
    });

    test("adds no review markup to the JSON-LD", () => {
      const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1];
      expect(ld).not.toMatch(/"(Review|AggregateRating|Rating)"|aggregateRating|ratingValue|reviewCount|reviewRating/);
    });
  });

  test("another sold property shows no review", async () => {
    const body = main(
      renderToStaticMarkup(
        await PropertyPage({ params: Promise.resolve({ slug: "reviews-test-other-sale" }) }),
      ),
    );
    expect(body).toContain("9 Other Sale Ct");
    expect(body).not.toContain("<blockquote");
    expect(body).not.toContain('href="/reviews');
  });
});
