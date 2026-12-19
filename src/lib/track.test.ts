import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterAll, beforeEach, describe, expect, test } from "bun:test";

// A page on the site, so track() has a window, a cookie jar and storage.
GlobalRegistrator.register({ url: "https://anthonystolp.com/" });
afterAll(() => GlobalRegistrator.unregister());

const { firePixels, isUntrackedPath, pixelParams, PIXEL_PARAMS, track } = await import("./track");
const { captureAttribution, lastCta } = await import("./attribution");

type Call = unknown[];
let gtag: Call[];
let fbq: Call[];
let beacons: Record<string, unknown>[];

function go(path: string) {
  window.history.replaceState(null, "", path);
}

beforeEach(() => {
  gtag = [];
  fbq = [];
  beacons = [];
  window.gtag = (...args: unknown[]) => void gtag.push(args);
  window.fbq = (...args: unknown[]) => void fbq.push(args);
  // track() prefers sendBeacon; read what it would have sent.
  Object.defineProperty(window.navigator, "sendBeacon", {
    configurable: true,
    value: (_url: string, body: Blob) => {
      void body.text().then((t) => beacons.push(JSON.parse(t)));
      return true;
    },
  });
  window.sessionStorage.clear();
  document.cookie = "anthonystolp_attr=; Max-Age=0; Path=/";
  go("/");
});

const flush = () => new Promise((r) => setTimeout(r, 0));

const ESTIMATE = {
  address: "100 Fixture Lane, Cedarburg, WI",
  lat: 43.29,
  lng: -87.98,
  low: 400000,
  high: 450000,
  point: 425000,
  compsUsed: 6,
};

// T-239: GA4 and Meta record what they are sent. Only the allow-list goes.
describe("the pixel allow-list", () => {
  test("estimate_seen sends no address, lat or lng to gtag", () => {
    firePixels("estimate_seen", ESTIMATE);
    expect(gtag.length).toBeGreaterThan(0);
    for (const [, , params] of gtag) {
      const sent = JSON.stringify(params);
      expect(sent).not.toContain("Fixture Lane");
      expect(params).not.toHaveProperty("address");
      expect(params).not.toHaveProperty("lat");
      expect(params).not.toHaveProperty("lng");
    }
  });

  test("estimate_seen sends no address, lat or lng to fbq either", () => {
    firePixels("estimate_seen", ESTIMATE);
    expect(fbq.length).toBeGreaterThan(0);
    for (const call of fbq) {
      const sent = JSON.stringify(call);
      expect(sent).not.toContain("Fixture Lane");
      expect(sent).not.toContain("43.29");
      expect(sent).not.toContain("-87.98");
    }
  });

  test("a lead event mirrors only allow-listed params to gtag, trackCustom and Lead", () => {
    firePixels("home_value_lead", {
      hasEstimate: true,
      timeframe: "0-3 months",
      form_id: "home_value",
      placement: "home_value",
      page_group: "home_value",
      email: "someone@example.com",
    });
    const allowed = { form_id: "home_value", placement: "home_value", page_group: "home_value" };
    expect(gtag).toEqual([["event", "home_value_lead", allowed]]);
    expect(fbq).toEqual([
      ["trackCustom", "home_value_lead", allowed],
      ["track", "Lead", allowed],
    ]);
  });

  test("keeps every allow-listed name and drops everything else", () => {
    const all = Object.fromEntries(PIXEL_PARAMS.map((k) => [k, "x"]));
    expect(pixelParams({ ...all, town: "cedarburg", zip: "53012", page_path: "/" })).toEqual(all);
  });

  test("cta_click goes to GA4 and not to Meta", () => {
    firePixels("cta_click", { cta_id: "hero.value", placement: "hero" });
    expect(gtag).toEqual([["event", "cta_click", { cta_id: "hero.value", placement: "hero" }]]);
    expect(fbq).toEqual([]);
  });
});

// T-244: a tap's GA4 mirror carries its label and placement, and nothing a
// visitor could be found by: no number, no address, no query string.
describe("taps and links out", () => {
  test("email_click, external_click and contact_card_save go to GA4 and not to Meta", () => {
    firePixels("email_click", { page: "/card", placement: "card", cta_id: "card.email" });
    firePixels("external_click", { placement: "footer", destination: "unchonk.com", cta_id: "footer.unchonk-com" });
    firePixels("contact_card_save", { placement: "card", cta_id: "card.vcard" });
    expect(gtag).toEqual([
      ["event", "email_click", { placement: "card", cta_id: "card.email" }],
      ["event", "external_click", { placement: "footer", destination: "unchonk.com", cta_id: "footer.unchonk-com" }],
      ["event", "contact_card_save", { placement: "card", cta_id: "card.vcard" }],
    ]);
    expect(fbq).toEqual([]);
  });

  test("call_click mirrors its number_label and leaves the page and slug in our own table", () => {
    firePixels("call_click", { page: "/", placement: "hero", cta_id: "hero.call", number_label: "cell", property_slug: "x" });
    expect(gtag).toEqual([["event", "call_click", { placement: "hero", cta_id: "hero.call", number_label: "cell" }]]);
  });

  test("what a tap sends holds no number, address or query string", async () => {
    const { clickEventFor } = await import("./contact-click");
    const { numberLabels } = await import("./number-labels");
    const { getAgentProfile } = await import("./agent-profile");
    go("/card?utm_source=qr");
    document.body.innerHTML = [
      `<a id="call" href="tel:+12624837932" data-cta-id="card.call" data-placement="card">Call</a>`,
      `<a id="text" href="sms:+12624837932?&body=Hi" data-cta-id="card.text" data-placement="card">Text</a>`,
      `<a id="mail" href="mailto:anthony@exsellexperts.com" data-cta-id="card.email" data-placement="card">Email</a>`,
      `<a id="out" href="https://www.google.com/search?q=anthony+stolp+reviews" data-cta-id="reviews.google" data-placement="home_reviews">Google</a>`,
    ].join("");
    for (const id of ["call", "text", "mail", "out"]) {
      const click = clickEventFor(document.getElementById(id), window.location.href, numberLabels(getAgentProfile()));
      if (click) track(click);
    }
    await flush();
    expect(beacons.map((b) => b.event)).toEqual(["call_click", "text_click", "email_click", "external_click"]);
    const sent = JSON.stringify([beacons.map((b) => b.properties), gtag]);
    expect(sent).not.toMatch(/2624837932|483-7932|mailto|@|exsellexperts|\?q=|anthony\+stolp|body=/);
    expect(beacons[3].properties).toMatchObject({ destination: "www.google.com" });
    expect(beacons[0].properties).toMatchObject({ number_label: "cell", placement: "card", cta_id: "card.call" });
  });
});

describe("track()", () => {
  test("adds the standard context to every event but page_view", async () => {
    go("/search/cedarburg-homes-for-sale?utm_source=facebook&utm_medium=paid&utm_campaign=fall&utm_content=a");
    track({ event: "home_value_view" });
    track({ event: "page_view" });
    await flush();
    expect(beacons[0].properties).toEqual({
      page_path: "/search/cedarburg-homes-for-sale",
      page_group: "town_page",
      utm_source: "facebook",
      utm_medium: "paid",
      utm_campaign: "fall",
      utm_content: "a",
    });
    expect(beacons[1].properties).toBeUndefined();
  });

  test("an event's own values win over the context", async () => {
    go("/sell");
    track({ event: "newsletter_view", properties: { placement: "footer", page_path: "/own" } });
    await flush();
    expect(beacons[0].properties).toMatchObject({ page_path: "/own", page_group: "sell", placement: "footer" });
  });

  test("sends nothing from /admin or /api", async () => {
    for (const path of ["/admin", "/admin/leads", "/api/track"]) {
      go(path);
      track({ event: "page_view" });
      track({
        event: "cta_click",
        properties: { cta_id: "nav.logo", cta_text: "Home", placement: "nav", cta_type: "link", intent: "explore" },
      });
    }
    await flush();
    expect(beacons).toEqual([]);
    expect(gtag).toEqual([]);
    expect(isUntrackedPath("/administration")).toBe(false);
    expect(isUntrackedPath("/apiary")).toBe(false);
  });

  test("a cta_click is remembered, and the next lead carries it as entryCtaId", async () => {
    go("/");
    track({
      event: "cta_click",
      properties: { cta_id: "hero.value", cta_text: "What is my home worth", placement: "hero", cta_type: "link", destination: "/home-value", intent: "sell" },
    });
    await flush();
    expect(beacons[0]).toMatchObject({ event: "cta_click", properties: { cta_id: "hero.value", page_group: "home" } });
    expect(lastCta()).toMatchObject({ cta_id: "hero.value" });
    expect(typeof lastCta()?.ts).toBe("number");
    expect(captureAttribution().entryCtaId).toBe("hero.value");
  });

  test("a lead with no CTA clicked carries no entryCtaId", () => {
    expect(captureAttribution().entryCtaId).toBeUndefined();
  });
});
