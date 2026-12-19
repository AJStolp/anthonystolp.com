import { describe, expect, test } from "bun:test";
import {
  ctaIntent,
  ctaProps,
  hrefSlug,
  isRegisteredCta,
  linkCtaProps,
} from "./cta";
import { pageGroup } from "./page-group";

describe("the cta registry (T-239)", () => {
  test("ctaProps gives the id and its placement, the first one by default", () => {
    expect(ctaProps("hero.value")).toEqual({ "data-cta-id": "hero.value", "data-placement": "hero" });
    expect(ctaProps("reviews.quote", "property")).toEqual({
      "data-cta-id": "reviews.quote",
      "data-placement": "property",
    });
  });

  test("a link's id is read from where it goes", () => {
    expect(hrefSlug("/")).toBe("home");
    expect(hrefSlug("/#contact")).toBe("contact");
    expect(hrefSlug("/sell")).toBe("sell");
    expect(hrefSlug("/search/cedarburg-homes-for-sale")).toBe("search-cedarburg-homes-for-sale");
    expect(hrefSlug("/home-value?utm_source=river-report&utm_medium=web")).toBe("home-value");
    expect(hrefSlug("https://www.redfin.com/news/data-center/")).toBe("redfin-com-news-data-center");
    expect(linkCtaProps("nav", "/buy", "nav_mobile")).toEqual({
      "data-cta-id": "nav.buy",
      "data-placement": "nav_mobile",
    });
  });

  test("ids and placements are only what the registry holds", () => {
    expect(isRegisteredCta("hero.value", "hero")).toBe(true);
    expect(isRegisteredCta("hero.value", "footer")).toBe(false);
    expect(isRegisteredCta("hero.nothing")).toBe(false);
    expect(isRegisteredCta("footer.sell", "footer")).toBe(true);
    expect(isRegisteredCta("footer.sell", "nav_desktop")).toBe(false);
    expect(isRegisteredCta("nowhere.sell")).toBe(false);
    expect(isRegisteredCta("footer.Not A Slug")).toBe(false);
  });

  test("each CTA's intent is its own, or read from where a family link goes", () => {
    expect(ctaIntent("hero.value", "/home-value")).toBe("sell");
    expect(ctaIntent("about.note", "/#contact")).toBe("contact");
    expect(ctaIntent("footer.sell", "/sell")).toBe("sell");
    expect(ctaIntent("footer.buy", "/buy")).toBe("buy");
    expect(ctaIntent("footer.search-cedarburg-home-value", "/search/cedarburg-home-value")).toBe("sell");
    expect(ctaIntent("footer.search-cedarburg-homes-for-sale", "/search/cedarburg-homes-for-sale")).toBe("buy");
    expect(ctaIntent("footer.newsletter", "/newsletter")).toBe("newsletter");
    expect(ctaIntent("footer.contact", "/#contact")).toBe("contact");
    expect(ctaIntent("listings.cedarburg", undefined)).toBe("buy");
    expect(ctaIntent("footer.about", "/about")).toBe("explore");
  });
});

describe("page_group", () => {
  test("names each kind of page", () => {
    expect(pageGroup("/")).toBe("home");
    expect(pageGroup("/sell")).toBe("sell");
    expect(pageGroup("/sell/")).toBe("sell");
    expect(pageGroup("/search/cedarburg-homes-for-sale")).toBe("town_page");
    expect(pageGroup("/search/cedarburg-home-value")).toBe("town_home_value");
    expect(pageGroup("/search/downsizing-in-wisconsin")).toBe("guide");
    expect(pageGroup("/homes-for-sale/cedarburg-wi")).toBe("town_page");
    expect(pageGroup("/home-value/cedarburg-wi")).toBe("town_home_value");
    expect(pageGroup("/guides/selling-an-inherited-house-wisconsin")).toBe("guide");
    expect(pageGroup("/property/e2e-fixture-active")).toBe("property");
    expect(pageGroup("/newsletter/2026-12")).toBe("river_report");
    expect(pageGroup("/blog/cedarburg-market-nov-2026")).toBe("blog");
    expect(pageGroup("/privacy")).toBe("legal");
    expect(pageGroup("/n/abc")).toBe("other");
  });
});
