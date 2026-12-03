import { afterAll, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { NextRequest } from "next/server";
import { fakeSupabase, type FakeSupabase, type Row } from "@/test/fake-supabase";

// T-194: the admin's lead routes. Everyone here is made up.
let db: FakeSupabase;
mock.module("@/lib/supabase-server", () => ({ getSupabase: () => db.client }));

const before = process.env.ADMIN_COOKIE_SECRET;
process.env.ADMIN_COOKIE_SECRET = "test-admin-secret";
afterAll(() => {
  if (before === undefined) delete process.env.ADMIN_COOKIE_SECRET;
  else process.env.ADMIN_COOKIE_SECRET = before;
});

const { ADMIN_COOKIE, createSessionCookie } = await import("@/lib/admin-auth");
const { POST: addPerson } = await import("./route");
const { GET: exportCsv } = await import("./export/route");
const { GET: readPerson, PATCH: changePerson } = await import("./[id]/route");
const { POST: addNote } = await import("./[id]/notes/route");
const { POST: addActivity } = await import("./[id]/activities/route");

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const NOBODY = "33333333-3333-4333-8333-333333333333";
const PHONE = "44444444-4444-4444-8444-444444444444";

const person = (id: string, more: Row = {}): Row => ({
  id, first_name: "Pat", last_name: "Example", address: null, city: null, state: null, postal_code: null,
  county: null, mls_number: null, listing_status: null, source: "Test", stage: "new", score: null, tags: [],
  do_not_contact: false, do_not_call: false, do_not_text: true, do_not_email: false, sms_consent: false,
  created_at: "2026-12-01T00:00:00Z", ...more,
});
beforeEach(() => {
  db = fakeSupabase(
    {
      leads: [person(ID), person(OTHER, { first_name: "=HYPERLINK(1)" })],
      lead_phones: [{ id: PHONE, lead_id: ID, phone: "2625550100", status: "good", position: 0 }],
      lead_emails: [{ id: "e1", lead_id: ID, email: "pat@example.com", position: 0 }],
      lead_notes: [{ id: "n1", lead_id: ID, body: "Older", author: "Anthony", created_at: "2026-11-01T00:00:00Z" }],
      lead_activities: [
        { id: "a1", lead_id: ID, type: "call", outcome: "talked", direction: "out", automatic: false, body: null, author: "Anthony", happened_at: "2026-11-02T00:00:00Z" },
        { id: "a2", lead_id: OTHER, type: "call", outcome: null, direction: "out", automatic: false, body: null, author: "Anthony", happened_at: "2026-11-02T00:00:00Z" },
      ],
    },
    { unique: { lead_emails: ["lead_id", "email"], lead_phones: ["lead_id", "phone"] } },
  );
});

const cookie = `${ADMIN_COOKIE}=${await createSessionCookie()}`;
function req(body?: unknown, signedIn: string | null = cookie) {
  return new NextRequest("http://localhost/api/admin/people", {
    method: body === undefined ? "GET" : "POST",
    headers: signedIn ? { cookie: signedIn } : {},
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}
const at = (id: string) => ({ params: Promise.resolve({ id }) });
const lead = () => db.tables.leads![0]!;

const CALLS: [string, (r: NextRequest) => Promise<Response>, unknown][] = [
  ["add a person", (r) => addPerson(r), { firstName: "New" }],
  ["export", (r) => exportCsv(r), undefined],
  ["read a person", (r) => readPerson(r, at(ID)), undefined],
  ["change a person", (r) => changePerson(r, at(ID)), { stage: "warm" }],
  ["add a note", (r) => addNote(r, at(ID)), { body: "Hello" }],
  ["log an activity", (r) => addActivity(r, at(ID)), { type: "call" }],
];

describe("signing in", () => {
  for (const [name, call, body] of CALLS) {
    test(`${name}: refused without a session, and changes nothing`, async () => {
      const was = structuredClone(db.tables);
      for (const bad of [null, `${ADMIN_COOKIE}=`, `${ADMIN_COOKIE}=made.up`]) {
        const res = await call(req(body, bad));
        expect(res.status).toBe(401);
        expect(await res.text()).not.toContain("pat@example.com");
      }
      expect(db.tables).toEqual(was);
    });
    test(`${name}: works with a session`, async () => {
      expect([200, 201]).toContain((await call(req(body))).status);
    });
  }
});

describe("reading a person", () => {
  test("holds only their own phones, emails and history, the newest first", async () => {
    const { person: found } = (await (await readPerson(req(), at(ID))).json()) as { person: { history: Row[]; phones: Row[] } };
    expect(found.phones).toEqual([{ id: PHONE, phone: "2625550100", status: "good" }]);
    expect(found.history.map((h) => h.id)).toEqual(["a1", "n1"]);
  });

  test("nobody, or a bad id, is a 404", async () => {
    for (const id of [NOBODY, "nope"]) expect((await readPerson(req(), at(id))).status).toBe(404);
  });
});

describe("changing a person", () => {
  test("stage and tags", async () => {
    await changePerson(req({ stage: "client", tags: ["Hot"] }), at(ID));
    expect(lead()).toMatchObject({ stage: "client", tags: ["Hot"] });
  });

  test("an opt out can be turned off here, and nothing else moves with it", async () => {
    await changePerson(req({ do_not_text: false }), at(ID));
    expect(lead()).toMatchObject({ do_not_text: false, do_not_call: false, stage: "new" });
  });

  test("a phone's status, but not a phone of someone else's", async () => {
    await changePerson(req({ phone: { id: PHONE, status: "dnc" } }), at(ID));
    expect(db.tables.lead_phones![0]!.status).toBe("dnc");
    const res = await changePerson(req({ phone: { id: PHONE, status: "good" }, stage: "dead" }), at(OTHER));
    expect(res.status).toBe(404);
    expect(db.tables.lead_phones![0]!.status).toBe("dnc");
    expect(db.tables.leads![1]!.stage).toBe("new");
  });

  test("refuses nothing, an unknown stage, and a field it does not know", async () => {
    for (const bad of [{}, { stage: "hot" }, { agent_id: ID }, { do_not_text: "no" }, "{"]) {
      expect((await changePerson(req(bad), at(ID))).status).toBe(400);
    }
  });
});

describe("notes and calls", () => {
  test("are saved to that person, as Anthony", async () => {
    await addNote(req({ body: " Call after 5. " }), at(ID));
    expect(db.tables.lead_notes![1]).toMatchObject({ lead_id: ID, body: "Call after 5.", author: "Anthony" });
    await addActivity(req({ type: "call", outcome: "dnc", body: "" }), at(ID));
    expect(db.tables.lead_activities![2]).toMatchObject({ lead_id: ID, outcome: "dnc", author: "Anthony", body: null });
    expect(lead().do_not_call).toBe(true);
  });

  test("an empty note, or one for nobody, is refused", async () => {
    expect((await addNote(req({ body: "  " }), at(ID))).status).toBe(400);
    expect((await addNote(req({ body: "x" }), at(NOBODY))).status).toBe(404);
    expect((await addActivity(req({ type: "call" }), at(NOBODY))).status).toBe(404);
  });
});

describe("adding a person", () => {
  test("blank boxes are left blank, and the note is kept", async () => {
    const res = await addPerson(req({ firstName: "New", lastName: "", email: "", phone: "", city: " Grafton ", note: "From the MLS" }));
    expect(res.status).toBe(201);
    expect(db.tables.leads![2]).toMatchObject({ first_name: "New", city: "Grafton", source: "Added by hand" });
    expect(db.tables.leads![2]!.last_name).toBeUndefined();
    expect(db.tables.lead_notes![1]).toMatchObject({ body: "From the MLS", author: "Anthony" });
  });

  test("someone already here is found, not added", async () => {
    const res = await addPerson(req({ firstName: "Patrick", email: "PAT@example.com" }));
    expect(await res.json()).toEqual({ id: ID, created: false });
    expect(lead().first_name).toBe("Pat");
  });

  test("says what is wrong", async () => {
    const said = async (body: unknown) => ((await (await addPerson(req(body))).json()) as { error: string }).error;
    expect(await said({ firstName: "" })).toBe("Enter a name, email or phone");
    expect(await said({ email: "nope" })).toBe("That email is not complete");
    expect(await said({ phone: "call me" })).toBe("That is not a phone number");
  });
});

describe("the spreadsheet", () => {
  test("has everyone, their opt outs, and no cell Excel would run", async () => {
    const res = await exportCsv(req());
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="leads-\d{4}-\d\d-\d\d\.csv"$/);
    const csv = new TextDecoder("utf-8", { ignoreBOM: true }).decode(await res.arrayBuffer());
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines).toHaveLength(3);
    for (const name of ["Do not contact", "Do not call", "Do not text", "Do not email"]) expect(lines[0]).toContain(`"${name}"`);
    expect(csv).toContain('"2625550100 (good)"');
    expect(csv).toContain(`"'=HYPERLINK(1)"`);
  });
});

test("a database failure is a plain 500", async () => {
  const error = spyOn(console, "error").mockImplementation(() => {});
  try {
    db = fakeSupabase({}, { failTables: ["leads"] });
    const res = await exportCsv(req());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Something went wrong" });
  } finally {
    error.mockRestore();
  }
});
