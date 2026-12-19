import { describe, expect, mock, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { PropertyRow } from "@/lib/properties";
import { CTAS, isRegisteredCta } from "@/lib/cta";

// T-239. Every call to action carries a registered data-cta-id, so a click on it
// can say which button, where, produced a lead. These checks fail when a CTA
// is drawn with an id the registry does not hold, and when a link in the
// tracked inventory is drawn with none.

// No database, as at build time; the property page gets the listings below.
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    throw new Error("no Supabase in the cta registry tests");
  },
}));

const LISTING: PropertyRow = {
  slug: "cta-test-active",
  status: "active",
  address: "12 Registry Road",
  city: "Cedarburg",
  state: "WI",
  postal_code: "53012",
  price: 425000,
  beds: 3,
  baths: 2,
  sqft: 1700,
  description: "A listing for the cta registry test.",
  photo_url: null,
  open_house_at: null,
  open_house_end: null,
  lender_name: null,
  lender_photo_url: null,
  lender_contact: null,
  agent_id: null,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};
const SOLD: PropertyRow = { ...LISTING, slug: "cta-test-sold", status: "sold" };
const realProperties = await import("@/lib/properties");
const realGetPublicBySlug = realProperties.getPublicBySlug;
mock.module("@/lib/properties", () => ({
  ...realProperties,
  getPublicBySlug: async (slug: string) =>
    slug === LISTING.slug ? LISTING : slug === SOLD.slug ? SOLD : realGetPublicBySlug(slug),
}));

type Page = (props: never) => ReactNode | Promise<ReactNode>;
const slug = (s: string) => ({ params: Promise.resolve({ slug: s }) });

// The spec section 5 inventory's pages: every link on them is a tracked CTA.
const INVENTORY: [string, () => Promise<{ default: Page }>, unknown?][] = [
  ["/", () => import("../../src/app/page")],
  ["/sell", () => import("../../src/app/sell/page")],
  ["/buy", () => import("../../src/app/buy/page")],
  ["/about", () => import("../../src/app/about/page")],
  ["/northwoods", () => import("../../src/app/northwoods/page")],
  ["/card", () => import("../../src/app/card/page")],
  ["/home-value", () => import("../../src/app/home-value/page")],
  ["/property (active)", () => import("../../src/app/property/[slug]/page"), slug(LISTING.slug)],
  ["/property (sold)", () => import("../../src/app/property/[slug]/page"), slug(SOLD.slug)],
  ["/newsletter/2026-12", () => import("../../src/app/newsletter/[slug]/page"), slug("2026-12")],
];

// Pages outside the inventory still draw the nav, the footer and content's
// runs, so every id they carry must be registered too.
const OTHER: [string, () => Promise<{ default: Page }>, unknown?][] = [
  ["/reviews", () => import("../../src/app/reviews/page")],
  ["/privacy", () => import("../../src/app/privacy/page")],
  ["/terms", () => import("../../src/app/terms/page")],
  ["/fair-housing", () => import("../../src/app/fair-housing/page")],
  ["/blog", () => import("../../src/app/blog/page")],
  ["/blog/cedarburg-market-nov-2026", () => import("../../src/app/blog/[slug]/page"), slug("cedarburg-market-nov-2026")],
  ["/newsletter", () => import("../../src/app/newsletter/page")],
];

async function render(load: () => Promise<{ default: Page }>, props: unknown) {
  const { default: Page } = await load();
  return renderToStaticMarkup(await Page((props ?? {}) as never));
}

const attr = (tag: string, name: string) =>
  new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

// Phone, text and mail links are the tap ticket's (T-244); the skip link is
// the page shell's; and the terms and privacy links in a lead form's consent
// line are the form's, which the forms ticket instruments (T-243). The
// footer's own terms and privacy links are CTAs and carry ids.
const UNTRACKED_HREF = /^(tel:|sms:|mailto:|#main$|\/terms$|\/privacy$)/;

function untrackedLinks(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*>/g)]
    .map((m) => m[0])
    .filter((tag) => !UNTRACKED_HREF.test(attr(tag, "href") ?? ""))
    .filter((tag) => !attr(tag, "data-cta-id"));
}

function unregistered(html: string): string[] {
  return [...html.matchAll(/<[a-z]+\b[^>]*\sdata-cta-id="[^"]*"[^>]*>/g)]
    .map((m) => m[0])
    .filter((tag) => !isRegisteredCta(attr(tag, "data-cta-id")!, attr(tag, "data-placement")));
}

describe("every link in the inventory has a cta_id", () => {
  for (const [path, load, props] of INVENTORY) {
    test(path, async () => {
      const html = await render(load, props);
      expect(untrackedLinks(html)).toEqual([]);
      expect(unregistered(html)).toEqual([]);
    });
  }

  test("the town page's address box submits with its id", async () => {
    const { NicheCTA } = await import("../../src/components/NicheCTA");
    const html = renderToStaticMarkup(<NicheCTA intent="sell" slug="cedarburg-home-value" town="Cedarburg" />);
    expect(html).toMatch(/<button type="submit" data-cta-id="niche.sell_submit" data-placement="town_page"/);
    const buy = renderToStaticMarkup(<NicheCTA intent="buy" slug="cedarburg-homes-for-sale" town="Cedarburg" />);
    expect(untrackedLinks(buy)).toEqual([]);
    expect(unregistered(buy)).toEqual([]);
  });
});

describe("every cta_id drawn anywhere is registered", () => {
  for (const [path, load, props] of OTHER) {
    test(path, async () => {
      expect(unregistered(await render(load, props))).toEqual([]);
    });
  }

  // A literal id written straight into markup skips ctaProps' type check, so
  // the source is read for one.
  test("no file in src/ writes an id the registry does not hold", () => {
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) {
          const src = readFileSync(path, "utf8");
          for (const m of src.matchAll(/data-cta-id=(?:"([^"]+)"|\{"([^"]+)"\})|ctaProps\("([^"]+)"/g)) {
            const id = m[1] ?? m[2] ?? m[3];
            if (!Object.hasOwn(CTAS, id)) found.push(`${path}: ${id}`);
          }
        }
      }
    };
    walk(join(import.meta.dir, "../../src"));
    expect(found).toEqual([]);
  });
});

describe("a CTA's words never make its id", () => {
  test("the nav keeps its ids when content renames its links", async () => {
    const { Nav } = await import("../../src/components/Nav");
    const raw = (await import("../../content/site/chrome")).default;
    const { load } = await import("../../src/content/load");
    const { schema } = await import("../../src/content/schema/site-chrome");
    const nav = load(schema, raw, "site/chrome.ts").nav;
    const ids = (copy: typeof nav) =>
      [...renderToStaticMarkup(<Nav copy={copy} />).matchAll(/data-cta-id="([^"]+)"/g)].map((m) => m[1]);
    const renamed = { ...nav, links: nav.links.map((l) => ({ ...l, text: `${l.text} renamed` })) };
    expect(ids(renamed)).toEqual(ids(nav));
    expect(ids(nav).length).toBeGreaterThan(nav.links.length);
  });

  test("a content link keeps its id when its words change", async () => {
    const { Runs } = await import("../../src/content/runs");
    const id = (text: string) =>
      /data-cta-id="([^"]+)"/.exec(
        renderToStaticMarkup(<Runs runs={["Ask me ", { text, href: "/home-value" }]} placement="sell" />),
      )?.[1];
    expect(id("what your home is worth")).toBe("sell.home-value");
    expect(id("a different label entirely")).toBe("sell.home-value");
  });
});

// The town page template serves /search/[slug] and the pages T-219 moved to
// /homes-for-sale/, /home-value/ and /guides/. It needs a niche_pages row to
// render, so its links are checked in the source: every one but a phone link
// carries a CTA id, which is what a merge that drops them would break.
describe("the town page template", () => {
  test("every link in NichePage carries a CTA id", () => {
    const src = readFileSync(join(import.meta.dir, "../../src/components/NichePage.tsx"), "utf8");
    const tags = [...src.matchAll(/<(?:Link|a)\s[^>]*?href=\{[\s\S]*?(?:\/>|>)/g)].map((m) => m[0]);
    expect(tags.length).toBeGreaterThanOrEqual(7);
    const missing = tags.filter((t) => !/telHref/.test(t) && !/(?:ctaProps|linkCtaProps)\(/.test(t));
    expect(missing).toEqual([]);
  });

  test("its moved routes draw that template", () => {
    for (const route of ["homes-for-sale/[place]", "home-value/[place]", "guides/[guide]"]) {
      const src = readFileSync(join(import.meta.dir, `../../src/app/${route}/page.tsx`), "utf8");
      expect(src).toContain("renderNichePage");
    }
  });
});
