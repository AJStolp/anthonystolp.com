import { test, expect } from "@playwright/test";
import { isTestEmail } from "../../src/lib/test-lead";
import { LIVE_SOURCES, liveCampaign, liveEmail, liveQuery, runStamp } from "../live/check";
import { drive, isFinishedLeadPost, type DriveContext } from "../live/forms";

// T-218: the live lead check (tests/live) fills in every form the way a
// visitor does. This runs each of its drivers against the local dev server
// with /api/lead and /api/track answered in the browser, so nothing reaches
// the server: no row, no event, no mail. A copy or markup change that breaks
// a driver fails here, in the QA lanes, rather than on the day of a live run.

const STAMP = runStamp(new Date("2026-12-18T15:30:00Z"));

for (const source of LIVE_SOURCES) {
  test(`the live check's ${source} driver sends the form, marked as a test`, async ({ page }) => {
    const posts: Record<string, unknown>[] = [];
    await page.route("**/api/track", (route) => route.fulfill({ status: 204 }));
    await page.route("**/api/lead", (route) => {
      const request = route.request();
      if (isFinishedLeadPost(request.url(), request.method(), request.postData())) {
        posts.push(JSON.parse(request.postData() ?? "{}"));
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"ok":true,"leadId":"00000000-0000-0000-0000-000000000000","accepted":true,"notificationId":"rehearsal"}',
      });
    });
    const ctx: DriveContext = {
      stamp: STAMP,
      email: liveEmail(STAMP, source),
      query: liveQuery(STAMP),
      // Served by next dev only (src/lib/property-fixtures.ts), and the sold
      // listing the other specs use.
      activeSlug: "e2e-fixture-active",
      soldSlug: "521-alta-loma",
    };

    await drive(page, source, ctx);

    await expect.poll(() => posts.length, { timeout: 15_000 }).toBe(1);
    expect(posts[0]).toMatchObject({ source, email: ctx.email, hp_ref_x7: "" });
    expect(isTestEmail(String(posts[0]!.email))).toBe(true);
    expect(posts[0]!.utm).toMatchObject({ campaign: liveCampaign(STAMP) });
  });
}
