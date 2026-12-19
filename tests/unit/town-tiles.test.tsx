import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { TownPageTiles, TownTiles } from "@/components/TownTiles";
import raw from "@content/site/sections";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-sections";
import { fillSlots } from "@/content/slots";
import { pageAt } from "../moved-pages";

// The tiles' words are marketing's, in content/site/sections.ts (T-212), so
// they are read from there; the classes and URLs stay written out below.
const copy = load(schema, raw, "site/sections.ts").townTiles;

// T-189: a town tile is a plain warm card. No color block, no accent line, the
// same thin border and background as the Northwoods card, on the homepage and
// on the town pages. Only the card changed, so the links are checked too.
//
// Every expectation is written out rather than imported from the code, so a
// wrong class or URL in the code cannot also be what is expected.

const LINK =
  "group flex h-full flex-col border border-ink/15 bg-cream-deep/40 transition-colors hover:border-ink";
const INNER = "flex flex-1 flex-col p-4 md:p-6";
const HEADING = "font-display font-semibold tracking-[-0.01em] text-ink";
const SMALL_HEADING = `${HEADING} text-xl md:text-2xl`;
const WIDE_HEADING = `${HEADING} text-2xl md:text-3xl`;
const LABEL =
  "mt-auto pt-6 text-[11px] font-semibold uppercase tracking-[0.28em] text-ink underline underline-offset-4 group-hover:no-underline";
const NORTHWOODS_CARD =
  "flex flex-col gap-4 border border-ink/15 bg-cream-deep/40 p-5 md:flex-row md:items-center md:justify-between";

const SEARCH: Record<string, string> = {
  cedarburg: "city-Cedarburg,%20WI/?listingType=Residential",
  mequon: "city-Mequon,%20WI/?listingType=Residential",
  thiensville: "place-Thiensville,%20WI/?listingType=Residential",
  grafton: "city-Grafton,%20WI/?listingType=Residential",
  "port-washington": "city-Port%20Washington,%20WI/?listingType=Residential",
  saukville: "city-Saukville,%20WI/?listingType=Residential",
  "ozaukee-county": "county-Ozaukee,%20WI/?listingType=Residential",
  "west-bend": "city-West%20Bend,%20WI/?listingType=Residential",
  hartford: "city-Hartford,%20WI/?listingType=Residential",
  germantown: "place-Germantown,%20WI/?listingType=Residential",
  "marinette-homes": "county-Marinette,%20WI/?listingType=Residential",
  "marinette-land": "county-Marinette,%20WI/?listingType=Land",
};

const NAME: Record<string, string> = {
  cedarburg: "Cedarburg",
  mequon: "Mequon",
  thiensville: "Thiensville",
  grafton: "Grafton",
  "port-washington": "Port Washington",
  saukville: "Saukville",
  "ozaukee-county": "Ozaukee County",
  "west-bend": "West Bend",
  hartford: "Hartford",
  germantown: "Germantown",
};

const HOME_TOWNS = [
  "cedarburg",
  "mequon",
  "thiensville",
  "grafton",
  "port-washington",
  "saukville",
  "ozaukee-county",
];

const href = (key: string, placement: string) =>
  `https://exsellexperts.com/properties/${SEARCH[key]}&status=Active&utm_source=anthonystolp&utm_medium=referral&utm_campaign=town-search&utm_content=${key}&utm_term=${placement}`;

// The whole tile, tag for tag. An added block, line, image or class anywhere
// inside the link makes it differ. Its cta_id is the search's (T-239), and its
// label is the "See homes" line, not the whole card.
const tile = (key: string, placement: string, wide: boolean) =>
  `<a href="${href(key, placement).replaceAll("&", "&amp;")}" data-cta-id="listings.${key}" data-placement="${placement}" data-listing-search="" class="${LINK}">` +
  `<div class="${INNER}">` +
  `<h3 class="${wide ? WIDE_HEADING : SMALL_HEADING}">${NAME[key]}</h3>` +
  `<span data-cta-label="true" class="${LABEL}">${copy.seeHomes}</span>` +
  `</div></a>`;

// Every link whose markup holds an h3, in page order: the town tiles.
const tilesIn = (html: string) =>
  (html.match(/<a\b[^>]*>[\s\S]*?<\/a>/g) ?? []).filter((a) => a.includes("<h3"));

// Every class in the markup, variant prefixes and all.
const classesIn = (html: string) =>
  [...html.matchAll(/\sclass="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/));

function expectPlain(html: string) {
  expect(html).not.toContain("aria-hidden");
  expect(html).not.toMatch(/<(img|picture|svg)\b/);
  expect(classesIn(html).filter((c) => /sky-|accent/.test(c))).toEqual([]);
  expect(classesIn(html).filter((c) => /(^|:)(hidden|sr-only|invisible)$/.test(c))).toEqual([]);
}

describe("the homepage town tiles", () => {
  const html = renderToStaticMarkup(<TownTiles placement="home_tiles" />);

  test("are the seven warm cards in order, and only Ozaukee County is the wide one", () => {
    expect(tilesIn(html)).toEqual(
      HOME_TOWNS.map((key) => tile(key, "home_tiles", key === "ozaukee-county")),
    );
  });

  test("have no block, accent line or image, and hide nothing at any width", () => {
    expectPlain(html);
  });

  test("Ozaukee County keeps its full width, and the six towns one cell each", () => {
    const items = [...html.matchAll(/<li class="([^"]*)">/g)].map((m) => m[1]);
    expect(items).toEqual([
      ...Array(6).fill("flex flex-col"),
      "col-span-2 flex flex-col lg:col-span-3",
      "col-span-2 lg:col-span-3",
    ]);
  });

  test("the Northwoods card and its three links are as they were", () => {
    const start = html.indexOf(`<div class="${NORTHWOODS_CARD}">`);
    expect(start).toBeGreaterThan(-1);
    const hrefs = [...html.slice(start).matchAll(/<a\b[^>]*\shref="([^"]+)"/g)].map((m) =>
      m[1].replaceAll("&amp;", "&"),
    );
    expect(hrefs).toEqual([
      href("marinette-homes", "home_tiles"),
      href("marinette-land", "home_tiles"),
      "/northwoods",
    ]);
  });

  test("each town's buyer guide link is still there, outside the tile", () => {
    const guides = [...html.matchAll(/<\/a><a\b[^>]*\shref="([^"]+)"[^>]*>([^<]*)<\/a><\/li>/g)].map(
      (m) => [m[1], m[2]],
    );
    const buyerGuides = new Set(HOME_TOWNS.map((key) => pageAt(`${key}-homes-for-sale`)));
    expect(guides.filter(([href]) => buyerGuides.has(href))).toEqual(
      HOME_TOWNS.map((key) => [
        pageAt(`${key}-homes-for-sale`),
        fillSlots(copy.buyerGuide, { town: NAME[key] }),
      ]),
    );
  });
});

describe("the town page tiles", () => {
  // An Ozaukee town, the county page with six neighbors, and a Washington town.
  const pages = [
    ["cedarburg", ["grafton", "mequon", "thiensville"]],
    [
      "ozaukee-county",
      ["cedarburg", "mequon", "thiensville", "grafton", "port-washington", "saukville"],
    ],
    ["west-bend", ["hartford", "germantown"]],
  ] as const;

  for (const [town, neighbors] of pages) {
    const html = renderToStaticMarkup(<TownPageTiles town={town} />);

    test(`${town}: its own town wide, then its neighbors, all the same warm card`, () => {
      expect(tilesIn(html)).toEqual([
        tile(town, "town_tiles", true),
        ...neighbors.map((key) => tile(key, "town_tiles", false)),
      ]);
    });

    test(`${town}: has no block, accent line or image, and hides nothing at any width`, () => {
      expectPlain(html);
    });

    test(`${town}: its own tile sits above the grid, so it runs the full width`, () => {
      const own = tile(town, "town_tiles", true);
      expect(html).toContain(`<div class="mt-6">${own}</div><ul`);
    });
  }
});
