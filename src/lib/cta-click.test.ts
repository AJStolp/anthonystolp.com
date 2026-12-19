import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterAll, describe, expect, test } from "bun:test";

GlobalRegistrator.register({ url: "https://anthonystolp.com/" });
afterAll(() => GlobalRegistrator.unregister());

const { ctaClickFor, CTA_TEXT_MAX } = await import("./cta-click");

const PAGE = "https://anthonystolp.com/";

function clickOn(html: string, selector = "[data-click]", page = PAGE) {
  document.body.innerHTML = html;
  return ctaClickFor(document.querySelector(selector), page);
}

describe("what a click on a CTA sends (T-239)", () => {
  test("a link sends its id, placement, label, path and intent", () => {
    expect(
      clickOn(`<a href="/home-value?utm_source=x" data-cta-id="hero.value" data-placement="hero">What is my home worth <span aria-hidden="true">→</span></a>`, "a"),
    ).toEqual({
      cta_id: "hero.value",
      cta_text: "What is my home worth",
      placement: "hero",
      cta_type: "link",
      destination: "/home-value",
      intent: "sell",
    });
  });

  test("a click inside the link counts as the link, and a card reads its own label", () => {
    const click = clickOn(
      `<a href="/sell" data-cta-id="approach.sell" data-placement="approach"><h3>Sell</h3><p>Lots of words about selling a home here</p><span data-cta-label>See how I sell <svg aria-hidden="true"></svg></span><i data-click>x</i></a>`,
    );
    expect(click?.cta_id).toBe("approach.sell");
    expect(click?.cta_text).toBe("See how I sell");
  });

  test("another site's link sends only its host", () => {
    const click = clickOn(`<a href="https://www.bndryiq.com/pricing?ref=x" data-cta-id="footer.bndryiq-com-pricing" data-placement="footer">BNDRY IQ</a>`, "a");
    expect(click?.destination).toBe("www.bndryiq.com");
    expect(click?.intent).toBe("explore");
  });

  test("an in page link names the page it is on, with its hash", () => {
    expect(clickOn(`<a href="#homes" data-cta-id="hero.homes" data-placement="hero">See homes</a>`, "a")?.destination).toBe("/#homes");
    const town = "https://anthonystolp.com/search/cedarburg-homes-for-sale?utm_source=x";
    expect(
      clickOn(`<a href="#alerts" data-cta-id="alerts_line.link" data-placement="town_page">Get alerts</a>`, "a", town)?.destination,
    ).toBe("/search/cedarburg-homes-for-sale#alerts");
  });

  test("a submit button names the form's action and says submit", () => {
    const click = clickOn(
      `<form action="/home-value" method="get"><input name="address" value="1 Main St"><button type="submit" data-cta-id="niche.sell_submit" data-placement="town_page">Get my value</button></form>`,
      "button",
    );
    expect(click).toEqual({
      cta_id: "niche.sell_submit",
      cta_text: "Get my value",
      placement: "town_page",
      cta_type: "submit",
      destination: "/home-value",
      intent: "sell",
    });
    // What was typed never rides along.
    expect(JSON.stringify(click)).not.toContain("Main St");
  });

  test("a plain button says button and has no destination", () => {
    const click = clickOn(`<button type="button" data-cta-id="nav.logo" data-placement="nav" aria-label="Open">  </button>`, "button");
    expect(click?.cta_type).toBe("button");
    expect(click?.destination).toBeUndefined();
    expect(click?.cta_text).toBe("Open");
  });

  test("the label is cut to 60 characters", () => {
    const words = "A very long call to action label that keeps going well past sixty characters";
    const click = clickOn(`<a href="/sell" data-cta-id="sell.primary" data-placement="sell">${words}</a>`, "a");
    expect(click?.cta_text.length).toBeLessThanOrEqual(CTA_TEXT_MAX);
    expect(words.startsWith(click?.cta_text ?? "x")).toBe(true);
  });

  test("phone, text and mail links send no cta_click", () => {
    for (const href of ["tel:+12625550100", "sms:+12625550100", "mailto:anthony@example.com"]) {
      expect(clickOn(`<a href="${href}" data-cta-id="footer.x" data-placement="footer">Call</a>`, "a")).toBeNull();
    }
  });

  test("a listings link sends no cta_click: it has search_outbound", () => {
    expect(
      clickOn(`<a href="https://exsellexperts.com/properties/city-Cedarburg,%20WI/" data-cta-id="listings.cedarburg" data-placement="home_tiles" data-listing-search="">Cedarburg</a>`, "a"),
    ).toBeNull();
  });

  test("an element with no data-cta-id sends nothing", () => {
    expect(clickOn(`<a href="/sell">Sell</a>`, "a")).toBeNull();
    expect(ctaClickFor(null, PAGE)).toBeNull();
  });
});
