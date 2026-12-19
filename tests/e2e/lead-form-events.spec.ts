import { test, expect, type Page } from "@playwright/test";
import { RUN_STAMP, testEmail } from "./test-email";

// T-243: every lead form reports its first focus as lead_form_start, once per
// form on a page view, a submit that passed its own checks as
// lead_form_submit, and a submit that did not go through as lead_form_error,
// naming the field and never what was typed. The success events carry the
// form's id and where it sits, and GA4 is sent only lead_form_start,
// lead_form_error and the success events.
//
// Nothing here writes anywhere: `next dev` reads .env.local, which is the live
// Supabase, so /api/track and /api/lead are answered in the browser and the
// Google and Meta loaders are aborted. Every /api/track body is kept here, on
// the test's side, so a form that moves to another page loses none of them.
// gtag is a recorder installed before the page's own scripts run.

type Sent = { event: string; properties: Record<string, unknown> };
type Answer = { status: number; body: string };

const ACCEPTED: Answer = {
  status: 200,
  body: '{"ok":true,"leadId":"00000000-0000-0000-0000-000000000000","accepted":true}',
};

async function watch(page: Page, answer: Answer = ACCEPTED) {
  const sent: Sent[] = [];
  const leads: Record<string, unknown>[] = [];
  await page.route("**/api/track", (route) => {
    sent.push(JSON.parse(route.request().postData() ?? "{}"));
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/lead", (route) => {
    leads.push(JSON.parse(route.request().postData() ?? "{}"));
    return route.fulfill({ status: answer.status, contentType: "application/json", body: answer.body });
  });
  await page.route("https://www.googletagmanager.com/**", (r) => r.abort());
  await page.route("https://connect.facebook.net/**", (r) => r.abort());
  await page.route("https://analytics.ahrefs.com/**", (r) => r.abort());
  await page.addInitScript(() => {
    const w = window as unknown as { __gtag: unknown[][]; gtag: (...a: unknown[]) => void };
    w.__gtag = [];
    w.gtag = (...a: unknown[]) => void w.__gtag.push(a);
  });
  const named = (event: string) => sent.filter((s) => s.event === event).map((s) => s.properties);
  const gtag = () => page.evaluate(() => (window as unknown as { __gtag: unknown[][] }).__gtag);
  return { sent, leads, named, gtag };
}

// TrackingInit's page_view goes out from an effect, so once it has been sent
// the page has hydrated and the forms' handlers are attached.
async function open(page: Page, path: string, sent: Sent[]) {
  const before = sent.filter((s) => s.event === "page_view").length;
  await page.goto(path);
  await expect.poll(() => sent.filter((s) => s.event === "page_view").length).toBeGreaterThan(before);
}

// Focus the form's first field, type in it, then move to its second: one
// lead_form_start, however many focuses and keystrokes follow.
async function begin(first: ReturnType<Page["locator"]>, second: ReturnType<Page["locator"]>) {
  await first.scrollIntoViewIfNeeded();
  await first.focus();
  await first.pressSequentially("ab");
  await second.focus();
  await first.focus();
}

const FORMS: {
  form_id: string;
  placement: string;
  path: string;
  first: string;
  second: string;
  // A form behind a button opens first, and its first field takes the focus.
  opener?: string;
}[] = [
  { form_id: "contact_home", placement: "home", path: "/", first: "section#contact [name='name']", second: "section#contact [name='email']" },
  { form_id: "contact_northwoods", placement: "northwoods", path: "/northwoods", first: "section#contact [name='name']", second: "section#contact [name='email']" },
  { form_id: "home_value", placement: "home_value", path: "/home-value", first: "[name='homeAddress']", second: "form:has([name='homeAddress']) [name='name']" },
  { form_id: "listing_alert", placement: "buy", path: "/buy", first: "form:has([name='priceRange']) [name='firstName']", second: "form:has([name='priceRange']) [name='lastName']" },
  { form_id: "save_home", placement: "property", path: "/property/e2e-fixture-active", opener: "button[aria-controls$='-panel']", first: "form:has([name='lastName']) [name='firstName']", second: "form:has([name='lastName']) [name='lastName']" },
  { form_id: "similar_homes", placement: "property", path: "/property/e2e-fixture-sold", opener: "button[aria-controls$='-panel']", first: "form:has([name='lastName']) [name='firstName']", second: "form:has([name='lastName']) [name='lastName']" },
  { form_id: "open_house_signin", placement: "property", path: "/property/e2e-fixture-active", first: "form:has([name='hasAgent']) [name='name']", second: "form:has([name='hasAgent']) [name='email']" },
  { form_id: "newsletter_footer", placement: "footer", path: "/about", first: "footer form [name='email']", second: "footer form [name='termsConsent']" },
  { form_id: "niche_address", placement: "town_page", path: "/home-value/cedarburg-wi", first: "form[action='/home-value'] [name='address']", second: "form[action='/home-value'] button[type='submit']" },
];

test.describe("lead_form_start", () => {
  for (const form of FORMS) {
    test(`${form.form_id} sends it once on first focus`, async ({ page }) => {
      const { sent, named } = await watch(page);
      await open(page, form.path, sent);
      expect(named("lead_form_start")).toEqual([]);
      if (form.opener) {
        await page.locator(form.opener).first().click();
        await expect(page.locator(form.first).first()).toBeFocused();
      }
      await begin(page.locator(form.first).first(), page.locator(form.second).first());
      await expect.poll(() => named("lead_form_start")).toEqual([
        expect.objectContaining({ form_id: form.form_id, placement: form.placement, has_prefill: false }),
      ]);
      // The standard context rides along.
      expect(named("lead_form_start")[0]).toMatchObject({ page_path: new URL(form.path, "http://x").pathname });
    });
  }

  test("home_value says it opened with an address typed elsewhere", async ({ page }) => {
    const { sent, named } = await watch(page);
    await open(page, "/home-value?address=123%20Main%20St%20Cedarburg", sent);
    await page.locator("[name='name']").first().focus();
    await expect.poll(() => named("lead_form_start")).toEqual([
      expect.objectContaining({ form_id: "home_value", has_prefill: true }),
    ]);
    // The address is in no event.
    expect(JSON.stringify(sent)).not.toContain("Main St");
  });
});

// The homepage contact form, filled in with values the events must never carry.
const NAME = `${RUN_STAMP} Formevents`;
async function fillContact(page: Page, label: string, riverReport = false) {
  const form = page.locator("section#contact form");
  await form.locator("[name='name']").fill(NAME);
  await form.locator("[name='email']").fill(testEmail(label));
  await form.locator("[name='phone']").fill("2625550123");
  await form.locator("[name='message']").fill("Selling on Elm Street");
  await form.locator("[name='termsConsent']").check();
  if (riverReport) await form.locator("[name='riverReport']").check();
  await form.locator("button[type='submit']").click();
}

function expectNoValues(sent: Sent[], label: string) {
  const all = JSON.stringify(sent);
  for (const value of [NAME, testEmail(label), "2625550123", "Elm Street"]) expect(all).not.toContain(value);
}

test.describe("lead_form_error", () => {
  test("a refused field names the field, and nothing is sent", async ({ page }) => {
    const { sent, leads, named } = await watch(page);
    await open(page, "/", sent);
    const form = page.locator("section#contact form");
    await form.locator("[name='email']").fill("not-an-address");
    await form.locator("button[type='submit']").click();
    await expect.poll(() => named("lead_form_error")).toEqual([
      expect.objectContaining({ form_id: "contact_home", error_type: "validation", field: "name" }),
    ]);
    expect(named("lead_form_submit")).toEqual([]);
    expect(leads).toEqual([]);
    expect(JSON.stringify(sent)).not.toContain("not-an-address");
  });

  for (const [status, errorType] of [
    [500, "server"],
    [429, "rate_limit"],
  ] as const) {
    test(`a ${status} from /api/lead is ${errorType}, after the submit`, async ({ page }) => {
      const label = `form-error-${status}`;
      const { sent, named } = await watch(page, { status, body: '{"error":"no"}' });
      await open(page, "/", sent);
      await fillContact(page, label);
      await expect.poll(() => named("lead_form_error")).toEqual([
        expect.objectContaining({ form_id: "contact_home", error_type: errorType }),
      ]);
      expect(named("lead_form_error")[0]).not.toHaveProperty("field");
      expect(named("lead_form_submit")).toEqual([expect.objectContaining({ form_id: "contact_home", placement: "home" })]);
      expect(named("contact_form_lead")).toEqual([]);
      expectNoValues(sent, label);
    });
  }
});

test.describe("success events carry the form", () => {
  test("the homepage and Northwoods contact forms are told apart", async ({ page }) => {
    const { sent, leads, named } = await watch(page);
    await open(page, "/", sent);
    await fillContact(page, "form-home", true);
    await expect.poll(() => named("contact_form_lead")).toEqual([
      expect.objectContaining({ form_id: "contact_home", placement: "home", intent: "buy" }),
    ]);
    // The River Report box reports a submit of its own.
    expect(named("lead_form_submit").map((p) => p.form_id)).toEqual(["contact_home", "newsletter_contact_home_checkbox"]);

    await open(page, "/northwoods", sent);
    await fillContact(page, "form-northwoods");
    await expect.poll(() => named("contact_form_lead").length).toBe(2);
    expect(named("contact_form_lead")[1]).toMatchObject({ form_id: "contact_northwoods", placement: "northwoods" });
    // The lead says the same form.
    expect(leads.map((l) => [l.source, l.formId])).toEqual([
      ["contact-form", "contact_home"],
      ["northwoods", "contact_northwoods"],
    ]);
    expectNoValues(sent, "form-home");
  });

  test("the last call to action rides with the lead event", async ({ page }) => {
    const { sent, named } = await watch(page);
    await open(page, "/", sent);
    // Arrive on /home-value by the hero's button, as a visitor would.
    await page.locator("[data-cta-id='hero.value']").click();
    await page.waitForURL(/\/home-value$/);
    await expect.poll(() => named("cta_click").length).toBe(1);
    await expect.poll(() => sent.filter((s) => s.event === "page_view").length).toBe(2);
    const form = page.locator("form:has([name='homeAddress'])");
    await form.locator("[name='homeAddress']").fill("123 Main St Cedarburg");
    await form.locator("[name='name']").fill(NAME);
    await form.locator("[name='email']").fill(testEmail("form-cta"));
    await form.locator("[name='timeframe']").selectOption("1-3mo");
    await form.locator("[name='termsConsent']").check();
    await form.locator("button[type='submit']").click();
    await expect.poll(() => named("home_value_lead")).toEqual([
      expect.objectContaining({ form_id: "home_value", placement: "home_value", cta_id: "hero.value" }),
    ]);
  });
});

test.describe("the home value form", () => {
  test("sends start, submit, its step and the lead, in order, and GA4 only what it may", async ({ page }) => {
    const { sent, leads, named, gtag } = await watch(page);
    await open(page, "/home-value", sent);
    const form = page.locator("form:has([name='homeAddress'])");
    // A first send with no address is refused by the form's own check.
    await form.locator("[name='name']").fill(NAME);
    await form.locator("button[type='submit']").click();
    await expect.poll(() => named("lead_form_error")).toEqual([
      expect.objectContaining({ form_id: "home_value", error_type: "validation", field: "homeAddress" }),
    ]);
    await form.locator("[name='homeAddress']").fill("123 Main St Cedarburg");
    await form.locator("[name='email']").fill(testEmail("form-home-value"));
    await form.locator("[name='timeframe']").selectOption("1-3mo");
    await form.locator("[name='termsConsent']").check();
    await form.locator("[name='riverReport']").check();
    await form.locator("button[type='submit']").click();
    await expect.poll(() => named("home_value_lead").length).toBe(1);

    const sequence = sent
      .filter((s) => s.event.startsWith("lead_form_") || s.event === "home_value_lead")
      .map((s) => [s.event, s.properties.form_id, s.properties.step_name]);
    expect(sequence).toEqual([
      ["lead_form_start", "home_value", undefined],
      ["lead_form_error", "home_value", undefined],
      ["lead_form_submit", "home_value", "contact"],
      ["lead_form_submit", "newsletter_home_value_checkbox", undefined],
      ["lead_form_step", "home_value", "contact"],
      ["home_value_lead", "home_value", undefined],
    ]);
    expect(named("lead_form_step")[0]).toMatchObject({ step_index: 1 });
    expect(named("home_value_lead")[0]).toMatchObject({ placement: "home_value", timeframe: "1-3mo" });
    expect(sent.map((s) => s.event)).not.toContain("form_started");
    expect(leads).toEqual([expect.objectContaining({ source: "home-value", formId: "home_value" })]);
    expect(JSON.stringify(sent)).not.toContain("Main St");
    expectNoValues(sent, "form-home-value");

    // GA4: the start, the error and the lead, each with allow-listed params.
    const pixels = (await gtag()).filter((a) => a[0] === "event") as [string, string, Record<string, unknown>][];
    // home_value_view is the page's own, sent twice under next dev's strict mode.
    expect(pixels.map((a) => a[1]).filter((n) => n !== "home_value_view")).toEqual([
      "lead_form_start",
      "lead_form_error",
      "home_value_lead",
    ]);
    const byName = Object.fromEntries(pixels.map((a) => [a[1], a[2]]));
    expect(byName.lead_form_start).toEqual({ form_id: "home_value", placement: "home_value", page_group: "home_value" });
    expect(byName.lead_form_error).toEqual({ form_id: "home_value", error_type: "validation", page_group: "home_value" });
    expect(byName.home_value_lead).toMatchObject({ form_id: "home_value", placement: "home_value" });
  });
});

test.describe("the town page's address box", () => {
  test("a submit sends lead_form_submit beside the button's cta_click as it moves on", async ({ page }) => {
    const { sent, named } = await watch(page);
    await open(page, "/home-value/cedarburg-wi", sent);
    const box = page.locator("form[action='/home-value']");
    await box.locator("button[type='submit']").click();
    // The browser refuses an empty box.
    await expect.poll(() => named("lead_form_error")).toEqual([
      expect.objectContaining({ form_id: "niche_address", error_type: "validation", field: "address" }),
    ]);
    await box.locator("[name='address']").fill("123 Main St Cedarburg");
    await box.locator("button[type='submit']").click();
    await page.waitForURL(/\/home-value$/);
    await expect.poll(() => named("lead_form_submit")).toEqual([
      expect.objectContaining({ form_id: "niche_address", placement: "town_page" }),
    ]);
    expect(named("cta_click")).toEqual(
      expect.arrayContaining([expect.objectContaining({ cta_id: "niche.sell_submit", placement: "town_page" })]),
    );
    expect(JSON.stringify(sent)).not.toContain("Main St");
  });
});
