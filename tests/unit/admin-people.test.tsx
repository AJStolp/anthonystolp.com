import { beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import {
  addressText,
  historyTitle,
  matches,
  matchesTouch,
  NO_TOUCH_FILTER,
  personName,
  phoneText,
  touchChoices,
} from "@/components/admin/people-format";
import { csvCell, listPeople, type ListedPerson } from "@/lib/lead-admin";
import { fakeSupabase, type FakeSupabase, type Row } from "@/test/fake-supabase";

let db: FakeSupabase;
mock.module("@/lib/supabase-server", () => ({ getSupabase: () => db.client }));
// The inbox counts use a head request, which the stand-in does not need to do.
const { default: Page } = await import("@/app/admin/leads/page");
const { PersonPanel } = await import("@/components/admin/PersonPanel");

const pat: ListedPerson = {
  id: "p1", first_name: "Pat", last_name: "Example", address: "1 Main St", city: "Grafton", state: "WI", postal_code: "53024",
  county: "Ozaukee", mls_number: "MM1234567", listing_status: "Expired", source: "Test", stage: "new", score: null, tags: ["Seller"],
  do_not_contact: false, do_not_call: false, do_not_text: false, do_not_email: false, sms_consent: false, is_test: false, created_at: "2026-12-01T00:00:00Z",
  phones: [{ id: "f1", phone: "2625550100", status: "good" }], emails: [{ id: "e1", email: "pat@example.com" }],
  came_from: null, touches: [],
};
const router = {} as AppRouterInstance;
const render = (node: React.ReactNode) =>
  renderToStaticMarkup(<AppRouterContext.Provider value={router}>{node}</AppRouterContext.Provider>);

describe("searching", () => {
  test.each(["pat ex", "PAT@EXAMPLE", "main st", "53024", "(262) 555", "0100", "seller", "mm1234567", "  "])("%p finds them", (q) => {
    expect(matches(pat, q, "")).toBe(true);
  });
  test.each(["sam", "414", "99"])("%p does not", (q) => expect(matches(pat, q, "")).toBe(false));
  test("a stage narrows it", () => {
    expect(matches(pat, "pat", "new")).toBe(true);
    expect(matches(pat, "pat", "dead")).toBe(false);
  });
});

test("names, phones, addresses and history read plainly", () => {
  expect(personName({ ...pat, first_name: null, last_name: null })).toBe("pat@example.com");
  expect(personName({ ...pat, first_name: null, last_name: null, emails: [] })).toBe("(262) 555-0100");
  expect(phoneText("123")).toBe("123");
  expect(addressText(pat)).toBe("1 Main St, Grafton, WI 53024");
  const item = { id: "1", kind: "email" as const, outcome: null, direction: "in" as const, automatic: true, body: null, author: "Lofty", at: "" };
  expect(historyTitle(item)).toBe("Automatic email, from them");
});

test("no spreadsheet cell can start a formula", () => {
  for (const bad of ["=1+1", "+1", "-1", "@x", "\t=1", " =1"]) expect(csvCell(bad).startsWith(`"'`)).toBe(true);
  expect(csvCell('a "b"')).toBe('"a ""b"""');
  expect(csvCell(null)).toBe('""');
});

test("reads past Supabase's 1,000 row limit", async () => {
  const leads = Array.from({ length: 2300 }, (_, i): Row => ({ id: `id${i}`, created_at: "2026-12-01", tags: [] }));
  const people = await listPeople(fakeSupabase({ leads, lead_phones: [], lead_emails: [] }).client);
  expect(new Set(people.map((p) => p.id)).size).toBe(2300);
});

describe("a person's page", () => {
  const show = (more: Partial<ListedPerson> = {}) =>
    render(<PersonPanel person={{ ...pat, ...more, history: [], attribution: [] }} reload={async () => {}} />);

  test("links to call, text and email someone who can be reached", () => {
    const html = show();
    for (const href of ["tel:+12625550100", "sms:+12625550100", "mailto:pat@example.com"]) expect(html).toContain(href);
  });

  test("an opt out takes away that link only, and shows its mark", () => {
    const html = show({ do_not_text: true });
    expect(html).not.toContain("sms:");
    expect(html).toContain("tel:");
    expect(html).toContain("Do not text");
  });

  test.each([
    ["do not contact", { do_not_contact: true }],
    ["a DNC phone and do not email", { do_not_email: true, phones: [{ id: "f1", phone: "2625550100", status: "dnc" as const }] }],
  ])("%s leaves no way to reach them by a click", (_, more) => {
    const html = show(more);
    for (const link of ["tel:", "sms:", "mailto:"]) expect(html).not.toContain(link);
  });

  test("text someone typed is never read as HTML", () => {
    expect(show({ first_name: "<img src=x>" })).not.toContain("<img");
  });

  test("every box has a name", () => {
    const html = show();
    for (const [, id] of html.matchAll(/<(?:input|select|textarea)[^>]*\bid="([^"]+)"/g)) {
      expect(html).toContain(`for="${id}"`);
    }
  });
});

describe("/admin/leads", () => {
  beforeEach(() => {
    db = fakeSupabase({ funnel_leads: [], leads: [{ ...pat, phones: undefined, emails: undefined }], lead_phones: [], lead_emails: [] });
  });
  const show = async (tab?: string) => render(await Page({ searchParams: Promise.resolve({ tab }) }));

  test("the People tab lists people, and the form tabs do not", async () => {
    const html = await show("people");
    expect(html).toContain("Pat Example");
    expect(html).toContain("Export CSV");
    for (const tab of [undefined, "active", "closed", "partial", "other"]) {
      const forms = await show(tab);
      expect(forms).not.toContain("Pat Example");
      expect(forms).toContain("No leads in this view.");
      for (const name of ["people", "active", "closed", "partial"]) expect(forms).toContain(`/admin/leads?tab=${name}`);
    }
  });

  // T-217: test submissions are marked Test, and a toggle hides them.
  test("test leads are shown marked Test, and hidden on request, on every tab", async () => {
    const form = (id: string, name: string, is_test: boolean) => ({
      id, name, is_test, source: "contact-form", funnel_step: "completed", status: "new",
      email: null, phone: null, created_at: "2026-12-18T00:00:00Z",
    });
    db = fakeSupabase({
      funnel_leads: [form("f1", "Real Rita", false), form("f2", "Playwright Pete", true)],
      leads: [
        { ...pat, phones: undefined, emails: undefined },
        { ...pat, id: "p2", first_name: "Tess", last_name: "Probe", is_test: true, phones: undefined, emails: undefined },
      ],
      lead_phones: [],
      lead_emails: [],
    });
    const at = async (tab: string, test?: string) =>
      render(await Page({ searchParams: Promise.resolve({ tab, test }) }));

    const all = await at("active");
    expect(all).toContain("Real Rita");
    expect(all).toContain("Playwright Pete");
    expect(all).toContain(">Test<");
    expect(all).toContain('href="/admin/leads?tab=active&amp;test=hide"');
    expect(all).toContain("Hide test leads");

    const hidden = await at("active", "hide");
    expect(hidden).toContain("Real Rita");
    expect(hidden).not.toContain("Playwright Pete");
    expect(hidden).toContain("Show test leads");
    expect(hidden).toContain('href="/admin/leads?tab=active"');
    // The other tabs keep it hidden.
    expect(hidden).toContain('href="/admin/leads?tab=people&amp;test=hide"');

    const people = await at("people");
    expect(people).toContain("Tess Probe");
    expect(people).toContain("Test. New");
    expect(people).toContain("People (2)");
    const realPeople = await at("people", "hide");
    expect(realPeople).not.toContain("Tess Probe");
    expect(realPeople).toContain("Pat Example");
    expect(realPeople).toContain("People (1)");
  });

  test("says so when leads do not load, with no database message", async () => {
    const error = spyOn(console, "error").mockImplementation(() => {});
    try {
      db = fakeSupabase({ funnel_leads: [] }, { failTables: ["leads"] });
      const html = await show("people");
      expect(html).toContain("did not load");
      expect(html).not.toContain("unavailable");
    } finally {
      error.mockRestore();
    }
  });
});

// T-242: where each lead came from, and the People list's filters on it.
describe("where they came from", () => {
  const touched = (more: Partial<ListedPerson>): ListedPerson => ({
    ...pat,
    touches: [
      { source: "gbp", medium: "organic", campaign: null },
      { source: "facebook", medium: "paid", campaign: "fall" },
    ],
    ...more,
  });

  test("a filter matches any of their forms, every value picked at once", () => {
    const p = touched({});
    expect(matchesTouch(p, NO_TOUCH_FILTER, false)).toBe(true);
    expect(matchesTouch(p, { ...NO_TOUCH_FILTER, source: "gbp" }, false)).toBe(true);
    expect(matchesTouch(p, { source: "facebook", medium: "paid", campaign: "fall" }, false)).toBe(true);
    expect(matchesTouch(p, { source: "gbp", medium: "paid", campaign: "" }, false)).toBe(false);
    expect(matchesTouch({ ...p, touches: [] }, { ...NO_TOUCH_FILTER, source: "gbp" }, false)).toBe(false);
  });

  test("a filtered list leaves test people out unless asked", () => {
    const tester = touched({ is_test: true });
    expect(matchesTouch(tester, NO_TOUCH_FILTER, false)).toBe(true);
    expect(matchesTouch(tester, { ...NO_TOUCH_FILTER, source: "gbp" }, false)).toBe(false);
    expect(matchesTouch(tester, { ...NO_TOUCH_FILTER, source: "gbp" }, true)).toBe(true);
  });

  test("each filter offers every value on record", () => {
    expect(touchChoices([touched({}), touched({ touches: [{ source: "google.com", medium: null, campaign: null }] })])).toEqual({
      source: ["facebook", "gbp", "google.com"],
      medium: ["organic", "paid"],
      campaign: ["fall"],
    });
  });

  test("the People list, the person's page and the form inbox each show a Came from line", async () => {
    const attribution = (id: string, funnel: string, created_at: string, first_source: string) => ({
      id, lead_id: "p1", funnel_lead_id: funnel, created_at, form_id: "home_value", entry_cta_id: "hero.value",
      first_source, first_medium: "organic", first_campaign: null, first_landing_path: "/sell",
    });
    db = fakeSupabase({
      funnel_leads: [
        {
          id: "f1", name: "Pat Example", is_test: false, source: "home-value", funnel_step: "completed", status: "new",
          created_at: "2026-12-18T00:00:00Z", raw: { firstTouch: { referrerHost: "google.com", landingPath: "/sell" } },
        },
      ],
      leads: [{ ...pat, phones: undefined, emails: undefined }],
      lead_phones: [],
      lead_emails: [],
      lead_attribution: [
        attribution("a2", "f2", "2026-12-18T00:00:00Z", "facebook"),
        attribution("a1", "f1", "2026-12-01T00:00:00Z", "gbp"),
      ],
    });
    const people = render(await Page({ searchParams: Promise.resolve({ tab: "people" }) }));
    expect(people).toContain("Came from: gbp / organic · CTA hero.value · form home_value · landed on /sell");
    for (const label of ["Source", "Medium", "Campaign"]) expect(people).toContain(`>${label}</label>`);

    const inbox = render(await Page({ searchParams: Promise.resolve({ tab: "active" }) }));
    expect(inbox).toContain("Came from: google.com (referrer) · form home_value · landed on /sell");

    const { getPerson } = await import("@/lib/lead-admin");
    const person = await getPerson(db.client, "p1");
    expect(person!.attribution.map((a) => a.id)).toEqual(["a2", "a1"]);
    const page = render(<PersonPanel person={person!} reload={async () => {}} />);
    expect(page).toContain("facebook / organic · CTA hero.value");
    expect(page).toContain("gbp / organic · CTA hero.value");
  });

  test("a person with no form on record says so", () => {
    const html = render(<PersonPanel person={{ ...pat, history: [], attribution: [] }} reload={async () => {}} />);
    expect(html).toContain("Came from: no form on record.");
  });
});
