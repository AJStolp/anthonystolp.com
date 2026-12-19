// The site tracks nothing and loads no tag in a browser driven by automation
// (T-241): track() and Pixels both stop when navigator.webdriver is true, and
// Playwright's browser sets it. So a run never reaches production GA4 or
// tracking_events, whatever server it points at.
//
// A spec that checks what tracking sends says first that the page is a
// person's, and stubs /api/track and blocks the tag loaders itself, as each
// one does. Only against a server on this machine: pointed at a preview or at
// production with PLAYWRIGHT_BASE_URL, the browser stays an automated one, so
// a spec that needs tracking fails there rather than sending anything.

import type { Page } from "@playwright/test";

export function isLocalTarget(baseUrl: string | undefined): boolean {
  if (!baseUrl) return true;
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseUrl).hostname);
  } catch {
    return false;
  }
}

export async function actAsVisitor(page: Page): Promise<void> {
  if (!isLocalTarget(process.env.PLAYWRIGHT_BASE_URL)) return;
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "webdriver", { configurable: true, get: () => false });
  });
}
