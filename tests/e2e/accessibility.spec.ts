import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Result } from "axe-core";

// The accessibility lane: axe-core against the rendered pages, tagged to
// WCAG 2.2 AA, which is what headspace's `gates.yml` says this lane must
// prove. It runs on both device projects, because the mobile nav collapses
// behind a hamburger and that is where keyboard and label problems hide.
//
// Only the public pages are scanned. Everything under /admin is behind a login
// this suite spends rate-limited attempts on, and /property and /search are
// dynamic slugs whose content comes from Supabase rows a local run has no
// guarantee of holding.
//
// axe reports what it can prove from the DOM and stays quiet about the rest,
// so this finding nothing would not mean the page is accessible to a person.
// It would mean nothing machine-checkable is wrong.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const PAGES = [
  ["the home page", "/"],
  ["the buyer page", "/buy"],
  ["about", "/about"],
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
