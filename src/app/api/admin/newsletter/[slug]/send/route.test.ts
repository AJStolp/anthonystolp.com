import { beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { NextRequest } from "next/server";
import { fakeSupabase, type FakeSupabase } from "@/test/fake-supabase";

// T-115: the send route's own checks. Resend and Supabase are replaced (bun
// loads live keys from .env.local), so nothing leaves the machine.
let emails = 0;
mock.module("resend", () => ({
  Resend: class {
    emails = { send: async () => (emails++, { data: { id: "re" }, error: null }) };
    batch = {
      send: async (mail: unknown[]) => {
        emails += mail.length;
        return { data: { data: mail.map(() => ({ id: "re" })), errors: [] }, error: null };
      },
    };
  },
}));
let db: FakeSupabase | null;
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    if (!db) throw new Error("Supabase not configured: secret detail");
    return db.client;
  },
}));

process.env.ADMIN_COOKIE_SECRET = "test-admin-secret";
const { ADMIN_COOKIE, createSessionCookie } = await import("@/lib/admin-auth");
const { POST } = await import("./route");

beforeEach(() => {
  emails = 0;
  process.env.UNSUBSCRIBE_SECRET = "test-secret";
  process.env.NEWSLETTER_RESEND_API_KEY = "re_news";
  process.env.NEWSLETTER_FROM_EMAIL = "anthony@news.anthonystolp.com";
  db = fakeSupabase(
    {
      funnel_leads: [
        {
          id: "l1",
          source: "market-report-subscribe",
          email: "sam@example.com",
          newsletter_confirmed_at: "2026-11-01T00:00:00Z",
          unsubscribed_at: null,
        },
      ],
      newsletter_sends: [],
    },
    { unique: { newsletter_sends: ["issue_slug", "email"] } },
  );
});

const ALL = { mode: "all", confirm: "SEND 2026-12" };
async function post(body: unknown, opts: { cookie?: string | null; slug?: string } = {}) {
  const slug = opts.slug ?? "2026-12";
  const cookie = opts.cookie === undefined ? await createSessionCookie() : opts.cookie;
  const req = new NextRequest(`http://localhost:3000/api/admin/newsletter/${slug}/send`, {
    method: "POST",
    headers: cookie ? { cookie: `${ADMIN_COOKIE}=${cookie}` } : {},
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const res = await POST(req, { params: Promise.resolve({ slug }) });
  return { status: res.status, body: (await res.json()) as { error?: string; sent?: number } };
}

describe("POST /api/admin/newsletter/[slug]/send", () => {
  for (const body of [{ mode: "test" }, ALL]) {
    test(`${body.mode} is refused with no session, or a forged one`, async () => {
      for (const cookie of [null, "e30.Zm9yZ2Vk"]) {
        expect((await post(body, { cookie })).status).toBe(401);
      }
      expect(emails).toBe(0);
      expect(db!.tables.newsletter_sends).toHaveLength(0);
    });

    test(`${body.mode} sends for a signed in admin`, async () => {
      expect(await post(body)).toMatchObject({ status: 200, body: { sent: 1 } });
      expect(emails).toBe(1);
      expect(db!.tables.newsletter_sends).toHaveLength(body.mode === "all" ? 1 : 0);
    });
  }

  test("all is refused until the exact phrase for this issue is typed", async () => {
    for (const confirm of [undefined, "", "2026-12", "send 2026-12", "SEND 2026-11", "SEND 2026-12 "]) {
      const res = await post({ mode: "all", confirm });
      expect(res.status, String(confirm)).toBe(400);
      expect(res.body.error).toStartWith("Nothing was sent.");
    }
    expect(emails).toBe(0);
  });

  test("a bad body or an unknown issue sends nothing", async () => {
    for (const bad of ["not json", {}, { mode: "everyone" }, { mode: "test", zip: "abc" }]) {
      expect((await post(bad)).status).toBe(400);
    }
    expect((await post({ mode: "all", confirm: "SEND 1999-01" }, { slug: "1999-01" })).status).toBe(404);
    expect(emails).toBe(0);
  });

  test("answers 503 with the reason when it refuses to send", async () => {
    process.env.NEWSLETTER_RESEND_API_KEY = "";
    const res = await post(ALL);
    expect(res.status).toBe(503);
    expect(res.body.error).toContain("NEWSLETTER_RESEND_API_KEY");
    expect(emails).toBe(0);
  });

  test("answers 502 when the send stopped part way", async () => {
    db!.tables.newsletter_sends.push({ issue_slug: "2026-12", email: "sam@example.com" });
    expect((await post(ALL)).status).toBe(502);
    expect(emails).toBe(0);
  });

  test("answers 500 without the error's details when Supabase is not set up", async () => {
    db = null;
    const log = spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await post(ALL);
      expect(res.status).toBe(500);
      expect(res.body.error).not.toContain("secret detail");
    } finally {
      log.mockRestore();
    }
  });
});
