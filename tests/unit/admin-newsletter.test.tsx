import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { fakeSupabase, type FakeSupabase } from "@/test/fake-supabase";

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

const reports = [
  { zip: "53012", month: "2026-12-01", status: "ready", body_html: "<p>Section words.</p>", body_text: "Section words." },
];
beforeEach(() => {
  db = fakeSupabase({ market_reports: reports });
});

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
async function show(params: { issue?: string; zip?: string } = {}) {
  const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve(params) }));
  const frame = /<iframe\b[^>]*>/.exec(html)?.[0] ?? "";
  const doc = /srcDoc="([^"]*)"/i.exec(frame)?.[1];
  return { html, frame, email: doc === undefined ? null : decode(doc) };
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
    db = fakeSupabase({}, { failTables: ["market_reports"] });
    const { html, email } = await show({ zip: "53012" });
    expect(email).toBeNull();
    expect(html).toContain("could not read zip sections");
  });
});
