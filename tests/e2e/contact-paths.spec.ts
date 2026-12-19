import { test, expect, type Page } from "@playwright/test";
import { chrome, fillSlots, forms, home, seasonal, sections } from "./site-copy";
import northwoods from "../../content/pages/northwoods";
import searchTemplate from "../../content/templates/search";
import { pageAt } from "../moved-pages";
import { actAsVisitor } from "./visitor";

// v4 handoff (2026-11-20): every page reaches Anthony in one tap on a phone,
// city pages show his number near the top, and each tap is counted.
//
// The words of /northwoods and the town page template are marketing's, in
// content/ (T-213), so the expected words are read from there; what is held
// here is where they sit and where each link goes.
const PHONE_LINE = searchTemplate.phoneLine;

const CELL_TEL = "tel:+12624837932";
// The text's opening line is in content/site/chrome.ts (T-212).
const CELL_SMS = `sms:+12624837932?&body=${encodeURIComponent(chrome.contactBar.textMessage)}`;
const TOWNS = ["cedarburg", "mequon", "thiensville", "grafton", "port-washington", "saukville", "ozaukee-county"];

const isMobile = () => test.info().project.name.includes("mobile");

// Records call_click and text_click events as track() sends them (Playwright
// cannot read a beacon's body), and keeps tel: and sms: taps on the page.
// Call before page.goto.
async function watchContactEvents(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __contact: unknown[] };
    w.__contact = [];
    const send = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => {
      if (String(url).endsWith("/api/track") && data instanceof Blob) {
        data.text().then((t) => {
          const body = JSON.parse(t);
          if (body.event === "call_click" || body.event === "text_click") w.__contact.push(body);
        });
      }
      return send(url, data);
    };
    document.addEventListener("click", (e) => {
      if ((e.target as Element).closest("a[href^='tel:'], a[href^='sms:']")) e.preventDefault();
    });
  });
  return () =>
    page.evaluate(() =>
      ((window as unknown as { __contact: { event: string; properties: { page: string; placement: string } }[] }).__contact).map(
        (e) => `${e.event}:${e.properties.placement}:${e.properties.page}`,
      ),
    );
}

// These specs check what tracking sends, so the page is a person's
// browser rather than an automated one (T-241).
test.beforeEach(async ({ page }) => actAsVisitor(page));

test.describe("/privacy names the brokerage with the pipe", () => {
  test("ExSell Experts | Epique Realty, never 'at Epique'", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByText(/affiliated with ExSell Experts \| Epique Realty in Germantown, WI/)).toBeVisible();
    expect(await page.content()).not.toContain("ExSell Experts at");
  });
});

test.describe("Sticky Call and Text bar", () => {
  for (const path of ["/", "/homes-for-sale/cedarburg-wi", "/home-value", "/about", "/northwoods", "/buy"]) {
    test(`${path} shows it on phones only`, async ({ page }) => {
      await page.goto(path);
      const bar = page.getByRole("navigation", { name: chrome.contactBar.label });
      if (!isMobile()) {
        await expect(bar).toBeHidden();
        return;
      }
      await expect(bar).toBeVisible();
      await expect(bar.getByRole("link", { name: chrome.contactBar.callLabel })).toHaveAttribute("href", CELL_TEL);
      await expect(bar.getByRole("link", { name: chrome.contactBar.textLabel })).toHaveAttribute("href", CELL_SMS);
    });
  }

  test("is not on the business card page, which has its own buttons", async ({ page }) => {
    await page.goto("/card");
    await expect(page.getByRole("navigation", { name: chrome.contactBar.label })).toHaveCount(0);
  });

  test("taps are counted as call_click and text_click", async ({ page }) => {
    test.skip(!isMobile(), "the bar is phone only");
    const events = await watchContactEvents(page);
    await page.goto("/homes-for-sale/cedarburg-wi");
    const bar = page.getByRole("navigation", { name: chrome.contactBar.label });
    await bar.getByRole("link", { name: chrome.contactBar.callLabel }).click();
    await bar.getByRole("link", { name: chrome.contactBar.textLabel }).click();
    await expect.poll(events).toEqual([
      "call_click:sticky_bar:/homes-for-sale/cedarburg-wi",
      "text_click:sticky_bar:/homes-for-sale/cedarburg-wi",
    ]);
  });

  test("never covers the bottom of the footer", async ({ page }) => {
    test.skip(!isMobile(), "the bar is phone only");
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const bar = await page.getByRole("navigation", { name: chrome.contactBar.label }).boundingBox();
    const footerBottom = await page.locator("footer").evaluate((f) => f.getBoundingClientRect().bottom);
    expect(bar).not.toBeNull();
    expect(footerBottom).toBeLessThanOrEqual(bar!.y + 1);
  });
});

test.describe("Phone line near the top of the city pages", () => {
  for (const town of TOWNS) {
    for (const kind of ["homes-for-sale", "home-value"]) {
      test(`${town}-${kind}`, async ({ page }) => {
        await page.goto(pageAt(`${town}-${kind}`));
        const line = page.locator("p", { hasText: PHONE_LINE.lead });
        await expect(line).toHaveText(`${PHONE_LINE.lead} (262) 483-7932${PHONE_LINE.tail}`);
        await expect(line.getByRole("link")).toHaveAttribute("href", CELL_TEL);
        // Above the page's body copy, so it is near the main action.
        const lineY = (await line.boundingBox())!.y;
        const firstH2Y = (await page.locator("main h2").first().boundingBox())!.y;
        expect(lineY).toBeLessThan(firstH2Y);
      });
    }
  }

  test("is not on the seller guides", async ({ page }) => {
    await page.goto("/guides/selling-an-inherited-house-wisconsin");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(PHONE_LINE.lead)).toHaveCount(0);
  });

  test("a tap is counted with placement city_top", async ({ page }) => {
    const events = await watchContactEvents(page);
    await page.goto("/search/grafton-home-value");
    await page.locator("p", { hasText: PHONE_LINE.lead }).getByRole("link").click();
    await expect.poll(events).toEqual(["call_click:city_top:/search/grafton-home-value"]);
  });
});

test.describe("Homepage", () => {
  test("hero has the year end line under the buttons, above the phone line", async ({ page }) => {
    await page.goto("/");
    // The line shows until content/site/seasonal.ts says it ends.
    test.skip(new Date() >= new Date(seasonal.until), "the seasonal line has ended");
    const line = page.getByText(seasonal.line);
    await expect(line).toBeVisible();
    const phone = page.locator("a[href^='tel:'][data-placement=hero]");
    await expect(phone).toHaveText(home.hero.call);
    await expect(phone).toContainText("(262) 483-7932");
    expect((await line.boundingBox())!.y).toBeLessThan((await phone.boundingBox())!.y);
  });

  test("the hero phone link is counted with placement hero", async ({ page }) => {
    const events = await watchContactEvents(page);
    await page.goto("/");
    await page.locator("a[href^='tel:'][data-placement=hero]").click();
    await expect.poll(events).toEqual(["call_click:hero:/"]);
  });

  // T-147: the strip waited for a real quote, and the RealSatisfied review of
  // the 521 Alta Loma sale is one. Written out, so a change to its words fails here.
  test("shows the RealSatisfied review, linked to the whole review on /reviews", async ({ page }) => {
    await page.goto("/");
    const strip = page.getByRole("region", { name: home.reviews.heading });
    await expect(strip).toBeVisible();
    await expect(strip.locator("blockquote")).toHaveText(
      "“I would highly recommend Anthony to anyone looking for a professional, knowledgeable, and reliable real estate agent. He made the entire experience smooth and stress-free.”",
    );
    await expect(strip.locator("figcaption")).toContainText("Mark Mrozinski, Seller");
    await expect(strip.locator("figcaption")).toContainText("521 Alta Loma Dr, Thiensville, WI 53092");
    const full = strip.getByRole("link", { name: sections.reviewQuote.fullReview });
    await expect(full).toHaveAttribute("href", "/reviews#521-alta-loma");
    expect(await page.content()).not.toMatch(/\[REAL QUOTE|\[FIRST NAME|\[GOOGLE REVIEW/);

    await full.click();
    await expect(page).toHaveURL(/\/reviews#521-alta-loma$/);
    await expect(page.locator('article[id="521-alta-loma"]')).toContainText("Mark Mrozinski");
  });
});

// The printed Marinette County flyers name Jay and Anthony, and point at
// /northwoods, so that page lists both of them (T-087). Every other page has
// one contact, Anthony.
const JAY_EMAIL = "jaystolp@exsellexperts.com";
const JAY_TEL = "tel:+14148072478";
const OFFICE_TEL = "tel:+12628853310";

test.describe("Northwoods lists Jay and Anthony", () => {
  test("both cards, both in the footer, and the we wording", async ({ page }) => {
    await page.goto("/northwoods");
    const team = page.locator("#team");
    await expect(team.getByRole("heading", { name: northwoods.team.heading })).toBeVisible();
    await expect(team.getByRole("img", { name: "Jay Stolp" })).toHaveAttribute("src", "/images/northwoods/jay-headshot.png");
    await expect(team.getByRole("img", { name: "Anthony Stolp" })).toBeVisible();
    await expect(team.getByRole("link", { name: "(414) 807-2478" })).toHaveAttribute("href", JAY_TEL);
    await expect(team.getByRole("link", { name: JAY_EMAIL })).toHaveAttribute("href", `mailto:${JAY_EMAIL}`);
    await expect(team.getByRole("link", { name: "(262) 483-7932" })).toHaveAttribute("href", CELL_TEL);

    const footer = page.locator("footer");
    await expect(footer.getByText(chrome.footer.email.teamHeading, { exact: true })).toBeVisible();
    await expect(footer.getByText(chrome.footer.call.teamHeading, { exact: true })).toBeVisible();
    await expect(footer.getByRole("link", { name: JAY_EMAIL })).toHaveAttribute("href", `mailto:${JAY_EMAIL}`);
    await expect(footer.getByRole("link", { name: chrome.footer.email.address })).toBeVisible();
    await expect(footer.getByRole("link", { name: `${fillSlots(chrome.footer.call.teamMember, { first: "Jay" })} (414) 807-2478` })).toHaveAttribute("href", JAY_TEL);
    await expect(footer.getByRole("link", { name: `${fillSlots(chrome.footer.call.teamMember, { first: "Anthony" })} (262) 483-7932` })).toHaveAttribute("href", CELL_TEL);

    await expect(page.getByRole("link", { name: northwoods.hero.call })).toBeVisible();
    await expect(page.getByRole("link", { name: northwoods.land.cta })).toBeVisible();
    await expect(page.getByText(northwoods.form.intro, { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: northwoods.faq.heading })).toBeVisible();
    for (const { a } of northwoods.faq.items.filter((f) => !f.a.includes("{"))) {
      await expect(page.getByText(a, { exact: true })).toBeVisible();
    }
    await expect(page).toHaveTitle(northwoods.seo.title);
  });

  test("every call, text and email link goes to Jay or Anthony", async ({ page }) => {
    await page.goto("/northwoods");
    const hrefs = (sel: string) => page.locator(sel).evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
    const tels = await hrefs("a[href^='tel:']");
    for (const href of tels) expect([CELL_TEL, JAY_TEL, OFFICE_TEL]).toContain(href);
    expect(tels).toContain(JAY_TEL);
    expect(tels).toContain(CELL_TEL);
    const mails = await hrefs("a[href^='mailto:']");
    // Anthony's address on the page is the one content/site/ gives the footer
    // and the contact form, and the agent profile gives the structured data.
    const anthony = [chrome.footer.email.address, forms.contact.email].map((a) => `mailto:${a}`);
    for (const href of mails) expect([...anthony, `mailto:${JAY_EMAIL}`]).toContain(href);
    expect(mails).toContain(`mailto:${JAY_EMAIL}`);
    expect(mails).toContain(anthony[0]);
  });

  test("the structured data names both, with Anthony on the home page's id", async ({ page }) => {
    const html = await (await page.request.get("/northwoods")).text();
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]);
    const graph = ld["@graph"] as { "@type": string; "@id": string; email?: string; provider?: unknown }[];
    const agents = graph.filter((n) => n["@type"] === "RealEstateAgent");
    expect(agents.map((a) => [a["@id"], a.email])).toEqual([
      ["https://anthonystolp.com/#agent", "anthony@exsellexperts.com"],
      ["https://anthonystolp.com/northwoods#jay", JAY_EMAIL],
    ]);
    const service = graph.find((n) => n["@type"] === "Service")!;
    expect(service.provider).toEqual([
      { "@id": "https://anthonystolp.com/#agent" },
      { "@id": "https://anthonystolp.com/northwoods#jay" },
    ]);
  });
});

test.describe("Every other page has one contact, Anthony", () => {
  for (const path of ["/", "/buy", "/home-value", "/about", "/homes-for-sale/cedarburg-wi"]) {
    test(`${path} has no trace of Jay, and says Email Me`, async ({ page }) => {
      const html = await (await page.request.get(path)).text();
      expect(html).not.toContain("jaystolp@");
      expect(html).not.toMatch(/807[^0-9]*2478/);
      expect(html).not.toContain("jay-headshot");

      await page.goto(path);
      const footer = page.locator("footer");
      await expect(footer.getByText(chrome.footer.email.heading, { exact: true })).toBeVisible();
      await expect(footer.getByText(chrome.footer.call.heading, { exact: true })).toBeVisible();
      await expect(footer.getByText(chrome.footer.email.teamHeading, { exact: true })).toHaveCount(0);
    });
  }
});
