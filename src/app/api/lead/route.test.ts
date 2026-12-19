import { beforeEach, describe, expect, mock, test } from "bun:test";
import { fakeSupabase, type FakeSupabase } from "@/test/fake-supabase";

// What the route hands to Resend, one entry per emails.send call. A message
// `failSend` picks is refused, as Resend refuses one when it is down; it is
// kept in `refused` instead.
const sent: Record<string, unknown>[] = [];
const refused: Record<string, unknown>[] = [];
let failSend: ((msg: Record<string, unknown>) => boolean) | null = null;

mock.module("resend", () => ({
  Resend: class {
    emails = {
      send: async (msg: Record<string, unknown>) => {
        if (failSend?.(msg)) {
          refused.push(msg);
          return { data: null, error: { name: "application_error", message: "Resend is down" } };
        }
        sent.push(msg);
        return { data: { id: "test" }, error: null };
      },
    };
  },
}));
// No database unless a test sets `db`: persistLead logs and carries on, which
// is how the route behaves when Supabase is down. No Claude.
let db: FakeSupabase | null = null;
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    if (!db) throw new Error("no Supabase in tests");
    return db.client;
  },
}));
// Each AI draft asked for, by the lead's email.
const drafts: (string | null)[] = [];
mock.module("@/lib/ai-draft", () => ({
  generateDraft: async (input: { email: string | null }) => {
    drafts.push(input.email);
    return null;
  },
}));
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

process.env.RESEND_API_KEY = "re_test";
process.env.LEAD_TO_EMAIL = "anthony@exsellexperts.com";
process.env.UNSUBSCRIBE_SECRET = "test-secret";
process.env.NEWSLETTER_FROM_EMAIL = "anthony@news.anthonystolp.com";
process.env.NEWSLETTER_RESEND_API_KEY = "re_news";
const { POST } = await import("./route");

const LEAD_TABLES = { lead_emails: ["lead_id", "email"], lead_phones: ["lead_id", "phone"] };

let ip = 0;
async function submit(source: string) {
  const res = await POST(
    new Request("http://localhost:3000/api/lead", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        // A fresh address per call so the rate limiter never trips.
        "x-forwarded-for": `10.0.0.${++ip}`,
      },
      body: JSON.stringify({
        source,
        funnelStep: "completed",
        name: "Sam Tester",
        email: "sam@example.com",
        message: "Forty acres near Pembine.",
      }),
    }),
  );
  expect(res.status).toBe(200);
  const notification = sent.find((m) => m.to === "anthony@exsellexperts.com");
  expect(notification).toBeDefined();
  return notification!;
}

beforeEach(() => {
  sent.length = 0;
  refused.length = 0;
  failSend = null;
  deferred.length = 0;
  drafts.length = 0;
  db = null;
});

describe("the lead notification email", () => {
  test("copies Jay on a lead from the Northwoods contact form", async () => {
    const email = await submit("northwoods");
    expect(email.cc).toEqual(["jaystolp@exsellexperts.com"]);
  });

  test("copies Jay on a lead from the Northwoods listing search", async () => {
    const email = await submit("northwoods-search");
    expect(email.cc).toEqual(["jaystolp@exsellexperts.com"]);
  });

  test("copies nobody on a lead from anywhere else on the site", async () => {
    for (const source of ["contact-form", "home-value", "search-redirect", "listing-alert"]) {
      sent.length = 0;
      const email = await submit(source);
      expect(email.cc).toBeUndefined();
    }
  });
});

// T-113: The River Report signup posts here as market-report-subscribe.
describe("a River Report signup", () => {
  const SOURCE = "market-report-subscribe";
  const NEWS_FROM = "Anthony Stolp <anthony@news.anthonystolp.com>";

  async function signUp(fields: Record<string, unknown>) {
    const res = await POST(
      new Request("http://localhost:3000/api/lead", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": `10.0.1.${++ip}`,
        },
        body: JSON.stringify({
          source: SOURCE,
          funnelStep: "completed",
          intent: "exploring",
          termsConsent: true,
          hp_ref_x7: "",
          placement: "footer",
          ...fields,
        }),
      }),
    );
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  }
  const confirms = () => sent.filter((m) => m.subject === "Confirm your River Report signup");

  test("is labelled River Report signup in Anthony's alert", async () => {
    const email = await submit(SOURCE);
    expect(email.subject).toBe("New river report signup: Sam Tester");
    expect(String(email.html)).toContain("River Report signup");
  });

  test("needs no zip, saves the row, and sends the confirm email after the response", async () => {
    db = fakeSupabase({ funnel_leads: [] });
    const { status, body } = await signUp({ email: "sam@example.com", firstName: "Sam" });
    expect(status).toBe(200);
    expect(body).toMatchObject({ ok: true, accepted: true });
    const [row] = db.tables.funnel_leads;
    expect(row).toMatchObject({ source: SOURCE, email: "sam@example.com", name: "Sam", postal_code: null });
    expect(body.leadId).toBe(row.id as string);
    expect((row.raw as Record<string, unknown>).placement).toBe("footer");

    // Deferred: nothing went to the subscriber before the response.
    expect(confirms()).toHaveLength(0);
    await flush();
    expect(confirms()).toHaveLength(1);
    expect(confirms()[0]).toMatchObject({ from: NEWS_FROM, to: "sam@example.com" });
    expect(String(confirms()[0].text)).toContain(`lid=${row.id}`);
  });

  test("keeps the zip when one is picked", async () => {
    db = fakeSupabase({ funnel_leads: [] });
    await signUp({ email: "sam@example.com", postalCode: "53012" });
    expect(db.tables.funnel_leads[0].postal_code).toBe("53012");
  });

  test("from an email already confirmed: same success, no second confirm email", async () => {
    db = fakeSupabase({
      funnel_leads: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          source: SOURCE,
          email: "sam@example.com",
          newsletter_confirmed_at: "2026-11-01T00:00:00Z",
          unsubscribed_at: null,
        },
      ],
    });
    const { status, body } = await signUp({ email: "sam@example.com" });
    expect(status).toBe(200);
    expect(body).toMatchObject({ ok: true, accepted: true });
    await flush();
    expect(confirms()).toHaveLength(0);
  });

  test("still succeeds when the confirm email cannot be sent", async () => {
    db = fakeSupabase({ funnel_leads: [] });
    const { status } = await signUp({ email: "sam@example.com" });
    expect(status).toBe(200);
    // Supabase goes away before the deferred work runs: it is caught there.
    db = null;
    const error = console.error;
    console.error = () => {};
    try {
      await flush();
    } finally {
      console.error = error;
    }
    expect(confirms()).toHaveLength(0);
  });

  test("with no NEWSLETTER_RESEND_API_KEY: the row is saved, Anthony's alert goes, no confirm email", async () => {
    db = fakeSupabase({ funnel_leads: [] });
    delete process.env.NEWSLETTER_RESEND_API_KEY;
    const warn = console.warn;
    const warnings: string[] = [];
    console.warn = (line: unknown) => void warnings.push(String(line));
    try {
      const { status, body } = await signUp({ email: "sam@example.com" });
      expect(status).toBe(200);
      expect(body).toMatchObject({ ok: true, accepted: true });
      expect(db.tables.funnel_leads[0]).toMatchObject({ source: SOURCE, email: "sam@example.com" });
      await flush();
    } finally {
      console.warn = warn;
      process.env.NEWSLETTER_RESEND_API_KEY = "re_news";
    }
    expect(confirms()).toHaveLength(0);
    expect(sent.some((m) => String(m.subject).startsWith("New river report signup"))).toBe(true);
    expect(warnings.some((w) => w.includes("NEWSLETTER_RESEND_API_KEY is not set"))).toBe(true);
  });

  // T-137: the person is saved only when the confirm link is clicked.
  test("saves nobody on signup", async () => {
    db = fakeSupabase({ funnel_leads: [] });
    await signUp({ email: "sam@example.com", firstName: "Sam", smsConsent: true });
    await flush();
    expect(db.tables.leads ?? []).toHaveLength(0);
  });
});

// T-138: the listing alert, home value and contact forms carry an unchecked
// "Also send me The River Report" box, sent as riverReport.
describe("a lead form's River Report box", () => {
  const SOURCE = "market-report-subscribe";
  const FORMS = ["listing-alert", "home-value", "contact-form"];

  // One submit from a lead form, with its deferred work run, from a fresh
  // database. What a test compares: the rows, Anthony's alerts, the confirm
  // emails and the people saved.
  async function submitForm(source: string, fields: Record<string, unknown>) {
    sent.length = 0;
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    const res = await POST(
      new Request("http://localhost:3000/api/lead", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": `10.0.2.${++ip}`,
        },
        body: JSON.stringify({
          source,
          funnelStep: "completed",
          intent: "buy",
          firstName: "Sam",
          lastName: "Tester",
          email: "sam@example.com",
          town: "Cedarburg",
          timeframe: "1-3mo",
          address: "W63 N706 Washington Ave, Cedarburg, WI 53012",
          termsConsent: true,
          hp_ref_x7: "",
          ...fields,
        }),
      }),
    );
    const body = (await res.json()) as Record<string, unknown>;
    const confirmsBeforeFlush = confirms().length;
    await flush();
    const rows = db.tables.funnel_leads;
    return {
      status: res.status,
      body,
      confirmsBeforeFlush,
      lead: rows.find((r) => r.source === source),
      signups: rows.filter((r) => r.source === SOURCE),
      alerts: sent.filter((m) => m.to === "anthony@exsellexperts.com"),
      confirms: confirms(),
      people: (db.tables.leads ?? []).map(({ id: _id, ...person }) => person),
    };
  }
  const confirms = () => sent.filter((m) => m.subject === "Confirm your River Report signup");

  for (const form of FORMS) {
    test(`checked on ${form}: one subscribe row, one confirm email for it, the lead as without the box`, async () => {
      const without = await submitForm(form, { riverReport: false });
      const checked = await submitForm(form, { riverReport: true });

      expect(checked.status).toBe(200);
      expect(checked.body).toMatchObject({ ok: true, accepted: true, leadId: checked.lead!.id });

      // The subscription is a row of its own, under the signup card's source.
      expect(checked.signups).toHaveLength(1);
      const [signup] = checked.signups;
      expect(signup).toMatchObject({
        email: "sam@example.com",
        name: "Sam Tester",
        terms_consent: true,
      });
      expect(signup.newsletter_confirmed_at).toBeUndefined();
      expect((signup.raw as Record<string, unknown>).placement).toBe(form);

      // One confirm email, after the response, whose link names that row and
      // puts the person on the list only once it is clicked.
      expect(checked.confirmsBeforeFlush).toBe(0);
      expect(checked.confirms).toHaveLength(1);
      expect(checked.confirms[0].to).toBe("sam@example.com");
      const link = /lid=([^&\s]+)&t=([0-9a-f]+)/.exec(String(checked.confirms[0].text));
      expect(link?.[1]).toBe(signup.id as string);
      const { confirmNewsletter } = await import("@/lib/newsletter-mail");
      expect(await confirmNewsletter(db!.client, link![1], link![2])).toMatchObject({ result: "confirmed" });
      expect(signup.newsletter_confirmed_at).toEqual(expect.any(String));

      // The lead itself is saved and alerted as it is without the box.
      // Each submit comes from its own address, so the ip is left out
      // too, and each points at a person of its own.
      const { id: _a, raw: _ra, ip: _ia, crm_lead_id: personId, ...lead } = checked.lead!;
      const { id: _b, raw: _rb, ip: _ib, crm_lead_id: personIdWithout, ...leadWithout } = without.lead!;
      expect(lead).toEqual(leadWithout);
      expect(personId).toEqual(expect.any(String));
      expect(personIdWithout).toEqual(expect.any(String));
      expect(lead.source).toBe(form);
      expect(checked.alerts).toHaveLength(1);
      expect(checked.alerts.map((m) => m.subject)).toEqual(without.alerts.map((m) => m.subject));
      expect(checked.people).toHaveLength(1);
      expect(checked.people).toEqual(without.people);
    });
  }

  test("unchecked: no subscribe row and no confirm email", async () => {
    for (const form of FORMS) {
      const r = await submitForm(form, { riverReport: false });
      expect(r.status).toBe(200);
      expect(r.lead).toBeDefined();
      expect(r.alerts).toHaveLength(1);
      expect(r.signups).toHaveLength(0);
      expect(r.confirms).toHaveLength(0);
    }
  });

  test("Terms agreed with no riverReport sent: no subscribe row and no confirm email", async () => {
    for (const form of FORMS) {
      const r = await submitForm(form, { termsConsent: true });
      expect(r.status).toBe(200);
      expect(r.lead).toBeDefined();
      expect(r.signups).toHaveLength(0);
      expect(r.confirms).toHaveLength(0);
    }
  });

  test("the confirm email throwing: still a 200, Anthony's alert still goes", async () => {
    // With no signing secret, building the confirm link throws inside
    // sendNewsletterConfirm, after the subscribe row is saved.
    const secret = process.env.UNSUBSCRIBE_SECRET;
    const cron = process.env.CRON_SECRET;
    delete process.env.UNSUBSCRIBE_SECRET;
    delete process.env.CRON_SECRET;
    const error = console.error;
    const errors: string[] = [];
    console.error = (...args: unknown[]) => void errors.push(args.map(String).join(" "));
    try {
      const r = await submitForm("listing-alert", { riverReport: true });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ ok: true, accepted: true });
      expect(r.lead).toBeDefined();
      expect(r.alerts).toHaveLength(1);
      expect(r.confirms).toHaveLength(0);
      // Left as a signup whose confirm never arrived: unconfirmed, off the list.
      expect(r.signups).toHaveLength(1);
      expect(r.signups[0].newsletter_confirmed_at).toBeUndefined();
      expect(errors.some((e) => e.includes("River Report box signup failed"))).toBe(true);
    } finally {
      console.error = error;
      process.env.UNSUBSCRIBE_SECRET = secret;
      if (cron !== undefined) process.env.CRON_SECRET = cron;
    }
  });

  test("on the signup card itself: still one subscribe row and one confirm email", async () => {
    const r = await submitForm(SOURCE, { riverReport: true, intent: "exploring" });
    expect(r.status).toBe(200);
    expect(r.signups).toHaveLength(1);
    expect(r.confirms).toHaveLength(1);
  });
});

// T-193: each form below saves its person to our own leads, after the response. Nothing that goes wrong there may cost the form.
describe("the person each form saves", () => {
  const FORMS: [source: string, tag: string][] = [
    ["contact-form", "anthonystolp.com Contact"],
    ["northwoods", "anthonystolp.com Northwoods"],
    ["home-value", "anthonystolp.com Home Value"],
    ["listing-alert", "anthonystolp.com Listing Alert"],
    ["save-home", "anthonystolp.com Saved Home"],
    ["similar-homes", "anthonystolp.com Similar Homes"],
    ["open-house", "anthonystolp.com Open House"],
  ];
  const send = (source: string, fields: Record<string, unknown> = {}) =>
    POST(
      new Request("http://localhost:3000/api/lead", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": `10.0.9.${++ip}`,
        },
        body: JSON.stringify({
          source, funnelStep: "completed", name: "Sam Tester", firstName: "Sam", lastName: "Tester",
          email: "sam@example.com", ...fields,
        }),
      }),
    );

  for (const [source, tag] of FORMS) {
    test(`${source}: the person, a note, and the form pointing at them, after the response`, async () => {
      db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
      expect((await send(source)).status).toBe(200);
      expect(db.tables.leads ?? []).toHaveLength(0);
      await flush();
      const [person] = db.tables.leads!;
      expect(person).toMatchObject({ first_name: "Sam", last_name: "Tester", source: tag });
      expect(person!.tags).toContain(tag);
      expect(db.tables.lead_emails).toMatchObject([{ lead_id: person!.id, email: "sam@example.com" }]);
      expect(db.tables.lead_notes).toHaveLength(1);
      expect(db.tables.funnel_leads![0]!.crm_lead_id).toBe(person!.id as string);
    });
  }

  test("a phone and SMS consent come with the person", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    await send("contact-form", { phone: "262-555-0100", smsConsent: true });
    await flush();
    expect(db.tables.leads![0]).toMatchObject({ sms_consent: true });
    expect(db.tables.lead_phones).toMatchObject([{ phone: "2625550100" }]);
  });

  test("two forms from one person are one person with two notes", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    await send("contact-form");
    await send("home-value", { address: "1 Main St, Grafton" });
    await flush();
    expect(db.tables.leads).toHaveLength(1);
    expect(db.tables.leads![0]!.address).toBe("1 Main St, Grafton");
    expect(db.tables.lead_notes).toHaveLength(2);
  });

  test("a home someone saved is not their own address", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    await send("save-home", { address: "9 Lake Dr, Mequon" });
    await flush();
    expect(db.tables.leads![0]!.address).toBeUndefined();
  });

  test("a listing search and an unfinished form save nobody", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    await send("search-redirect");
    await send("home-value", { funnelStep: "address-only" });
    await flush();
    expect(db.tables.leads ?? []).toHaveLength(0);
  });

  test("when saving the person fails, the form and its email still work", async () => {
    const error = console.error;
    console.error = () => {};
    try {
      db = fakeSupabase({ funnel_leads: [] }, { failTables: ["leads", "lead_emails"] });
      const res = await send("contact-form");
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ ok: true, accepted: true });
      await flush();
      expect(sent.some((m) => m.to === "anthony@exsellexperts.com")).toBe(true);
      expect(db.tables.funnel_leads).toHaveLength(1);
    } finally {
      console.error = error;
    }
  });
});

// T-217: every submission turned away is recorded in tracking_events, with
// the client's real address, and the answer is what it always was.
describe("a submission turned away", () => {
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    POST(
      new Request("http://localhost:3000/api/lead", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "user-agent": "Mozilla/5.0 (Macintosh) Test",
          "x-forwarded-for": `203.0.113.${++ip}, 10.0.0.1`,
          ...headers,
        },
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );
  const lead = {
    source: "contact-form",
    funnelStep: "completed",
    name: "Sam Tester",
    email: "sam@example.com",
    visitorId: "v-123",
  };
  const rejected = () => (db!.tables.tracking_events ?? []).filter((r) => r.event === "lead_rejected");

  test("a tripped honeypot: the silent 200, no row, no email, and a record with the real address", async () => {
    db = fakeSupabase({ funnel_leads: [] });
    const trap = "Acme Widgets Incorporated, a company name that runs long";
    const res = await post({ ...lead, hp_ref_x7: trap });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ ok: true });
    expect(body.accepted).toBeUndefined();
    // Nothing is written before the response.
    expect(rejected()).toHaveLength(0);
    await flush();
    expect(db.tables.funnel_leads).toHaveLength(0);
    expect(db.tables.leads ?? []).toHaveLength(0);
    expect(sent).toHaveLength(0);
    expect(drafts).toHaveLength(0);
    const [row] = rejected();
    expect(row).toMatchObject({
      visitor_id: "v-123",
      event: "lead_rejected",
      path: "/api/lead",
      ip: `203.0.113.${ip}`,
      user_agent: "Mozilla/5.0 (Macintosh) Test",
      properties: { reason: "honeypot", source: "contact-form", trap: trap.slice(0, 40) },
    });
    // Only a prefix of the trap, and nothing else from the body.
    expect(JSON.stringify(row)).not.toContain("sam@example.com");
    expect(JSON.stringify(row)).not.toContain("Sam Tester");
  });

  test("the old field name is no longer the trap", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    const res = await post({ ...lead, hp_company: "Acme" });
    expect(await res.json()).toMatchObject({ ok: true, accepted: true });
    await flush();
    expect(db.tables.funnel_leads).toHaveLength(1);
    expect(rejected()).toHaveLength(0);
  });

  test("a foreign origin: 403, recorded as origin", async () => {
    db = fakeSupabase({ funnel_leads: [] });
    const res = await post(lead, { origin: "https://spam.example" });
    expect(res.status).toBe(403);
    await flush();
    expect(db.tables.funnel_leads).toHaveLength(0);
    expect(rejected()).toMatchObject([{ properties: { reason: "origin", source: "contact-form" } }]);
  });

  test("a rate limit: 429, recorded as rate_limit", async () => {
    db = fakeSupabase({ funnel_leads: [] });
    (db.client as unknown as { rpc: () => Promise<unknown> }).rpc = async () => ({ data: false, error: null });
    const res = await post(lead);
    expect(res.status).toBe(429);
    await flush();
    expect(rejected()).toMatchObject([{ properties: { reason: "rate_limit", source: "contact-form" } }]);
  });

  test("a body that fails validation, or is not JSON: 400, recorded as validation", async () => {
    db = fakeSupabase({ funnel_leads: [] });
    expect((await post({ ...lead, email: "not an email" })).status).toBe(400);
    expect((await post("{not json")).status).toBe(400);
    await flush();
    expect(db.tables.funnel_leads).toHaveLength(0);
    expect(rejected()).toMatchObject([
      { visitor_id: "v-123", properties: { reason: "validation", source: "contact-form" } },
      { visitor_id: "unknown", properties: { reason: "validation" } },
    ]);
  });

  test("a record that cannot be written changes nothing about the answer", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { failTables: ["tracking_events"] });
    const error = console.error;
    const errors: string[] = [];
    console.error = (...args: unknown[]) => void errors.push(args.map(String).join(" "));
    try {
      const res = await post({ ...lead, hp_ref_x7: "x" });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
      await flush();
    } finally {
      console.error = error;
    }
    expect(errors.some((e) => e.includes("rejection not recorded"))).toBe(true);
  });
});

// T-217: a test submission is saved and alerted, marked is_test, and gets no
// AI draft. Its person is a test person.
describe("a test submission", () => {
  const send = (fields: Record<string, unknown>) =>
    POST(
      new Request("http://localhost:3000/api/lead", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": `10.0.7.${++ip}`,
        },
        body: JSON.stringify({
          source: "contact-form",
          funnelStep: "completed",
          name: "Sam Tester",
          firstName: "Sam",
          lastName: "Tester",
          hp_ref_x7: "",
          ...fields,
        }),
      }),
    );

  test.each([
    ["a Resend test inbox", { email: "delivered+pw-1-contact@resend.dev" }],
    ["Anthony's address with an e2e tag", { email: "anthony+e2e-contact@exsellexperts.com" }],
    ["a campaign starting e2e", { email: "anthony@exsellexperts.com", utm: { campaign: "e2e-test-20261207" } }],
  ])("%s: marked, alerted, a test person, no AI draft", async (_name, fields) => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    const res = await send(fields);
    expect(await res.json()).toMatchObject({ ok: true, accepted: true });
    await flush();
    expect(db.tables.funnel_leads[0]).toMatchObject({ is_test: true });
    expect(sent.filter((m) => m.to === "anthony@exsellexperts.com")).toHaveLength(1);
    expect(db.tables.leads).toMatchObject([{ first_name: "Sam", is_test: true }]);
    expect(drafts).toHaveLength(0);
  });

  test("a real one: not marked, and its AI draft is asked for", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    await send({ email: "sam@example.com", utm: { campaign: "spring-sellers" } });
    await flush();
    expect(db.tables.funnel_leads[0]).toMatchObject({ is_test: false });
    expect(db.tables.leads![0]).not.toHaveProperty("is_test");
    expect(drafts).toEqual(["sam@example.com"]);
  });

  test("never joins the real person it matches", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    await send({ email: "sam@example.com", phone: "262-555-0100" });
    await send({ email: "delivered+pw-1-x@resend.dev", phone: "262-555-0100" });
    await flush();
    expect(db.tables.leads).toHaveLength(2);
    expect(db.tables.leads!.map((p) => p.is_test === true)).toEqual([false, true]);
  });

  test("its River Report box signs up a test row too", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    await send({ email: "anthony@exsellexperts.com", utm: { campaign: "test-river" }, riverReport: true, termsConsent: true });
    await flush();
    const signup = db.tables.funnel_leads.find((r) => r.source === "market-report-subscribe");
    expect(signup).toMatchObject({ is_test: true });
  });
});

// T-218: a lost part of a lead alerts Anthony after the response, once per
// source in a 15 minute window, and records a lead_alert row every time. The
// form's answer is what it always was.
describe("a lead that fails to save or to email", () => {
  const send = (fields: Record<string, unknown> = {}) =>
    POST(
      new Request("http://localhost:3000/api/lead", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": `10.0.11.${++ip}`,
        },
        body: JSON.stringify({
          source: "contact-form",
          funnelStep: "completed",
          name: "Sam Tester",
          firstName: "Sam",
          lastName: "Tester",
          email: "sam@example.com",
          phone: "262-555-0100",
          visitorId: "visitor-1",
          hp_ref_x7: "",
          ...fields,
        }),
      }),
    );
  const alerts = () => sent.filter((m) => String(m.subject).startsWith("[ALERT]"));
  const rows = () => (db!.tables.tracking_events ?? []).filter((r) => r.event === "lead_alert");
  const quiet = async (run: () => Promise<void>) => {
    const error = console.error;
    const warn = console.warn;
    console.error = () => {};
    console.warn = () => {};
    try {
      await run();
    } finally {
      console.error = error;
      console.warn = warn;
    }
  };

  test("a row that does not save: one alert, one row, and the same answer", () =>
    quiet(async () => {
      db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES, failOps: new Set(["funnel_leads:insert"]) });
      const res = await send();
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true, leadId: null, accepted: true });
      expect(alerts()).toHaveLength(0);
      await flush();
      expect(alerts()).toHaveLength(1);
      expect(alerts()[0]).toMatchObject({
        to: "anthony@exsellexperts.com",
        subject: "[ALERT] Lead not saved: Contact form",
      });
      expect(String(alerts()[0]!.text)).toContain("funnel_leads unavailable");
      expect(String(alerts()[0]!.text)).toContain("sam@example.com");
      expect(rows()).toHaveLength(1);
      expect(rows()[0]).toMatchObject({
        visitor_id: "visitor-1",
        lead_id: null,
        path: "/api/lead",
        properties: { failure: "save", source: "contact-form", error: "funnel_leads unavailable", emailed: true },
      });
      // The submitted details stay in the email, never in the row.
      expect(JSON.stringify(rows()[0])).not.toContain("sam@example.com");
    }));

  test("the same failure again inside the window: a row, and no second alert", () =>
    quiet(async () => {
      db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES, failOps: new Set(["funnel_leads:insert"]) });
      for (let i = 0; i < 3; i++) {
        const res = await send();
        expect(await res.json()).toMatchObject({ ok: true, accepted: true });
      }
      await flush();
      expect(alerts()).toHaveLength(1);
      expect(rows().map((r) => (r.properties as { emailed: boolean }).emailed)).toEqual([true, false, false]);
    }));

  test("another form's failure in the same window still alerts", () =>
    quiet(async () => {
      db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES, failOps: new Set(["funnel_leads:insert"]) });
      await send();
      await send({ source: "northwoods" });
      await flush();
      expect(alerts().map((m) => m.subject)).toEqual([
        "[ALERT] Lead not saved: Contact form",
        "[ALERT] Lead not saved: Northwoods contact form",
      ]);
    }));

  test("a test submission's failure does not use up a real one's alert", () =>
    quiet(async () => {
      db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES, failOps: new Set(["funnel_leads:insert"]) });
      await send({ email: "anthony+e2e-contact@exsellexperts.com" });
      await send();
      await flush();
      expect(alerts().map((m) => m.subject)).toEqual([
        "[ALERT] Lead not saved: Contact form (test submission)",
        "[ALERT] Lead not saved: Contact form",
      ]);
      expect(rows()[0]!.properties).toMatchObject({ is_test: true });
      expect(rows()[1]!.properties).not.toHaveProperty("is_test");
    }));

  test("an email that does not go out: still a 502, then one alert and one row", () =>
    quiet(async () => {
      db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
      failSend = (m) => String(m.subject).startsWith("New ");
      const res = await send();
      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({ error: "Failed to send email" });
      await flush();
      expect(refused).toHaveLength(1);
      expect(alerts()).toHaveLength(1);
      expect(alerts()[0]!.subject).toBe("[ALERT] Lead email failed: Contact form");
      expect(String(alerts()[0]!.text)).toContain("262-555-0100");
      const leadId = db.tables.funnel_leads[0]!.id;
      expect(rows()).toMatchObject([
        {
          lead_id: leadId,
          properties: { failure: "email", source: "contact-form", error: "application_error: Resend is down", emailed: true },
        },
      ]);
    }));

  test("with Resend down for the alert too, the row is the record", () =>
    quiet(async () => {
      db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
      failSend = () => true;
      expect((await send()).status).toBe(502);
      await flush();
      expect(sent).toHaveLength(0);
      expect(refused.map((m) => m.subject)).toEqual([
        "New contact form: Sam Tester",
        "[ALERT] Lead email failed: Contact form",
      ]);
      expect(rows()).toMatchObject([{ properties: { failure: "email", emailed: false } }]);
    }));

  test("with Supabase down entirely, the alert still goes out", () =>
    quiet(async () => {
      db = fakeSupabase({}, { failTables: ["funnel_leads", "tracking_events"], failRpc: true });
      const res = await send({ source: "listing-alert" });
      expect(await res.json()).toMatchObject({ ok: true, accepted: true, leadId: null });
      await flush();
      expect(alerts().map((m) => m.subject)).toContain("[ALERT] Lead not saved: Listing alert sign up");
    }));

  test("a person that does not save alerts too", () =>
    quiet(async () => {
      db = fakeSupabase({ funnel_leads: [] }, { failTables: ["leads", "lead_emails"] });
      expect((await send()).status).toBe(200);
      await flush();
      expect(alerts().map((m) => m.subject)).toEqual(["[ALERT] Lead person not saved: Contact form"]);
      expect(rows()).toMatchObject([
        { lead_id: db.tables.funnel_leads[0]!.id, properties: { failure: "person", emailed: true } },
      ]);
    }));

  test("an update naming a row this visitor does not own is refused, not alerted", () =>
    quiet(async () => {
      db = fakeSupabase({ funnel_leads: [{ id: "00000000-0000-4000-8000-000000000001", visitor_id: "someone-else" }] });
      const res = await send({
        source: "home-value",
        funnelStep: "address-only",
        leadId: "00000000-0000-4000-8000-000000000001",
        address: "1 Main St",
      });
      expect(res.status).toBe(200);
      await flush();
      expect(alerts()).toHaveLength(0);
      expect(rows()).toHaveLength(0);
    }));

  test("a form the route does not know is alerted as other", () =>
    quiet(async () => {
      db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES, failOps: new Set(["funnel_leads:insert"]) });
      await send({ source: "made-up-1" });
      await send({ source: "made-up-2" });
      await flush();
      expect(alerts()).toHaveLength(1);
      expect(rows().map((r) => (r.properties as { source: string }).source)).toEqual(["other", "other"]);
    }));

  test("nothing alerts when the lead saves and emails", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    expect((await send()).status).toBe(200);
    await flush();
    expect(alerts()).toHaveLength(0);
    expect(rows()).toHaveLength(0);
  });
});

// T-218: the live lead check reads the "new lead" email's Resend id from the
// answer to a test submission. A real visitor's answer is unchanged.
describe("the answer's notificationId", () => {
  const send = (email: string) =>
    POST(
      new Request("http://localhost:3000/api/lead", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": `10.0.12.${++ip}`,
        },
        body: JSON.stringify({ source: "contact-form", funnelStep: "completed", name: "Sam Tester", email }),
      }),
    );

  test("a test submission gets the email's Resend id", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    const body = await (await send("anthony+e2e-contact@exsellexperts.com")).json();
    expect(body).toMatchObject({ ok: true, accepted: true, notificationId: "test" });
  });

  test("a real visitor does not", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    const body = await (await send("sam@example.com")).json();
    expect(Object.keys(body).sort()).toEqual(["accepted", "leadId", "ok"]);
  });
});

// T-240: the lead keeps both touches. The last touch is funnel_leads' own UTM
// columns; the first is raw.firstTouch, the earlier of the visitor's first
// event on record and the first touch the browser kept.
describe("a lead's first and last touch", () => {
  const VISITOR = "visitor-t240-0001";
  const NOW = Date.now();
  const daysAgo = (n: number) => new Date(NOW - n * 24 * 60 * 60 * 1000).toISOString();

  const send = (fields: Record<string, unknown>) =>
    POST(
      new Request("http://localhost:3000/api/lead", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": `10.0.12.${++ip}`,
        },
        body: JSON.stringify({
          source: "contact-form",
          funnelStep: "completed",
          name: "Sam Tester",
          email: "delivered+t240@resend.dev",
          hp_ref_x7: "",
          visitorId: VISITOR,
          ...fields,
        }),
      }),
    );

  const saved = () => db!.tables.funnel_leads[0]!;
  const firstTouchOf = () => (saved().raw as { firstTouch: unknown }).firstTouch;

  test("an organic Google visitor: first touch google.com and the landing path, and no UTM", async () => {
    db = fakeSupabase({ funnel_leads: [], tracking_events: [] }, { unique: LEAD_TABLES });
    const res = await send({
      landingPage: "/sell",
      firstTouch: { referrerHost: "google.com", landingPath: "/sell", at: daysAgo(1) },
    });
    expect(res.status).toBe(200);
    expect(firstTouchOf()).toEqual({ referrerHost: "google.com", landingPath: "/sell", at: daysAgo(1), from: "cookie" });
    expect(saved()).toMatchObject({ utm_source: null, utm_medium: null, utm_campaign: null, landing_page: "/sell" });
  });

  test("Facebook stays the last touch, normalized, whatever the first touch was", async () => {
    db = fakeSupabase({ funnel_leads: [], tracking_events: [] }, { unique: LEAD_TABLES });
    await send({
      utm: { source: " Facebook ", medium: "PAID", campaign: "x".repeat(150) },
      firstTouch: { referrerHost: "google.com", landingPath: "/sell", at: daysAgo(3) },
    });
    expect(saved()).toMatchObject({ utm_source: "facebook", utm_medium: "paid", utm_campaign: "x".repeat(100) });
  });

  test("survives a Safari cookie expiry: the visitor's earliest event is the first touch", async () => {
    db = fakeSupabase(
      {
        funnel_leads: [],
        tracking_events: [
          // Past the 90 days: not a first touch any more.
          { visitor_id: VISITOR, event: "page_view", path: "/old", referrer: "https://bing.com/", properties: null, created_at: daysAgo(120) },
          { visitor_id: VISITOR, event: "page_view", path: "/sell?address=1%20Main&utm_source=Google&utm_medium=cpc", referrer: "https://www.google.com/", properties: null, created_at: daysAgo(20) },
          { visitor_id: VISITOR, event: "page_view", path: "/contact", referrer: "http://localhost:3000/sell", properties: null, created_at: daysAgo(19) },
          { visitor_id: "someone-else-0001", event: "page_view", path: "/buy", referrer: null, properties: null, created_at: daysAgo(60) },
          { visitor_id: VISITOR, event: "cta_click", path: "/", referrer: null, properties: null, created_at: daysAgo(30) },
        ],
      },
      { unique: LEAD_TABLES },
    );
    // The cookie Safari cut short was written again on a later visit.
    await send({ firstTouch: { landingPath: "/contact", at: daysAgo(2) } });
    expect(firstTouchOf()).toEqual({
      referrerHost: "google.com",
      landingPath: "/sell?utm_source=google&utm_medium=cpc",
      utm: { source: "google", medium: "cpc" },
      at: daysAgo(20),
      from: "event",
    });
  });

  test("with no cookie at all, the event alone is the first touch; a short link scan counts", async () => {
    db = fakeSupabase(
      {
        funnel_leads: [],
        tracking_events: [
          { visitor_id: VISITOR, event: "campaign_landing", path: "/n/sign-014", referrer: null, properties: { kind: "print", utm_source: "sign", utm_medium: "print", utm_campaign: "yard-sell", utm_content: "sign-014", token: "sign-014" }, created_at: daysAgo(10) },
        ],
      },
      { unique: LEAD_TABLES },
    );
    await send({});
    expect(firstTouchOf()).toEqual({
      landingPath: "/n/sign-014",
      utm: { source: "sign", medium: "print", campaign: "yard-sell", content: "sign-014" },
      at: daysAgo(10),
      from: "event",
    });
  });

  test("a cookie older than the first event on record wins", async () => {
    db = fakeSupabase(
      { funnel_leads: [], tracking_events: [{ visitor_id: VISITOR, event: "page_view", path: "/buy", referrer: null, properties: null, created_at: daysAgo(5) }] },
      { unique: LEAD_TABLES },
    );
    await send({ firstTouch: { referrerHost: "google.com", landingPath: "/sell", at: daysAgo(40) } });
    expect(firstTouchOf()).toMatchObject({ landingPath: "/sell", from: "cookie" });
  });

  test("a malformed first touch is dropped, never a reason to refuse the lead", async () => {
    db = fakeSupabase({ funnel_leads: [], tracking_events: [] }, { unique: LEAD_TABLES });
    const res = await send({ firstTouch: { landingPath: 42, at: "yesterday" } });
    expect(res.status).toBe(200);
    expect(firstTouchOf()).toBeNull();
  });

  test("a failed event lookup falls back to the cookie", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES, failTables: ["tracking_events"] });
    await send({ firstTouch: { landingPath: "/sell", at: daysAgo(1) } });
    expect(firstTouchOf()).toMatchObject({ landingPath: "/sell", from: "cookie" });
  });

  test("the landing page keeps no typed address, lat or lng", async () => {
    db = fakeSupabase({ funnel_leads: [], tracking_events: [] }, { unique: LEAD_TABLES });
    await send({
      landingPage: "https://anthonystolp.com/home-value?address=123%20Main%20St&lat=43.29&lng=-87.98&utm_source=niche",
      firstTouch: { landingPath: "/home-value?address=123%20Main%20St&lat=43.29&lng=-87.98", at: daysAgo(1) },
    });
    expect(saved().landing_page).toBe("/home-value?utm_source=niche");
    expect(firstTouchOf()).toMatchObject({ landingPath: "/home-value" });
    expect(JSON.stringify(saved())).not.toMatch(/address=|lat=|lng=|Main%20St/);
  });
});

// T-242: each form's CRM lead keeps where it came from, and the new lead
// email says so.
describe("where each lead came from", () => {
  const send = (fields: Record<string, unknown>) =>
    POST(
      new Request("http://localhost:3000/api/lead", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": `10.0.10.${++ip}`,
        },
        body: JSON.stringify({
          source: "home-value",
          funnelStep: "completed",
          name: "Sam Tester",
          email: "sam@example.com",
          visitorId: "v-attrib",
          ...fields,
        }),
      }),
    );
  const notification = () => sent.find((m) => m.to === "anthony@exsellexperts.com")!;

  test("a tagged test submission keeps every field on the CRM row and in the email", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    const utm = { source: "test-src", medium: "test", campaign: "e2e-attrib" };
    const res = await send({
      utm,
      entryCtaId: "hero.value",
      formId: "home_value",
      pagePath: "https://anthonystolp.com/home-value?address=1+Main",
      firstTouch: { landingPath: "/?utm_source=test-src&utm_medium=test&utm_campaign=e2e-attrib", utm, at: "2026-12-19T12:00:00.000Z" },
    });
    expect(res.status).toBe(200);
    await flush();
    const [person] = db.tables.leads!;
    expect(db.tables.lead_attribution).toEqual([
      expect.objectContaining({
        lead_id: person!.id,
        funnel_lead_id: db.tables.funnel_leads![0]!.id,
        visitor_id: "v-attrib",
        form_id: "home_value",
        page_path: "/home-value",
        entry_cta_id: "hero.value",
        first_source: "test-src",
        first_medium: "test",
        first_campaign: "e2e-attrib",
        first_landing_path: "/?utm_source=test-src&utm_medium=test&utm_campaign=e2e-attrib",
        last_source: "test-src",
        last_medium: "test",
        last_campaign: "e2e-attrib",
      }),
    ]);
    const line =
      "test-src / test / e2e-attrib · CTA hero.value · form home_value · landed on /?utm_source=test-src&utm_medium=test&utm_campaign=e2e-attrib";
    expect(String(notification().text)).toContain(`Came from     : ${line}`);
    expect(String(notification().text)).toContain("Last touch    : test-src / test / e2e-attrib");
    expect(String(notification().html)).toContain("Came from");
  });

  test("an organic Google visit says google.com and the landing page", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    await send({ firstTouch: { referrerHost: "google.com", landingPath: "/sell", at: "2026-12-19T12:00:00.000Z" } });
    await flush();
    expect(db.tables.lead_attribution![0]).toMatchObject({ first_referrer_host: "google.com", first_landing_path: "/sell" });
    expect(String(notification().text)).toContain("Came from     : google.com (referrer) · form home_value · landed on /sell");
  });

  test("an id that is not registered, too long or not text is kept as unknown, never refused", async () => {
    for (const [formId, entryCtaId] of [
      ["made_up", "hero.nothing"],
      ["x".repeat(500), "y".repeat(500)],
      [7, { id: "hero.value" }],
    ] as const) {
      db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
      const res = await send({ formId, entryCtaId });
      expect(res.status).toBe(200);
      await flush();
      expect(db.tables.lead_attribution![0]).toMatchObject({ form_id: "unknown", entry_cta_id: "unknown" });
    }
  });

  test("a form that names no id is named from its source", async () => {
    db = fakeSupabase({ funnel_leads: [] }, { unique: LEAD_TABLES });
    await send({ source: "northwoods" });
    await flush();
    expect(db.tables.lead_attribution![0]).toMatchObject({ form_id: "contact_northwoods", entry_cta_id: null });
  });
});
