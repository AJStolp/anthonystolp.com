import { beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { NextRequest } from "next/server";
import { fakeSupabase, type FakeSupabase } from "@/test/fake-supabase";

// T-186: the save and approve route's own checks, and the form's fields going
// through it. Supabase is in memory and every number is made up.
let db: FakeSupabase | null;
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    if (!db) throw new Error("Supabase not configured: secret detail");
    return db.client;
  },
}));

process.env.ADMIN_COOKIE_SECRET = "test-admin-secret";
const { ADMIN_COOKIE, createSessionCookie } = await import("@/lib/admin-auth");
const { zipFields, zipNumbers } = await import("@/components/admin/ZipSectionForm");
const { POST } = await import("./route");
type ZipSectionRow = import("@/lib/newsletter-zip-sections").ZipSectionRow;

const TABLE = "newsletter_zip_sections";
const rows = () => db!.tables[TABLE];
beforeEach(() => {
  db = fakeSupabase({ [TABLE]: [] }, { unique: { [TABLE]: ["issue_slug", "zip"] } });
});

// What a person types, with every box for last year left empty.
const typed = {
  ...zipFields(null),
  month: "2026-11",
  homes_sold: "1234",
  median_price: "111111",
  supply: "2.5",
  days_on_market: "33",
};
const save = (zip = "53012", over = {}) => ({
  action: "save",
  numbers: zipNumbers(zip, { ...typed, ...over }),
});
const approve = (revision: unknown, zip = "53012") => ({ action: "approve", zip, revision });

async function post(body: unknown, opts: { cookie?: string | null; slug?: string } = {}) {
  const slug = opts.slug ?? "2027-01";
  const cookie = opts.cookie === undefined ? await createSessionCookie() : opts.cookie;
  const req = new NextRequest(`http://localhost:3000/api/admin/newsletter/${slug}/zip-section`, {
    method: "POST",
    headers: cookie ? { cookie: `${ADMIN_COOKIE}=${cookie}` } : {},
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const res = await POST(req, { params: Promise.resolve({ slug }) });
  return { status: res.status, error: ((await res.json()) as { error?: string }).error };
}

describe("POST /api/admin/newsletter/[slug]/zip-section", () => {
  test("no session, or a forged one, is a 401 and changes nothing", async () => {
    await post(save());
    const before = structuredClone(rows());
    for (const cookie of [null, "e30.Zm9yZ2Vk"]) {
      expect((await post(save("53024"), { cookie })).status).toBe(401);
      expect((await post(save("53012", { homes_sold: "99" }), { cookie })).status).toBe(401);
      expect((await post(approve(before[0].revision), { cookie })).status).toBe(401);
    }
    expect(rows()).toEqual(before);
  });

  test("saves an issue that does not exist yet, then approves it", async () => {
    expect((await post(save())).status).toBe(200);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({
      issue_slug: "2027-01",
      zip: "53012",
      first_day: "2026-11-01",
      last_day: "2026-11-30",
      homes_sold: 1234,
      approved_at: null,
    });
    expect((await post(approve(rows()[0].revision))).status).toBe(200);
    expect(rows()[0].approved_at).toBeTruthy();
  });

  test("an empty box is saved as no number, never as zero", async () => {
    await post(save());
    expect(rows()[0]).toMatchObject({
      last_year_homes_sold: null,
      last_year_median_price: null,
      last_year_supply: null,
      last_year_days_on_market: null,
    });
  });

  test("each box is saved in its own column, and shows again as it was typed", async () => {
    const all = {
      ...typed,
      supply: "21",
      supply_kind: "active_listings",
      days_on_market_kind: "median",
      last_year_homes_sold: "555",
      last_year_median_price: "77777",
      last_year_supply: "22",
      last_year_days_on_market: "44.5",
    };
    expect((await post(save("53024", all))).status).toBe(200);
    expect(rows()[0]).toMatchObject({
      zip: "53024",
      median_price: 111111,
      supply: 21,
      days_on_market: 33,
      last_year_homes_sold: 555,
      last_year_median_price: 77777,
      last_year_supply: 22,
      last_year_days_on_market: 44.5,
    });
    expect(zipFields(rows()[0] as unknown as ZipSectionRow)).toEqual(all);
  });

  test("a stale approve is a 409 that says why, and approves nothing", async () => {
    await post(save());
    const shown = rows()[0].revision;
    await post(save("53012", { homes_sold: "1235" }));
    const res = await post(approve(shown));
    expect(res.status).toBe(409);
    expect(res.error).toStartWith("Not approved. These numbers changed");
    expect(rows()[0].approved_at).toBeNull();
  });

  test("approving a zip with nothing saved is refused", async () => {
    expect((await post(approve(crypto.randomUUID()))).status).toBe(409);
    expect(rows()).toHaveLength(0);
  });

  test("a bad zip, number or body is a 400 that names the problem, and saves nothing", async () => {
    for (const [body, problem] of [
      [save("53092"), "zip"],
      [save("53012", { homes_sold: "" }), "homes sold"],
      [save("53012", { median_price: "" }), "median price: needed when 10 or more homes sold"],
      [save("53012", { month: "November" }), "month: must look like 2026-11"],
      [approve("not-a-revision"), "revision"],
      ["not json", "Nothing was changed"],
      [{ action: "publish" }, "action"],
    ] as [unknown, string][]) {
      const res = await post(body);
      expect(res.status, problem).toBe(400);
      expect(res.error).toContain(problem);
      expect(res.error).toStartWith("Nothing was changed.");
    }
    expect(rows()).toHaveLength(0);
  });

  test("an issue that is not a year and month is a 400", async () => {
    for (const slug of ["2027-13", "january", "2027-01-05"]) {
      expect((await post(save(), { slug })).status, slug).toBe(400);
    }
    expect(rows()).toHaveLength(0);
  });

  for (const [name, broken] of [
    ["a missing table", () => fakeSupabase({}, { failTables: [TABLE] })],
    ["Supabase not set up", () => null],
  ] as [string, () => FakeSupabase | null][]) {
    test(`${name} is a 503 that names the migration and no details`, async () => {
      db = broken();
      const log = spyOn(console, "error").mockImplementation(() => {});
      try {
        for (const body of [save(), approve(crypto.randomUUID())]) {
          const res = await post(body);
          expect(res.status).toBe(503);
          expect(res.error).toContain("0018_newsletter_zip_sections.sql");
          expect(res.error).not.toMatch(/secret detail|unavailable/);
        }
      } finally {
        log.mockRestore();
      }
    });
  }
});
