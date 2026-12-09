import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { fakeSupabase, type FakeOptions, type Row } from "@/test/fake-supabase";
import issueBody from "@content/newsletter/2026-12";

// The issue's heading after the place its zip section goes, from content/newsletter/2026-12.ts:
// what an email with no zip section shows instead of one (T-221).
const AFTER_ZIP = (() => {
  const blocks = issueBody.blocks;
  const heading = blocks.slice(blocks.findIndex((b) => b.kind === "zip")).find((b) => b.kind === "h2");
  if (!heading || heading.kind !== "h2") throw new Error("content/newsletter/2026-12.ts has no heading after its zip section");
  return heading.text;
})();

// T-115: who an issue goes to, and that it reaches each of them once. Resend
// is replaced before anything imports it (bun loads live keys from .env.local)
// and Supabase is in memory, so nothing leaves the machine.
type Mail = { to: string; from: string; replyTo: string; html: string; headers: Record<string, string> };
type Reply = { data: unknown; error: unknown };
const batches: Mail[][] = [];
const singles: Mail[] = [];
const options: unknown[] = [];
const keys: (string | undefined)[] = [];
const ids = (mail: Mail[]) => ({ data: mail.map((m) => ({ id: `re-${m.to}` })), errors: [] });
const takeAll = async (mail: Mail[]): Promise<Reply> => ({ data: ids(mail), error: null });
let answer = takeAll;
let answerOne: () => Reply = () => ({ data: { id: "re-test" }, error: null });
mock.module("resend", () => ({
  Resend: class {
    constructor(key?: string) {
      keys.push(key);
    }
    emails = { send: async (m: Mail) => (singles.push(m), answerOne()) };
    batch = {
      send: async (mail: Mail[], o: unknown) => {
        batches.push(mail);
        options.push(o);
        return answer(mail);
      },
    };
  },
}));

const { getAgentProfile } = await import("./agent-profile");
const { unsubscribeToken } = await import("./email-compliance");
const { getNewsletterIssue } = await import("./newsletter-issues");
const { NOBODY_LEAD_ID, issueZipSections, newsletterRecipients, sendIssueTest, sendIssueToAll } =
  await import("./newsletter-send");

const issue = getNewsletterIssue("2026-12");
const agent = getAgentProfile();
const UNIQUE = { newsletter_sends: ["issue_slug", "email"] };

const env = { ...process.env };
beforeEach(() => {
  batches.length = singles.length = options.length = keys.length = 0;
  answer = takeAll;
  answerOne = () => ({ data: { id: "re-test" }, error: null });
  process.env.UNSUBSCRIBE_SECRET = "test-secret";
  // Set throughout, so a send that fell back to the root key would show up.
  process.env.RESEND_API_KEY = "re_root";
  process.env.NEWSLETTER_RESEND_API_KEY = "re_news";
  process.env.NEWSLETTER_FROM_EMAIL = "anthony@news.anthonystolp.com";
});
afterEach(() => {
  process.env = { ...env };
});

const lead = (email: string, over: Row = {}): Row => ({
  id: `id-${email}`,
  source: "market-report-subscribe",
  email,
  postal_code: null,
  created_at: "2026-11-01T00:00:00Z",
  newsletter_confirmed_at: "2026-11-02T00:00:00Z",
  unsubscribed_at: null,
  ...over,
});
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
const database = (leads: Row[], sections: Row[] = [], opts: FakeOptions = {}, sends: Row[] = []) =>
  fakeSupabase(
    { funnel_leads: leads, newsletter_zip_sections: sections, newsletter_sends: sends },
    { unique: UNIQUE, ...opts },
  );
const people = (n: number) => Array.from({ length: n }, (_, i) => lead(`p${i}@example.com`));
const sentTo = () => batches.flat().map((m) => m.to);

describe("who receives an issue", () => {
  test("confirmed signups only: not unconfirmed, unsubscribed, or from another form", async () => {
    const db = database([
      lead("yes@example.com"),
      lead("unconfirmed@example.com", { newsletter_confirmed_at: null }),
      lead("left@example.com", { unsubscribed_at: "2026-11-20T00:00:00Z" }),
      lead("contact@example.com", { source: "contact-form" }),
      lead("blank@example.com", { email: null }),
    ]);
    await sendIssueToAll(db.client, issue);
    expect(sentTo()).toEqual(["yes@example.com"]);
  });

  test("one email per person however it was capitalized, with the most recent row's zip and id", async () => {
    const db = database([
      lead("sam@example.com", { id: "old", postal_code: "53012", created_at: "2026-10-01T00:00:00Z" }),
      lead("Sam@Example.com", { id: "new", postal_code: "53024", created_at: "2026-11-15T00:00:00Z" }),
      lead("SAM@example.com", { id: "mid", postal_code: "53092", created_at: "2026-11-01T00:00:00Z" }),
    ]);
    expect(await newsletterRecipients(db.client)).toEqual([
      { leadId: "new", email: "Sam@Example.com", zip: "53024" },
    ]);
    await sendIssueToAll(db.client, issue);
    expect(sentTo()).toEqual(["Sam@Example.com"]);
    expect(db.tables.newsletter_sends.map((r) => r.email)).toEqual(["sam@example.com"]);
  });

  test("a newer signup with no zip does not lose the zip an earlier one picked", async () => {
    const db = database([
      lead("sam@example.com", { id: "old", postal_code: "53012", created_at: "2026-10-01T00:00:00Z" }),
      lead("sam@example.com", { id: "new", postal_code: null, created_at: "2026-11-15T00:00:00Z" }),
    ]);
    expect(await newsletterRecipients(db.client)).toEqual([
      { leadId: "new", email: "sam@example.com", zip: "53012" },
    ]);
  });

  test("reads past Supabase's 1000 row limit", async () => {
    expect(await newsletterRecipients(database(people(2500)).client)).toHaveLength(2500);
  });
});

describe("zip sections", () => {
  test("only an approved section saved for that zip and that issue goes in", async () => {
    const db = database(
      [
        lead("approved@example.com", { postal_code: "53012" }),
        lead("waiting@example.com", { postal_code: "53024" }),
        lead("elsewhere@example.com", { postal_code: "53092" }),
        lead("nozip@example.com"),
      ],
      [
        section(),
        section({ issue_slug: "2026-11", median_price: 222222 }),
        section({ zip: "53024", approved_at: null }),
        section({ zip: "53024", issue_slug: "2026-11" }),
      ],
    );
    // A report the old lookup would have sent.
    db.tables.market_reports = [
      { zip: "53024", month: "2026-12-01", status: "ready", body_html: "<p>Old report.</p>", body_text: "Old report." },
    ];
    expect([...(await issueZipSections(db.client, issue)).keys()]).toEqual(["53012"]);
    await sendIssueToAll(db.client, issue);
    const html = Object.fromEntries(batches.flat().map((m) => [m.to, m.html]));
    expect(html["approved@example.com"]).toContain("Your zip: Cedarburg (53012)");
    expect(html["approved@example.com"]).toContain("$111,111");
    expect(html["approved@example.com"]).not.toContain("$222,222");
    for (const other of ["waiting@example.com", "elsewhere@example.com", "nozip@example.com"]) {
      expect(html[other]).toContain(AFTER_ZIP);
      expect(html[other]).not.toContain("Your zip");
      expect(html[other]).not.toContain("Old report.");
      expect(html[other]).not.toContain("Metro MLS for the period");
    }
  });
});

describe("how it is sent", () => {
  test("from the news address with the newsletter key, with each person's own unsubscribe", async () => {
    const db = database([lead("a@example.com"), lead("b@example.com")]);
    const result = await sendIssueToAll(db.client, issue);
    expect(result).toEqual({ ok: true, sent: 2, skipped: 0, rejected: [], unclear: [] });
    expect(keys).toEqual(["re_news"]);
    expect(batches).toHaveLength(1);
    expect(options).toEqual([{ batchValidation: "permissive" }]);
    for (const mail of batches[0]) {
      expect(mail.from).toBe("Anthony Stolp <anthony@news.anthonystolp.com>");
      expect(mail.replyTo).toBe(agent.replyToEmail);
      expect(mail).toMatchObject({ subject: issue.subject });
      const token = unsubscribeToken(`id-${mail.to}`);
      expect(mail.headers["List-Unsubscribe"]).toContain(`t=${token}>`);
      expect(mail.html).toContain(token);
    }
  });

  test("in batches of at most 100, and each person's row gets Resend's id", async () => {
    const db = database(people(205));
    expect((await sendIssueToAll(db.client, issue)).sent).toBe(205);
    expect(batches.map((b) => b.length)).toEqual([100, 100, 5]);
    expect(new Set(sentTo()).size).toBe(205);
    expect(db.tables.newsletter_sends).toHaveLength(205);
    for (const row of db.tables.newsletter_sends) {
      expect(row).toMatchObject({ issue_slug: "2026-12", resend_id: `re-${row.email}` });
      expect(row.sent_at).toBeTruthy();
    }
  });

  test("a person's row is saved before their email goes to Resend", async () => {
    const db = database([lead("a@example.com")]);
    let savedFirst: Row[] = [];
    answer = async (mail) => {
      savedFirst = structuredClone(db.tables.newsletter_sends);
      return takeAll(mail);
    };
    await sendIssueToAll(db.client, issue);
    expect(savedFirst).toMatchObject([{ issue_slug: "2026-12", email: "a@example.com" }]);
    expect(savedFirst[0].sent_at).toBeUndefined();
  });
});

describe("nobody gets it twice", () => {
  test("a second click sends nothing, and a new subscriber still gets theirs", async () => {
    const db = database(people(3));
    await sendIssueToAll(db.client, issue);
    batches.length = 0;
    const again = await sendIssueToAll(db.client, issue);
    expect(again).toEqual({ ok: true, sent: 0, skipped: 3, rejected: [], unclear: [] });
    expect(batches).toHaveLength(0);

    db.tables.funnel_leads.push(lead("new@example.com"));
    expect((await sendIssueToAll(db.client, issue)).sent).toBe(1);
    expect(sentTo()).toEqual(["new@example.com"]);
  });

  test("two clicks at once send one copy each", async () => {
    const db = database(people(150));
    const results = await Promise.all([
      sendIssueToAll(db.client, issue),
      sendIssueToAll(db.client, issue),
    ]);
    expect(sentTo()).toHaveLength(150);
    expect(new Set(sentTo()).size).toBe(150);
    expect(results[0].sent + results[1].sent).toBe(150);
  });

  test("a different issue's send does not count as this one", async () => {
    const db = database([lead("a@example.com")], [], {}, [
      { issue_slug: "2026-11", email: "a@example.com", sent_at: "2026-11-03T00:00:00Z" },
      { issue_slug: "2026-11", email: "unclear-last-month@example.com" },
    ]);
    expect(await sendIssueToAll(db.client, issue)).toMatchObject({ ok: true, sent: 1, unclear: [] });
  });

  test("after a timeout part way, the retry skips that batch, reports it, and sends the rest", async () => {
    const db = database(people(250));
    let calls = 0;
    answer = async (mail) =>
      ++calls === 2 ? { data: null, error: { statusCode: null, message: "no answer" } } : takeAll(mail);
    const first = await sendIssueToAll(db.client, issue);
    expect(first).toMatchObject({ ok: false, sent: 100 });
    expect(first.error).toContain("no answer");
    expect(first.unclear).toHaveLength(100);

    const retry = await sendIssueToAll(db.client, issue);
    expect(retry).toMatchObject({ ok: false, sent: 50, skipped: 200 });
    expect(retry.unclear.sort()).toEqual(first.unclear.sort());
    expect(sentTo()).toHaveLength(250);
    expect(new Set(sentTo()).size).toBe(250);
  });

  for (const [name, failure] of [
    ["a 500", async () => ({ data: null, error: { statusCode: 500, message: "oops" } })],
    ["a 408", async () => ({ data: null, error: { statusCode: 408, message: "oops" } })],
    ["an error with no status code", async () => ({ data: null, error: { message: "oops" } })],
    ["a thrown error", async (): Promise<Reply> => { throw new Error("oops"); }],
    ["fewer answers than emails", async () => ({ data: { data: [], errors: [] }, error: null })],
  ] as [string, () => Promise<Reply>][]) {
    test(`${name} is unclear, so those people are never tried again`, async () => {
      const db = database([lead("a@example.com")]);
      answer = failure;
      const first = await sendIssueToAll(db.client, issue);
      expect(first).toMatchObject({ ok: false, sent: 0, unclear: ["a@example.com"] });
      expect(first.error).toContain("Stopped");
      answer = takeAll;
      const retry = await sendIssueToAll(db.client, issue);
      expect(retry).toMatchObject({ ok: false, sent: 0, skipped: 1, unclear: ["a@example.com"] });
      expect(batches).toHaveLength(1);
    });
  }

  test("a batch that went out but could not be recorded is not sent again", async () => {
    const opts = { failOps: new Set<string>() };
    const db = database([lead("a@example.com")], [], opts);
    answer = async (mail) => (opts.failOps.add("newsletter_sends:upsert"), takeAll(mail));
    const first = await sendIssueToAll(db.client, issue);
    expect(first).toMatchObject({ ok: false, sent: 1 });
    expect(first.error).toContain("saving that failed");
    opts.failOps.clear();
    expect(await sendIssueToAll(db.client, issue)).toMatchObject({ sent: 0, skipped: 1 });
    expect(batches).toHaveLength(1);
  });
});

describe("a clear no from Resend", () => {
  for (const statusCode of [403, 422, 429]) {
    test(`${statusCode} stops the run, and the retry sends to everyone`, async () => {
      const db = database(people(150));
      answer = async () => ({ data: null, error: { statusCode, message: "refused" } });
      const first = await sendIssueToAll(db.client, issue);
      expect(first).toMatchObject({ ok: false, sent: 0, unclear: [] });
      expect(first.error).toContain("refused");
      expect(batches).toHaveLength(1);
      expect(db.tables.newsletter_sends).toHaveLength(0);
      batches.length = 0;
      answer = takeAll;
      expect((await sendIssueToAll(db.client, issue)).sent).toBe(150);
    });
  }

  test("one refused address is named and let go, and the others keep their own ids", async () => {
    const db = database(people(3));
    answer = async (mail) => ({
      data: {
        data: mail.filter((_, i) => i !== 1).map((m) => ({ id: `re-${m.to}` })),
        errors: [{ index: 1, message: "bad address" }],
      },
      error: null,
    });
    const result = await sendIssueToAll(db.client, issue);
    const bad = batches[0][1].to;
    expect(result).toMatchObject({ ok: false, sent: 2, rejected: [bad], unclear: [] });
    expect(db.tables.newsletter_sends).toHaveLength(2);
    for (const row of db.tables.newsletter_sends) {
      expect(row.email).not.toBe(bad);
      expect(row.resend_id).toBe(`re-${row.email}`);
    }
  });

  test("letting people go touches only the rows this run saved", async () => {
    const others = [
      { issue_slug: "2026-12", email: "had-it@example.com", sent_at: "2026-12-08T00:00:00Z" },
      { issue_slug: "2026-12", email: "waiting@example.com" },
      { issue_slug: "2026-11", email: "new@example.com" },
    ];
    const db = database([lead("had-it@example.com"), lead("new@example.com")], [], {}, others);
    answer = async () => ({ data: null, error: { statusCode: 403, message: "refused" } });
    await sendIssueToAll(db.client, issue);
    expect(batches.map((b) => b.map((m) => m.to))).toEqual([["new@example.com"]]);
    expect(db.tables.newsletter_sends).toEqual(others);
  });

  test("a refused row that cannot be removed is reported as unclear", async () => {
    const db = database([lead("a@example.com")], [], { failOps: new Set(["newsletter_sends:delete"]) });
    answer = async () => ({ data: null, error: { statusCode: 403, message: "refused" } });
    const log = spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await sendIssueToAll(db.client, issue)).toMatchObject({ ok: false, unclear: ["a@example.com"] });
    } finally {
      log.mockRestore();
    }
  });
});

describe("refuses to send to all", () => {
  async function refused(db = database(people(2))) {
    const result = await sendIssueToAll(db.client, issue);
    expect(result).toMatchObject({ ok: false, refused: true, sent: 0 });
    expect(result.error).toStartWith("Nothing was sent.");
    expect(batches).toHaveLength(0);
    expect(singles).toHaveLength(0);
    expect(keys).toHaveLength(0);
    expect(db.tables.newsletter_sends).toHaveLength(0);
    return result.error!;
  }

  test("with NEWSLETTER_FROM_EMAIL unset", async () => {
    delete process.env.NEWSLETTER_FROM_EMAIL;
    expect(await refused()).toContain("NEWSLETTER_FROM_EMAIL");
  });

  for (const from of [
    "anthony@anthonystolp.com",
    "anthony@mail.anthonystolp.com",
    "anthony@news.anthonystolp.com.example.com",
    "not an address",
  ]) {
    test(`with NEWSLETTER_FROM_EMAIL as ${from}`, async () => {
      process.env.NEWSLETTER_FROM_EMAIL = from;
      expect(await refused()).toContain("news.anthonystolp.com");
    });
  }

  test("with no NEWSLETTER_RESEND_API_KEY, even though RESEND_API_KEY is set", async () => {
    delete process.env.NEWSLETTER_RESEND_API_KEY;
    expect(await refused()).toContain("NEWSLETTER_RESEND_API_KEY");
  });

  test("with no newsletter_sends table", async () => {
    expect(await refused(database(people(2), [], { failTables: ["newsletter_sends"] }))).toContain(
      "0017_newsletter_sends.sql",
    );
  });

  test("when subscribers cannot be read", async () => {
    expect(await refused(database(people(2), [], { failTables: ["funnel_leads"] }))).toContain(
      "could not read subscribers",
    );
  });

  test("when zip sections cannot be read, rather than leaving them out", async () => {
    const error = await refused(database(people(2), [], { failTables: ["newsletter_zip_sections"] }));
    expect(error).toContain("could not read zip sections");
    expect(error).toContain("0018_newsletter_zip_sections.sql");
  });

  test("when who is next cannot be saved", async () => {
    const db = database(people(2), [], { failOps: new Set(["newsletter_sends:upsert"]) });
    const result = await sendIssueToAll(db.client, issue);
    expect(result).toMatchObject({ ok: false, sent: 0 });
    expect(result.error).toContain("could not save who was next");
    expect(batches).toHaveLength(0);
  });
});

describe("the test email", () => {
  test("goes only to the agent, as that zip, unsubscribes nobody and saves no row", async () => {
    const db = database(people(3), [section()]);
    expect(await sendIssueTest(db.client, issue, "53012")).toMatchObject({ ok: true, sent: 1 });
    expect(singles).toHaveLength(1);
    expect(singles[0].to).toBe(agent.replyToEmail);
    expect(singles[0].from).toBe("Anthony Stolp <anthony@news.anthonystolp.com>");
    expect(singles[0].html).toContain("Your zip: Cedarburg (53012)");
    expect(singles[0].headers["List-Unsubscribe"]).toContain(NOBODY_LEAD_ID);
    expect(keys).toEqual(["re_news"]);
    expect(batches).toHaveLength(0);
    expect(db.tables.newsletter_sends).toHaveLength(0);
  });

  test("has no zip section with no zip", async () => {
    await sendIssueTest(database([], [section()]).client, issue);
    expect(singles[0].html).not.toContain("Your zip");
  });

  for (const name of ["NEWSLETTER_FROM_EMAIL", "NEWSLETTER_RESEND_API_KEY"]) {
    test(`is refused with ${name} unset`, async () => {
      delete process.env[name];
      const result = await sendIssueTest(database([]).client, issue);
      expect(result).toMatchObject({ ok: false, refused: true });
      expect(result.error).toContain(name);
      expect(singles).toHaveLength(0);
    });
  }

  test("is refused when zip sections cannot be read", async () => {
    const result = await sendIssueTest(database([], [], { failTables: ["newsletter_zip_sections"] }).client, issue);
    expect(result).toMatchObject({ ok: false, refused: true });
    expect(singles).toHaveLength(0);
  });

  test("says so when Resend returns an error", async () => {
    answerOne = () => ({ data: null, error: { statusCode: 403, message: "domain not verified" } });
    const result = await sendIssueTest(database([]).client, issue);
    expect(result).toMatchObject({ ok: false, sent: 0 });
    expect(result.error).toContain("domain not verified");
  });
});
