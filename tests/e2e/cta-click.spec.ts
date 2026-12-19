import { test, expect, type Page } from "@playwright/test";
import { actAsVisitor } from "./visitor";

// T-239: a click on a call to action sends exactly one cta_click to
// /api/track with the CTA's id and where it sits, and a phone link beside it
// sends its call_click and no cta_click.
//
// Nothing here writes anywhere: /api/track and /api/lead are stubbed, because
// `next dev` reads .env.local, which is the live Supabase. Each body is read
// as track() hands it to sendBeacon, and every click is kept on the page so a
// full page load cannot drop what was recorded.

type Sent = { event: string; properties?: Record<string, unknown> };

const isMobile = () => test.info().project.name.includes("mobile");

async function watch(page: Page) {
  await page.route("**/api/track", (r) => r.fulfill({ status: 204 }));
  await page.route("**/api/lead", (r) => r.fulfill({ status: 500 }));
  await page.route("https://www.googletagmanager.com/**", (r) => r.abort());
  await page.route("https://connect.facebook.net/**", (r) => r.abort());
  await page.addInitScript(() => {
    const w = window as unknown as { __sent: unknown[] };
    w.__sent = [];
    const send = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => {
      if (String(url).endsWith("/api/track") && data instanceof Blob) {
        void data.text().then((t) => w.__sent.push(JSON.parse(t)));
      }
      return send(url, data);
    };
    // Last in line, after the trackers have read the click: a plain link
    // or a form would load a new page and lose what was recorded.
    window.addEventListener("click", (e) => {
      const el = (e.target as Element).closest("a[href], button[type='submit']");
      if (el && !(el.getAttribute("href") ?? "").startsWith("#")) e.preventDefault();
    });
  });
  return () => page.evaluate(() => (window as unknown as { __sent: Sent[] }).__sent);
}

// TrackingInit's page_view goes out from an effect, so once it has been sent
// the page has hydrated and the listeners are attached. Each load starts the
// record afresh.
async function open(page: Page, path: string, sent: () => Promise<Sent[]>) {
  await page.goto(path);
  await expect.poll(async () => (await sent()).some((s) => s.event === "page_view")).toBe(true);
}

async function expectOneCtaClick(
  sent: () => Promise<Sent[]>,
  cta: { cta_id: string; placement: string },
) {
  await expect
    .poll(async () => (await sent()).filter((s) => s.event === "cta_click").map((s) => s.properties))
    .toEqual([expect.objectContaining(cta)]);
  const [click] = (await sent()).filter((s) => s.event === "cta_click");
  // The standard context rides along, and the label is the CTA's own words.
  expect(click.properties).toMatchObject({ page_path: expect.any(String), page_group: expect.any(String) });
  expect(String(click.properties?.cta_text).length).toBeGreaterThan(0);
  expect(String(click.properties?.cta_text).length).toBeLessThanOrEqual(60);
}

// On a fresh load of the same page, a phone link sends its call_click and no
// cta_click.
async function expectPhoneTapOnly(page: Page, path: string, sent: () => Promise<Sent[]>, link: string) {
  await open(page, path, sent);
  await page.locator(link).filter({ visible: true }).first().click();
  await expect.poll(async () => (await sent()).filter((s) => s.event === "call_click").length).toBe(1);
  expect((await sent()).filter((s) => s.event === "cta_click")).toEqual([]);
}

const cta = (page: Page, id: string, placement?: string) =>
  page.locator(`[data-cta-id="${id}"]${placement ? `[data-placement="${placement}"]` : ""}`);

// These specs check what tracking sends, so the page is a person's
// browser rather than an automated one (T-241).
test.beforeEach(async ({ page }) => actAsVisitor(page));

test.describe("cta_click", () => {
  test("nav", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/", sent);
    const placement = isMobile() ? "nav_mobile" : "nav_desktop";
    if (isMobile()) await page.locator("button[aria-controls='mobile-nav']").click();
    await cta(page, "nav.sell", placement).click();
    await expectOneCtaClick(sent, { cta_id: "nav.sell", placement });
    await expectPhoneTapOnly(page, "/", sent, "a[href^='tel:']");
  });

  test("hero", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/", sent);
    await cta(page, "hero.value").click();
    await expectOneCtaClick(sent, { cta_id: "hero.value", placement: "hero" });
    const click = (await sent()).find((s) => s.event === "cta_click");
    expect(click?.properties).toMatchObject({ destination: "/home-value", intent: "sell", cta_type: "link", page_group: "home" });
    await expectPhoneTapOnly(page, "/", sent, "a[href^='tel:'][data-placement='hero']");
  });

  test("footer", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/about", sent);
    await cta(page, "footer.sell", "footer").click();
    await expectOneCtaClick(sent, { cta_id: "footer.sell", placement: "footer" });
    await expectPhoneTapOnly(page, "/about", sent, "footer a[href^='tel:'][data-placement='footer']");
  });

  test("town page", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/homes-for-sale/cedarburg-wi", sent);
    await cta(page, "alerts_line.link", "town_page").first().click();
    await expectOneCtaClick(sent, { cta_id: "alerts_line.link", placement: "town_page" });
    // "#alerts" is this page's own card.
    const click = (await sent()).find((s) => s.event === "cta_click");
    expect(click?.properties).toMatchObject({ destination: "/homes-for-sale/cedarburg-wi#alerts", page_group: "town_page" });
    await expectPhoneTapOnly(page, "/homes-for-sale/cedarburg-wi", sent, "a[href^='tel:'][data-placement='city_top']");
  });

  test("a listings link sends search_outbound with its id, and no cta_click", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/", sent);
    await cta(page, "listings.cedarburg", "home_tiles").click();
    await expect
      .poll(async () => (await sent()).filter((s) => s.event === "search_outbound").map((s) => s.properties))
      .toEqual([expect.objectContaining({ cta_id: "listings.cedarburg", placement: "home_tiles", town: "cedarburg" })]);
    expect((await sent()).filter((s) => s.event === "cta_click")).toEqual([]);
  });

  test("sell", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/sell", sent);
    await cta(page, "sell.primary").click();
    await expectOneCtaClick(sent, { cta_id: "sell.primary", placement: "sell" });
    await expectPhoneTapOnly(page, "/sell", sent, "main a[href^='tel:'][data-placement='sell']");
  });

  test("property", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/property/e2e-fixture-sold", sent);
    await cta(page, "property.sell_cta").click();
    await expectOneCtaClick(sent, { cta_id: "property.sell_cta", placement: "property_sold" });
    const click = (await sent()).find((s) => s.event === "cta_click");
    // The path only: the link's query string never rides along.
    expect(click?.properties).toMatchObject({ destination: "/home-value", page_group: "property" });
    await expectPhoneTapOnly(page, "/property/e2e-fixture-sold", sent, "a[href^='tel:'][data-placement='property_sell']");
  });

  test("northwoods", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/northwoods", sent);
    await cta(page, "northwoods.contact").click();
    await expectOneCtaClick(sent, { cta_id: "northwoods.contact", placement: "northwoods" });
    await expectPhoneTapOnly(page, "/northwoods", sent, "main a[href^='tel:']");
  });

  test("River Report web page", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/newsletter/2026-12", sent);
    await cta(page, "river_report.archive").click();
    await expectOneCtaClick(sent, { cta_id: "river_report.archive", placement: "river_report" });
    await expectPhoneTapOnly(page, "/newsletter/2026-12", sent, "footer a[href^='tel:'][data-placement='footer']");
  });
});
