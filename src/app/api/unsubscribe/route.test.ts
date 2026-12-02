import { beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { fakeSupabase, type FakeOptions, type FakeSupabase, type Row } from "@/test/fake-supabase";

// T-184: what a mail app's Unsubscribe button does, and that unsubscribing
// covers one whole person and nobody else. Supabase is an in-memory list.
let db: FakeSupabase;
mock.module("@/lib/supabase-server", () => ({ getSupabase: () => db.client }));
process.env.UNSUBSCRIBE_SECRET = "test-secret";

const route = await import("./route");
const { default: UnsubscribePage } = await import("@/app/unsubscribe/page");
const { applyComplianceFooter } = await import("@/lib/email-compliance");
const { getAgentProfile } = await import("@/lib/agent-profile");

const SOURCE = "market-report-subscribe";
const LID = "11111111-1111-4111-8111-111111111111";
const EARLIER = "2026-11-10T00:00:00Z";

const row = (id: string, email: string | null, over: Row = {}): Row => ({
  id,
  source: SOURCE,
  email,
  unsubscribed_at: null,
  ...over,
});
function seed(rows: Row[], opts: FakeOptions = {}) {
  db = fakeSupabase({ funnel_leads: rows }, opts);
}
beforeEach(() => seed([row(LID, "sam@x.com")]));

const footer = (lid = LID) =>
  applyComplianceFooter({ html: "", text: "", agent: getAgentProfile(), leadId: lid });

// The header's own URL, so a header that points elsewhere fails here.
const headerUrl = (lid = LID) => new URL(footer(lid).headers["List-Unsubscribe"].slice(1, -1));

// What a mail app sends: a form POST with this exact body (RFC 8058).
const oneClick = (lid = LID) =>
  route.POST(
    new Request(headerUrl(lid), {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    }),
  );
const left = () =>
  db.tables.funnel_leads.filter((r) => r.unsubscribed_at !== null).map((r) => r.id);

describe("the mail app's Unsubscribe button", () => {
  test("posts to /api/unsubscribe with the email link's lid and t, and unsubscribes", async () => {
    const { headers, text } = footer();
    const link = new URL(text.match(/Unsubscribe: (\S+)/)![1]);
    expect(link.pathname).toBe("/unsubscribe");
    expect(headerUrl().pathname).toBe("/api/unsubscribe");
    expect(headerUrl().origin).toBe(link.origin);
    expect(headerUrl().search).toBe(link.search);
    expect(headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");

    const res = await oneClick();
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("You’re unsubscribed");
    expect(left()).toEqual([LID]);
  });

  test("a wrong token unsubscribes nobody", async () => {
    const url = headerUrl();
    url.searchParams.set("t", "0".repeat(32));
    expect((await route.POST(new Request(url, { method: "POST" }))).status).toBe(400);
    expect(left()).toEqual([]);
  });

  test("a GET has no handler, and the page the email opens only asks", async () => {
    expect(Object.keys(route)).not.toContain("GET");
    const url = headerUrl();
    const html = renderToStaticMarkup(
      await UnsubscribePage({
        searchParams: Promise.resolve({
          lid: url.searchParams.get("lid")!,
          t: url.searchParams.get("t")!,
        }),
      }),
    ).replaceAll("&amp;", "&");
    expect(html).toContain(`action="${url.pathname}${url.search}" method="POST"`);
    expect(left()).toEqual([]);
  });
});

describe("who is unsubscribed", () => {
  test("every signup row for the person, ignoring case and spaces, and no one else", async () => {
    seed([
      row(LID, "Sam@x.com"),
      row("b", "sam@x.com"),
      row("c", " SAM@X.COM "),
      row("other", "pat@x.com"),
      row("longer", "sam@x.com.au"),
      row("blank", null),
      row("contact", "sam@x.com", { source: "contact-form" }),
    ]);
    expect((await oneClick()).status).toBe(200);
    expect(left()).toEqual([LID, "b", "c"]);
  });

  // For each address, others it would also match as a wildcard.
  for (const [email, upper, lookalikes] of [
    ["a_b@x.com", "A_B@x.com", ["axb@x.com", "a.b@x.com"]],
    ["a%b@x.com", "A%B@x.com", ["ab@x.com", "azzb@x.com"]],
    ["a*b@x.com", "A*B@x.com", ["ab@x.com", "azzb@x.com"]],
  ] as const) {
    test(`${email} is matched letter for letter, not as a wildcard`, async () => {
      seed([
        row(LID, email),
        row("same", upper),
        ...lookalikes.map((l) => row(`lookalike-${l}`, l)),
      ]);
      expect((await oneClick()).status).toBe(200);
      expect(left()).toEqual([LID, "same"]);
    });
  }

  test("finds a row past the first 1000", async () => {
    const id = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    seed([
      row(LID, "sam@x.com"),
      ...Array.from({ length: 1200 }, (_, i) => row(id(i), `p${i}@x.com`)),
      row(id(1200), "SAM@x.com"),
    ]);
    expect((await oneClick()).status).toBe(200);
    expect(left()).toEqual([LID, id(1200)]);
  });

  test("a row with no email unsubscribes only itself", async () => {
    seed([row(LID, null), row("blank", null), row("empty", "")]);
    expect((await oneClick()).status).toBe(200);
    expect(left()).toEqual([LID]);
  });

  for (const email of ["sam@x.com", null]) {
    test(`clicking again keeps the first date (email: ${email})`, async () => {
      seed([row(LID, email, { unsubscribed_at: EARLIER })]);
      expect((await oneClick()).status).toBe(200);
      expect(db.tables.funnel_leads[0].unsubscribed_at).toBe(EARLIER);
    });
  }

  test("clicking again covers a row added since in another case", async () => {
    seed([row(LID, "sam@x.com", { unsubscribed_at: EARLIER }), row("new", "SAM@x.com")]);
    expect((await oneClick()).status).toBe(200);
    expect(left()).toEqual([LID, "new"]);
    expect(db.tables.funnel_leads[0].unsubscribed_at).toBe(EARLIER);
  });
});

describe("when the database fails", () => {
  for (const [step, op, email] of [
    ["lead lookup", "funnel_leads:select:maybeSingle", "sam@x.com"],
    ["subscriptions lookup", "funnel_leads:select:many", "sam@x.com"],
    ["update", "funnel_leads:update", "sam@x.com"],
    ["update of a row with no email", "funnel_leads:update", null],
  ] as const) {
    test(`a failed ${step} is an error page, and nobody is unsubscribed`, async () => {
      const logged = spyOn(console, "error").mockImplementation(() => {});
      try {
        seed([row(LID, email)], { failOps: new Set([op]) });
        const res = await oneClick();
        expect(res.status).toBe(500);
        const html = await res.text();
        expect(html).toContain("We could not unsubscribe you");
        expect(html).not.toContain("You’re unsubscribed");
        expect(html).not.toContain("—");
        expect(left()).toEqual([]);
        expect(logged).toHaveBeenCalledTimes(1);
      } finally {
        logged.mockRestore();
      }
    });
  }
});
