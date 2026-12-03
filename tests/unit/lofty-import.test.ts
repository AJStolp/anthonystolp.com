import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fakeSupabase, type Row } from "../../src/test/fake-supabase";
import { countCheck, importAll } from "../../tools/lofty/import.mjs";
import { readBackup } from "../../tools/lofty/load.mjs";
import { statusesLineUp, toRows } from "../../tools/lofty/to-rows.mjs";

// Made up people. Nothing here reaches a real database.

const page = (body: unknown) => ({ pages: [{ path: "/x", raw: JSON.stringify(body) }] });

type Lists = { notes?: unknown[]; calls?: unknown[]; timeline?: unknown[]; texts?: unknown[] };
function saved(id: number, lead: Row = {}, lists: Lists = {}) {
  return {
    leadId: id,
    listed: {},
    reads: {
      lead: page({
        lead: {
          leadId: id, firstName: "Pat", lastName: "Example", stage: "New Leads", source: "my +plus leads",
          phones: [`26255501${String(id).padStart(2, "0")}`], phoneStatuses: [2], phoneConsentStates: ["Unknown consent"],
          emails: [`Pat${id}@Example.com `], tags: ["Expired"], score: 40, createTime: "2026-11-01T12:00:00GMT",
          customAttributes: [{ attributeName: "County", value: "OZAUKEE" }], ...lead,
        },
      }),
      notes: page({ notes: lists.notes ?? [] }),
      loggedCalls: page({ logType: lists.calls ?? [] }),
      loggedEmails: page({ logType: [] }),
      texts: page({ texts: lists.texts ?? [] }),
      timeline: page({ activities: lists.timeline ?? [] }),
    },
  };
}
const OK = { lineUp: true };
const note = (noteId: number, content: string) => ({
  noteId, content, createTime: "2026-11-02T15:00:00GMT", creatorName: "Anthony", systemNote: false, isPin: false, deleteFlag: false,
});
const loggedCall = (id: number, callingOutcome: string | null, leadPhoneNumber = "2625550101") => ({
  id, callingOutcome, leadPhoneNumber, content: "rang", createTime: "2026-11-28T19:01:35GMT", outboundOrInbound: "outbound",
});
const event = (id: number, channel: string, more: Row = {}) => ({
  id, channel, communicationType: "Logged", direction: "Outbound", activityTime: "2026-11-28T13:01:35-06:00", emailSubject: null, note: null, ...more,
});
const database = (seed: Record<string, Row[]> = {}) =>
  fakeSupabase(
    { leads: [], lead_phones: [], lead_emails: [], lead_notes: [], lead_activities: [], lead_lofty_raw: [], ...seed },
    { unique: {
      leads: ["lofty_id"], lead_phones: ["lead_id", "phone"], lead_emails: ["lead_id", "email"],
      lead_notes: ["lofty_key"], lead_activities: ["lofty_key"], lead_lofty_raw: ["lead_id"],
    } },
  );

describe("converting a lead", () => {
  test("keeps the name, place, tags, and time, and cleans the phone and email", () => {
    const rows = toRows(saved(1, { phones: ["+1 (262) 555-0101"] }), OK);
    expect(rows.lead).toMatchObject({
      lofty_id: 1, first_name: "Pat", county: "OZAUKEE", stage: "new", tags: ["Expired"],
      source: "Lofty: my +plus leads", created_at: "2026-11-01T12:00:00.000Z",
    });
    expect(rows.phones).toEqual([{ phone: "2625550101", position: 0, status: "good" }]);
    expect(rows.emails).toEqual([{ email: "pat1@example.com", position: 0 }]);
  });

  test("stops on a stage it does not know", () => {
    expect(() => toRows(saved(1, { stage: "Mystery" }), OK)).toThrow('"Mystery" has no match');
  });

  test("stops on a time with no time zone", () => {
    expect(() => toRows(saved(1, { createTime: "2026-11-01T12:00:00" }), OK)).toThrow("no time zone");
  });

  test("Do Not Contact is do not contact", () => {
    expect(toRows(saved(1, { stage: "Do Not Contact" }), OK).lead).toMatchObject({ stage: "dead", do_not_contact: true });
  });

  test("each opt out carries over on its own", () => {
    expect(toRows(saved(1, { cannotText: true }), OK).lead).toMatchObject({
      do_not_contact: false, do_not_call: false, do_not_text: true, do_not_email: false,
    });
    expect(toRows(saved(1, { cannotCall: true, unsubscription: true }), OK).lead).toMatchObject({
      do_not_call: true, do_not_text: false, do_not_email: true,
    });
  });

  test("a reply of STOP is do not text, and a longer reply or our own text is not", () => {
    const withText = (direction: string, textContent: string) =>
      toRows(saved(1, {}, { texts: [{ id: 1, direction, textContent }] }), OK).lead.do_not_text;
    expect(withText("Inbound", " Stop. ")).toBe(true);
    expect(withText("Inbound", "Please stop by at 5")).toBe(false);
    expect(withText("Outbound", "stop")).toBe(false);
  });

  test("a Do Not Call consent makes that phone DNC", () => {
    const rows = toRows(saved(1, { phones: ["2625550101", "2625550102"], phoneStatuses: [2, 1], phoneConsentStates: ["Do Not Call", "Unknown consent"] }), OK);
    expect(rows.phones.map((p: Row) => p.status)).toEqual(["dnc", "bad"]);
  });

  test("when statuses do not line up, phones are unknown and any DNC mark is do not contact", () => {
    const rows = toRows(saved(1, { phoneStatuses: [4] }), { lineUp: false });
    expect(rows.phones[0]!.status).toBe("unknown");
    expect(rows.lead.do_not_contact).toBe(true);
  });

  test("calls keep their outcome and time, and automatic email is marked", () => {
    const rows = toRows(saved(1, {}, {
      calls: [loggedCall(7, "VoiceMessage"), loggedCall(8, "BadNumber")],
      timeline: [event(7, "Call"), event(8, "Call"), event(9, "Email", { communicationType: "Auto", emailSubject: "Hello" })],
    }), OK);
    expect(rows.activities.map((a: Row) => [a.type, a.outcome, a.automatic])).toEqual([
      ["voicemail", null, false], ["call", "bad number", false], ["email", null, true],
    ]);
    expect(rows.activities[0]!.happened_at).toBe("2026-11-28T19:01:35.000Z");
  });

  test("stops on a kind of activity or a call outcome it does not know", () => {
    expect(() => toRows(saved(1, {}, { timeline: [event(1, "Fax")] }), OK)).toThrow("Fax");
    expect(() => toRows(saved(1, {}, { calls: [loggedCall(1, "Sang")], timeline: [event(1, "Call")] }), OK)).toThrow("Sang");
  });
});

describe("phone status order", () => {
  const lead = { phones: ["2625550101", "2625550102"], phoneConsentStates: ["", ""] };
  test("a logged bad number that agrees lines up, and one that does not is caught", () => {
    const calls = { calls: [loggedCall(1, "BadNumber", "2625550102")] };
    expect(statusesLineUp([saved(1, { ...lead, phoneStatuses: [2, 1] }, calls)])).toMatchObject({ agree: 1, lineUp: true });
    expect(statusesLineUp([saved(1, { ...lead, phoneStatuses: [1, 2] }, calls)]).lineUp).toBe(false);
  });
  test("a missing status is caught", () => {
    expect(statusesLineUp([saved(1, { ...lead, phoneStatuses: [2] })]).lineUp).toBe(false);
  });
});

describe("saving", () => {
  const two = () => [
    toRows(saved(1, {}, { notes: [note(0, "first"), note(0, "second")], calls: [loggedCall(7, "Talked")], timeline: [event(7, "Call")] }), OK),
    toRows(saved(2), OK),
  ];

  test("adds everything, keeps Lofty's own data, and the counts match", async () => {
    const db = database();
    const report = await importAll(db.client, two());
    expect(report).toEqual({ added: 2, merged: [], possibleDuplicates: [] });
    expect(db.tables.lead_notes).toHaveLength(2);
    expect(db.tables.lead_lofty_raw).toHaveLength(2);
    expect((await countCheck(db.client, two())).filter((c) => !c.same)).toEqual([]);
  });

  test("a second run adds nothing and keeps what AJ edited", async () => {
    const db = database();
    await importAll(db.client, two());
    Object.assign(db.tables.leads![0]!, { stage: "client", tags: ["Mine"], do_not_text: true });
    db.tables.lead_phones![0]!.status = "bad";
    const before = structuredClone(db.tables);
    const report = await importAll(db.client, two());
    expect(report.added).toBe(0);
    expect(db.tables).toEqual(before);
  });

  test("a second run still applies a new opt out and a new DNC mark", async () => {
    const db = database();
    await importAll(db.client, [toRows(saved(1), OK)]);
    await importAll(db.client, [toRows(saved(1, { cannotCall: true, phoneStatuses: [4] }), OK)]);
    expect(db.tables.leads![0]!.do_not_call).toBe(true);
    expect(db.tables.lead_phones![0]!.status).toBe("dnc");
  });

  test("joins a person a form already added, without turning off their opt out", async () => {
    const db = database({
      leads: [{ id: "a", lofty_id: null, first_name: "Patricia", tags: [], do_not_email: true }],
      lead_emails: [{ id: "e", lead_id: "a", email: "pat1@example.com" }],
    });
    const report = await importAll(db.client, [toRows(saved(1, { cannotText: true }), OK)]);
    expect(report.merged).toEqual([{ loftyId: 1, leadId: "a" }]);
    expect(db.tables.leads).toHaveLength(1);
    expect(db.tables.leads![0]).toMatchObject({ first_name: "Patricia", do_not_email: true, do_not_text: true });
  });

  test("does not join when the phone is one person and the email another", async () => {
    const db = database({
      leads: [{ id: "a", lofty_id: null, tags: [] }, { id: "b", lofty_id: null, tags: [] }],
      lead_emails: [{ id: "e", lead_id: "a", email: "pat1@example.com" }],
      lead_phones: [{ id: "p", lead_id: "b", phone: "2625550101" }],
    });
    const report = await importAll(db.client, [toRows(saved(1), OK)]);
    expect(report.possibleDuplicates).toEqual([1]);
    expect(db.tables.leads).toHaveLength(3);
    expect(db.tables.leads![2]!.tags).toEqual(["Expired", "Possible duplicate"]);
  });

  test("stops when the database refuses a write", async () => {
    const db = fakeSupabase({}, { failTables: ["leads"] });
    await expect(importAll(db.client, two())).rejects.toThrow("leads unavailable");
  });

  test("a missing row shows up in the counts", async () => {
    const db = database();
    await importAll(db.client, two());
    db.tables.lead_notes!.pop();
    expect((await countCheck(db.client, two())).find((c) => c.what === "notes")).toMatchObject({ backup: 2, ours: 1, same: false });
  });
});

describe("reading the backup", () => {
  let folder: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "lofty-import-"));
    mkdirSync(join(folder, "leads"));
    writeFileSync(join(folder, "leads", "1.json"), JSON.stringify(saved(1)));
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));
  const summary = (value: unknown) => writeFileSync(join(folder, "summary.json"), JSON.stringify(value));

  test("reads a complete one, and refuses an incomplete one or one with a file missing", () => {
    summary({ complete: true, leadsSaved: 1 });
    expect(readBackup(folder)).toHaveLength(1);
    summary({ complete: false, leadsSaved: 1 });
    expect(() => readBackup(folder)).toThrow("not complete");
    summary({ complete: true, leadsSaved: 2 });
    expect(() => readBackup(folder)).toThrow("should hold 2");
  });
});
