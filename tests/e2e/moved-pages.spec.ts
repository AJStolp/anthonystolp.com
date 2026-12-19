import { expect, test } from "@playwright/test";
import { MOVED_PAGES } from "../moved-pages";

// T-219: five town and guide pages Google crawled and left out of the index
// moved out of /search/, as a test of whether the URL is what holds them back.
// These read the server's own answers, with no redirect followed, because
// that is what a crawler is told: the old URL answers 301 with the new one,
// the new URL answers 200 and names itself as canonical and in its
// breadcrumb, and the sitemap lists only the new URL.
const SITE = "https://anthonystolp.com";

for (const [slug, to] of Object.entries(MOVED_PAGES)) {
  test.describe(`/search/${slug}`, () => {
    test(`answers 301 with ${to}, keeping the query`, async ({ request }) => {
      const res = await request.get(`/search/${slug}?utm_source=t219`, { maxRedirects: 0 });
      expect(res.status()).toBe(301);
      expect(res.headers()["location"]).toBe(`${to}?utm_source=t219`);
    });

    test(`${to} answers 200, is its own canonical and names itself in its breadcrumb`, async ({ request }) => {
      const res = await request.get(to, { maxRedirects: 0 });
      expect(res.status()).toBe(200);
      const html = await res.text();
      expect(html).toContain(`<link rel="canonical" href="${SITE}${to}"/>`);
      const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1])[
        "@graph"
      ] as { "@type": string; itemListElement?: { item: string }[] }[];
      const crumbs = graph.find((n) => n["@type"] === "BreadcrumbList")!;
      expect(crumbs.itemListElement!.at(-1)!.item).toBe(`${SITE}${to}`);
      // Nothing on the page sends a reader or a crawler back to the old URL.
      expect(html).not.toContain(`/search/${slug}"`);
    });
  });
}

test("the sitemap lists each moved page at its new URL and not its old one", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  for (const [slug, to] of Object.entries(MOVED_PAGES)) {
    expect(xml).toContain(`<loc>${SITE}${to}</loc>`);
    expect(xml).not.toContain(`<loc>${SITE}/search/${slug}</loc>`);
  }
  // A page that did not move stays where it was.
  expect(xml).toContain(`<loc>${SITE}/search/mequon-home-value</loc>`);
});

test("a page that did not move still answers 200 at /search/", async ({ request }) => {
  const res = await request.get("/search/west-bend-homes-for-sale", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
});

test("a path under a new folder that no page moved to is a 404", async ({ request }) => {
  for (const path of ["/home-value/mequon-wi", "/homes-for-sale/mequon-wi", "/guides/downsizing-in-wisconsin"]) {
    expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
  }
});
