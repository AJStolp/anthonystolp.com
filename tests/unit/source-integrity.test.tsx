import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { FormEvent, ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { PropertyRow } from "@/lib/properties";

// T-240. A visitor's source is where they came from, never a link of ours: a
// UTM tag on a link to one of our own pages would replace it with "niche" or
// "property". These checks fail when a link the site draws to its own pages
// carries a UTM tag, or a form of ours sends one.

// No database, as at build time; the property page gets the listings below.
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    throw new Error("no Supabase in the source integrity tests");
  },
}));

const LISTING: PropertyRow = {
  slug: "t240-active",
  status: "active",
  address: "12 Source Road",
  city: "Cedarburg",
  state: "WI",
  postal_code: "53012",
  price: 425000,
  beds: 3,
  baths: 2,
  sqft: 1700,
  description: "A listing for the source integrity test.",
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
const SOLD: PropertyRow = { ...LISTING, slug: "t240-sold", status: "sold" };
const realProperties = await import("@/lib/properties");
const realGetPublicBySlug = realProperties.getPublicBySlug;
mock.module("@/lib/properties", () => ({
  ...realProperties,
  getPublicBySlug: async (slug: string) =>
    slug === LISTING.slug ? LISTING : slug === SOLD.slug ? SOLD : realGetPublicBySlug(slug),
}));

type Page = (props: never) => ReactNode | Promise<ReactNode>;
const slug = (s: string) => ({ params: Promise.resolve({ slug: s }) });

const PAGES: [string, () => Promise<{ default: Page }>, unknown?][] = [
  ["/", () => import("../../src/app/page")],
  ["/sell", () => import("../../src/app/sell/page")],
  ["/buy", () => import("../../src/app/buy/page")],
  ["/about", () => import("../../src/app/about/page")],
  ["/northwoods", () => import("../../src/app/northwoods/page")],
  ["/card", () => import("../../src/app/card/page")],
  ["/home-value", () => import("../../src/app/home-value/page")],
  ["/reviews", () => import("../../src/app/reviews/page")],
  ["/blog", () => import("../../src/app/blog/page")],
  ["/newsletter", () => import("../../src/app/newsletter/page")],
  ["/newsletter/2026-12", () => import("../../src/app/newsletter/[slug]/page"), slug("2026-12")],
  ["/property (active)", () => import("../../src/app/property/[slug]/page"), slug(LISTING.slug)],
  ["/property (sold)", () => import("../../src/app/property/[slug]/page"), slug(SOLD.slug)],
];

async function render(load: () => Promise<{ default: Page }>, props: unknown) {
  const { default: Page } = await load();
  return renderToStaticMarkup(await Page((props ?? {}) as never));
}

const decode = (s: string) => s.replace(/&amp;/g, "&");

// A link or form target on this site: a path, or our own full address.
const isOwn = (href: string) => (href.startsWith("/") && !href.startsWith("//")) || /^https:\/\/(www\.)?anthonystolp\.com(\/|$)/.test(href);

// Every own link and form target that carries a UTM tag, and every field of a
// form named for one.
function taggedOwnLinks(html: string): string[] {
  const targets = [...html.matchAll(/\s(?:href|action)="([^"]*)"/g)].map((m) => decode(m[1]!));
  const fields = [...html.matchAll(/<input\b[^>]*\sname="(utm_[^"]*)"/g)].map((m) => `input ${m[1]}`);
  return [...targets.filter((h) => isOwn(h) && /[?&]utm_/.test(h)), ...fields];
}

describe("no link the site draws to its own pages carries a UTM tag", () => {
  for (const [path, load, props] of PAGES) {
    test(path, async () => {
      expect(taggedOwnLinks(await render(load, props))).toEqual([]);
    });
  }

  test("the town page's address box sends no UTM field", async () => {
    const { NicheCTA } = await import("../../src/components/NicheCTA");
    const html = renderToStaticMarkup(<NicheCTA intent="sell" slug="cedarburg-home-value" town="Cedarburg" />);
    expect(html).toContain('action="/home-value"');
    expect(taggedOwnLinks(html)).toEqual([]);
    const buy = renderToStaticMarkup(<NicheCTA intent="buy" slug="cedarburg-homes-for-sale" town="Cedarburg" />);
    expect(taggedOwnLinks(buy)).toEqual([]);
  });

  test("the River Report's own page has none; its email keeps all four tags", async () => {
    const { issueLinkHref } = await import("../../src/lib/newsletter-content");
    const link = { text: "selling with me", href: "/sell", utm: { campaign: "river-report", content: "sell" } };
    expect(issueLinkHref(link, "web")).toBe("/sell");
    expect(issueLinkHref(link, "email")).toBe(
      "https://anthonystolp.com/sell?utm_source=river-report&utm_medium=email&utm_campaign=river-report&utm_content=sell",
    );
  });
});

// Rendered pages cannot reach every link (the town pages need a database row),
// so the source is read too: a literal own path with a UTM tag, or a field
// named for one, in src/ or content/ fails here.
describe("no source file writes a UTM tag onto a link of ours", () => {
  // Each with why it may: none of them is a link the site draws to itself.
  const ALLOWED: Record<string, string> = {
    // The River Report email's links; the archive page's carry none.
    "src/lib/newsletter-content.ts": "the email's tags",
  };

  test("src/ and content/", () => {
    const root = join(import.meta.dir, "../..");
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) {
          const rel = path.slice(root.length + 1);
          if (Object.hasOwn(ALLOWED, rel)) continue;
          readFileSync(path, "utf8")
            .split("\n")
            .forEach((line, i) => {
              if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
              if (/[?&]utm_[a-z]+=|name=["'{]+utm_/.test(line)) found.push(`${rel}:${i + 1}: ${line.trim()}`);
            });
        }
      }
    };
    walk(join(root, "src"));
    walk(join(root, "content"));
    expect(found).toEqual([]);
  });
});

// The acceptance case end to end, in a browser DOM: arrive from a Facebook ad,
// use the town page's address box and the sold listing's CTA, then fill a
// form. Each click is tried with a referrer from our own page and with none, as
// a link opened from an email or a QR scan has.
describe("a Facebook visitor who clicks our CTAs is still from Facebook", () => {
  let soldHref = "";

  beforeAll(async () => {
    const html = await render(() => import("../../src/app/property/[slug]/page"), slug(SOLD.slug));
    const tag = /<a\b[^>]*data-cta-id="property.sell_cta"[^>]*>/.exec(html)?.[0] ?? "";
    soldHref = decode(/\shref="([^"]*)"/.exec(tag)?.[1] ?? "");
    GlobalRegistrator.register({ url: "https://anthonystolp.com/" });
  });
  afterAll(() => GlobalRegistrator.unregister());

  // Where the town page's address box sends the browser, read by submitting it.
  async function nicheBoxTarget(): Promise<string> {
    const { HomeValueAddressForm } = await import("../../src/components/HomeValueAddressForm");
    const form = HomeValueAddressForm({
      slug: "cedarburg-home-value",
      label: "Home address",
      placeholder: "",
      submit: "Get my value",
    }) as ReactElement<{ onSubmit: (e: FormEvent<HTMLFormElement>) => void }>;
    const element = document.createElement("form");
    element.innerHTML = renderToStaticMarkup(form).replace(/^<form[^>]*>|<\/form>$/g, "");
    (element.querySelector('input[name="address"]') as HTMLInputElement).value = "100 Fixture Lane";
    let target = "";
    const assign = window.location.assign;
    window.location.assign = (url: string | URL) => void (target = String(url));
    try {
      form.props.onSubmit({ currentTarget: element, preventDefault: () => {} } as unknown as FormEvent<HTMLFormElement>);
    } finally {
      window.location.assign = assign;
    }
    return target;
  }

  function arrive(persist: () => void, path: string, referrer: string) {
    window.history.replaceState(null, "", path);
    Object.defineProperty(document, "referrer", { configurable: true, get: () => referrer });
    persist();
  }

  for (const [label, referrer] of [
    ["from our own page", "https://anthonystolp.com/search/cedarburg-home-value"],
    ["with no referrer", ""],
  ] as const) {
    test(`clicks ${label}`, async () => {
      const { captureAttribution, persistAttribution } = await import("../../src/lib/attribution");
      for (const name of ["anthonystolp_attr", "anthonystolp_first"]) document.cookie = `${name}=; Max-Age=0; Path=/`;

      arrive(persistAttribution, "/search/cedarburg-home-value?utm_source=facebook&utm_medium=paid", "https://m.facebook.com/");
      const niche = await nicheBoxTarget();
      expect(niche).toBe("/home-value");
      arrive(persistAttribution, niche, referrer);
      expect(soldHref).toBe("/home-value");
      arrive(persistAttribution, soldHref, referrer);

      // The payload a form posts to /api/lead: its last touch is Facebook.
      const payload = captureAttribution();
      expect(payload.utm).toEqual({ source: "facebook", medium: "paid" });
      expect(payload.firstTouch).toMatchObject({ referrerHost: "m.facebook.com", utm: { source: "facebook", medium: "paid" } });
    });
  }
});
