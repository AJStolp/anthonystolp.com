import { describe, expect, mock, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import searchRaw from "@content/templates/search";
import propertyRaw from "@content/templates/property";
import { load } from "@/content/load";
import { schema as searchSchema } from "@/content/schema/template-search";
import { schema as propertySchema } from "@/content/schema/template-property";
import { fillSlots } from "@/content/slots";
import type { NichePageRow } from "@/lib/niche-pages";
import type { PropertyRow } from "@/lib/properties";

// T-213: the fixed words of the /search/[slug] and /property/[slug] templates
// are in content/templates/, so the expected words are read from there. What
// is held here is what the code adds: which line a page gets, "a" or "an"
// before a town, the town in each default question, and structured data that
// says what the page says. No database: the pages read the fixed rows below,
// and every other slug goes to whatever was there before, so this composes
// with the other files that mock these modules.
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    throw new Error("no Supabase in the page template tests");
  },
}));

const S = load(searchSchema, searchRaw, "templates/search.ts");
const P = load(propertySchema, propertyRaw, "templates/property.ts");

const STAMP = "2026-01-01T00:00:00.000Z";
const nicheRow = (over: Partial<NichePageRow> & { slug: string }): NichePageRow => ({
  title: "Title",
  h1: "Heading",
  intent: "buy",
  geo: null,
  filters: null,
  hero_copy: null,
  body: null,
  faqs: null,
  is_guide: false,
  og_image: null,
  meta_desc: null,
  active: true,
  agent_id: null,
  created_at: STAMP,
  updated_at: STAMP,
  ...over,
});
const NICHE: NichePageRow[] = [
  nicheRow({ slug: "templates-test-ozaukee-buy", geo: "Ozaukee County, WI" }),
  nicheRow({ slug: "templates-test-grafton-buy", geo: "Grafton, WI" }),
  nicheRow({ slug: "templates-test-grafton-sell", intent: "sell", geo: "Grafton, WI" }),
  nicheRow({ slug: "templates-test-own-faq", geo: "Grafton, WI", faqs: [{ q: "Own question?", a: "Own answer." }] }),
  nicheRow({ slug: "templates-test-guide", intent: "sell", geo: "Wisconsin", is_guide: true, body: "## First\n\nOne." }),
];
const niche = await import("@/lib/niche-pages");
const realNiche = niche.getActiveBySlug;
mock.module("@/lib/niche-pages", () => ({
  ...niche,
  getActiveBySlug: async (slug: string) => NICHE.find((p) => p.slug === slug) ?? realNiche(slug),
}));

const listing = (over: Partial<PropertyRow> & { slug: string }): PropertyRow => ({
  status: "active",
  address: "7 Template Way",
  city: "Grafton",
  state: "WI",
  postal_code: "53024",
  price: 400000,
  beds: 3,
  baths: 2,
  sqft: 1600,
  description: null,
  photo_url: null,
  open_house_at: null,
  open_house_end: null,
  lender_name: null,
  lender_photo_url: null,
  lender_contact: null,
  agent_id: null,
  created_at: STAMP,
  updated_at: STAMP,
  ...over,
});
const LISTINGS: PropertyRow[] = [
  listing({ slug: "templates-test-active" }),
  listing({ slug: "templates-test-sold", status: "sold", address: "8 Template Way" }),
];
const properties = await import("@/lib/properties");
const realListing = properties.getPublicBySlug;
mock.module("@/lib/properties", () => ({
  ...properties,
  getPublicBySlug: async (slug: string) => LISTINGS.find((l) => l.slug === slug) ?? realListing(slug),
}));

const { default: NichePage } = await import("@/app/search/[slug]/page");
const { default: PropertyPage } = await import("@/app/property/[slug]/page");

const params = (slug: string) => ({ params: Promise.resolve({ slug }) });
const render = async (page: Promise<React.ReactNode>) => renderToStaticMarkup(await page);

function main(html: string): string {
  return html.slice(html.indexOf('<main id="main"'), html.indexOf("</main>"));
}
function text(s: string): string {
  return s.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}
function faqs(body: string): [string, string][] {
  return [...body.matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/g)].map((m) => [text(m[1]), text(m[2])]);
}
function faqLd(html: string): [string, string][] {
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1])["@graph"] as {
    "@type": string;
    mainEntity?: { name: string; acceptedAnswer: { text: string } }[];
  }[];
  return graph.find((n) => n["@type"] === "FAQPage")!.mainEntity!.map((q) => [q.name, q.acceptedAnswer.text]);
}

describe("/search/[slug]", () => {
  test("a buy page names its town with the article that reads right before it", async () => {
    const ozaukee = text(main(await render(NichePage(params("templates-test-ozaukee-buy")))));
    expect(ozaukee).toContain(fillSlots(S.townHomeValue.lead, { article: "an", town: "Ozaukee County" }));
    const grafton = text(main(await render(NichePage(params("templates-test-grafton-buy")))));
    expect(grafton).toContain(fillSlots(S.townHomeValue.lead, { article: "a", town: "Grafton" }));
  });

  for (const intent of ["buy", "sell"] as const) {
    test(`a ${intent} page with no FAQ of its own asks the ${intent} questions about its town, and its structured data matches`, async () => {
      const html = await render(NichePage(params(`templates-test-grafton-${intent}`)));
      const expected = S.faq[intent].map((f): [string, string] => [
        fillSlots(f.q, { geo: "Grafton" }),
        fillSlots(f.a, { geo: "Grafton" }),
      ]);
      expect(faqs(main(html))).toEqual(expected);
      expect(faqLd(html)).toEqual(expected);
      expect(text(main(html))).toContain(fillSlots(S.faq.heading, { geo: "Grafton" }));
    });
  }

  test("a page's own FAQ replaces the default questions", async () => {
    const html = await render(NichePage(params("templates-test-own-faq")));
    expect(faqs(main(html))).toEqual([["Own question?", "Own answer."]]);
    expect(faqLd(html)).toEqual([["Own question?", "Own answer."]]);
  });

  test("a guide gets the guide eyebrow, heading, home value line and disclaimer, and no phone line", async () => {
    const body = text(main(await render(NichePage(params("templates-test-guide")))));
    expect(body).toContain(fillSlots(S.eyebrow.guide, { area: "Wisconsin" }));
    expect(body).toContain(S.faq.guideHeading);
    expect(body).toContain(`${S.guideHomeValue.lead} ${S.guideHomeValue.link.text}${S.guideHomeValue.tail}`);
    expect(body).toContain(S.guideDisclaimer);
    expect(body).not.toContain(S.phoneLine.lead);
  });

  test("leaves no slot unfilled", async () => {
    for (const { slug } of NICHE) {
      expect(text(main(await render(NichePage(params(slug))))), slug).not.toMatch(/\{[a-z]+\}/i);
    }
  });
});

describe("/property/[slug]", () => {
  test("a listing on the market offers a tour, and the text starts with its address", async () => {
    const html = main(await render(PropertyPage(params("templates-test-active"))));
    expect(text(html)).toContain(P.tour.open);
    const sms = html.match(/href="(sms:[^"]+)"/)![1];
    expect(decodeURIComponent(sms.split("body=")[1]).replace(/&#x27;/g, "'")).toBe(fillSlots(P.tour.openMessage, { address: "7 Template Way" }));
    expect(text(html)).not.toContain(P.sold.heading);
  });

  test("a sold listing asks about selling, in the line and in the panel", async () => {
    const html = main(await render(PropertyPage(params("templates-test-sold"))));
    const words = text(html);
    expect(words).toContain(P.tour.sold);
    expect(words).toContain(P.sold.heading);
    expect(words).toContain(P.status.sold);
    expect(words).toContain(P.listPrice);
    const sms = html.match(/href="(sms:[^"]+)"/)![1];
    expect(decodeURIComponent(sms.split("body=")[1]).replace(/&#x27;/g, "'")).toBe(fillSlots(P.tour.soldMessage, { address: "8 Template Way" }));
  });

  test("leaves no slot unfilled", async () => {
    for (const { slug } of LISTINGS) {
      expect(text(main(await render(PropertyPage(params(slug))))), slug).not.toMatch(/\{[a-z]+\}/i);
    }
  });
});
