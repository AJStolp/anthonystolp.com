import { describe, expect, mock, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { NichePageRow } from "@/lib/niche-pages";
import { MOVED_PAGES } from "../moved-pages";

// T-219: five town and guide pages Google crawled and left out of the index
// moved out of /search/, to test whether the URL is what holds them back.
// Each new URL serves the same niche_pages row, says it is its own canonical
// and names itself in its structured data, and each old URL answers 301 with
// the new one. Every other /search/ page stays where it was.
//
// No database: the moved pages read the rows below, and every other slug goes
// to whatever was there before, so this composes with the other files that
// mock these modules.
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    throw new Error("no Supabase in the moved pages tests");
  },
}));

const SITE = "https://anthonystolp.com";
const STAMP = "2026-01-01T00:00:00.000Z";
const row = (slug: string, over: Partial<NichePageRow> = {}): NichePageRow => ({
  slug,
  title: `Title of ${slug}`,
  h1: `Heading of ${slug}`,
  intent: "sell",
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
const ROWS: NichePageRow[] = [
  row("cedarburg-home-value"),
  row("cedarburg-homes-for-sale", { intent: "buy" }),
  row("ozaukee-county-home-value"),
  row("germantown-home-value"),
  row("selling-an-inherited-house-wisconsin", { is_guide: true, body: "## First\n\nOne." }),
  row("mequon-home-value"),
];
const niche = await import("@/lib/niche-pages");
const realNiche = niche.getActiveBySlug;
mock.module("@/lib/niche-pages", () => ({
  ...niche,
  getActiveBySlug: async (slug: string) => ROWS.find((p) => p.slug === slug) ?? realNiche(slug),
  getActiveSlugs: async () => ROWS.map((p) => p.slug),
}));

const { nichePath } = await import("@/lib/niche-paths");
const { default: nextConfig } = await import("../../next.config");
const search = await import("@/app/search/[slug]/page");
const homeValue = await import("@/app/home-value/[place]/page");
const homesForSale = await import("@/app/homes-for-sale/[place]/page");
const guides = await import("@/app/guides/[guide]/page");

type Route = {
  default: (props: { params: Promise<Record<string, string>> }) => Promise<React.ReactNode>;
  generateMetadata: (props: { params: Promise<Record<string, string>> }) => Promise<{
    alternates?: { canonical?: unknown } | null;
  }>;
  generateStaticParams: () => Promise<Record<string, string>[]>;
};
// Which route serves a path, and the params it is called with.
function routeFor(path: string): { route: Route; params: Record<string, string> } {
  const [, section, segment] = path.split("/");
  const routes: Record<string, [Route, string]> = {
    search: [search as unknown as Route, "slug"],
    "home-value": [homeValue as unknown as Route, "place"],
    "homes-for-sale": [homesForSale as unknown as Route, "place"],
    guides: [guides as unknown as Route, "guide"],
  };
  const [route, key] = routes[section];
  return { route, params: { [key]: segment } };
}

const render = async (path: string) => {
  const { route, params } = routeFor(path);
  return renderToStaticMarkup(await route.default({ params: Promise.resolve(params) }));
};
const canonical = async (path: string) => {
  const { route, params } = routeFor(path);
  return (await route.generateMetadata({ params: Promise.resolve(params) })).alternates?.canonical;
};
function graph(html: string): Record<string, unknown>[] {
  return JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1])["@graph"];
}

describe("the five moved pages", () => {
  test("are the five the ticket names, at the paths it names", () => {
    expect(Object.keys(MOVED_PAGES)).toHaveLength(5);
    for (const [slug, to] of Object.entries(MOVED_PAGES)) {
      expect(nichePath(slug), slug).toBe(to);
    }
  });

  test("every other page stays under /search/", () => {
    for (const slug of ["mequon-home-value", "west-bend-homes-for-sale", "cedarburg-homes-for-sale-2", "downsizing-in-wisconsin"]) {
      expect(nichePath(slug)).toBe(`/search/${slug}`);
    }
  });

  test("each old URL answers 301 with the new one, and nothing else redirects", async () => {
    const redirects = await nextConfig.redirects!();
    expect(redirects).toEqual(
      Object.entries(MOVED_PAGES).map(([slug, to]) => ({
        source: `/search/${slug}`,
        destination: to,
        statusCode: 301,
      })),
    );
  });

  for (const [slug, to] of Object.entries(MOVED_PAGES)) {
    test(`${to} serves the ${slug} row, is its own canonical and names itself in its breadcrumb`, async () => {
      const html = await render(to);
      expect(html).toContain(`Heading of ${slug}`);
      expect(await canonical(to)).toBe(to);
      const crumbs = graph(html).find((n) => n["@type"] === "BreadcrumbList") as {
        itemListElement: { position: number; item: string }[];
      };
      expect(crumbs.itemListElement.at(-1)!.item).toBe(`${SITE}${to}`);
      expect(html).not.toContain(`/search/${slug}`);
    });
  }

  test("the moved guide's Article names its new URL", async () => {
    const to = MOVED_PAGES["selling-an-inherited-house-wisconsin"];
    const article = graph(await render(to)).find((n) => n["@type"] === "Article");
    expect(article?.mainEntityOfPage).toBe(`${SITE}${to}`);
  });

  test("each new route prerenders only its own moved pages", async () => {
    expect(await (homeValue as unknown as Route).generateStaticParams()).toEqual([
      { place: "cedarburg-wi" },
      { place: "ozaukee-county-wi" },
      { place: "germantown-wi" },
    ]);
    expect(await (homesForSale as unknown as Route).generateStaticParams()).toEqual([{ place: "cedarburg-wi" }]);
    expect(await (guides as unknown as Route).generateStaticParams()).toEqual([
      { guide: "selling-an-inherited-house-wisconsin" },
    ]);
    expect(await (search as unknown as Route).generateStaticParams()).toEqual([{ slug: "mequon-home-value" }]);
  });

  test("a path under a new folder that no page moved to is a 404", async () => {
    for (const path of ["/home-value/mequon-wi", "/homes-for-sale/mequon-wi", "/guides/downsizing-in-wisconsin", "/home-value/cedarburg-home-value"]) {
      await expect(render(path), path).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
    }
  });

  test("a page that did not move keeps its /search/ canonical", async () => {
    expect(await canonical("/search/mequon-home-value")).toBe("/search/mequon-home-value");
  });
});
