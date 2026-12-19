import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterAll, describe, expect, test } from "bun:test";

GlobalRegistrator.register({ url: "https://anthonystolp.com/" });
afterAll(() => GlobalRegistrator.unregister());

const { clickEventFor } = await import("./contact-click");
const { ctaClickFor } = await import("./cta-click");
const { numberLabels } = await import("./number-labels");
const { getAgentProfile } = await import("./agent-profile");

const PAGE = "https://anthonystolp.com/about?utm_source=x";
const LABELS = numberLabels(getAgentProfile());

function clickOn(html: string, selector = "a") {
  document.body.innerHTML = html;
  return clickEventFor(document.querySelector(selector), PAGE, LABELS);
}

describe("what a tap on a phone, text or mail link sends (T-244)", () => {
  test("a call names the number's label, never the number", () => {
    const click = clickOn(`<a href="tel:+12624837932" data-cta-id="footer.call" data-placement="footer">Cell (262) 483-7932</a>`);
    expect(click).toEqual({
      event: "call_click",
      properties: { page: "/about", placement: "footer", cta_id: "footer.call", number_label: "cell" },
    });
    expect(JSON.stringify(click)).not.toMatch(/483|7932/);
  });

  test("the office line is labeled office", () => {
    const click = clickOn(`<a href="tel:+12628853310" data-cta-id="footer.call" data-placement="footer">Office</a>`);
    expect(click?.properties).toMatchObject({ number_label: "office" });
  });

  test("a text keeps the property slug and leaves its message out", () => {
    const click = clickOn(
      `<a href="sms:+12624837932?&body=Hi%20Anthony%2C%20about%2012%20Main%20St" data-cta-id="property_tour.text" data-placement="property_tour" data-property-slug="12-main"><span data-click>Text</span></a>`,
      "[data-click]",
    );
    expect(click).toEqual({
      event: "text_click",
      properties: { page: "/about", placement: "property_tour", cta_id: "property_tour.text", number_label: "cell", property_slug: "12-main" },
    });
    expect(JSON.stringify(click)).not.toContain("Main");
  });

  test("an email sends its placement and no address", () => {
    const click = clickOn(`<a href="mailto:anthony@exsellexperts.com?subject=Hi" data-cta-id="card.email" data-placement="card">Email</a>`);
    expect(click).toEqual({ event: "email_click", properties: { page: "/about", placement: "card", cta_id: "card.email" } });
    expect(JSON.stringify(click)).not.toMatch(/@|mailto|exsellexperts|subject/);
  });

  test("a link with no placement says inline", () => {
    expect(clickOn(`<a href="tel:+14148072478">Jay</a>`)?.properties).toEqual({ page: "/about", placement: "inline", number_label: "other" });
  });

  test("none of them also sends cta_click", () => {
    for (const href of ["tel:+12624837932", "sms:+12624837932", "mailto:a@b.co"]) {
      document.body.innerHTML = `<a href="${href}" data-cta-id="footer.call" data-placement="footer">x</a>`;
      expect(ctaClickFor(document.querySelector("a"), PAGE)).toBeNull();
    }
  });
});

describe("the vCard and links out (T-244)", () => {
  test("the vCard sends contact_card_save", () => {
    expect(clickOn(`<a href="/card/vcard" data-cta-id="card.vcard" data-placement="card">Save contact</a>`)).toEqual({
      event: "contact_card_save",
      properties: { placement: "card", cta_id: "card.vcard" },
    });
  });

  test("the Google reviews link sends external_click with the host only", () => {
    const click = clickOn(
      `<a href="https://www.google.com/maps/place/Anthony+Stolp/@43.2,-88.1,17z/data=!4m8?hl=en&entry=ttu#reviews" data-cta-id="reviews.google" data-placement="home_reviews">Read reviews on Google</a>`,
    );
    expect(click).toEqual({
      event: "external_click",
      properties: { placement: "home_reviews", destination: "www.google.com", cta_id: "reviews.google" },
    });
    expect(JSON.stringify(click)).not.toMatch(/maps|Stolp|hl=|entry|ttu/);
  });

  test("a vendor link in the footer", () => {
    expect(clickOn(`<a href="https://unchonk.com/?ref=site" data-cta-id="footer.unchonk-com" data-placement="footer">unChonk</a>`)?.properties).toEqual({
      placement: "footer",
      destination: "unchonk.com",
      cta_id: "footer.unchonk-com",
    });
  });

  test("a listings search sends its own search_outbound, not external_click", () => {
    expect(
      clickOn(`<a href="https://www.exsellexperts.com/search?city=cedarburg" data-listing-search="" data-cta-id="listings.cedarburg" data-placement="hero">Homes</a>`),
    ).toBeNull();
  });

  test("a link on this site, and a click outside any link, send nothing here", () => {
    expect(clickOn(`<a href="/sell" data-cta-id="footer.sell" data-placement="footer">Sell</a>`)).toBeNull();
    expect(clickOn(`<a href="https://anthonystolp.com/buy">Buy</a>`)).toBeNull();
    expect(clickOn(`<a href="#contact">Contact</a>`)).toBeNull();
    expect(clickOn(`<button>Open</button>`, "button")).toBeNull();
  });
});
