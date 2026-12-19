import { expect, test, type APIRequestContext } from "@playwright/test";
import { escapeRegExp, home } from "./site-copy";
import { getBlogPost } from "../../src/lib/blog-posts";
import { MOVED_PAGES, pageAt } from "../moved-pages";

// Google finds pages by following links in the HTML it fetches, and on
// 2026-11-19 nothing it fetched linked to a city page or a seller guide, so
// only the homepage was indexed (T-043). These tests read the server HTML
// through the request fixture, which runs no JavaScript, because that is the
// HTML a crawler reads.
//
// The 24 slugs are written out here rather than imported from
// src/lib/communities.ts on purpose. The Ozaukee ones were checked against the
// live sitemap on 2026-11-20, and the Washington County ones against the
// niche_pages rows inserted on 2026-11-26 (T-106). Importing the list would
// let a dropped or misspelled entry change the expectation along with the bug.
// Five of them moved out of /search/ (T-219); pageAt says where each is now.
const TOWNS: [slug: string, name: string][] = [
  ["cedarburg", "Cedarburg"],
  ["mequon", "Mequon"],
  ["thiensville", "Thiensville"],
  ["grafton", "Grafton"],
  ["port-washington", "Port Washington"],
  ["saukville", "Saukville"],
  ["ozaukee-county", "Ozaukee County"],
  ["west-bend", "West Bend"],
  ["hartford", "Hartford"],
  ["germantown", "Germantown"],
];
const CITY_PAGES = TOWNS.flatMap(([t]) => [
  pageAt(`${t}-homes-for-sale`),
  pageAt(`${t}-home-value`),
]);
const GUIDES = [
  "selling-a-house-during-divorce-wisconsin",
  "selling-an-inherited-house-wisconsin",
  "selling-before-foreclosure-wisconsin",
  "downsizing-in-wisconsin",
].map(pageAt);
const CEDARBURG = pageAt("cedarburg-homes-for-sale");
const MOVED = new Set(Object.values(MOVED_PAGES));

async function serverHtml(request: APIRequestContext, path: string) {
  const res = await request.get(path, { maxRedirects: 0 });
  expect(res.status(), `${path} status`).toBe(200);
  return res.text();
}

// Anchor attributes only. The RSC payload carries the same paths escaped
// inside script tags, which this pattern does not match.
function hrefs(html: string): Set<string> {
  return new Set(
    [...html.matchAll(/<a\b[^>]*\shref="([^"#?]+)/g)].map((m) => m[1]),
  );
}

test("the home page server HTML links to every city page and guide, and each returns 200", async ({
  request,
}) => {
  // One dev compile of /search/[slug] plus 28 Supabase backed renders.
  test.setTimeout(180_000);

  const html = await serverHtml(request, "/");
  const links = hrefs(html);
  const search = [...links].filter((h) => h.startsWith("/search/") || MOVED.has(h));

  for (const path of [...CITY_PAGES, ...GUIDES]) {
    expect(links, `home page links to ${path}`).toContain(path);
  }
  expect(search.length).toBeGreaterThanOrEqual(24);

  // The anchor text is what tells Google what the page is about, so the
  // ticket fixes it as "{Town} homes for sale" and "{Town} home values".
  // Read only the Communities section: the footer carries the same links with
  // the same text and would otherwise pass this for it. React separates
  // adjacent text nodes with <!-- --> in server HTML.
  const start = html.indexOf('<section id="communities"');
  expect(start, "home page has a Communities section").toBeGreaterThan(-1);
  const anchors = html
    .slice(start, html.indexOf("</section>", start))
    .replace(/<!-- -->/g, "");
  // The three Washington County towns are links now, not a sentence; only
  // Jackson and Slinger, which have no pages, stay as text.
  expect(anchors).not.toContain("Also serving Washington County");
  expect(anchors).toContain(home.communities.alsoServing.lead);
  expect(anchors).not.toMatch(/href="\/search\/(jackson|slinger)-/);
  // The guides are in the body too, not only the footer (T-160).
  for (const path of GUIDES) {
    expect(hrefs(anchors), `Communities links to ${path}`).toContain(path);
  }
  for (const [slug, name] of TOWNS) {
    for (const [suffix, text] of [
      ["homes-for-sale", `${name} ${home.communities.homes}`],
      ["home-value", `${name} ${home.communities.values}`],
    ]) {
      const path = pageAt(`${slug}-${suffix}`);
      const anchor = new RegExp(`<a\\b[^>]*href="${escapeRegExp(path)}"[^>]*>${escapeRegExp(text)}</a>`);
      expect(anchors, `"${text}" links to ${path}`).toMatch(anchor);
    }
  }

  const statuses = await Promise.all(
    search.map(async (path) => {
      const res = await request.get(path, { maxRedirects: 0 });
      return [path, res.status()] as const;
    }),
  );
  expect(statuses.filter(([, s]) => s !== 200)).toEqual([]);
});

test("a city page links to every other city page, the guides, /buy and /about, with one skip link, main and h1", async ({
  request,
  page,
}) => {
  const links = hrefs(await serverHtml(request, CEDARBURG));
  const expected = [
    ...CITY_PAGES.filter((p) => p !== CEDARBURG),
    ...GUIDES,
    "/buy",
    "/about",
  ];
  for (const path of expected) {
    expect(links, `${CEDARBURG} links to ${path}`).toContain(path);
  }

  await page.goto(CEDARBURG);
  await expect(page.locator('a.skip-link[href="#main"]')).toHaveCount(1);
  await expect(page.locator("main#main")).toHaveCount(1);
  await expect(page.locator("main")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveCount(1);
});

// The market post is not a niche_pages row, so only the sitemap found it until
// the footer linked it (T-109). Its URL is written out, like the slugs above;
// its link text is copy, read from content/blog/posts.ts (T-209).
const MARKET_POST = "/blog/cedarburg-market-nov-2026";
const MARKET_POST_LABEL = getBlogPost("cedarburg-market-nov-2026").footerLabel;

test("the footer links the Cedarburg market post from the home page and a city page, and it returns 200", async ({
  request,
}) => {
  for (const path of ["/", CEDARBURG]) {
    const html = await serverHtml(request, path);
    expect(hrefs(html), `${path} links to ${MARKET_POST}`).toContain(MARKET_POST);
    const links = [...html.replace(/<!-- -->/g, "").matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)];
    expect(links.map((m) => [m[1], m[2].replace(/&#x27;/g, "'").replace(/&amp;/g, "&")])).toContainEqual([
      MARKET_POST,
      MARKET_POST_LABEL,
    ]);
  }
  await serverHtml(request, MARKET_POST);
});

test("at 375px the home page community grid is one column", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");

  // The community cards, each with its homes for sale link, and not the
  // seller guides list below them.
  const cards = page.locator('#communities li:has(a[href*="homes-for-sale"])');
  await expect(cards).toHaveCount(TOWNS.length);

  const lefts = await cards.evaluateAll((els) =>
    els.map((el) => Math.round(el.getBoundingClientRect().left)),
  );
  expect(new Set(lefts).size, `card left edges: ${lefts.join(", ")}`).toBe(1);
});

// T-160: Google crawled 21 of these pages and left them out of the index. The
// footer links every one of them from every page, so each check below reads
// only the HTML before <footer, the links a page gives in its own body.
async function bodyLinks(request: APIRequestContext, path: string) {
  const html = await serverHtml(request, path);
  const end = html.indexOf("<footer");
  expect(end, `${path} has a footer`).toBeGreaterThan(-1);
  return hrefs(html.slice(0, end));
}

const HOME_VALUES = TOWNS.map(([t]) => pageAt(`${t}-home-value`));
const WASHINGTON = ["west-bend", "hartford", "germantown"];
const OZAUKEE_VALUE = pageAt("cedarburg-home-value");

test("/home-value links every town home value page and every seller guide in its body", async ({
  request,
}) => {
  const links = await bodyLinks(request, "/home-value");
  for (const path of [...HOME_VALUES, ...GUIDES]) {
    expect(links, `/home-value body links to ${path}`).toContain(path);
  }
});

for (const town of WASHINGTON) {
  for (const suffix of ["homes-for-sale", "home-value"]) {
    test(`${pageAt(`${town}-${suffix}`)} links the other Washington County towns in its body`, async ({
      request,
    }) => {
      const links = await bodyLinks(request, pageAt(`${town}-${suffix}`));
      for (const other of WASHINGTON.filter((t) => t !== town)) {
        expect(links, `links to ${other}-${suffix}`).toContain(pageAt(`${other}-${suffix}`));
      }
    });
  }
}

test("a town home value page links all four seller guides in its body", async ({ request }) => {
  const links = await bodyLinks(request, "/search/west-bend-home-value");
  for (const path of GUIDES) {
    expect(links, `links to ${path}`).toContain(path);
  }
  expect(links).toContain(OZAUKEE_VALUE);
});

for (const guide of GUIDES) {
  test(`${guide} links every town and county home value page in its body`, async ({
    request,
  }) => {
    const links = await bodyLinks(request, guide);
    for (const path of HOME_VALUES) {
      expect(links, `${guide} body links to ${path}`).toContain(path);
    }
  });
}
