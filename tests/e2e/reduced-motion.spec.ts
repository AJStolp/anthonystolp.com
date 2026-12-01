import { expect, test, type Page } from "@playwright/test";

// T-153: a visitor whose system asks for less motion gets the browser's own
// scrolling, with no Lenis, and the entrance fades never run, so the homepage
// contact form, the service cards and the home value form are fully opaque
// from the first paint, with nothing having to scroll into view first.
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
// /api/track is stubbed: `next dev` reads .env.local, which is the live
// Supabase, and every page load sends a page_view.

const PAGES = [
  { path: "/", fades: [".lead-fade", ".svc-fade"] },
  { path: "/home-value", fades: [".hv-fade"] },
] as const;

/**
 * Wait until React has hydrated each fade element and its effects have had
 * a chance to run. Hydration attaches a `__reactFiber$` key to every host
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

  for (const { path, fades } of PAGES) {
    test(`${path} builds no Lenis`, async ({ page }) => {
      await page.goto(path);
      await settle(page, fades);

      const lenis = await lenisState(page);
      expect(lenis.htmlClasses.filter((c) => c === "lenis" || c.startsWith("lenis-"))).toEqual([]);
      expect(lenis.version).toBeUndefined();
    });

    for (const selector of fades) {
      test(`${path} shows every ${selector} at full opacity in place, without scrolling`, async ({
        page,
      }) => {
        await page.goto(path);
        await settle(page, fades);

        const states = await fadeStates(page, selector);
        expect(states.length).toBeGreaterThan(0);
        for (const state of states) {
          expect(state).toEqual({ style: null, opacity: "1", transform: "none" });
        }
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
      });
    }
  }
});

test.describe("prefers-reduced-motion: no-preference", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  for (const { path, fades } of PAGES) {
    test(`${path} still builds Lenis and runs its entrance fades`, async ({ page }) => {
      await page.goto(path);
      await settle(page, fades);

      const lenis = await lenisState(page);
      expect(lenis.htmlClasses).toContain("lenis");
      expect(lenis.version).toBeDefined();

      for (const selector of fades) {
        const states = await fadeStates(page, selector);
        expect(states.length, selector).toBeGreaterThan(0);
        for (const state of states) {
          expect(state.style, selector).toMatch(/opacity/);
        }
      }
    });
  }
});
