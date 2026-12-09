import { expect, test, type Page } from "@playwright/test";
import { chrome, navLabel } from "./site-copy";

// T-168: the homepage #contact section is ink, and its heading, intro, phone
// and form are all .lead-fade. However a visitor arrives there (Contact in
// the nav, a fresh /#contact, a fast jump), the copy and fields are visible
// on arrival, without a further scroll. The entrance may slide them but never
// leaves them transparent. Under reduced motion they are not animated at all.
//
// Each check first waits for the page's client code to have run (settle, the
// same wait as tests/e2e/reduced-motion.spec.ts) so GSAP has installed its
// tween, then reads the DOM once, without retrying: a retry would wait for a
// late trigger and hide exactly the gap this file is about.
//
// /api/track is stubbed: `next dev` reads .env.local, which is the live
// Supabase, and every page load sends a page_view.

const isMobile = () => test.info().project.name.includes("mobile");

async function settle(page: Page) {
  await page.waitForFunction(() => {
    const el = document.querySelector(".lead-fade");
    return !!el && Object.keys(el).some((k) => k.startsWith("__reactFiber$"));
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

/** Every .lead-fade as its computed opacity, inline style and transform. */
async function fades(page: Page) {
  return page.$$eval(".lead-fade", (els) =>
    els.map((el) => {
      const cs = getComputedStyle(el);
      return { opacity: cs.opacity, style: el.getAttribute("style"), transform: cs.transform };
    }),
  );
}

async function expectContactShowing(page: Page) {
  await settle(page);
  const states = await fades(page);
  expect(states.length).toBeGreaterThan(0);
  for (const state of states) expect(state.opacity).toBe("1");
  await expect(
    page.locator("#contact").getByRole("heading", { name: /tell me what you.re planning/i }),
  ).toBeInViewport();
}

async function clickNavContact(page: Page) {
  const header = page.getByRole("banner");
  if (isMobile()) {
    await header.getByRole("button", { name: chrome.nav.openMenu }).click();
    await page.locator("#mobile-nav").getByRole("link", { name: navLabel("/#contact"), exact: true }).click();
  } else {
    await header.getByRole("link", { name: navLabel("/#contact"), exact: true }).click();
  }
  await expect(page).toHaveURL(/#contact$/);
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/track", (r) => r.fulfill({ status: 204 }));
});

test.describe("arriving at #contact, prefers-reduced-motion: no-preference", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("a fresh /#contact shows the form", async ({ page }) => {
    await page.goto("/#contact");
    await expectContactShowing(page);
  });

  test("Contact in the nav on / shows the form", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    await clickNavContact(page);
    await expectContactShowing(page);
  });

  test("a jump straight to the section shows the form", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    await page.evaluate(() =>
      window.scrollTo({ top: document.getElementById("contact")!.offsetTop, behavior: "instant" }),
    );
    await expectContactShowing(page);
  });
});

test.describe("arriving at #contact, prefers-reduced-motion: reduce", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("a fresh /#contact shows the form, unanimated", async ({ page }) => {
    await page.goto("/#contact");
    await expectContactShowing(page);
    for (const state of await fades(page)) {
      expect(state).toEqual({ opacity: "1", style: null, transform: "none" });
    }
  });
});
