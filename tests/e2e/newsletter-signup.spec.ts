import { test, expect, type Page } from "@playwright/test";
import confirmed from "../../content/newsletter/confirmed";
import signup from "../../content/newsletter/signup";
import { homeValue } from "./copy/buy-home-value-about";
import { testEmail } from "./test-email";
import { actAsVisitor } from "./visitor";

// T-113: The River Report signup replaces the homepage zip report form. A
// card on the pages below, a compact row in every footer.
//
// `next dev` reads .env.local, so every write is stubbed in the browser:
// /api/lead answers as an accepted signup without reaching the server (so no
// row, no Resend mail), /api/track is fulfilled here, and the Google, Meta
// and Ahrefs loaders are aborted. gtag and fbq are recorders installed before the page's
// own scripts run, which is what track() mirrors each event to. The confirm
// route is not exercised here: it writes to Supabase, and is unit tested.

const CARD_PAGES = [
  ["/", "home"],
  ["/blog", "blog"],
  ["/blog/cedarburg-market-nov-2026", "blog_post"],
  ["/home-value", "home_value"],
  ["/newsletter", "newsletter_archive"],
  ["/newsletter/2026-12", "newsletter_issue"],
] as const;
const STREET_CTA_PAGES = ["/blog", "/blog/cedarburg-market-nov-2026"];
const SMS = "sms:+12624837932?&body=Hi%20Anthony%2C%20my%20street%20is%20";
const TEL = "tel:+12624837932";
const PHONE = "(262) 483-7932";

// The signup's and the confirm page's words are marketing's, in
// content/newsletter/ (T-210), so they are read from there: a copy change must
// not fail this spec. {cell} is filled in as the site fills it.
const filled = (s: string) => s.replace("{cell}", PHONE);
type Line = typeof signup.card.consent;
const sentence = (parts: Line) => parts.map((p) => (typeof p === "string" ? p : p.text)).join("");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A consent box, found by its label's first sentence.
const opening = (parts: Line) => new RegExp(escape(sentence(parts).split(/[.?!]/)[0]));
const CARD_CONSENT = opening(signup.card.consent);
const COMPACT_CONSENT = opening(signup.compact.consent);
const linkIn = (parts: Line) => parts.find((p) => typeof p !== "string")! as { text: string; href: string };
// A tag is a space when markup is read as text, so "value . Questions" is "value. Questions".
const tight = (s: string) => s.replace(/\s+/g, " ").replace(/ ([.,;:])/g, "$1").trim();

type Sent = { event: string; properties?: Record<string, unknown> };

async function watch(page: Page, leadAnswer: { status: number; body: string } = {
  status: 200,
  body: '{"ok":true,"leadId":"00000000-0000-0000-0000-000000000000","accepted":true}',
}) {
  await page.addInitScript(() => {
    const w = window as unknown as {
      __events: unknown[];
      __fbq: unknown[][];
      dataLayer: unknown[];
      gtag: (...a: unknown[]) => void;
      fbq: (...a: unknown[]) => void;
    };
    w.__events = [];
    w.__fbq = [];
    w.dataLayer = [];
    w.gtag = function () {
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer.push(arguments);
    };
    w.fbq = (...a: unknown[]) => void w.__fbq.push(a);
    const send = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => {
      if (String(url).endsWith("/api/track") && data instanceof Blob) {
        data.text().then((t) => w.__events.push(JSON.parse(t)));
      }
      return send(url, data);
    };
    document.addEventListener("click", (e) => {
      if ((e.target as Element).closest("a[href^='tel:'], a[href^='sms:']")) e.preventDefault();
    });
  });
  const leads: Record<string, unknown>[] = [];
  await page.route("**/api/lead", (route) => {
    leads.push(JSON.parse(route.request().postData() ?? "{}"));
    return route.fulfill({ status: leadAnswer.status, contentType: "application/json", body: leadAnswer.body });
  });
  await page.route("**/api/track", (route) => route.fulfill({ status: 204 }));
  await page.route("https://www.googletagmanager.com/**", (r) => r.abort());
  await page.route("https://connect.facebook.net/**", (r) => r.abort());
  await page.route("https://analytics.ahrefs.com/**", (r) => r.abort());

  const events = () => page.evaluate(() => (window as unknown as { __events: Sent[] }).__events);
  const named = async (event: string) =>
    (await events()).filter((e) => e.event === event).map((e) => e.properties);
  const gtagEvents = () =>
    page.evaluate(() =>
      ((window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer ?? [])
        .map((a) => Array.from(a))
        .filter((a) => a[0] === "event")
        .map((a) => a[1] as string),
    );
  const fbqEvents = () =>
    page.evaluate(() =>
      (window as unknown as { __fbq: unknown[][] }).__fbq
        .filter((a) => a[0] === "trackCustom")
        .map((a) => a[1] as string),
    );
  return { leads, named, gtagEvents, fbqEvents };
}

const card = (page: Page) => page.getByRole("region", { name: signup.card.heading, exact: true });
const compact = (page: Page) =>
  page.locator("footer").getByRole("region", {
    name: signup.compact.heading,
  });

// TrackingInit's page_view goes out from an effect, so once it is recorded
// the page has hydrated and the form handlers are attached.
async function gotoHydrated(page: Page, path: string) {
  await page.goto(path);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __events: Sent[] }).__events.length))
    .toBeGreaterThan(0);
}

// These specs check what tracking sends, so the page is a person's
// browser rather than an automated one (T-241).
test.beforeEach(async ({ page }) => actAsVisitor(page));

test.describe("Where the signup appears", () => {
  for (const [path] of CARD_PAGES) {
    test(`${path} has the card and the footer row`, async ({ page }) => {
      await watch(page);
      await page.goto(path);
      const c = card(page);
      await expect(c).toHaveCount(1);
      await expect(c.getByText(signup.card.eyebrow, { exact: true })).toBeVisible();
      await expect(c.getByLabel(signup.card.email, { exact: true })).toBeVisible();
      await expect(c.getByLabel(signup.card.firstName)).toBeVisible();
      const zip = c.getByLabel(signup.card.zip);
      await expect(zip.locator("option")).toHaveText([
        signup.card.zipPlaceholder,
        "Cedarburg (53012)",
        "Grafton (53024)",
      ]);
      await expect(c.getByText(signup.card.intro)).toBeVisible();
      await expect(c.getByText("your own zip code")).toHaveCount(0);
      await expect(c.getByRole("button", { name: signup.card.button })).toBeVisible();

      const row = compact(page);
      await expect(row).toHaveCount(1);
      await expect(row.getByPlaceholder(signup.compact.placeholder)).toBeVisible();
      await expect(row.getByRole("button", { name: signup.compact.button })).toBeVisible();
      await expect(row.locator("select")).toHaveCount(0);

      // No em or en dashes, and no arrows, anywhere in the new copy.
      const text = `${await c.innerText()}\n${await row.innerText()}`;
      expect(text).not.toMatch(/[–—→]/);
    });
  }

  test("the footer row is on a page without the card too", async ({ page }) => {
    await watch(page);
    await page.goto("/about");
    await expect(card(page)).toHaveCount(0);
    await expect(compact(page)).toHaveCount(1);
  });

  test("the homepage has exactly one signup card, at #market-report, and none of the old zip report form", async ({
    request,
  }) => {
    const html = (await (await request.get("/")).text()).replace(/<!-- -->/g, "");
    expect(html.match(/id="market-report"/g)).toHaveLength(1);
    expect(html.split(`>${signup.card.eyebrow}<`)).toHaveLength(2);
    expect(html.split(`${signup.card.button}</button>`)).toHaveLength(2);
    expect(html).toMatch(new RegExp(`<section[^>]*id="market-report"[^>]*>[\\s\\S]*?${escape(signup.card.heading)}</h2>`));
    for (const old of [
      "A short monthly report on your zip code",
      "Monthly market report",
      "Send me the report",
      'id="mr-email"',
    ]) {
      expect(html).not.toContain(old);
    }
    // Only the homepage card carries the anchor.
    for (const path of ["/blog", "/home-value"]) {
      expect(await (await request.get(path)).text()).not.toContain('id="market-report"');
    }
  });

  test("/home-value shows the home value form above the card", async ({ page }) => {
    await watch(page);
    await page.goto("/home-value");
    const c = card(page);
    await expect(c).toBeVisible();
    // The home value form renders in the browser, inside a Suspense boundary.
    const address = page.getByLabel(homeValue.form.fields.address);
    await expect(address).toBeVisible();
    expect(await c.getByLabel(homeValue.form.fields.address).count()).toBe(0);
    const order = await page.evaluate((heading) => {
      const section = [...document.querySelectorAll("section")].find(
        (s) => s.querySelector("h2")?.textContent === heading,
      )!;
      const homeValue = [...document.querySelectorAll("main form")].find(
        (f) => !section.contains(f) && !f.closest("footer"),
      );
      if (!homeValue) return null;
      return {
        follows: Boolean(
          homeValue.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING,
        ),
        above: homeValue.getBoundingClientRect().top < section.getBoundingClientRect().top,
        afterFaq:
          (document.getElementById("faq")!.compareDocumentPosition(section) &
            Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      };
    }, signup.card.heading);
    expect(order).toEqual({ follows: true, above: true, afterFaq: true });
  });

  for (const path of STREET_CTA_PAGES) {
    test(`${path} has the text your street block with the right sms and tel links`, async ({ page }) => {
      await watch(page);
      await page.goto(path);
      const c = card(page);
      await expect(c.getByRole("heading", { name: signup.card.street.heading })).toBeVisible();
      const sms = c.getByRole("link", { name: signup.card.street.text });
      await expect(sms).toHaveAttribute("href", SMS);
      await expect(sms).toHaveAttribute("data-placement", "newsletter_street_sms");
      const call = c.getByRole("link", { name: filled(signup.card.street.call) });
      await expect(call).toHaveAttribute("href", TEL);
      await expect(call).toHaveAttribute("data-placement", "newsletter_street_call");
      const homeValue = linkIn(signup.card.street.homeValue);
      await expect(c.getByRole("link", { name: homeValue.text })).toHaveAttribute("href", homeValue.href);
    });
  }

  test("the homepage and /home-value cards have no street block", async ({ page }) => {
    await watch(page);
    for (const path of ["/", "/home-value"]) {
      await page.goto(path);
      await expect(card(page).getByRole("link", { name: signup.card.street.text })).toHaveCount(0);
    }
  });
});

test.describe("Signing up", () => {
  test("the card needs the consent box before it sends anything", async ({ page }) => {
    const { leads } = await watch(page);
    await gotoHydrated(page, "/blog");
    const c = card(page);
    await c.getByLabel(signup.card.email, { exact: true }).fill(testEmail("river-no-consent"));
    await c.getByRole("button", { name: signup.card.button }).click();
    const consent = c.getByLabel(CARD_CONSENT);
    await expect(c.getByRole("alert")).toHaveText(signup.errors.consent);
    await expect(consent).toHaveAttribute("aria-invalid", "true");
    const describedBy = await consent.getAttribute("aria-describedby");
    await expect(page.locator(`[id="${describedBy}"]`)).toHaveText(
      signup.errors.consent,
    );
    expect(leads).toHaveLength(0);
  });

  test("the card refuses a bad email", async ({ page }) => {
    const { leads } = await watch(page);
    await gotoHydrated(page, "/blog");
    const c = card(page);
    await c.getByLabel(signup.card.email, { exact: true }).fill("sam@");
    await c.getByLabel(CARD_CONSENT).check();
    await c.getByRole("button", { name: signup.card.button }).click();
    await expect(c.getByRole("alert")).toHaveText(signup.errors.email);
    await expect(c.getByLabel(signup.card.email, { exact: true })).toHaveAttribute("aria-invalid", "true");
    expect(leads).toHaveLength(0);
  });

  test("the card signs up with the zip and says check your email", async ({ page }) => {
    const { leads, named, gtagEvents, fbqEvents } = await watch(page);
    await page.goto("/?gclid=pw-river");
    await expect
      .poll(() => page.evaluate(() => document.cookie.includes("anthonystolp_attr")))
      .toBe(true);
    const c = card(page);
    await c.scrollIntoViewIfNeeded();
    await c.getByLabel(signup.card.email, { exact: true }).fill(testEmail("river-card"));
    await c.getByLabel(signup.card.firstName).fill("Sam");
    await c.getByLabel(signup.card.zip).selectOption("53012");
    await c.getByLabel(CARD_CONSENT).check();
    await c.getByRole("button", { name: signup.card.button }).click();

    await expect(c.getByRole("status")).toContainText(signup.card.sentHeading);
    await expect(c.getByRole("status")).toContainText(
      `${signup.card.sentBefore}${testEmail("river-card")}${signup.card.sentAfter}`,
    );
    await expect(c.getByRole("status")).toContainText(filled(signup.card.sentHelp));
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({
      source: "market-report-subscribe",
      funnelStep: "completed",
      intent: "exploring",
      email: testEmail("river-card"),
      firstName: "Sam",
      postalCode: "53012",
      termsConsent: true,
      hp_ref_x7: "",
      placement: "home",
      click: { gclid: "pw-river" },
    });
    expect(leads[0].visitorId).toBeTruthy();
    expect(String(leads[0].landingPage)).toContain("gclid=pw-river");

    await expect.poll(() => named("market_report_lead")).toEqual([{ zip: "53012", placement: "home", page_path: "/", page_group: "home" }]);
    expect(await gtagEvents()).toContain("market_report_lead");
    await expect.poll(() => named("newsletter_view")).toEqual([{ placement: "home", page_path: "/", page_group: "home" }]);
    expect(await gtagEvents()).toContain("newsletter_view");
    expect(await fbqEvents()).toContain("newsletter_view");
  });

  test("the footer row signs up with only an email", async ({ page }) => {
    const { leads, named } = await watch(page);
    await gotoHydrated(page, "/about");
    const row = compact(page);
    await row.scrollIntoViewIfNeeded();
    await row.getByLabel(signup.compact.email, { exact: true }).fill(testEmail("river-footer"));
    await row.getByRole("button", { name: signup.compact.button }).click();
    await expect(row.getByRole("alert")).toHaveText(signup.errors.consent);
    expect(leads).toHaveLength(0);

    await row.getByLabel(COMPACT_CONSENT).check();
    await row.getByRole("button", { name: signup.compact.button }).click();
    await expect(row.getByRole("status")).toHaveText(signup.compact.sent);
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({
      source: "market-report-subscribe",
      email: testEmail("river-footer"),
      termsConsent: true,
      placement: "footer",
    });
    expect(leads[0]).not.toHaveProperty("postalCode");
    expect(leads[0]).not.toHaveProperty("firstName");
    await expect.poll(() => named("market_report_lead")).toEqual([{ placement: "footer", page_path: "/about", page_group: "about" }]);
  });

  // T-217: a 200 without `accepted` saved nothing, so it is not a success.
  test("the honeypot's silent 200 shows the error, not success, and fires no market_report_lead", async ({ page }) => {
    const { leads, named, gtagEvents } = await watch(page, { status: 200, body: '{"ok":true}' });
    await gotoHydrated(page, "/blog");
    const c = card(page);
    await c.getByLabel(signup.card.email, { exact: true }).fill(testEmail("river-honeypot"));
    await c.getByLabel(CARD_CONSENT).check();
    await c.getByRole("button", { name: signup.card.button }).click();
    await expect(c.getByRole("alert")).toHaveText(filled(signup.errors.server));
    await expect(c.getByRole("status")).toHaveText("");
    expect(leads).toHaveLength(1);
    await page.waitForTimeout(500);
    expect(await named("market_report_lead")).toEqual([]);
    expect(await gtagEvents()).not.toContain("market_report_lead");
  });

  test("a server error says so, with Anthony's number", async ({ page }) => {
    await watch(page, { status: 502, body: '{"error":"Failed to send email"}' });
    await gotoHydrated(page, "/blog");
    const c = card(page);
    await c.getByLabel(signup.card.email, { exact: true }).fill(testEmail("river-server-error"));
    await c.getByLabel(CARD_CONSENT).check();
    await c.getByRole("button", { name: signup.card.button }).click();
    await expect(c.getByRole("alert")).toHaveText(filled(signup.errors.server));
    await expect(c.getByRole("status")).toHaveText("");
  });

  test("newsletter_view is sent once a page view, however many signups it has", async ({ page }) => {
    const { named } = await watch(page);
    await gotoHydrated(page, "/blog");
    await card(page).scrollIntoViewIfNeeded();
    await compact(page).scrollIntoViewIfNeeded();
    await expect.poll(async () => (await named("newsletter_view")).length).toBe(1);
    await page.waitForTimeout(500);
    expect(await named("newsletter_view")).toEqual([{ placement: "blog", page_path: "/blog", page_group: "blog" }]);
  });
});

test.describe("/newsletter/confirmed", () => {
  test("is noindex with its own canonical, one h1, its copy and no signup", async ({ request }) => {
    const res = await request.get("/newsletter/confirmed");
    expect(res.status()).toBe(200);
    // The whole page, its serialized props included: the footer's row is
    // handed its own words only, never the card's (T-220).
    const html = (await res.text()).replace(/<!-- -->/g, "");
    expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"\/?>/);
    expect([...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1])).toEqual([
      "https://anthonystolp.com/newsletter/confirmed",
    ]);
    // T-132: "see the latest issue" links the newest issue.
    const { body } = confirmed;
    const decode = (s: string) => s.replace(/&#x27;/g, "'");
    expect(decode(html)).toMatch(new RegExp(`<a\\b[^>]*href="/newsletter/2026-12"[^>]*>${escape(body.latestIssue)}</a>`));
    const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => decode(m[1]));
    expect(h1s).toEqual([confirmed.h1]);
    const text = tight(decode(html.replace(/<[^>]+>/g, " ")));
    expect(text).toContain(
      tight(`${body.lead}${body.latestIssue}${body.middle}${body.homeValue.text}${body.call}${PHONE}${body.tail}`),
    );
    // They just signed up, so the page offers no second signup.
    expect(html).not.toContain(signup.card.button);
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).not.toContain("/newsletter/confirmed");
  });
});
