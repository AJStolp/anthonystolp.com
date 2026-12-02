import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { fakeSupabase, type FakeSupabase, type Row } from "@/test/fake-supabase";

// T-115: /admin/newsletter shows the email a subscriber would get, with no
// Resend anywhere near it.
let db: FakeSupabase;
mock.module("@/lib/supabase-server", () => ({ getSupabase: () => db.client }));
const env = { ...process.env };
process.env.UNSUBSCRIBE_SECRET = "test-secret";
afterAll(() => {
  process.env = env;
});

const { default: Page, metadata } = await import("@/app/admin/newsletter/page");
const { proxy, config } = await import("@/proxy");
const { NextRequest } = await import("next/server");

// Fake numbers.
const section = (over: Row = {}): Row => ({
  issue_slug: "2026-12",
  zip: "53012",
  first_day: "2026-10-01",
  last_day: "2026-10-31",
  homes_sold: 11,
  median_price: 111111,
  supply: 1.1,
  supply_kind: "months_of_supply",
  days_on_market: 11,
  days_on_market_kind: "average",
  last_year_homes_sold: null,
  last_year_median_price: null,
  last_year_supply: null,
  last_year_days_on_market: null,
  revision: "r1",
  approved_at: "2026-11-30T00:00:00Z",
  ...over,
});
beforeEach(() => {
  db = fakeSupabase({ newsletter_zip_sections: [section()] });
});

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
async function show(params: { issue?: string; zip?: string } = {}) {
  const page = await Page({ searchParams: Promise.resolve(params) });
  const html = renderToStaticMarkup(
    <AppRouterContext.Provider value={{} as AppRouterInstance}>{page}</AppRouterContext.Provider>,
  );
  const frames = html.match(/<iframe\b[^>]*>/g) ?? [];
  const frame = frames.find((f) => f.includes("Email preview")) ?? "";
  const doc = /srcDoc="([^"]*)"/i.exec(frame)?.[1];
  return { html, frames, frame, email: doc === undefined ? null : decode(doc) };
}

describe("/admin/newsletter", () => {
  test("is noindex, and the proxy sends a visitor with no session to the login", async () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(config.matcher).toContain("/admin/:path*");
    const res = await proxy(new NextRequest("http://localhost:3000/admin/newsletter"));
    expect(res.headers.get("location")).toContain("/admin/login");
  });

  test("previews the whole email for no zip", async () => {
    const { email, html } = await show({ issue: "2026-12" });
    expect(email).toContain("103 homes");
    expect(email).toContain("Unsubscribe");
    expect(email).not.toContain("Your zip");
    expect(html).toContain("Send test to me");
    expect(html).toContain("SEND 2026-12");
  });

  test("previews a chosen zip's section, and says when there is none", async () => {
    expect((await show({ zip: "53012" })).email).toContain("Your zip: Cedarburg (53012)");
    const none = await show({ zip: "53024" });
    expect(none.email).not.toContain("Your zip");
    expect(none.html).toContain("Grafton (53024) has no approved section for 2026-12");
  });

  test("the preview runs no scripts or forms", async () => {
    expect((await show()).frame).toContain('sandbox=""');
  });

  test("Send to all starts disabled, until the phrase is typed", async () => {
    const button = /<button[^>]*>Send to all<\/button>/.exec((await show()).html)?.[0];
    expect(button).toContain('disabled=""');
  });

  test("says why when the preview cannot be built", async () => {
    db = fakeSupabase({}, { failTables: ["newsletter_zip_sections"] });
    const { html, email } = await show({ zip: "53012" });
    expect(email).toBeNull();
    expect(html).toContain("The preview could not be built: could not read zip sections");
  });

  // T-186.
  test("offers the two newsletter zips and no others", async () => {
    const { html } = await show();
    const select = /<select id="zip"[\s\S]*?<\/select>/.exec(html)![0];
    expect([...select.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1])).toEqual(["", "53012", "53024"]);
    expect((await show({ zip: "53092" })).html).not.toContain("53092");
  });

  test("an issue that does not exist yet can have numbers entered, and nothing sent", async () => {
    const { html, email } = await show({ issue: "2027-01" });
    expect(html).toContain("Zip numbers for 2027-01");
    expect(html).toContain("Save Cedarburg (53012)");
    expect(html).toContain("Save Grafton (53024)");
    expect(html.match(/Nothing saved for 2027-01 yet/g)).toHaveLength(2);
    expect(email).toBeNull();
    expect(html).not.toContain("Send to all");
    expect(html).not.toContain('role="alert"');
  });

  test("shows the newest issue when the one asked for is not a month", async () => {
    for (const issue of ["2027-13", "nonsense", ""]) {
      expect((await show({ issue })).html).toContain("Zip numbers for 2026-12");
    }
  });

  test("unapproved numbers have a preview of what would be sent and an Approve, and are not in the email", async () => {
    const row = section({ approved_at: null });
    db = fakeSupabase({ newsletter_zip_sections: [row] });
    const { html, frames, email } = await show({ zip: "53012" });
    expect(email).not.toContain("Your zip");
    const preview = decode(frames.find((f) => f.includes("Section preview, Cedarburg"))!);
    expect(preview).toContain("$111,111");
    expect(html).toContain("Approve Cedarburg (53012)");
    expect(html).not.toContain("Approve Grafton");

    // Once approved, the email has the previewed section, tag for tag.
    db = fakeSupabase({ newsletter_zip_sections: [{ ...row, approved_at: "2026-11-30T00:00:00Z" }] });
    const after = await show({ zip: "53012" });
    const start = preview.indexOf("<h2");
    const sectionHtml = preview.slice(start, preview.lastIndexOf("</div></div>") + 6);
    expect(sectionHtml).toContain("Based on information from Metro MLS");
    expect(after.email).toContain(sectionHtml);
    expect(after.html).not.toContain("Approve Cedarburg");
  });

  test("the rest of the page still works when the zip numbers cannot be loaded", async () => {
    db = fakeSupabase({}, { failTables: ["newsletter_zip_sections"] });
    const { html, email } = await show();
    expect(email).toContain("103 homes");
    expect(html).toContain("The zip numbers could not be loaded");
    expect(html).not.toContain("Save Cedarburg");
  });
});
