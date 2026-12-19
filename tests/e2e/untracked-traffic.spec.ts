import { test, expect, type Page } from "@playwright/test";
import { actAsVisitor } from "./visitor";

// T-241: no event and no tag on /admin or /api, and none from an automated
// browser, so the reports count visitors. /api/track is answered here and
// recorded, so nothing reaches a server; and every request to Google, Meta or
// Ahrefs is aborted, should a tag try.
//
// The suite's server runs with every tag id empty (playwright.config.ts), so
// on it no tag would load anywhere. These specs check the page has neither the
// loader nor the snippet nor window.gtag; that the gate holds with an id set
// is src/components/Pixels.test.ts.

const TAG_HOSTS = /googletagmanager\.com|google-analytics\.com|connect\.facebook\.net|analytics\.ahrefs\.com/;

async function watch(page: Page) {
  const tracked: string[] = [];
  const tagRequests: string[] = [];
  await page.route("**/api/track", (route) => {
    tracked.push(route.request().postData() ?? "");
    return route.fulfill({ status: 204 });
  });
  await page.route(TAG_HOSTS, (route) => {
    tagRequests.push(route.request().url());
    return route.abort();
  });
  return { tracked, tagRequests };
}

// TrackingInit's first effect mints the visitor cookie on every page, tracked
// or not, so once it is set the page has hydrated and any event would be sent.
async function gotoHydrated(page: Page, path: string) {
  await page.goto(path);
  await page.waitForFunction(() => document.cookie.includes("anthonystolp_vid="));
  // An event is sent from an effect right after; give one the time to leave.
  await page.waitForTimeout(750);
}

async function tagsOnPage(page: Page) {
  return page.evaluate(() => ({
    loader: document.querySelectorAll('script[src*="googletagmanager.com"]').length,
    snippet: document.querySelectorAll("#gtag-init, #meta-pixel, #ahrefs-analytics").length,
    gtag: typeof (window as unknown as { gtag?: unknown }).gtag,
  }));
}

test.describe("Admin pages are never tracked", () => {
  test("no /api/track request and no gtag on /admin, in a person's browser", async ({ page }) => {
    await actAsVisitor(page);
    const { tracked, tagRequests } = await watch(page);

    for (const path of ["/admin/login", "/admin/leads", "/admin/device"]) {
      await gotoHydrated(page, path);
      // Without a session the admin pages send you to the login page, which is
      // /admin too.
      expect(new URL(page.url()).pathname).toMatch(/^\/admin/);
      expect(await tagsOnPage(page)).toEqual({ loader: 0, snippet: 0, gtag: "undefined" });
    }
    expect(tracked).toEqual([]);
    expect(tagRequests).toEqual([]);

    // The same browser on a public page is tracked, so the silence above is
    // the admin rule and not a stub that never fires.
    const pageView = page.waitForRequest((r) => r.url().endsWith("/api/track"));
    await page.goto("/sell");
    expect((await pageView).postData()).toContain('"page_view"');
  });
});

test.describe("An automated browser is never tracked", () => {
  test("no /api/track request and no tag on a public page", async ({ page }) => {
    const { tracked, tagRequests } = await watch(page);
    expect(await page.evaluate(() => navigator.webdriver)).toBe(true);

    for (const path of ["/", "/sell"]) {
      await gotoHydrated(page, path);
      expect(await tagsOnPage(page)).toEqual({ loader: 0, snippet: 0, gtag: "undefined" });
    }
    expect(tracked).toEqual([]);
    expect(tagRequests).toEqual([]);
  });
});
