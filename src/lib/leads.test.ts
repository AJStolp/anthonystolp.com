import { beforeEach, describe, expect, spyOn, test } from "bun:test";
import { fakeSupabase, type FakeSupabase, type Row } from "@/test/fake-supabase";
import { logActivity, phoneDigits, saveFormLead, saveLead, updateLead } from "./leads";

const UNIQUE = { lead_emails: ["lead_id", "email"], lead_phones: ["lead_id", "phone"] };
let db: FakeSupabase;
const seed = (rows: Record<string, Row[]> = {}) => {
  db = fakeSupabase(rows, { unique: UNIQUE });
};
beforeEach(() => seed());

const rows = (table: string): Row[] => db.tables[table] ?? [];
const sam = { firstName: "Sam", lastName: "Tester", email: " Sam@Example.com ", phone: "+1 (262) 555-0100", source: "Test" };

describe("saveLead", () => {
  test("adds a new person with a clean email and phone", async () => {
    const saved = await saveLead(db.client, { ...sam, tags: ["Buyer", "Buyer", " "], smsConsent: true });
    expect(saved.created).toBe(true);
    expect(rows("leads")[0]).toMatchObject({ first_name: "Sam", source: "Test", tags: ["Buyer"], sms_consent: true });
    expect(rows("lead_emails")).toMatchObject([{ lead_id: saved.id, email: "sam@example.com" }]);
    expect(rows("lead_phones")).toMatchObject([{ lead_id: saved.id, phone: "2625550100" }]);
  });

  test("finds the person by email or by phone alone", async () => {
    const { id } = await saveLead(db.client, sam);
    expect(await saveLead(db.client, { source: "x", email: "SAM@example.com" })).toEqual({ id, created: false });
    expect(await saveLead(db.client, { source: "x", phone: "262.555.0100" })).toEqual({ id, created: false });
    expect(rows("leads")).toHaveLength(1);
  });

  test("keeps what is already there, fills in blanks, and adds new tags", async () => {
    await saveLead(db.client, { ...sam, tags: ["Buyer"] });
    Object.assign(rows("leads")[0]!, { stage: "client", do_not_text: true });
    await saveLead(db.client, { ...sam, firstName: "Samuel", city: "Grafton", tags: ["Seller"], smsConsent: true, source: "Other" });
    expect(rows("leads")).toHaveLength(1);
    expect(rows("leads")[0]).toMatchObject({
      first_name: "Sam", city: "Grafton", tags: ["Buyer", "Seller"], source: "Test",
      stage: "client", sms_consent: true,
      // Checking the box on a form does not undo an opt out.
      do_not_text: true,
    });
  });

  test("a form without consent does not take consent away", async () => {
    await saveLead(db.client, { ...sam, smsConsent: true });
    await saveLead(db.client, { ...sam, smsConsent: false });
    expect(rows("leads")[0]!.sms_consent).toBe(true);
  });

  test("does not join two people, and does not add a third time", async () => {
    await saveLead(db.client, { source: "x", email: "sam@example.com" });
    await saveLead(db.client, { source: "x", phone: "2625550100" });
    const mixed = await saveLead(db.client, { ...sam, tags: ["Buyer"] });
    expect(mixed.created).toBe(true);
    expect(rows("leads")[2]!.tags).toEqual(["Buyer", "Possible duplicate"]);
    expect(await saveLead(db.client, sam)).toEqual({ id: mixed.id, created: false });
    expect(rows("leads")).toHaveLength(3);
  });

  // T-217: a test submission's person is a test person, kept apart.
  test("a test person is added with is_test, and joins the test person they match", async () => {
    const saved = await saveLead(db.client, { ...sam, isTest: true });
    expect(rows("leads")[0]).toMatchObject({ first_name: "Sam", is_test: true });
    expect(await saveLead(db.client, { source: "x", email: "sam@example.com", isTest: true })).toEqual({
      id: saved.id,
      created: false,
    });
    expect(rows("leads")).toHaveLength(1);
  });

  test("a test submission never joins a real person, nor a real one a test person", async () => {
    const real = await saveLead(db.client, sam);
    const test = await saveLead(db.client, { source: "x", phone: "262-555-0100", isTest: true });
    expect(test.created).toBe(true);
    expect(test.id).not.toBe(real.id);
    expect(rows("leads").find((r) => r.id === real.id)).not.toHaveProperty("is_test");
    expect(rows("leads").find((r) => r.id === test.id)!.is_test).toBe(true);
    // Each kind still finds its own.
    expect(await saveLead(db.client, { source: "x", phone: "2625550100" })).toEqual({ id: real.id, created: false });
    expect(await saveLead(db.client, { source: "x", phone: "2625550100", isTest: true })).toEqual({
      id: test.id,
      created: false,
    });
    expect(rows("leads")).toHaveLength(2);
  });

  test("something that is not a phone is not saved as one", () => {
    expect(phoneDigits("call me")).toBeNull();
    expect(phoneDigits("12345")).toBeNull();
    expect(phoneDigits("1-262-555-0100")).toBe("2625550100");
  });
});

describe("opt outs", () => {
  test("can only be turned on", async () => {
    const { id } = await saveLead(db.client, sam);
    await updateLead(db.client, id, { optOuts: ["do_not_text"] });
    await updateLead(db.client, id, { stage: "warm", optOuts: [] });
    expect(rows("leads")[0]).toMatchObject({ do_not_text: true, stage: "warm" });
  });

  test("a call that ends in DNC turns on do not call", async () => {
    const { id } = await saveLead(db.client, sam);
    await logActivity(db.client, id, { type: "call", outcome: "dnc" }, "bot");
    expect(rows("leads")[0]!.do_not_call).toBe(true);
    expect(rows("lead_activities")[0]).toMatchObject({ lead_id: id, type: "call", outcome: "dnc", author: "bot" });
  });
});

describe("saveFormLead", () => {
  test("saves the person, points the form at them, and adds the note", async () => {
    seed({ funnel_leads: [{ id: "f1", crm_lead_id: null }] });
    await saveFormLead(() => db.client, { ...sam, note: "Wants to sell." }, "f1");
    expect(rows("funnel_leads")[0]!.crm_lead_id).toBe(rows("leads")[0]!.id as string);
    expect(rows("lead_notes")).toMatchObject([{ body: "Wants to sell.", author: "anthonystolp.com" }]);
  });

  // T-242: each submission adds its own attribution row, read from its row.
  test("a second submission by the same person adds a second attribution row and leaves the first", async () => {
    seed({
      funnel_leads: [
        { id: "f1", crm_lead_id: null, source: "home-value", raw: { visitorId: "v1", entryCtaId: "hero.value", utm: { source: "gbp" } } },
        { id: "f2", crm_lead_id: null, source: "contact-form", raw: { visitorId: "v1", utm: { source: "facebook" } } },
      ],
    });
    const first = await saveFormLead(() => db.client, sam, "f1");
    const firstRow = { ...rows("lead_attribution")[0] };
    const second = await saveFormLead(() => db.client, { ...sam, source: "Contact" }, "f2");
    expect(first).toEqual(second);
    expect(rows("leads")).toHaveLength(1);
    expect(rows("lead_attribution")).toMatchObject([
      { lead_id: rows("leads")[0]!.id, funnel_lead_id: "f1", form_id: "home_value", entry_cta_id: "hero.value", first_source: "gbp" },
      { lead_id: rows("leads")[0]!.id, funnel_lead_id: "f2", form_id: "contact_home", entry_cta_id: null, first_source: "facebook" },
    ]);
    expect(rows("lead_attribution")[0]).toEqual(firstRow);
  });

  test("an attribution that cannot be saved leaves the person saved", async () => {
    const error = spyOn(console, "error").mockImplementation(() => {});
    try {
      db = fakeSupabase(
        { funnel_leads: [{ id: "f1", crm_lead_id: null, source: "home-value", raw: {} }] },
        { unique: UNIQUE, failTables: ["lead_attribution"] },
      );
      const result = await saveFormLead(() => db.client, sam, "f1");
      expect(result.saved).toBe(true);
      expect(rows("leads")).toHaveLength(1);
      expect(error).toHaveBeenCalledTimes(1);
    } finally {
      error.mockRestore();
    }
  });

  test("never throws, whether the database is missing or refuses", async () => {
    const error = spyOn(console, "error").mockImplementation(() => {});
    try {
      await saveFormLead(() => { throw new Error("no database"); }, sam, null);
      const broken = fakeSupabase({}, { failTables: ["leads"] });
      await saveFormLead(() => broken.client, sam, null);
      expect(error).toHaveBeenCalledTimes(2);
    } finally {
      error.mockRestore();
    }
  });
});
