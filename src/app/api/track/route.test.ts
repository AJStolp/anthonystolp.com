import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";

// Every touch of the database, recorded: getSupabase calls, the rate limiter
// RPC, and each tracking_events insert.
const calls = { getSupabase: 0, rpc: [] as string[], inserts: [] as Record<string, unknown>[] };

mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    calls.getSupabase++;
    return {
      rpc: async (fn: string) => {
        calls.rpc.push(fn);
        return { data: true, error: null };
      },
      from: (table: string) => ({
        insert: async (row: Record<string, unknown>) => {
          calls.inserts.push({ table, ...row });
          return { error: null };
        },
      }),
    };
  },
}));

const { POST } = await import("./route");

const originalVercelEnv = process.env.VERCEL_ENV;

function setVercelEnv(value: string | undefined) {
  if (value === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = value;
}

async function track(
  options: { headers?: Record<string, string>; body?: Record<string, unknown> } = {},
) {
  return POST(
    new Request("http://localhost:3000/api/track", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        "x-forwarded-for": "127.0.0.1",
        ...options.headers,
      },
      body: JSON.stringify({
        visitorId: "visitor-12345678",
        event: "page_view",
        path: "/buy",
        ...options.body,
      }),
    }),
  );
}

beforeEach(() => {
  calls.getSupabase = 0;
  calls.rpc.length = 0;
  calls.inserts.length = 0;
});

afterAll(() => setVercelEnv(originalVercelEnv));

describe("/api/track outside the production deployment", () => {
  for (const env of [undefined, "development", "preview"]) {
    test(`VERCEL_ENV=${env ?? "unset"} answers skipped and touches no database`, async () => {
      setVercelEnv(env);
      const res = await track();

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true, skipped: true });
      expect(calls.inserts).toEqual([]);
      expect(calls.rpc).toEqual([]);
      expect(calls.getSupabase).toBe(0);
    });
  }
});

describe("/api/track on the production deployment", () => {
  test("VERCEL_ENV=production inserts exactly one tracking_events row", async () => {
    setVercelEnv("production");
    const res = await track();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(calls.rpc).toEqual(["increment_rate_limit"]);
    expect(calls.inserts).toHaveLength(1);
    expect(calls.inserts[0]).toMatchObject({
      table: "tracking_events",
      visitor_id: "visitor-12345678",
      event: "page_view",
      path: "/buy",
      ip: "127.0.0.1",
    });
  });
});

// T-241: every row is kept and flagged, and reports read the unflagged ones.
describe("/api/track flags admin, internal, bot and test traffic", () => {
  const SAFARI =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const CHROME =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const HEADLESS =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36";

  const flagsOf = () => {
    const row = calls.inserts[0]!;
    return { is_internal: row.is_internal, is_bot: row.is_bot, is_test: row.is_test };
  };

  test.each([
    ["Safari", SAFARI],
    ["Chrome", CHROME],
  ])("a %s visitor's event is written with every flag false", async (_name, userAgent) => {
    setVercelEnv("production");
    const res = await track({ headers: { "user-agent": userAgent } });

    expect(res.status).toBe(200);
    expect(calls.inserts).toHaveLength(1);
    expect(flagsOf()).toEqual({ is_internal: false, is_bot: false, is_test: false });
  });

  test.each([
    "HeadlessChrome/131.0.0.0",
    "Playwright/1.60",
    "Puppeteer",
    "Chrome-Lighthouse",
    "PhantomJS/2.1.1",
    "python-requests/2.32.3",
    "curl/8.7.1",
    "Wget/1.24.5",
    "Mozilla/5.0 (compatible; Googlebot/2.1)",
    "SomeCrawler/1.0",
    "Baiduspider/2.0",
    "Google Web Preview",
  ])("a request from %p is kept with is_bot true", async (userAgent) => {
    setVercelEnv("production");
    const res = await track({ headers: { "user-agent": userAgent } });

    expect(res.status).toBe(200);
    expect(calls.inserts).toHaveLength(1);
    expect(flagsOf()).toEqual({ is_internal: false, is_bot: true, is_test: false });
  });

  test("a HeadlessChrome row keeps its user agent", async () => {
    setVercelEnv("production");
    await track({ headers: { "user-agent": HEADLESS } });
    expect(calls.inserts[0]).toMatchObject({ user_agent: HEADLESS, is_bot: true });
  });

  test("a device carrying the as_internal mark is written is_internal", async () => {
    setVercelEnv("production");
    await track({ headers: { "user-agent": SAFARI, cookie: "anthonystolp_vid=visitor-12345678; as_internal=1" } });
    expect(flagsOf()).toEqual({ is_internal: true, is_bot: false, is_test: false });
  });

  test("a cleared mark is not internal", async () => {
    setVercelEnv("production");
    await track({ headers: { "user-agent": SAFARI, cookie: "anthonystolp_vid=visitor-12345678" } });
    expect(flagsOf().is_internal).toBe(false);
  });

  test("the Playwright property fixture is written is_test", async () => {
    setVercelEnv("production");
    await track({ headers: { "user-agent": CHROME }, body: { path: "/property/e2e-fixture-active" } });
    expect(flagsOf()).toEqual({ is_internal: false, is_bot: false, is_test: true });
  });

  test("a utm_campaign starting with e2e or test is written is_test, from the properties or the path", async () => {
    setVercelEnv("production");
    await track({
      headers: { "user-agent": CHROME },
      body: { event: "cta_click", properties: { cta_id: "hero.value", utm_campaign: "e2e-test-20261207" } },
    });
    await track({ headers: { "user-agent": CHROME }, body: { path: "/sell?utm_campaign=test-run" } });
    await track({ headers: { "user-agent": CHROME }, body: { path: "/sell?utm_campaign=testimonials" } });

    expect(calls.inserts.map((row) => row.is_test)).toEqual([true, true, false]);
  });
});
