import { afterAll, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { fakeLofty } from "@/lib/fake-lofty";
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
// Lofty's create-lead request is caught at fetch (T-137), so the real
// createLoftyLead runs and its request body is what the tests read.
const lofty = fakeLofty();
afterAll(() => lofty.restore());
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
  lofty.posts.length = 0;
  lofty.mode = "ok";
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

// T-137: a signup reaches Lofty when its confirm link is clicked, once.
describe("the confirm click and Lofty", () => {
  const OTHER = "22222222-2222-4222-8222-222222222222";

  test("a first confirm pushes one Lofty lead after the redirect", async () => {
    const res = await confirm(LID, confirmToken(LID));
    expect(res.status).toBe(303);
    // Off the response path: nothing reached Lofty before the redirect.
    expect(lofty.posts).toHaveLength(0);
    await flush();
    expect(lofty.posts).toEqual([
      {
        firstName: "Sam",
        emails: ["sam@example.com"],
        source: "Website",
        tags: ["River Report", "No phone", "anthonystolp.com Newsletter"],
        content: "Confirmed their signup for The River Report on the website.",
      },
    ]);
  });

  test("clicking the same link twice pushes once", async () => {
    await confirm(LID, confirmToken(LID));
    await flush();
    const again = await confirm(LID, confirmToken(LID));
    expect(again.status).toBe(303);
    await flush();
    expect(lofty.posts).toHaveLength(1);
  });

  test("a bad link or an unsubscribe token pushes nothing", async () => {
    await confirm(LID, "0".repeat(32));
    await confirm(LID, unsubscribeToken(LID));
    await flush();
    expect(lofty.posts).toHaveLength(0);
  });

  test("confirming again after unsubscribing, from a new signup, pushes nothing", async () => {
    db.tables.funnel_leads.push({
      id: OTHER,
      agent_id: null,
      source: SOURCE,
      email: "sam@example.com",
      name: "Sam",
      newsletter_confirmed_at: null,
      unsubscribed_at: null,
    });
    // The first signup was confirmed once and then unsubscribed.
    row().newsletter_confirmed_at = "2026-11-01T00:00:00Z";
    const res = await confirm(OTHER, confirmToken(OTHER));
    expect(res.status).toBe(303);
    await flush();
    expect(lofty.posts).toHaveLength(0);
  });

  test("a phone and SMS consent on the row reach Lofty, with no No phone tag", async () => {
    Object.assign(row(), { name: "Sam Tester", phone: "262-555-0100", sms_consent: true });
    await confirm(LID, confirmToken(LID));
    await flush();
    expect(lofty.posts[0]).toMatchObject({
      firstName: "Sam",
      lastName: "Tester",
      phones: ["262-555-0100"],
      tags: ["River Report", "SMS consent", "anthonystolp.com Newsletter"],
    });
  });

  test("a signup with no name goes in as River Report Subscriber", async () => {
    row().name = null;
    await confirm(LID, confirmToken(LID));
    await flush();
    expect(lofty.posts[0]).toMatchObject({ firstName: "River Report", lastName: "Subscriber" });
  });

  test("a Lofty failure leaves the redirect, the confirm and the welcome intact", async () => {
    lofty.mode = "reject";
    const error = spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await confirm(LID, confirmToken(LID));
      expect(res.status).toBe(303);
      expect(res.headers.get("location")).toBe("https://anthonystolp.com/newsletter/confirmed");
      await flush();
      expect(lofty.posts).toHaveLength(1);
      expect(error).toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
    expect(row().newsletter_confirmed_at).toBeTruthy();
    expect(sent.map((m) => m.subject)).toEqual(["You're on the list"]);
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

// T-193: a confirmed signup is saved to our own leads, once.
describe("the confirm click and our own leads", () => {
  const tables = (name: string | null) =>
    fakeSupabase(
      { funnel_leads: [{ id: LID, agent_id: null, source: SOURCE, email: "sam@example.com", name, newsletter_confirmed_at: null, unsubscribed_at: null }] },
      { unique: { lead_emails: ["lead_id", "email"], lead_phones: ["lead_id", "phone"] } },
    );

  test("a first confirm saves the person after the redirect, and a second click adds nothing", async () => {
    db = tables("Sam");
    await confirm(LID, confirmToken(LID));
    expect(db.tables.leads ?? []).toHaveLength(0);
    await flush();
    await confirm(LID, confirmToken(LID));
    await flush();
    expect(db.tables.leads).toHaveLength(1);
    expect(db.tables.leads![0]!.tags).toEqual(["River Report", "anthonystolp.com Newsletter"]);
    expect(db.tables.lead_notes).toHaveLength(1);
    expect(row()!.crm_lead_id).toBe(db.tables.leads![0]!.id as string);
  });

  test("a signup with no name is not given a made up one", async () => {
    db = tables(null);
    await confirm(LID, confirmToken(LID));
    await flush();
    expect(db.tables.leads![0]!.first_name).toBeUndefined();
    expect(lofty.posts[0]).toMatchObject({ firstName: "River Report" });
  });

  test("a bad link saves nobody", async () => {
    db = tables("Sam");
    await confirm(LID, "0".repeat(32));
    await flush();
    expect(db.tables.leads ?? []).toHaveLength(0);
  });
});
