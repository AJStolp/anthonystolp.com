import { beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { fakeSupabase, type FakeSupabase } from "@/test/fake-supabase";

// T-113: the confirm link in the River Report confirm email, and the
// unsubscribe link it must never be mistaken for. Resend is replaced (bun
// loads the live key from .env.local) and Supabase is an in-memory list.
const sent: Record<string, unknown>[] = [];
mock.module("resend", () => ({
  Resend: class {
    emails = {
      send: async (msg: Record<string, unknown>) => {
        sent.push(msg);
        return { data: { id: "test" }, error: null };
      },
    };
  },
}));
let db: FakeSupabase;
mock.module("@/lib/supabase-server", () => ({ getSupabase: () => db.client }));
// after() work is held here, and a test that needs it runs it with flush().
const deferred: (() => Promise<unknown> | unknown)[] = [];
const nextServer = await import("next/server");
mock.module("next/server", () => ({
  ...nextServer,
  after: (fn: () => Promise<unknown> | unknown) => {
    deferred.push(fn);
  },
}));
async function flush() {
  while (deferred.length) await deferred.shift()!();
}

process.env.UNSUBSCRIBE_SECRET = "test-secret";
process.env.RESEND_API_KEY = "re_test";
process.env.NEWSLETTER_RESEND_API_KEY = "re_news";
process.env.NEWSLETTER_FROM_EMAIL = "anthony@news.anthonystolp.com";

const { GET } = await import("./route");
const { POST: unsubscribe } = await import("../../unsubscribe/route");
const { confirmToken } = await import("@/lib/newsletter-mail");
const { unsubscribeToken } = await import("@/lib/email-compliance");

const LID = "11111111-1111-4111-8111-111111111111";
const SOURCE = "market-report-subscribe";

beforeEach(() => {
  sent.length = 0;
  deferred.length = 0;
  db = fakeSupabase({
    funnel_leads: [
      {
        id: LID,
        agent_id: null,
        source: SOURCE,
        email: "sam@example.com",
        name: "Sam",
        newsletter_confirmed_at: null,
        unsubscribed_at: "2026-11-10T00:00:00Z",
      },
    ],
  });
});

const confirm = (lid: string, t: string) =>
  GET(new Request(`https://anthonystolp.com/api/newsletter/confirm?lid=${lid}&t=${t}`));
const row = () => db.tables.funnel_leads[0];

describe("GET /api/newsletter/confirm", () => {
  test("a good link confirms, clears the unsubscribe, welcomes, and lands on /newsletter/confirmed", async () => {
    const res = await confirm(LID, confirmToken(LID));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://anthonystolp.com/newsletter/confirmed");
    expect(row().newsletter_confirmed_at).toBeTruthy();
    expect(row().unsubscribed_at).toBeNull();
    expect(sent.map((m) => m.subject)).toEqual(["You're on the list"]);
  });

  test("a bad link is an error page, noindex, and changes nothing", async () => {
    for (const res of [
      await confirm(LID, "0".repeat(32)),
      await confirm(LID, "not-a-token"),
      await confirm("not-a-uuid", confirmToken(LID)),
      await GET(new Request("https://anthonystolp.com/api/newsletter/confirm")),
    ]) {
      expect(res.status).toBe(400);
      const html = await res.text();
      expect(html).toContain('<meta name="robots" content="noindex" />');
      expect(html).toContain("This confirm link doesn't work");
    }
    expect(row().newsletter_confirmed_at).toBeNull();
    expect(row().unsubscribed_at).toBe("2026-11-10T00:00:00Z");
    expect(sent).toHaveLength(0);
  });

  test("an unsubscribe token cannot confirm", async () => {
    const res = await confirm(LID, unsubscribeToken(LID));
    expect(res.status).toBe(400);
    expect(row().newsletter_confirmed_at).toBeNull();
    expect(sent).toHaveLength(0);
  });
});

describe("POST /api/unsubscribe", () => {
  const post = (t: string) =>
    unsubscribe(
      new Request(`https://anthonystolp.com/api/unsubscribe?lid=${LID}&t=${t}`, {
        method: "POST",
      }),
    );

  test("a confirm token cannot unsubscribe", async () => {
    db.tables.funnel_leads[0].unsubscribed_at = null;
    const res = await post(confirmToken(LID));
    expect(res.status).toBe(400);
    expect(row().unsubscribed_at).toBeNull();
  });

  test("one click unsubscribe still works and names The River Report", async () => {
    db.tables.funnel_leads[0].unsubscribed_at = null;
    const res = await post(unsubscribeToken(LID));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain(
      "You will no longer receive The River Report from Anthony Stolp.",
    );
    expect(row().unsubscribed_at).toBeTruthy();
  });
});

// T-137, T-193: a confirmed signup is saved as a person, once.
describe("the confirm click and the person it saves", () => {
  const OTHER = "22222222-2222-4222-8222-222222222222";
  const signup = (fields: Record<string, unknown> = {}) => ({
    id: LID, agent_id: null, source: SOURCE, email: "sam@example.com", name: "Sam",
    newsletter_confirmed_at: null, unsubscribed_at: null, ...fields,
  });
  const tables = (rows: Record<string, unknown>[], failTables?: string[]) =>
    fakeSupabase(
      { funnel_leads: rows },
      { unique: { lead_emails: ["lead_id", "email"], lead_phones: ["lead_id", "phone"] }, failTables },
    );
  const people = () => db.tables.leads ?? [];

  test("a first confirm saves the person after the redirect, and a second click adds nothing", async () => {
    db = tables([signup()]);
    await confirm(LID, confirmToken(LID));
    expect(people()).toHaveLength(0);
    await flush();
    await confirm(LID, confirmToken(LID));
    await flush();
    expect(people()).toHaveLength(1);
    expect(people()[0]).toMatchObject({
      first_name: "Sam",
      source: "anthonystolp.com Newsletter",
      tags: ["River Report", "anthonystolp.com Newsletter"],
    });
    expect(db.tables.lead_notes).toMatchObject([
      { body: "Confirmed their signup for The River Report on the website." },
    ]);
    expect(row()!.crm_lead_id).toBe(people()[0]!.id as string);
  });

  test("a phone, a full name and SMS consent come with them", async () => {
    db = tables([signup({ name: "Sam Tester", phone: "262-555-0100", sms_consent: true })]);
    await confirm(LID, confirmToken(LID));
    await flush();
    expect(people()[0]).toMatchObject({ first_name: "Sam", last_name: "Tester", sms_consent: true });
    expect(db.tables.lead_phones).toMatchObject([{ phone: "2625550100" }]);
  });

  // T-217: the newsletter confirm path keeps the test flag the signup row has.
  test("a test signup saves a test person, and a real one a real person", async () => {
    db = tables([signup({ is_test: true })]);
    await confirm(LID, confirmToken(LID));
    await flush();
    expect(people()).toMatchObject([{ first_name: "Sam", is_test: true }]);

    db = tables([signup()]);
    await confirm(LID, confirmToken(LID));
    await flush();
    expect(people()).toHaveLength(1);
    expect(people()[0]).not.toHaveProperty("is_test");
  });

  test("a signup with no name is not given a made up one", async () => {
    db = tables([signup({ name: null })]);
    await confirm(LID, confirmToken(LID));
    await flush();
    expect(people()).toHaveLength(1);
    expect(people()[0]!.first_name).toBeUndefined();
    expect(people()[0]!.last_name).toBeUndefined();
  });

  test("a bad link or an unsubscribe token saves nobody", async () => {
    db = tables([signup()]);
    await confirm(LID, "0".repeat(32));
    await confirm(LID, unsubscribeToken(LID));
    await flush();
    expect(people()).toHaveLength(0);
  });

  test("confirming again after unsubscribing, from a new signup, saves nobody again", async () => {
    // The first signup was confirmed once and then unsubscribed.
    db = tables([
      signup({ newsletter_confirmed_at: "2026-11-01T00:00:00Z", unsubscribed_at: "2026-11-10T00:00:00Z" }),
      signup({ id: OTHER }),
    ]);
    expect((await confirm(OTHER, confirmToken(OTHER))).status).toBe(303);
    await flush();
    expect(people()).toHaveLength(0);
  });

  // T-242: the person's attribution is the signup's, kept on its row, never
  // the confirm click's. The click carries no cookie or tag of its own here.
  test("a signup confirmed later saves the person with the signup's attribution", async () => {
    db = tables([
      signup({
        visitor_id: "v-signup",
        raw: {
          source: SOURCE,
          placement: "footer",
          visitorId: "v-signup",
          entryCtaId: "footer.newsletter",
          utm: { source: "river-report", medium: "email", campaign: "2026-12" },
          firstTouch: { referrerHost: "google.com", landingPath: "/blog", at: "2026-12-01T00:00:00.000Z" },
        },
      }),
    ]);
    await confirm(LID, confirmToken(LID));
    await flush();
    expect(db.tables.lead_attribution).toEqual([
      expect.objectContaining({
        lead_id: people()[0]!.id,
        funnel_lead_id: LID,
        visitor_id: "v-signup",
        form_id: "newsletter_footer",
        entry_cta_id: "footer.newsletter",
        first_source: null,
        first_referrer_host: "google.com",
        first_landing_path: "/blog",
        last_source: "river-report",
        last_campaign: "2026-12",
      }),
    ]);
  });

  test("when saving the person fails, the redirect, the confirm and the welcome still work", async () => {
    db = tables([signup()], ["leads", "lead_emails"]);
    const error = spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await confirm(LID, confirmToken(LID));
      expect(res.status).toBe(303);
      expect(res.headers.get("location")).toBe("https://anthonystolp.com/newsletter/confirmed");
      await flush();
      expect(error).toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
    expect(row()!.newsletter_confirmed_at).toBeTruthy();
    expect(sent.map((m) => m.subject)).toEqual(["You're on the list"]);
  });
});
