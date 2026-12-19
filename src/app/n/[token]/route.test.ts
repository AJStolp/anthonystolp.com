import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { NextRequest } from "next/server";
import { fakeSupabase, type FakeSupabase } from "@/test/fake-supabase";

// T-248: a scan of a printed short link redirects with the token's UTM tags,
// and only the production deployment records it.
let db: FakeSupabase;
const rpcs: Array<{ fn: string; args: unknown }> = [];
let overLimit = false;
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => ({
    from: db.client.from,
    rpc: async (fn: string, args: unknown) => {
      rpcs.push({ fn, args });
      return { data: !(overLimit && fn === "increment_rate_limit"), error: null };
    },
  }),
}));

const { GET } = await import("./route");

const SIGN = {
  token: "SignToken14",
  target_url: "/sell",
  context: { kind: "print", utm_source: "sign", utm_medium: "print", utm_campaign: "yard-sell", utm_content: "sign-014" },
  agent_id: null,
  expires_at: null,
  hit_count: 0,
};

beforeEach(() => {
  db = fakeSupabase({
    link_tokens: [
      SIGN,
      { ...SIGN, token: "EvilTarget1", target_url: "//evil.example" },
      { ...SIGN, token: "Backslash11", target_url: "/\\evil.example" },
    ],
  });
  rpcs.length = 0;
  overLimit = false;
});

const originalVercelEnv = process.env.VERCEL_ENV;
afterAll(() => {
  if (originalVercelEnv === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = originalVercelEnv;
});
function setVercelEnv(value: string | undefined) {
  if (value === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = value;
}

// A QR scan: a phone's camera opens the URL with no Referer.
async function scan(token: string, headers: Record<string, string> = {}) {
  const req = new NextRequest(`https://anthonystolp.com/n/${token}`, {
    headers: { "user-agent": "phone", "x-forwarded-for": "203.0.113.9", ...headers },
  });
  return GET(req, { params: Promise.resolve({ token }) });
}

describe("/n/<token> redirects", () => {
  test("to the target with all four UTM tags, and sets the token cookie", async () => {
    setVercelEnv(undefined);
    const res = await scan(SIGN.token);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      "https://anthonystolp.com/sell?utm_source=sign&utm_medium=print&utm_campaign=yard-sell&utm_content=sign-014",
    );
    expect(res.headers.get("set-cookie")).toContain(`anthonystolp_token=${SIGN.token}`);
  });

  test.each(["EvilTarget1", "Backslash11"])("a stored off site target (%s) lands on home", async (token) => {
    setVercelEnv(undefined);
    const res = await scan(token);
    expect(res.headers.get("location")).toBe("https://anthonystolp.com/");
  });

  test("an unknown token lands on home and records nothing", async () => {
    setVercelEnv("production");
    const res = await scan("NoSuchToken");
    expect(res.headers.get("location")).toBe("https://anthonystolp.com/");
    expect(db.inserts.tracking_events).toBeUndefined();
    expect(rpcs).toEqual([]);
  });
});

describe("recording a scan", () => {
  for (const env of [undefined, "development", "preview"]) {
    test(`VERCEL_ENV=${env ?? "unset"} writes nothing`, async () => {
      setVercelEnv(env);
      const res = await scan(SIGN.token);
      expect(res.status).toBe(302);
      expect(db.inserts.tracking_events).toBeUndefined();
      expect(rpcs).toEqual([]);
    });
  }

  test("production writes one campaign_landing event and bumps hit_count once", async () => {
    setVercelEnv("production");
    await scan(SIGN.token);
    expect(db.inserts.tracking_events).toHaveLength(1);
    expect(db.inserts.tracking_events![0]).toMatchObject({
      event: "campaign_landing",
      path: `/n/${SIGN.token}`,
      referrer: null,
      ip: "203.0.113.9",
      properties: { ...SIGN.context, token: SIGN.token },
      is_internal: false,
      is_bot: false,
      is_test: false,
    });
    expect(rpcs.map((r) => r.fn)).toEqual(["increment_rate_limit", "bump_link_token_hit"]);
    expect(rpcs[1]!.args).toEqual({ p_token: SIGN.token });
  });

  test("over the rate limit, the visitor is still sent on but the scan is not counted", async () => {
    setVercelEnv("production");
    overLimit = true;
    const res = await scan(SIGN.token);
    expect(res.headers.get("location")).toContain("/sell?utm_source=sign");
    expect(db.inserts.tracking_events).toBeUndefined();
    expect(rpcs.map((r) => r.fn)).toEqual(["increment_rate_limit"]);
  });

  test("a farm postcard still writes farm_visit", async () => {
    setVercelEnv("production");
    db.tables.link_tokens!.push({ ...SIGN, token: "FarmCard123", context: { kind: "farm", farm_target_id: "t1" } });
    await scan("FarmCard123");
    expect(db.inserts.tracking_events![0]).toMatchObject({ event: "farm_visit" });
  });

  // T-241: a link preview is a bot, Anthony's own scan is internal, and a
  // test campaign is a test. Each is still recorded, flagged.
  test("a link preview, a marked device and a test campaign are each flagged", async () => {
    setVercelEnv("production");
    db.tables.link_tokens!.push({ ...SIGN, token: "TestSign123", context: { ...SIGN.context, utm_campaign: "e2e-sign" } });
    await scan(SIGN.token, { "user-agent": "Slackbot-LinkExpanding 1.0" });
    await scan(SIGN.token, { cookie: "as_internal=1" });
    await scan("TestSign123");
    expect(
      db.inserts.tracking_events!.map((row) => [row.is_bot, row.is_internal, row.is_test]),
    ).toEqual([
      [true, false, false],
      [false, true, false],
      [false, false, true],
    ]);
  });
});
