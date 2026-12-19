import { expect, test, type Page } from "@playwright/test";
import { homeValue } from "./copy/buy-home-value-about";
import { testEmail } from "./test-email";

// T-153: a visitor whose system asks for less motion gets the browser's own
// scrolling, with no Lenis, and the entrance animations never run, so the
// homepage contact form, the service cards and the home value confirmation
// are fully opaque and in place from the first paint, with nothing having to
// scroll into view first. (The contact form's entrance only slides, T-168.)
//
// Every assertion under reduce ("no lenis class", "opacity 1") is also true
// before React hydrates, so each test first waits for the page's client code
// to have run (settle, below) and then reads the DOM once, without retrying.
// The no-preference cases read after the same wait and expect Lenis and the
// tweens to be there, which is what shows the wait is long enough to see them.
//
// A fade element is checked for having no inline style at all. GSAP always
// writes one, even once a tween has finished at opacity 1, and these elements
// carry none of their own, so this stays red if a tween runs at any point.
//
// /home-value's fades are on the confirmation it shows after a submit, not on
// the form: while BNDRYIQ_LIVE is false (src/lib/home-value.ts) the page
// renders the inline address form, which has no .hv-fade, and the funnel's
// fade effect reruns on `submitted` to reach the confirmation. So that page is
// submitted first, against a stubbed /api/lead.
//
// /api/track and /api/lead are stubbed: `next dev` reads .env.local, which is
// the live Supabase, and every page load sends a page_view.

/**
 * Wait until React has hydrated each matched element and its effects have
 * had a chance to run. Hydration attaches a `__reactFiber$` key to every host
 * element; the passive effects of that commit, where Lenis and GSAP start,
 * are flushed before the second animation frame after it.
 */
async function settle(page: Page, selectors: readonly string[]) {
  for (const selector of selectors) {
    await page.waitForFunction((sel) => {
      const el = document.querySelector(sel);
      return !!el && Object.keys(el).some((k) => k.startsWith("__reactFiber$"));
    }, selector);
  }
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

async function openHome(page: Page) {
  await page.goto("/");
  await settle(page, [".lead-fade", ".svc-fade"]);
}

/** The home value form, hydrated, before anything is typed into it. */
async function openHomeValue(page: Page) {
  await page.goto("/home-value");
  await settle(page, ['input[autocomplete="street-address"]']);
}

/** The home value confirmation, after a submit the stub accepts. */
async function submitHomeValue(page: Page) {
  await page.route("**/api/lead", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true,"accepted":true}' }),
  );
  await openHomeValue(page);
  // The form's words are in content/pages/home-value.ts (T-211).
  const form = homeValue.form;
  await page.getByLabel(form.fields.address).fill("123 Main St Cedarburg");
  await page.getByLabel(form.fields.name, { exact: true }).fill("Reduced Motion");
  await page.getByLabel(form.fields.email, { exact: true }).first().fill(testEmail("reduced-motion"));
  await page.getByLabel(form.fields.timeframe).selectOption("1-3mo");
  await page.getByLabel(/i agree to the terms/i).first().check();
  await page.getByRole("button", { name: form.buttons.ask }).click();
  await expect(page.getByRole("heading", { name: form.done.heading[0] })).toBeVisible();
  await settle(page, [".hv-fade"]);
}

const PAGES = [
  { path: "/", open: openHome, reach: openHome, fades: [".lead-fade", ".svc-fade"], atTop: true },
  {
    path: "/home-value",
    open: openHomeValue,
    reach: submitHomeValue,
    fades: [".hv-fade"],
    // Filling the form scrolls the page to it, so the position says nothing.
    atTop: false,
  },
] as const;

/**
 * What each entrance tween writes inline. The homepage contact form only
 * slides, never fades, so a jump to #contact cannot land on a blank band
 * (T-168); the others still fade in.
 */
const TWEENED: Record<string, RegExp> = {
  ".lead-fade": /transform/,
  ".svc-fade": /opacity/,
  ".hv-fade": /opacity/,
};

async function lenisState(page: Page) {
  return page.evaluate(() => ({
    htmlClasses: Array.from(document.documentElement.classList),
    // Lenis's constructor sets this, so it is defined once one was built.
    version: (window as unknown as { lenisVersion?: string }).lenisVersion,
  }));
}

async function fadeStates(page: Page, selector: string) {
  return page.$$eval(selector, (els) =>
    els.map((el) => {
      const cs = getComputedStyle(el);
      return {
        style: el.getAttribute("style"),
        opacity: cs.opacity,
        transform: cs.transform,
      };
    }),
  );
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/track", (r) => r.fulfill({ status: 204 }));
});

test.describe("prefers-reduced-motion: reduce", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  for (const { path, open, reach, fades, atTop } of PAGES) {
    test(`${path} builds no Lenis`, async ({ page }) => {
      await open(page);

      const lenis = await lenisState(page);
      expect(lenis.htmlClasses.filter((c) => c === "lenis" || c.startsWith("lenis-"))).toEqual([]);
      expect(lenis.version).toBeUndefined();
    });

    for (const selector of fades) {
      test(`${path} shows every ${selector} at full opacity in place`, async ({ page }) => {
        await reach(page);

        const states = await fadeStates(page, selector);
        expect(states.length).toBeGreaterThan(0);
        for (const state of states) {
          expect(state).toEqual({ style: null, opacity: "1", transform: "none" });
        }
        if (atTop) expect(await page.evaluate(() => window.scrollY)).toBe(0);
      });
    }
  }
});

test.describe("prefers-reduced-motion: no-preference", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  for (const { path, reach, fades } of PAGES) {
    test(`${path} still builds Lenis and runs its entrance fades`, async ({ page }) => {
      await reach(page);

      const lenis = await lenisState(page);
      expect(lenis.htmlClasses).toContain("lenis");
      expect(lenis.version).toBeDefined();

      for (const selector of fades) {
        const states = await fadeStates(page, selector);
        expect(states.length, selector).toBeGreaterThan(0);
        for (const state of states) {
          expect(state.style, selector).toMatch(TWEENED[selector]);
        }
      }
    });
  }
});
