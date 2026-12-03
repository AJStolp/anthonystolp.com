import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { fakeLofty } from "@/lib/fake-lofty";
import { fakeSupabase, type FakeSupabase } from "@/test/fake-supabase";

// What the route hands to Resend, one entry per emails.send call.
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
// No database unless a test sets `db`: persistLead logs and carries on, which
// is how the route behaves when Supabase is down. No Claude, and Lofty's
// create-lead request is caught at fetch, so the real createLoftyLead runs.
let db: FakeSupabase | null = null;
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    if (!db) throw new Error("no Supabase in tests");
    return db.client;
  },
}));
const lofty = fakeLofty();
afterAll(() => lofty.restore());
mock.module("@/lib/ai-draft", () => ({ generateDraft: async () => null }));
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
  lofty.posts.length = 0;
  lofty.mode = "ok";
  deferred.length = 0;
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

// T-137: the No phone and SMS consent tags come through from every form.
// T-141: each lead goes in under a source Lofty knows, Open House or Website,
// and carries its form's anthonystolp.com name as a tag.
describe("the Lofty push from each form", () => {
  const FORMS: [source: string, loftySource: string, formTag: string][] = [
    ["contact-form", "Website", "anthonystolp.com Contact"],
    ["northwoods", "Website", "anthonystolp.com Northwoods"],
    ["home-value", "Website", "anthonystolp.com Home Value"],
    ["listing-alert", "Website", "anthonystolp.com Listing Alert"],
    ["save-home", "Website", "anthonystolp.com Saved Home"],
    ["similar-homes", "Website", "anthonystolp.com Similar Homes"],
    ["open-house", "Open House", "anthonystolp.com Open House"],
  ];

  async function push(source: string, fields: Record<string, unknown>) {
    lofty.posts.length = 0;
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
          name: "Sam Tester",
          firstName: "Sam",
          lastName: "Tester",
          email: "sam@example.com",
          ...fields,
        }),
      }),
    );
    expect(res.status).toBe(200);
    // Nothing reaches Lofty before the response.
    expect(lofty.posts).toHaveLength(0);
    await flush();
    expect(lofty.posts).toHaveLength(1);
    return lofty.posts[0] as { source: string; tags: string[] };
  }

  test("no phone and SMS consent given: both tags and the form's tag, under its Lofty source", async () => {
    for (const [source, loftySource, formTag] of FORMS) {
      const lead = await push(source, { smsConsent: true });
      expect(lead.source).toBe(loftySource);
      expect(lead.tags).toContain("No phone");
      expect(lead.tags).toContain("SMS consent");
      expect(lead.tags).toContain(formTag);
    }
  });

  // The listing forms ask for no phone, so their leads are always No phone.
  test("a phone and no SMS consent, on a form that takes a phone: neither tag", async () => {
    const LISTING = ["listing-alert", "save-home", "similar-homes"];
    for (const [source, , formTag] of FORMS.filter(([s]) => !LISTING.includes(s))) {
      for (const consent of [{ smsConsent: false }, {}]) {
        const lead = await push(source, { phone: "262-555-0100", ...consent });
        expect(lead.tags).not.toContain("No phone");
        expect(lead.tags).not.toContain("SMS consent");
        expect(lead.tags).toContain(formTag);
      }
    }
  });
});

// T-139: Lofty is reached through the n8n relay, after the response. When the
// relay answers non-2xx or cannot be reached, only the Lofty copy is lost.
describe("a lead when the n8n relay fails", () => {
  for (const mode of ["error", "reject"] as const) {
    test(`(${mode}): the row is saved, Anthony's alert goes, and the response is still success`, async () => {
      db = fakeSupabase({ funnel_leads: [] });
      lofty.mode = mode;
      const res = await POST(
        new Request("http://localhost:3000/api/lead", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            "x-forwarded-for": `10.0.3.${++ip}`,
          },
          body: JSON.stringify({
            source: "contact-form",
            funnelStep: "completed",
            firstName: "Sam",
            lastName: "Tester",
            email: "sam@example.com",
            message: "Forty acres near Pembine.",
          }),
        }),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as Record<string, unknown>;
      expect(body).toMatchObject({ ok: true, accepted: true });
      // The relay is not called before the response.
      expect(lofty.posts).toHaveLength(0);

      const error = console.error;
      console.error = () => {};
      try {
        await flush();
      } finally {
        console.error = error;
      }
      expect(lofty.posts).toHaveLength(1);
      const [row] = db.tables.funnel_leads;
      expect(row).toMatchObject({ source: "contact-form", email: "sam@example.com" });
      expect(body.leadId).toBe(row.id as string);
      expect(sent.filter((m) => m.to === "anthony@exsellexperts.com")).toHaveLength(1);
    });
  }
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
          hp_company: "",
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

  // T-137: it reaches Lofty only when the confirm link is clicked.
  test("is never pushed to Lofty on signup", async () => {
    db = fakeSupabase({ funnel_leads: [] });
    await signUp({ email: "sam@example.com", firstName: "Sam", smsConsent: true });
    await flush();
    expect(lofty.posts).toHaveLength(0);
  });
});

// T-138: the listing alert, home value and contact forms carry an unchecked
// "Also send me The River Report" box, sent as riverReport.
describe("a lead form's River Report box", () => {
  const SOURCE = "market-report-subscribe";
  const FORMS = ["listing-alert", "home-value", "contact-form"];

  // One submit from a lead form, with its deferred work run, from a fresh
  // database. What a test compares: the rows, Anthony's alerts, the confirm
  // emails and the Lofty pushes.
  async function submitForm(source: string, fields: Record<string, unknown>) {
    sent.length = 0;
    lofty.posts.length = 0;
    db = fakeSupabase({ funnel_leads: [] });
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
          hp_company: "",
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
      lofty: [...lofty.posts],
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

      // The lead itself is saved, alerted and pushed as it is without the box.
      // Each submit comes from its own address, so the ip is left out too.
      const { id: _a, raw: _ra, ip: _ia, ...lead } = checked.lead!;
      const { id: _b, raw: _rb, ip: _ib, ...leadWithout } = without.lead!;
      expect(lead).toEqual(leadWithout);
      expect(lead.source).toBe(form);
      expect(checked.alerts).toHaveLength(1);
      expect(checked.alerts.map((m) => m.subject)).toEqual(without.alerts.map((m) => m.subject));
      expect(checked.lofty).toEqual(without.lofty);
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

// T-193: each form that reaches Lofty also saves its person to our own leads,
// after the response. Nothing that goes wrong there may cost the form.
describe("the person each form saves", () => {
  const LEAD_TABLES = { lead_emails: ["lead_id", "email"], lead_phones: ["lead_id", "phone"] };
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
      // Lofty still gets its copy for now.
      expect(lofty.posts).toHaveLength(1);
    });
  }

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

  test("when saving the person fails, the form, its email and Lofty still work", async () => {
    const error = console.error;
    console.error = () => {};
    try {
      db = fakeSupabase({ funnel_leads: [] }, { failTables: ["leads", "lead_emails"] });
      const res = await send("contact-form");
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ ok: true, accepted: true });
      await flush();
      expect(sent.some((m) => m.to === "anthony@exsellexperts.com")).toBe(true);
      expect(lofty.posts).toHaveLength(1);
      expect(db.tables.funnel_leads).toHaveLength(1);
    } finally {
      console.error = error;
    }
  });
});
