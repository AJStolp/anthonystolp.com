import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { NextRequest } from "next/server";
import { fakeSupabase, type FakeSupabase } from "@/test/fake-supabase";

// T-248: the admin makes a short link for a printed piece; a target off this
// site is refused.
let db: FakeSupabase;
mock.module("@/lib/supabase-server", () => ({ getSupabase: () => db.client }));

const before = process.env.ADMIN_COOKIE_SECRET;
process.env.ADMIN_COOKIE_SECRET = "test-admin-secret";
afterAll(() => {
  if (before === undefined) delete process.env.ADMIN_COOKIE_SECRET;
  else process.env.ADMIN_COOKIE_SECRET = before;
});

const { ADMIN_COOKIE, createSessionCookie } = await import("@/lib/admin-auth");
const { POST } = await import("./route");
const { GET: qr } = await import("./[token]/qr/route");

beforeEach(() => {
  db = fakeSupabase({ link_tokens: [] });
});

const cookie = `${ADMIN_COOKIE}=${await createSessionCookie()}`;
const SIGN = {
  targetPath: "/sell",
  utm_source: "sign",
  utm_medium: "print",
  utm_campaign: "yard-sell",
  utm_content: "sign-014",
};

function make(body: unknown, withCookie = true) {
  return POST(
    new NextRequest("http://localhost:3000/api/admin/links", {
      method: "POST",
      headers: { "content-type": "application/json", ...(withCookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );
}

describe("making a short link", () => {
  test("stores the target and the four UTM tags in context", async () => {
    const res = await make(SIGN);
    expect(res.status).toBe(200);
    const { token, fullUrl } = (await res.json()) as { token: string; fullUrl: string };
    expect(fullUrl).toMatch(new RegExp(`/n/${token}$`));
    expect(db.inserts.link_tokens).toHaveLength(1);
    expect(db.inserts.link_tokens![0]).toMatchObject({
      token,
      target_url: "/sell",
      context: {
        kind: "print",
        utm_source: "sign",
        utm_medium: "print",
        utm_campaign: "yard-sell",
        utm_content: "sign-014",
      },
    });
  });

  test.each(["//evil.example", "/\\evil.example", "https://evil.example", "https://anthonystolp.com/sell"])(
    "refuses the target %p",
    async (targetPath) => {
      const res = await make({ ...SIGN, targetPath });
      expect(res.status).toBe(400);
      expect(db.inserts.link_tokens).toBeUndefined();
    },
  );

  test("refuses anyone not signed in", async () => {
    const res = await make(SIGN, false);
    expect(res.status).toBe(401);
    expect(db.inserts.link_tokens).toBeUndefined();
  });
});

describe("a short link's QR code", () => {
  async function download(token: string, query: string) {
    return qr(
      new NextRequest(`http://localhost:3000/api/admin/links/${token}/qr?${query}`, { headers: { cookie } }),
      { params: Promise.resolve({ token }) },
    );
  }

  test("downloads as PNG and SVG", async () => {
    const { token } = (await (await make(SIGN)).json()) as { token: string };

    const png = await download(token, "size=512&download=1");
    expect(png.status).toBe(200);
    expect(png.headers.get("content-type")).toBe("image/png");
    expect(png.headers.get("content-disposition")).toBe(`attachment; filename="qr-${token}.png"`);
    const bytes = new Uint8Array(await png.arrayBuffer());
    expect([...bytes.slice(1, 4)].map((b) => String.fromCharCode(b)).join("")).toBe("PNG");

    const svg = await download(token, "format=svg&download=1");
    expect(svg.headers.get("content-type")).toBe("image/svg+xml");
    expect(await svg.text()).toContain("<svg");
  });

  test("is not found for an unknown token", async () => {
    const res = await download("NoSuchToken", "format=svg");
    expect(res.status).toBe(404);
  });
});
