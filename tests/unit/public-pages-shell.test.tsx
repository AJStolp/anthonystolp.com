import { describe, expect, mock, test } from "bun:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { PropertyRow } from "@/lib/properties";
import raw from "@content/site/chrome";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-chrome";

const chrome = load(schema, raw, "site/chrome.ts");

// No database, as at build time: the home page's reads fall back to empty, the
// way trySupabase() is meant to. Set here because other test files mock this
// module with partial fakes, and bun shares a mocked module across files.
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    throw new Error("no Supabase in the page shell tests");
  },
}));

// The property page reads its listing through getPublicBySlug. This slug gets
// an active listing, so the open house sign-in form renders; every other slug
// still goes to the real lookup, because bun's module mocks last for the run.
const LISTING: PropertyRow = {
  slug: "shell-test-listing",
  status: "active",
  address: "12 Shell Test Road",
  city: "Cedarburg",
  state: "WI",
  postal_code: "53012",
  price: 425000,
  beds: 3,
  baths: 2,
  sqft: 1700,
  description: "A listing for the page shell test.",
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
const realProperties = await import("@/lib/properties");
const realGetPublicBySlug = realProperties.getPublicBySlug;
mock.module("@/lib/properties", () => ({
  ...realProperties,
  getPublicBySlug: async (slug: string) =>
    slug === LISTING.slug ? LISTING : realGetPublicBySlug(slug),
}));
const PROPERTY_PROPS = { params: Promise.resolve({ slug: LISTING.slug }) };

// WCAG 2.4.1, Bypass Blocks (T-151). Each public page is rendered from its own
// module, the way Next calls it, and the markup is read for the three things a
// keyboard user depends on: a skip link before anything else they can tab to,
// one #main for it to land on, and no header, nav or footer inside that main,
// so the link actually skips them.
//
// The home page, search and property pages read Supabase. With no database the
// home page renders empty bands and still counts, and the property page is
// given a listing above. Search 404s, so it is left to the browser spec in
// tests/e2e/accessibility.spec.ts.

type Page = (props: never) => ReactNode | Promise<ReactNode>;

const PAGES: [string, () => Promise<{ default: Page }>, unknown?][] = [
  ["/", () => import("../../src/app/page")],
  ["/buy", () => import("../../src/app/buy/page")],
  ["/sell", () => import("../../src/app/sell/page")],
  ["/home-value", () => import("../../src/app/home-value/page")],
  ["/northwoods", () => import("../../src/app/northwoods/page")],
  ["/about", () => import("../../src/app/about/page")],
  ["/reviews", () => import("../../src/app/reviews/page")],
  ["/privacy", () => import("../../src/app/privacy/page")],
  ["/terms", () => import("../../src/app/terms/page")],
  ["/fair-housing", () => import("../../src/app/fair-housing/page")],
  [
    "/unsubscribe",
    () => import("../../src/app/unsubscribe/page"),
    { searchParams: Promise.resolve({}) },
  ],
  ["/blog", () => import("../../src/app/blog/page")],
  [
    "/blog/cedarburg-market-nov-2026",
    () => import("../../src/app/blog/[slug]/page"),
    { params: Promise.resolve({ slug: "cedarburg-market-nov-2026" }) },
  ],
  ["/newsletter", () => import("../../src/app/newsletter/page")],
  [
    "/newsletter/2026-12",
    () => import("../../src/app/newsletter/[slug]/page"),
    { params: Promise.resolve({ slug: "2026-12" }) },
  ],
  ["/newsletter/confirmed", () => import("../../src/app/newsletter/confirmed/page")],
  [
    "/property/[slug]",
    () => import("../../src/app/property/[slug]/page"),
    PROPERTY_PROPS,
  ],
];

// The skip link's words are in content/site/chrome.ts (T-212).
const SKIP_LINK = `<a href="#main" class="skip-link">${chrome.skipLink}</a>`;
// What a Tab can land on, near enough for server markup.
const FOCUSABLE = /<(a|button|input|select|textarea)\b|tabindex="0"/;

async function render(load: () => Promise<{ default: Page }>, props: unknown) {
  const { default: Page } = await load();
  return renderToStaticMarkup(await Page((props ?? {}) as never));
}

describe("every public page renders through the shell", () => {
  for (const [path, load, props] of PAGES) {
    test(`${path}: skip link first, one #main, chrome outside it`, async () => {
      const html = await render(load, props);

      // The skip link is the first thing a Tab reaches, and there is one.
      expect(html.split(SKIP_LINK)).toHaveLength(2);
      expect(html.search(FOCUSABLE)).toBe(html.indexOf(SKIP_LINK));

      // Exactly one target, and it is the main landmark.
      expect(html.match(/id="main"/g)).toHaveLength(1);
      const open = html.indexOf('<main id="main"');
      const close = html.indexOf("</main>");
      expect(open).toBeGreaterThan(-1);
      expect(html.indexOf("<main", open + 1)).toBe(-1);

      // Nothing the link is meant to skip is inside main.
      expect(html.slice(open, close)).not.toMatch(/<(header|nav|footer)\b/);

      // The header comes before main and the footer after it.
      const header = html.indexOf("<header");
      expect(header).toBeGreaterThan(-1);
      expect(header).toBeLessThan(open);
      expect(html.indexOf("<footer")).toBeGreaterThan(close);
    });
  }
});

// T-156. The property page used to render with no header, so a buyer who
// tapped the featured listing on the home page lost the way back to the rest
// of the site. It now carries the same Nav as every other public page, and the
// sign-in form a visitor came for is still the page's own content.
describe("the property page", () => {
  test("has the site nav before main and the sign-in form inside it", async () => {
    const html = await render(
      () => import("../../src/app/property/[slug]/page"),
      PROPERTY_PROPS,
    );
    const open = html.indexOf('<main id="main"');
    const close = html.indexOf("</main>");
    expect(open).toBeGreaterThan(-1);

    for (const href of ["/buy", "/sell", "/northwoods", "/about", "/#contact"]) {
      const link = html.indexOf(`href="${href}"`);
      expect(link, `${href} in the nav`).toBeGreaterThan(-1);
      expect(link, `${href} before main`).toBeLessThan(open);
    }

    const form = html.indexOf(">Sign in</h3>");
    expect(form).toBeGreaterThan(open);
    expect(form).toBeLessThan(close);
  });
});
