import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Result } from "axe-core";
import { chrome, navLabel } from "./site-copy";

// The accessibility lane: axe-core against the rendered pages, tagged to
// WCAG 2.2 AA, which is what headspace's `gates.yml` says this lane must
// prove. It runs on both device projects, because the mobile nav collapses
// behind a hamburger and that is where keyboard and label problems hide.
//
// Only the public pages are scanned. Everything under /admin is behind a login
// this suite spends rate-limited attempts on. /search and /property are dynamic
// slugs read from Supabase, so each is scanned on one row the other specs
// already rely on: cedarburg-home-value and 521-alta-loma.
//
// axe reports what it can prove from the DOM and stays quiet about the rest,
// so this finding nothing would not mean the page is accessible to a person.
// It would mean nothing machine-checkable is wrong.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const PAGES = [
  ["the home page", "/"],
  ["the buyer page", "/buy"],
  ["the seller page", "/sell"],
  ["about", "/about"],
  ["client reviews", "/reviews"],
  ["the digital card", "/card"],
  ["privacy", "/privacy"],
  ["terms", "/terms"],
  ["fair housing", "/fair-housing"],
  ["unsubscribe", "/unsubscribe"],
  ["northwoods", "/northwoods"],
  ["the blog", "/blog"],
  ["the newsletter archive", "/newsletter"],
  ["a newsletter issue", "/newsletter/2026-12"],
  ["the newsletter confirmation", "/newsletter/confirmed"],
  ["the home value form", "/home-value"],
  ["a home value city page", "/search/cedarburg-home-value"],
  ["a property page", "/property/521-alta-loma"],
] as const;

// WCAG 2.2 AA: 4.5:1 for body text, 3:1 for large text. axe already knows
// which a node is and reports the threshold it applied, so read that rather
// than deciding here what counts as large.
type ContrastData = { contrastRatio?: number; expectedContrastRatio?: string };

/**
 * axe puts a contrast result it could not be sure about into `incomplete`
 * rather than `violations` — a background it could not resolve, text over an
 * image. Most of those are genuinely unknowable and saying so is right. But
 * when it did measure a ratio and that ratio is below the threshold it
 * applied, the failure is known and only the confidence is not. Reading
 * `violations` alone hides those behind a short label.
 */
function measuredContrastFailures(incomplete: Result[]): Result[] {
  const out: Result[] = [];
  for (const rule of incomplete) {
    if (rule.id !== "color-contrast") continue;
    const nodes = rule.nodes.filter((node) =>
      [...node.any, ...node.all, ...node.none].some((check) => {
        const data = check.data as ContrastData | undefined;
        const got = data?.contrastRatio;
        const want = parseFloat(data?.expectedContrastRatio ?? "");
        // axe writes 0 when it measured nothing, as for text over a photo.
        // That is the unknowable case above, not a ratio of zero, so a page
        // with a photo hero proves its contrast another way, as the Northwoods
        // page did by sampling the rendered pixels behind each line.
        return typeof got === "number" && got > 0 && !Number.isNaN(want) && got < want;
      }),
    );
    if (nodes.length) out.push({ ...rule, nodes });
  }
  return out;
}

function describe(rules: Result[]): string[] {
  // The default message is an object dump, which says nothing in a lane
  // artifact. Name the rule, how many nodes it hit, and one selector.
  return rules.map(
    (rule) =>
      `${rule.id} (${rule.impact}): ${rule.help}\n` +
      `  ${rule.nodes.length} element(s), e.g. ${rule.nodes[0]?.target.join(" ")}\n` +
      `  ${rule.helpUrl}`,
  );
}

for (const [name, path] of PAGES) {
  test(`${name} has no WCAG 2.2 AA violations`, async ({ page }) => {
    await page.goto(path, { waitUntil: "domcontentloaded" });

    // GSAP and Lenis animate content in, and an element mid-tween reports a
    // contrast ratio it will not have once it lands. Wait for the page to
    // settle rather than scanning a frame of an animation.
    await page.waitForLoadState("networkidle");

    const { violations, incomplete } = await new AxeBuilder({ page })
      .withTags([...TAGS])
      .analyze();

    const failures = [...violations, ...measuredContrastFailures(incomplete)];
    const said = describe(failures);
    expect(said, `${path}\n\n${said.join("\n\n")}`).toEqual([]);
  });
}

// WCAG 2.4.1, Bypass Blocks (T-151). Every public page renders through
// src/components/PublicShell.tsx: a skip link, the header, `<main id="main">`
// for the page's own content, then the footer. Before that, most pages put the
// nav inside main, so "Skip to content" landed at the top of the nav, and
// about, the legal pages, unsubscribe and property pages had no skip link.
//
// This drives it the way a keyboard user does. /search and /property read
// Supabase; 521-alta-loma and cedarburg-home-value are the rows the other specs
// already rely on. Unsubscribe carries a placeholder link so its page has a
// button inside main to Tab to; loading it does not unsubscribe anybody.
const SHELL_PAGES = [
  ["the home page", "/"],
  ["buy", "/buy"],
  ["the home value form", "/home-value"],
  ["northwoods", "/northwoods"],
  ["about", "/about"],
  ["reviews", "/reviews"],
  ["privacy", "/privacy"],
  ["terms", "/terms"],
  ["fair housing", "/fair-housing"],
  ["unsubscribe", "/unsubscribe?lid=e2e-skip-link&t=e2e-skip-link"],
  ["the blog", "/blog"],
  ["a blog post", "/blog/cedarburg-market-nov-2026"],
  ["the newsletter archive", "/newsletter"],
  ["a newsletter issue", "/newsletter/2026-12"],
  ["newsletter confirmed", "/newsletter/confirmed"],
  ["a search page", "/search/cedarburg-home-value"],
  ["a property page", "/property/521-alta-loma"],
] as const;

for (const [name, path] of SHELL_PAGES) {
  test(`${name}: Skip to content skips the header`, async ({ page }) => {
    await page.goto(path, { waitUntil: "load" });

    // The first Tab reaches the skip link.
    await page.keyboard.press("Tab");
    const skip = page.locator("a.skip-link");
    await expect(skip).toBeFocused();
    await expect(skip).toHaveAttribute("href", "#main");

    // One target, holding the page and none of the chrome around it.
    const main = page.locator("#main");
    await expect(main).toHaveCount(1);
    await expect(main.locator("header, nav, footer")).toHaveCount(0);

    // Following the link puts focus in main, and the next Tab starts from the
    // content rather than from the nav.
    await page.keyboard.press("Enter");
    await expect(main).toBeFocused();
    await page.keyboard.press("Tab");
    const landed = await page.evaluate(() => {
      const el = document.activeElement;
      const target = document.getElementById("main");
      return {
        insideMain: !!el && el !== target && !!target?.contains(el),
        insideHeader: !!el?.closest("header"),
      };
    });
    expect(landed).toEqual({ insideMain: true, insideHeader: false });
  });
}

// T-157. Below lg the header's links collapse behind a menu button, and that
// menu has to work from a keyboard: the button names what it will do and the
// panel it controls, opening puts focus on the first link, Escape or a link
// closes it and hands focus back to the button, and while it is open the page
// behind can be neither reached nor scrolled. The header also stays on screen
// below lg, where it used to slide away on any scroll down.
//
// From lg up there is no menu, and the header still hides on a scroll down,
// except while it holds focus or for a visitor who asks for less motion. The
// desktop test that sees it hide is what shows the "stays" tests can fail.

const LG = 1024;

/** Wait until the header has hydrated and its effects have run. */
async function navReady(page: import("@playwright/test").Page) {
  await page.waitForFunction(() => {
    const el = document.querySelector('header button[aria-controls="mobile-nav"]');
    return !!el && Object.keys(el).some((k) => k.startsWith("__reactFiber$"));
  });
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
}

/** Scroll well down the page and give the header time to react and settle. */
async function scrollDown(page: import("@playwright/test").Page) {
  await page.evaluate(() => window.scrollTo(0, 1200));
  await page.waitForFunction(() => window.scrollY >= 1000);
  // One frame for the scroll handler, then the 300 ms transition.
  await page.waitForTimeout(600);
}

test.describe("The mobile menu works from a keyboard", () => {
  test.beforeEach(async ({ page, viewport }) => {
    test.skip((viewport?.width ?? 0) >= LG, "the menu exists below lg only");
    await page.goto("/", { waitUntil: "load" });
    await navReady(page);
  });

  test("the menu button names its state and the panel it controls", async ({ page }) => {
    const button = page.locator('header button[aria-controls="mobile-nav"]');
    const panel = page.locator("#mobile-nav");
    await expect(button).toHaveAccessibleName(chrome.nav.openMenu);
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toHaveCount(1);
    await expect(panel).toBeHidden();

    await button.click();
    await expect(button).toHaveAccessibleName(chrome.nav.closeMenu);
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(panel).toBeVisible();
  });

  test("opening the menu puts focus on its first link", async ({ page }) => {
    await page.getByRole("button", { name: chrome.nav.openMenu }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#mobile-nav a").first()).toBeFocused();
  });

  test("Escape closes the menu and focus goes back to the button", async ({ page }) => {
    const button = page.locator('header button[aria-controls="mobile-nav"]');
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#mobile-nav a").first()).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.locator("#mobile-nav")).toBeHidden();
    await expect(button).toBeFocused();
    await expect(button).toHaveAccessibleName(chrome.nav.openMenu);
  });

  test("picking a link closes the menu and focus goes back to the button", async ({ page }) => {
    const button = page.locator('header button[aria-controls="mobile-nav"]');
    await button.click();
    await page.locator("#mobile-nav").getByRole("link", { name: navLabel("/#contact") }).click();
    await expect(page.locator("#mobile-nav")).toBeHidden();
    await expect(button).toBeFocused();
    await expect(page.locator("#main")).not.toHaveAttribute("inert");
    await expect(page.locator("#contact")).toBeInViewport();
  });

  test("while the menu is open the page behind is inert and does not scroll", async ({ page }) => {
    const main = page.locator("#main");
    const footer = page.locator("footer").first();
    await page.getByRole("button", { name: chrome.nav.openMenu }).click();
    await expect(main).toHaveAttribute("inert", "");
    await expect(footer).toHaveAttribute("inert", "");

    // Tab past the last link: focus must not land anywhere in the page behind.
    await page.locator("#mobile-nav a").last().focus();
    await page.keyboard.press("Tab");
    const inMain = await page.evaluate(
      () => !!document.getElementById("main")?.contains(document.activeElement),
    );
    expect(inMain).toBe(false);

    // A wheel over the page does not move it.
    const y = await page.evaluate(() => window.scrollY);
    await page.mouse.move(200, 600);
    await page.mouse.wheel(0, 800);
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => window.scrollY)).toBe(y);

    // Closed, it is all back, and the same wheel does scroll.
    await page.keyboard.press("Escape");
    await expect(main).not.toHaveAttribute("inert");
    await expect(footer).not.toHaveAttribute("inert");
    await page.mouse.wheel(0, 800);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y);
  });

  test("widening the window to lg closes the menu and frees the page", async ({ page }) => {
    await page.getByRole("button", { name: chrome.nav.openMenu }).click();
    await expect(page.locator("#main")).toHaveAttribute("inert", "");
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.locator("#main")).not.toHaveAttribute("inert");
    await expect(
      page.locator('header button[aria-controls="mobile-nav"]'),
    ).toHaveAttribute("aria-expanded", "false");
  });

  test("the header stays in view after scrolling down", async ({ page }) => {
    await scrollDown(page);
    await expect(page.locator("header").first()).toBeInViewport({ ratio: 1 });
  });
});

test.describe("The desktop header hides on scroll down, unless it should not", () => {
  test.beforeEach(async ({ viewport }) => {
    test.skip((viewport?.width ?? 0) < LG, "the header hides from lg up only");
  });

  test("it hides on a scroll down", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    await navReady(page);
    await scrollDown(page);
    await expect(page.locator("header").first()).not.toBeInViewport();
  });

  test("it comes back and stays while it holds focus", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    await navReady(page);
    await scrollDown(page);
    const header = page.locator("header").first();
    await expect(header).not.toBeInViewport();

    await header.getByRole("link", { name: navLabel("/buy"), exact: true }).focus();
    await expect(header).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => window.scrollTo(0, 2400));
    await page.waitForTimeout(600);
    await expect(header).toBeInViewport({ ratio: 1 });
  });

  test("it stays for a visitor who asks for less motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "load" });
    await navReady(page);
    await scrollDown(page);
    await expect(page.locator("header").first()).toBeInViewport({ ratio: 1 });
  });
});
