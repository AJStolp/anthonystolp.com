import { afterAll, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { fakeSupabase, type FakeSupabase, type Row } from "@/test/fake-supabase";

let db: FakeSupabase;
mock.module("@/lib/supabase-server", () => ({ getSupabase: () => db.client }));

const { POST: createLead } = await import("./route");
const { PATCH: changeLead } = await import("./[id]/route");
const { POST: createNote } = await import("./[id]/notes/route");
const { POST: createActivity } = await import("./[id]/activities/route");

const before = process.env.CRM_API_KEY;
afterAll(() => {
  if (before === undefined) delete process.env.CRM_API_KEY;
  else process.env.CRM_API_KEY = before;
});

const ID = "11111111-1111-4111-8111-111111111111";
const NOBODY = "22222222-2222-4222-8222-222222222222";
const lead = (): Row => db.tables.leads![0]!;

beforeEach(() => {
  process.env.CRM_API_KEY = "crm-test-key";
  db = fakeSupabase(
    { leads: [{ id: ID, stage: "new", tags: [], do_not_text: true, do_not_call: false }] },
    { unique: { lead_emails: ["lead_id", "email"], lead_phones: ["lead_id", "phone"] } },
  );
});

const req = (body: unknown, auth: string | null = "Bearer crm-test-key") =>
  new Request("http://localhost/api/crm/leads", {
    method: "POST",
    headers: auth === null ? {} : { authorization: auth },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const at = (id: string) => ({ params: Promise.resolve({ id }) });

// Each route with a body it accepts.
const CALLS: [string, (r: Request) => Promise<Response>, object][] = [
  ["create a lead", (r) => createLead(r), { source: "bot", email: "pat@example.com" }],
  ["change a lead", (r) => changeLead(r, at(ID)), { stage: "warm" }],
  ["add a note", (r) => createNote(r, at(ID)), { body: "Hello" }],
  ["log an activity", (r) => createActivity(r, at(ID)), { type: "call" }],
];

describe("the key", () => {
  for (const [name, call, body] of CALLS) {
    test(`${name}: a missing, wrong or bare key is refused and changes nothing`, async () => {
      const was = structuredClone(db.tables);
      for (const auth of [null, "", "Bearer ", "Bearer wrong", "crm-test-key", "Bearer crm-test-key2"]) {
        expect((await call(req(body, auth))).status).toBe(401);
      }
      expect(db.tables).toEqual(was);
    });

    test(`${name}: refused when CRM_API_KEY is not set`, async () => {
      for (const unset of [undefined, ""]) {
        if (unset === undefined) delete process.env.CRM_API_KEY;
        else process.env.CRM_API_KEY = unset;
        for (const auth of ["Bearer ", "Bearer undefined", "Bearer crm-test-key"]) {
          expect((await call(req(body, auth))).status).toBe(401);
        }
      }
    });

    test(`${name}: the right key is accepted`, async () => {
      expect([200, 201]).toContain((await call(req(body))).status);
    });

    test(`${name}: bad JSON and unknown fields are refused`, async () => {
      expect((await call(req("{"))).status).toBe(400);
      expect((await call(req({ ...body, surprise: 1 }))).status).toBe(400);
    });
  }
});

describe("creating a lead", () => {
  test("adds the person and the note, then finds them again", async () => {
    const body = { source: "bot", firstName: "Pat", email: "pat@example.com", note: "From the MLS", author: "lead bot" };
    const first = await createLead(req(body));
    expect(first.status).toBe(201);
    const { id } = (await first.json()) as { id: string };
    expect(db.tables.lead_notes).toMatchObject([{ lead_id: id, body: "From the MLS", author: "lead bot" }]);
    const again = await createLead(req({ source: "bot", email: "PAT@example.com" }));
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ id, created: false });
  });

  test("needs a name, email or phone, and a phone has to be one", async () => {
    expect((await createLead(req({ source: "bot" }))).status).toBe(400);
    expect((await createLead(req({ source: "bot", phone: "n/a" }))).status).toBe(400);
  });
});

describe("changing a lead", () => {
  test("changes stage, score and tags", async () => {
    await changeLead(req({ stage: "client", score: 80, tags: ["Hot"] }), at(ID));
    expect(lead()).toMatchObject({ stage: "client", score: 80, tags: ["Hot"] });
  });

  test("can turn an opt out on, and has no way to turn one off", async () => {
    expect((await changeLead(req({ optOuts: ["do_not_call"] }), at(ID))).status).toBe(200);
    expect(lead().do_not_call).toBe(true);
    for (const off of [{ do_not_text: false }, { optOuts: [] }, { optOuts: { do_not_text: false } }]) {
      expect((await changeLead(req(off), at(ID))).status).toBe(400);
    }
    expect(lead().do_not_text).toBe(true);
  });

  test("refuses an unknown stage and an empty change", async () => {
    expect((await changeLead(req({ stage: "hot" }), at(ID))).status).toBe(400);
    expect((await changeLead(req({}), at(ID))).status).toBe(400);
  });
});

test("a lead that is not there is a 404 and adds nothing", async () => {
  for (const id of [NOBODY, "not-an-id"]) {
    expect((await changeLead(req({ stage: "warm" }), at(id))).status).toBe(404);
    expect((await createNote(req({ body: "x" }), at(id))).status).toBe(404);
    expect((await createActivity(req({ type: "call" }), at(id))).status).toBe(404);
  }
  expect(db.tables.lead_notes ?? []).toHaveLength(0);
  expect(db.tables.lead_activities ?? []).toHaveLength(0);
});

test("logs an activity with its outcome and time", async () => {
  const res = await createActivity(
    req({ type: "voicemail", direction: "out", body: "Left a message", happenedAt: "2026-12-01T10:00:00-06:00" }),
    at(ID),
  );
  expect(res.status).toBe(201);
  expect(db.tables.lead_activities).toMatchObject([
    { lead_id: ID, type: "voicemail", direction: "out", happened_at: "2026-12-01T10:00:00-06:00" },
  ]);
});

test("a database failure is a plain 500 with no database message", async () => {
  const error = spyOn(console, "error").mockImplementation(() => {});
  try {
    db = fakeSupabase({}, { failTables: ["leads", "lead_emails"] });
    const res = await createLead(req({ source: "bot", email: "pat@example.com" }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Something went wrong" });
  } finally {
    error.mockRestore();
  }
});
