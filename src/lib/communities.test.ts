import { describe, expect, test } from "bun:test";
import { nearbyFor, sellerGuidesFor } from "./communities";

// T-160: Google crawled 21 town, county and guide pages and left them out of
// the index. A page's same-intent links came from the first six directory
// rows, so West Bend never linked Hartford or Germantown and a guide reached
// only six towns. The places and guides are written out here rather than
// imported, so a place dropped from communities.ts cannot also drop out of
// what is expected.
const OZAUKEE = [
  "cedarburg",
  "mequon",
  "thiensville",
  "grafton",
  "port-washington",
  "saukville",
  "ozaukee-county",
];
const WASHINGTON = ["west-bend", "hartford", "germantown"];
const GUIDES = [
  "/search/selling-a-house-during-divorce-wisconsin",
  "/search/selling-an-inherited-house-wisconsin",
  "/search/selling-before-foreclosure-wisconsin",
  "/search/downsizing-in-wisconsin",
];

const SUFFIX = { buy: "homes-for-sale", sell: "home-value" } as const;
const hrefsOf = (links: { href: string }[]) => links.map((l) => l.href);
const paths = (slugs: string[], intent: "buy" | "sell") =>
  slugs.map((s) => `/search/${s}-${SUFFIX[intent]}`);

describe("nearbyFor", () => {
  for (const intent of ["buy", "sell"] as const) {
    const suffix = SUFFIX[intent];

    test(`a Washington County ${intent} page links the other two Washington County towns first, then all of Ozaukee`, () => {
      expect(hrefsOf(nearbyFor(`west-bend-${suffix}`, intent))).toEqual([
        ...paths(["hartford", "germantown"], intent),
        ...paths(OZAUKEE, intent),
      ]);
      expect(hrefsOf(nearbyFor(`hartford-${suffix}`, intent)).slice(0, 2)).toEqual(
        paths(["west-bend", "germantown"], intent),
      );
      expect(hrefsOf(nearbyFor(`germantown-${suffix}`, intent)).slice(0, 2)).toEqual(
        paths(["west-bend", "hartford"], intent),
      );
    });

    test(`an Ozaukee ${intent} page links every other Ozaukee place, the county page included, then Washington County`, () => {
      expect(hrefsOf(nearbyFor(`cedarburg-${suffix}`, intent))).toEqual([
        ...paths(OZAUKEE.filter((s) => s !== "cedarburg"), intent),
        ...paths(WASHINGTON, intent),
      ]);
      // The county page links every town in its county.
      expect(hrefsOf(nearbyFor(`ozaukee-county-${suffix}`, intent))).toEqual([
        ...paths(OZAUKEE.filter((s) => s !== "ozaukee-county"), intent),
        ...paths(WASHINGTON, intent),
      ]);
    });

    test(`a ${intent} page never links to itself or to the other intent`, () => {
      for (const slug of [...OZAUKEE, ...WASHINGTON]) {
        const own = `/search/${slug}-${suffix}`;
        const links = hrefsOf(nearbyFor(`${slug}-${suffix}`, intent));
        expect(links, own).not.toContain(own);
        expect(links, own).toHaveLength(9);
        expect(links.every((h) => h.endsWith(`-${suffix}`)), own).toBe(true);
      }
    });
  }

  test("the anchor text says what the page is", () => {
    expect(nearbyFor("west-bend-home-value", "sell")[0]).toEqual({
      label: "Hartford home values",
      href: "/search/hartford-home-value",
    });
    expect(nearbyFor("west-bend-homes-for-sale", "buy")[0]).toEqual({
      label: "Homes for sale in Hartford",
      href: "/search/hartford-homes-for-sale",
    });
  });

  test("every seller guide links all ten town and county home value pages", () => {
    for (const guide of GUIDES) {
      const slug = guide.replace("/search/", "");
      expect(hrefsOf(nearbyFor(slug, "sell")), guide).toEqual([
        ...paths(OZAUKEE, "sell"),
        ...paths(WASHINGTON, "sell"),
      ]);
    }
  });
});

describe("sellerGuidesFor", () => {
  test("a town or county home value page links all four guides", () => {
    for (const slug of [...OZAUKEE, ...WASHINGTON]) {
      expect(hrefsOf(sellerGuidesFor(`${slug}-home-value`, "sell")), slug).toEqual(GUIDES);
    }
  });

  test("a guide links the other three, not itself", () => {
    for (const guide of GUIDES) {
      const slug = guide.replace("/search/", "");
      expect(hrefsOf(sellerGuidesFor(slug, "sell")), guide).toEqual(
        GUIDES.filter((g) => g !== guide),
      );
    }
  });

  test("a homes for sale page gets no guides", () => {
    for (const slug of [...OZAUKEE, ...WASHINGTON]) {
      expect(sellerGuidesFor(`${slug}-homes-for-sale`, "buy"), slug).toEqual([]);
    }
  });
});
