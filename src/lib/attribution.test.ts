import { afterAll, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

// T-248: a QR scan arrives with no Referer, so the landing page after
// /n/<token> has an empty document.referrer. Its UTM tags must still be banked.
GlobalRegistrator.register({
  url: "http://localhost:3000/sell?utm_source=sign&utm_medium=print&utm_campaign=yard-sell&utm_content=sign-014",
});
afterAll(() => GlobalRegistrator.unregister());

const { captureAttribution, persistAttribution } = await import("./attribution");

describe("a short link's landing page", () => {
  test("stores the token's UTM tags when the referrer is empty", () => {
    expect(document.referrer).toBe("");
    persistAttribution();
    expect(document.cookie).toContain("anthonystolp_attr=");

    // Later, on another page with no query string, the form still has them.
    window.history.replaceState(null, "", "/contact");
    const attribution = captureAttribution();
    expect(attribution.utm).toEqual({
      source: "sign",
      medium: "print",
      campaign: "yard-sell",
      content: "sign-014",
    });
    expect(attribution.referrer).toBeUndefined();
    // The page the form is on, without its query (T-242).
    expect(attribution.pagePath).toBe("/contact");
  });
});

// T-240: first touch and last touch, and a link of ours never naming the source.
const ORIGIN = "http://localhost:3000";

// A full page load: the address and the referrer it was loaded with, then
// TrackingInit's persistAttribution.
function arrive(path: string, referrer: string) {
  window.history.replaceState(null, "", path);
  Object.defineProperty(document, "referrer", { configurable: true, get: () => referrer });
  persistAttribution();
}

function clearCookies() {
  for (const name of ["anthonystolp_attr", "anthonystolp_first"]) {
    document.cookie = `${name}=; Max-Age=0; Path=/`;
  }
}

describe("a link of ours never replaces the visitor's source", () => {
  for (const [label, clickReferrer] of [
    ["from a page of ours", `${ORIGIN}/search/cedarburg-home-value`],
    ["with no referrer", ""],
  ] as const) {
    test(`a tagged page loaded ${label} after a Facebook ad keeps facebook`, () => {
      clearCookies();
      arrive("/search/cedarburg-home-value?utm_source=facebook&utm_medium=paid&utm_campaign=fall", "https://m.facebook.com/");
      // What the niche box and the sold CTA load now: no tags.
      arrive("/home-value", clickReferrer);
      arrive("/contact", clickReferrer);
      expect(captureAttribution().utm).toEqual({ source: "facebook", medium: "paid", campaign: "fall" });
    });
  }

  test("tags and a click id on a page loaded from a page of ours are not written", () => {
    clearCookies();
    arrive("/search/cedarburg-home-value?utm_source=facebook", "https://m.facebook.com/");
    // An old tagged link of ours, as the niche box and the sold CTA once were.
    arrive("/home-value?utm_source=niche&utm_campaign=cedarburg-home-value&gclid=ours", `${ORIGIN}/search/cedarburg-home-value`);
    const attribution = captureAttribution();
    expect(attribution.utm).toEqual({ source: "facebook" });
    expect(attribution.click).toBeUndefined();
    // The www and bare hosts are one site.
    arrive("/sell?utm_source=property", "https://www.localhost:3000/property/x");
    expect(captureAttribution().utm).toEqual({ source: "facebook" });
  });

  test("a new arrival from another site with tags is still the last touch", () => {
    clearCookies();
    arrive("/?utm_source=facebook", "https://m.facebook.com/");
    arrive("/sell?utm_source=gbp&utm_medium=organic", "https://www.google.com/");
    expect(captureAttribution().utm).toEqual({ source: "gbp", medium: "organic" });
  });

  test("UTM values are trimmed and lowercased in the cookie", () => {
    clearCookies();
    arrive("/?utm_source=%20Facebook%20&utm_campaign=Fall-Sellers", "");
    expect(captureAttribution().utm).toEqual({ source: "facebook", campaign: "fall-sellers" });
  });
});

describe("the first touch", () => {
  test("an organic Google visitor keeps google.com and the landing path, with no UTM", () => {
    clearCookies();
    arrive("/sell", "https://www.google.com/");
    arrive("/contact", `${ORIGIN}/sell`);
    const attribution = captureAttribution();
    expect(attribution.firstTouch).toMatchObject({ referrerHost: "google.com", landingPath: "/sell" });
    expect(attribution.firstTouch?.utm).toBeUndefined();
    expect(Date.parse(attribution.firstTouch!.at)).not.toBeNaN();
    // Organic is no last touch: nothing tagged it.
    expect(attribution.utm).toBeUndefined();
    expect(attribution.click).toBeUndefined();
  });

  test("is written once and never overwritten, while the last touch moves on", () => {
    clearCookies();
    arrive("/?utm_source=facebook&utm_medium=paid", "https://m.facebook.com/");
    arrive("/sell?utm_source=river-report&utm_medium=email", "");
    const attribution = captureAttribution();
    expect(attribution.firstTouch).toMatchObject({ referrerHost: "m.facebook.com", landingPath: "/?utm_source=facebook&utm_medium=paid", utm: { source: "facebook", medium: "paid" } });
    expect(attribution.utm).toEqual({ source: "river-report", medium: "email" });
  });

  test("a first load from a page of ours keeps the path but no source", () => {
    clearCookies();
    arrive("/home-value?utm_source=niche", `${ORIGIN}/search/cedarburg-home-value`);
    const first = captureAttribution().firstTouch;
    expect(first?.referrerHost).toBeUndefined();
    expect(first?.utm).toBeUndefined();
    expect(first?.landingPath).toBe("/home-value?utm_source=niche");
  });
});

describe("a typed address never reaches a cookie", () => {
  test("?address=, lat and lng are dropped from both touches", () => {
    clearCookies();
    arrive("/home-value?address=123%20Main%20St%20Cedarburg&lat=43.29&lng=-87.98&utm_source=facebook&gclid=abc", "https://m.facebook.com/");
    const cookies = decodeURIComponent(document.cookie);
    expect(cookies).toContain("anthonystolp_first=");
    expect(cookies).toContain("anthonystolp_attr=");
    for (const leak of ["address", "Main", "lat=", "lng=", "43.29", "-87.98"]) expect(cookies).not.toContain(leak);
    const attribution = captureAttribution();
    expect(attribution.landingPage).toBe("/home-value?utm_source=facebook&gclid=abc");
    expect(attribution.firstTouch?.landingPath).toBe("/home-value?utm_source=facebook&gclid=abc");
  });
});
