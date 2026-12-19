import { test, expect, type Page } from "@playwright/test";

// T-244: a tap on a phone, text or mail link sends call_click, text_click or
// email_click with where it sits and which number it was, the vCard sends
// contact_card_save, and a link out sends external_click with the other
// site's host. None of them carries a number, an address or a query string,
// and a tap never also sends cta_click.
//
// Nothing here writes anywhere: /api/track is stubbed, because `next dev`
// reads .env.local, which is the live Supabase. Each body is read as track()
// hands it to sendBeacon, and every click is kept on the page.

type Sent = { event: string; properties?: Record<string, unknown> };

const CELL_DIGITS = /2624837932|483.?7932/;
const OFFICE_DIGITS = /2628853310|885.?3310/;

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
    // Last in line, after the trackers have read the click.
    window.addEventListener("click", (e) => {
      if ((e.target as Element).closest("a[href]")) e.preventDefault();
    });
  });
  return () => page.evaluate(() => (window as unknown as { __sent: Sent[] }).__sent);
}

async function open(page: Page, path: string, sent: () => Promise<Sent[]>) {
  await page.goto(path);
  await expect.poll(async () => (await sent()).some((s) => s.event === "page_view")).toBe(true);
}

// What a click sends, leaving out the views a scroll sends on its own.
const CLICKS = new Set(["call_click", "text_click", "email_click", "contact_card_save", "external_click", "cta_click"]);
const tapsOf = async (sent: () => Promise<Sent[]>) => (await sent()).filter((s) => CLICKS.has(s.event));

test.describe("taps on /card", () => {
  test("call, text, email and the vCard each send their own event and nothing else", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/card", sent);
    await page.locator("a[href^='tel:'][data-placement='card']").click();
    await page.locator("a[href^='sms:'][data-placement='card']").click();
    await page.locator("a[href^='mailto:'][data-placement='card']").click();
    await page.locator("a[href='/card/vcard']").click();

    // The vCard is also one of T-239's calls to action, so it sends cta_click
    // beside contact_card_save; the phone, text and mail links send none.
    await expect
      .poll(async () => (await tapsOf(sent)).map((s) => s.event).sort())
      .toEqual(["call_click", "contact_card_save", "cta_click", "email_click", "text_click"]);
    const taps = await tapsOf(sent);
    const one = (event: string) => taps.find((s) => s.event === event)!.properties;
    expect(one("call_click")).toMatchObject({ cta_id: "card.call", placement: "card", number_label: "cell", page: "/card" });
    expect(one("text_click")).toMatchObject({ cta_id: "card.text", placement: "card", number_label: "cell" });
    expect(one("email_click")).toMatchObject({ cta_id: "card.email", placement: "card", page: "/card" });
    expect(one("contact_card_save")).toMatchObject({ cta_id: "card.vcard", placement: "card", page_path: "/card" });
    expect(one("cta_click")).toMatchObject({ cta_id: "card.vcard" });

    const body = JSON.stringify(taps.filter((s) => s.event !== "cta_click"));
    expect(body).not.toMatch(CELL_DIGITS);
    expect(body).not.toMatch(/mailto|@|exsellexperts/);
  });
});

test.describe("the footer's two numbers", () => {
  test("the cell and the office report different number_labels", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/", sent);
    const footer = page.locator("footer");
    await footer.locator("a[href='tel:+12624837932']").click();
    await footer.locator("a[href='tel:+12628853310']").click();
    await footer.locator("a[href^='mailto:']").first().click();
    await expect.poll(async () => (await tapsOf(sent)).map((s) => s.event)).toEqual(["call_click", "call_click", "email_click"]);
    const [cell, office, mail] = await tapsOf(sent);
    expect(cell.properties).toMatchObject({ cta_id: "footer.call", placement: "footer", number_label: "cell" });
    expect(office.properties).toMatchObject({ cta_id: "footer.call", placement: "footer", number_label: "office" });
    expect(mail.properties).toMatchObject({ cta_id: "footer.email", placement: "footer" });
    const body = JSON.stringify(await tapsOf(sent));
    expect(body).not.toMatch(CELL_DIGITS);
    expect(body).not.toMatch(OFFICE_DIGITS);
    expect(body).not.toMatch(/mailto|@/);
  });
});

test.describe("a link out", () => {
  test("sends external_click with the host only", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/about", sent);
    await page.locator("footer a[href='https://unchonk.com']").click();
    await expect
      .poll(async () => (await sent()).filter((s) => s.event === "external_click").map((s) => s.properties))
      .toEqual([expect.objectContaining({ cta_id: "footer.unchonk-com", placement: "footer", destination: "unchonk.com" })]);
  });
});

test.describe("a text from a property page", () => {
  test("keeps its slug and placement, and sends no message or number", async ({ page }) => {
    const sent = await watch(page);
    await open(page, "/property/e2e-fixture-sold", sent);
    await page.locator("a[href^='sms:'][data-placement='property_sell']").click();
    await expect.poll(async () => (await tapsOf(sent)).map((s) => s.event)).toEqual(["text_click"]);
    const [text] = await tapsOf(sent);
    expect(text.properties).toMatchObject({
      cta_id: "property_sell.text",
      placement: "property_sell",
      number_label: "cell",
      property_slug: "e2e-fixture-sold",
    });
    expect(JSON.stringify(text)).not.toMatch(CELL_DIGITS);
    expect(JSON.stringify(text)).not.toMatch(/body=/);
  });
});
