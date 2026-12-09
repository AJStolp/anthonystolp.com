import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { fakeSupabase, type FakeSupabase } from "@/test/fake-supabase";
import issueBody from "@content/newsletter/2026-12";

// The issue's heading after the place its zip section goes, from content/newsletter/2026-12.ts:
// what an email with no zip section shows instead of one (T-221).
const AFTER_ZIP = (() => {
  const blocks = issueBody.blocks;
  const heading = blocks.slice(blocks.findIndex((b) => b.kind === "zip")).find((b) => b.kind === "h2");
  if (!heading || heading.kind !== "h2") throw new Error("content/newsletter/2026-12.ts has no heading after its zip section");
  return heading.text;
})();

// T-186: a zip's numbers are saved, approved and found by issue, and what the
// email says about them. Every number here is made up. Resend is replaced
// before anything imports it (bun loads live keys from .env.local) and
// Supabase is in memory, so nothing leaves the machine.
const mail: { to: string; html: string; text: string }[] = [];
mock.module("resend", () => ({
  Resend: class {
    batch = {
      send: async (batch: typeof mail) => {
        mail.push(...batch);
        return { data: { data: batch.map((m) => ({ id: `re-${m.to}` })), errors: [] }, error: null };
      },
    };
  },
}));
// The January issue's words are not written yet, so it borrows Issue 1's.
// Every other issue is untouched, for the test files that run after this one.
const email = { ...(await import("./newsletter-email")) };
mock.module("./newsletter-email", () => ({
  ...email,
  renderIssueEmail: (args: Parameters<typeof email.renderIssueEmail>[0]) =>
    email.renderIssueEmail(
      args.issue.slug === "2027-01" ? { ...args, issue: { ...args.issue, slug: "2026-12" } } : args,
    ),
}));

const { getNewsletterIssue } = await import("./newsletter-issues");
const { issueZipSections, sendIssueToAll } = await import("./newsletter-send");
const { approveZipSection, renderZipSection, saveZipSection, savedZipSections, zipNumbersSchema } =
  await import("./newsletter-zip-sections");
type ZipNumbers = import("./newsletter-zip-sections").ZipNumbers;

const january = { ...getNewsletterIssue("2026-12"), slug: "2027-01" };
const december = getNewsletterIssue("2026-12");
const numbers = (over: Partial<ZipNumbers> = {}): ZipNumbers => ({
  zip: "53012",
  month: "2026-11",
  homes_sold: 1234,
  median_price: 111111,
  supply: 2.5,
  supply_kind: "months_of_supply",
  days_on_market: 33,
  days_on_market_kind: "average",
  last_year_homes_sold: 987,
  last_year_median_price: 99999,
  last_year_supply: 1.5,
  last_year_days_on_market: 44,
  ...over,
});

const env = { ...process.env };
afterEach(() => {
  process.env = { ...env };
});
let db: FakeSupabase;
const row = () => db.tables.newsletter_zip_sections[0];
beforeEach(() => {
  mail.length = 0;
  process.env.UNSUBSCRIBE_SECRET = "test-secret";
  process.env.NEWSLETTER_RESEND_API_KEY = "re_news";
  process.env.NEWSLETTER_FROM_EMAIL = "anthony@news.anthonystolp.com";
  const lead = {
    source: "market-report-subscribe",
    newsletter_confirmed_at: "2026-11-02T00:00:00Z",
    unsubscribed_at: null,
    created_at: "2026-11-01T00:00:00Z",
  };
  db = fakeSupabase(
    {
      funnel_leads: [
        { ...lead, id: "l1", email: "cedarburg@example.com", postal_code: "53012" },
        { ...lead, id: "l2", email: "grafton@example.com", postal_code: "53024" },
      ],
      newsletter_zip_sections: [],
      newsletter_sends: [],
    },
    {
      unique: {
        newsletter_zip_sections: ["issue_slug", "zip"],
        newsletter_sends: ["issue_slug", "email"],
      },
    },
  );
});

const save = (over: Partial<ZipNumbers> = {}, slug = "2027-01") =>
  saveZipSection(db.client, slug, numbers(over));
const approve = (revision = row().revision as string, zip = "53012") =>
  approveZipSection(db.client, "2027-01", zip, revision);
async function wording(over: Partial<ZipNumbers> = {}) {
  await save(over);
  const [saved] = await savedZipSections(db.client, "2027-01");
  return renderZipSection(saved);
}

describe("from saving to sending", () => {
  test("issue 2027-01 sends its approved section covering November 2026, to that zip only", async () => {
    await save();
    expect(await approve()).toBe(true);
    await sendIssueToAll(db.client, january);
    const by = Object.fromEntries(mail.map((m) => [m.to, m]));
    const cedarburg = by["cedarburg@example.com"];
    expect(cedarburg.html).toContain("Your zip: Cedarburg (53012)");
    expect(cedarburg.text).toContain(
      [
        "Your zip: Cedarburg (53012)",
        "November 2026",
        [
          "- Homes sold: 1,234 (987 in November 2025)",
          "- Median sale price: $111,111 ($99,999 in November 2025)",
          "- Months of supply: 2.5 (1.5 in November 2025)",
          "- Average days on market: 33 (44 in November 2025)",
        ].join("\n"),
        "Based on information from Metro MLS for the period November 1, 2026 through November 30, 2026.",
      ].join("\n\n"),
    );
    // Grafton has no section: no heading, and no line in its place.
    const grafton = by["grafton@example.com"];
    for (const copy of [grafton.html, grafton.text]) {
      expect(copy).toContain(AFTER_ZIP);
      expect(copy).not.toMatch(/Your zip|for the period|November 2025|53024/);
    }
  });

  test("a section is found by its own issue, whatever month it covers", async () => {
    await save({ month: "2026-12" });
    await approve();
    expect([...(await issueZipSections(db.client, january)).keys()]).toEqual(["53012"]);
    expect((await issueZipSections(db.client, december)).size).toBe(0);
  });

  test("an unapproved section is never sent", async () => {
    await save();
    expect((await issueZipSections(db.client, january)).size).toBe(0);
    await sendIssueToAll(db.client, january);
    expect(mail).toHaveLength(2);
    for (const m of mail) expect(m.html + m.text).not.toContain("Your zip");
  });

  for (const [name, over] of [["an edit", { homes_sold: 1235 }], ["saving the same numbers again", {}]] as const) {
    test(`${name} clears the approval`, async () => {
      await save();
      await approve();
      const approved = row().revision;
      expect(row().approved_at).toBeTruthy();
      await save(over);
      expect(db.tables.newsletter_zip_sections).toHaveLength(1);
      expect(row()).toMatchObject({ ...over, approved_at: null });
      expect(row().revision).not.toBe(approved);
      expect((await issueZipSections(db.client, january)).size).toBe(0);
    });
  }

  test("approving is refused when the numbers changed since they were shown", async () => {
    await save();
    const shown = row().revision as string;
    await save({ median_price: 222222 });
    expect(await approve(shown)).toBe(false);
    expect(row().approved_at).toBeNull();
    expect(await approve()).toBe(true);
    expect(row().approved_at).toBeTruthy();
  });

  test("approving one zip, or one issue, leaves the others alone", async () => {
    await save();
    await save({ zip: "53024" });
    await save({}, "2027-02");
    const [first, ...others] = db.tables.newsletter_zip_sections;
    // The same revision on each, so only the zip and the issue tell them apart.
    for (const other of others) other.revision = first.revision;
    expect(await approve()).toBe(true);
    expect(db.tables.newsletter_zip_sections.map((r) => Boolean(r.approved_at))).toEqual([true, false, false]);
  });

  for (const [month, last] of [["2026-02", "2026-02-28"], ["2028-02", "2028-02-29"], ["2026-12", "2026-12-31"]]) {
    test(`${month} is saved through ${last}`, async () => {
      await save({ month });
      expect(row()).toMatchObject({ first_day: `${month}-01`, last_day: last });
    });
  }

  for (const [what, run] of [
    ["save", () => save()],
    ["approve", () => approve("any")],
    ["read", () => issueZipSections(db.client, january)],
  ] as [string, () => Promise<unknown>][]) {
    test(`a ${what} the database refuses is an error, not a success`, async () => {
      db = fakeSupabase({}, { failTables: ["newsletter_zip_sections"] });
      await expect(run()).rejects.toThrow("newsletter_zip_sections unavailable");
    });
  }
});

describe("the wording", () => {
  test("ends with the Metro MLS line, in both halves, with no long dashes", async () => {
    const line = "Based on information from Metro MLS for the period November 1, 2026 through November 30, 2026.";
    const { bodyHtml, bodyText } = await wording();
    expect(bodyText).toEndWith(line);
    expect(bodyHtml).toEndWith(`${line}</p>`);
    expect(bodyHtml + bodyText).not.toMatch(/[–—]/);
  });

  test("the HTML half has the same lines as the plain text half", async () => {
    const { bodyHtml, bodyText } = await wording();
    const plain = (s: string) => s.replace(/<[^>]+>/g, "\n").replace(/^- /gm, "").replace(/\s+/g, " ").trim();
    expect(plain(bodyHtml)).toBe(plain(bodyText));
  });

  test("names active listings and median days on market when those are the numbers", async () => {
    const { bodyText } = await wording({
      supply: 17, last_year_supply: 16, supply_kind: "active_listings", days_on_market_kind: "median",
    });
    expect(bodyText).toContain("- Active listings: 17 (16 in November 2025)");
    expect(bodyText).toContain("- Median days on market: 33 (44 in November 2025)");
    expect(bodyText).not.toMatch(/Months of supply|Average/);
  });

  for (const [key, gone] of [
    ["last_year_median_price", "- Median sale price: $111,111"],
    ["last_year_supply", "- Months of supply: 2.5"],
    ["last_year_days_on_market", "- Average days on market: 33"],
  ] as const) {
    test(`leaves out only ${key} when it was not entered`, async () => {
      const { bodyText } = await wording({ [key]: null });
      expect(bodyText.split("\n")).toContain(gone);
      expect(bodyText.match(/in November 2025/g)).toHaveLength(3);
    });
  }

  test("a zero from last year was entered, so it shows", async () => {
    expect((await wording({ last_year_supply: 0 })).bodyText).toContain("2.5 (0 in November 2025)");
  });

  test("with 9 sales shows the count and no median sale price, this year's or last year's", async () => {
    const { bodyHtml, bodyText } = await wording({ homes_sold: 9 });
    expect(bodyText).toContain("- Homes sold: 9 (987 in November 2025)");
    expect(bodyHtml + bodyText).not.toMatch(/Median sale price|\$/);
    expect(bodyText).toContain("Months of supply");
    expect(bodyText).toContain("days on market");
  });

  test("with 10 sales shows the median", async () => {
    expect((await wording({ homes_sold: 10 })).bodyText).toContain("- Median sale price: $111,111 ($99,999 in");
  });

  test("with 9 sales last year shows that count and not that median", async () => {
    const { bodyText } = await wording({ last_year_homes_sold: 9 });
    expect(bodyText).toContain("- Homes sold: 1,234 (9 in November 2025)");
    expect(bodyText.split("\n")).toContain("- Median sale price: $111,111");
    expect(bodyText).not.toContain("99,999");
  });

  test("with 10 sales last year shows that median", async () => {
    expect((await wording({ last_year_homes_sold: 10 })).bodyText).toContain("($99,999 in November 2025)");
  });

  test("with no count from last year shows neither that count nor that median", async () => {
    const lines = (await wording({ last_year_homes_sold: null })).bodyText.split("\n");
    expect(lines).toContain("- Homes sold: 1,234");
    expect(lines).toContain("- Median sale price: $111,111");
  });
});

describe("what may be saved", () => {
  const ok = (over: Record<string, unknown>) => zipNumbersSchema.safeParse({ ...numbers(), ...over }).success;

  test("the two zips, empty numbers from last year, and no median under 10 sales", () => {
    expect(ok({})).toBe(true);
    expect(ok({ zip: "53024", supply: 2.3, days_on_market: 10.07 })).toBe(true);
    expect(
      ok({
        last_year_homes_sold: null,
        last_year_median_price: null,
        last_year_supply: null,
        last_year_days_on_market: null,
      }),
    ).toBe(true);
    expect(ok({ homes_sold: 9, median_price: null })).toBe(true);
  });

  for (const [name, over] of Object.entries({
    "another zip": { zip: "53092" },
    "a month that is not one": { month: "2026-13" },
    "a date for a month": { month: "2026-11-05" },
    "no median with 10 sales": { homes_sold: 10, median_price: null },
    "part of a sale": { homes_sold: 10.5 },
    "a negative": { days_on_market: -1 },
    "text for a number": { homes_sold: "12" },
    "no supply": { supply: null },
    "part of a listing": { supply: 2.5, supply_kind: "active_listings" },
    "part of a listing last year": { supply: 2, last_year_supply: 2.5, supply_kind: "active_listings" },
    "more than two decimals": { supply: 2.345 },
    "an unknown kind of supply": { supply_kind: "weeks" },
    "its own approval": { approved_at: "2026-11-30T00:00:00Z" },
  })) {
    test(`not ${name}`, () => expect(ok(over)).toBe(false));
  }
});
