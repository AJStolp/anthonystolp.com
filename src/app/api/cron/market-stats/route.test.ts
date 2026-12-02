import { afterAll, beforeEach, describe, expect, mock, setSystemTime, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fakeSupabase } from "@/test/fake-supabase";

// No real Resend or Claude. Both record any use, and every test expects none.
const emails: unknown[] = [];
mock.module("resend", () => ({
  Resend: class {
    emails = {
      send: async (msg: unknown) => {
        emails.push(msg);
        return { data: { id: "test" }, error: null };
      },
    };
  },
}));
const claudeCalls: unknown[] = [];
mock.module("@anthropic-ai/sdk", () => {
  const record = async (req: unknown) => {
    claudeCalls.push(req);
    return { parsed_output: null, content: [] };
  };
  return {
    default: class {
      messages = { parse: record, create: record };
    },
  };
});

let db = fakeSupabase();
mock.module("@/lib/supabase-server", () => ({ getSupabase: () => db.client }));

const env = { ...process.env };
const realFetch = globalThis.fetch;
process.env.CRON_SECRET = "cron-test-secret";
process.env.RESEND_API_KEY = "re_test";
process.env.ANTHROPIC_API_KEY = "sk-test";
afterAll(() => {
  process.env = env;
  globalThis.fetch = realFetch;
  setSystemTime();
});

const { GET, maxDuration } = await import("./route");
const { DEFAULT_AGENT_ID, getAgentProfile } = await import("@/lib/agent-profile");
const { getGeoSnapshot } = await import("@/lib/market-data/geo-stats");

const ZIPS = [
  "53012", "53022", "53024", "53027", "53037", "53074",
  "53080", "53086", "53090", "53092", "53095", "53097",
];

// Redfin's real header and real rows, plus the real 53012 August row repeated
// for each of the other zips.
const [HEADER, ...ROWS] = readFileSync(
  join(import.meta.dir, "../../../../lib/market-data/__fixtures__/redfin-zip-tracker-sample.csv"),
  "utf8",
)
  .trimEnd()
  .split("\n") as [string, ...string[]];
const AUGUST = ROWS.find((l) => l.includes('"53012"') && l.includes('"2026-08-01"'))!;
const OTHER_ZIP = ROWS.find((l) => l.includes('"07002"'))!;
const forZip = (zip: string) => AUGUST.replace('"53012"', `"${zip}"`);
const FULL_FILE = [HEADER, OTHER_ZIP, ...ZIPS.map(forZip)].join("\n");

// What Redfin answers, and every address asked for.
let redfin: () => Response;
let fetched: string[] = [];

beforeEach(() => {
  setSystemTime(new Date("2026-12-01T05:00:00Z"));
  delete process.env.REDFIN_DISABLED;
  emails.length = 0;
  claudeCalls.length = 0;
  fetched = [];
  db = fakeSupabase();
  redfin = () => new Response(FULL_FILE);
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetched.push(String(input));
    return redfin();
  }) as typeof fetch;
});

function cron(auth = "Bearer cron-test-secret") {
  return GET(
    new Request("http://localhost:3000/api/cron/market-stats", { headers: { authorization: auth } }),
  );
}
type Body = {
  month: string;
  ingest: {
    inserted?: number;
    updated?: number;
    errors?: string[];
    error?: string;
    warning?: string;
    skipped?: unknown;
  };
};
const run = async () => {
  const res = await cron();
  return { status: res.status, body: (await res.json()) as Body };
};
const saved = () => db.tables.market_stats ?? [];

function expectNoReportWork() {
  expect(db.tables.market_reports).toBeUndefined();
  expect(Object.keys(db.inserts).filter((t) => t !== "market_stats")).toEqual([]);
  expect(claudeCalls).toEqual([]);
  expect(emails).toEqual([]);
}

describe("the market stats cron", () => {
  test("saves Redfin's numbers for all 12 zips, where the town pages read them", async () => {
    const { status, body } = await run();

    expect(status).toBe(200);
    expect(body.month).toBe("2026-11-01");
    expect(body.ingest).toMatchObject({ inserted: 12, updated: 0, skipped: 0, errors: [] });
    expect(saved().map((r) => r.zip).sort()).toEqual(ZIPS);
    for (const row of saved()) {
      expect(row).toMatchObject({
        month: "2026-08-01",
        median_price: 499744,
        median_dom: 45,
        inventory_count: 41,
        sales_count: 59,
        source: "redfin",
        agent_id: DEFAULT_AGENT_ID,
      });
    }
    // The route asks for the zips in the profile, which are these 12.
    expect([...getAgentProfile().targetZips].sort()).toEqual(ZIPS);

    // What /search/[slug] calls.
    expect(await getGeoSnapshot("Cedarburg, WI")).toMatchObject({
      medianPrice: 499744,
      medianDom: 45,
      inventory: 41,
      homesSold: 59,
      periodLabel: "October 2026",
    });
    expect(await getGeoSnapshot("Ozaukee County, WI")).toMatchObject({ zipCount: 6, homesSold: 354 });

    expect(fetched).toHaveLength(1);
    expect(fetched[0]).toContain("all_zips.csv");
  });

  test("writes no report, calls no Claude and sends no email, even with a subscriber in every zip", async () => {
    db = fakeSupabase({
      funnel_leads: ZIPS.map((zip) => ({
        id: zip,
        source: "market-report-subscribe",
        email: "sub@example.com",
        postal_code: zip,
        newsletter_confirmed_at: "2026-11-01T00:00:00Z",
        unsubscribed_at: null,
      })),
    });
    const { body } = await run();
    expect(saved()).toHaveLength(12);
    expectNoReportWork();
    expect(body).not.toHaveProperty("reports");
  });

  test("updates the same 12 rows when it runs again in the same month", async () => {
    await run();
    redfin = () => new Response(FULL_FILE.replaceAll('"499744"', '"510000"').replaceAll(",499744,", ",510000,"));
    const { body } = await run();
    expect(body.ingest).toMatchObject({ inserted: 0, updated: 12 });
    expect(saved()).toHaveLength(12);
    expect(new Set(saved().map((r) => r.median_price))).toEqual(new Set([510000]));
  });

  test("ignores numbers older than six months", async () => {
    setSystemTime(new Date("2027-04-01T05:00:00Z"));
    const { body } = await run();
    expect(saved()).toEqual([]);
    expect(body.ingest.warning).toContain("Redfin returned 0 rows");
  });

  test("has the five minutes the Redfin file needs", () => {
    expect(maxDuration).toBe(300);
  });
});

describe("when the market stats cron cannot save numbers", () => {
  test("a wrong secret gets 401, and nothing is fetched or saved", async () => {
    const res = await cron("Bearer wrong");
    expect(res.status).toBe(401);
    expect(fetched).toEqual([]);
    expect(saved()).toEqual([]);
    expectNoReportWork();
  });

  test("REDFIN_DISABLED skips the fetch and says so", async () => {
    process.env.REDFIN_DISABLED = "true";
    const { body } = await run();
    expect(body.ingest).toEqual({ skipped: "REDFIN_DISABLED=true" });
    expect(fetched).toEqual([]);
    expect(saved()).toEqual([]);
  });

  test("a Redfin failure is named in the result", async () => {
    redfin = () => new Response("no", { status: 403, statusText: "Forbidden" });
    const { body } = await run();
    expect(body.ingest).toEqual({ error: "Redfin fetch failed: 403 Forbidden" });
    expect(saved()).toEqual([]);
    expectNoReportWork();
  });

  test("a renamed Redfin column is named in the result, and no row is saved", async () => {
    redfin = () => new Response(FULL_FILE.replace('"HOMES SOLD"', '"SOLD"'));
    const { body } = await run();
    expect(body.ingest.error).toContain("HOMES SOLD");
    expect(saved()).toEqual([]);
  });

  test("a Redfin file with none of our zips is a warning", async () => {
    redfin = () => new Response([HEADER, OTHER_ZIP].join("\n"));
    const { body } = await run();
    expect(body.ingest.warning).toContain("Redfin returned 0 rows for 2026-11-01");
    expect(saved()).toEqual([]);
  });

  test("a failed save is named for every zip", async () => {
    db = fakeSupabase({}, { failTables: ["market_stats"] });
    const { body } = await run();
    expect(body.ingest.inserted).toBe(0);
    expect(body.ingest.errors).toHaveLength(12);
    expect(body.ingest.errors).toContain("53012/2026-08-01: market_stats unavailable");
    expectNoReportWork();
  });
});

describe("vercel.json", () => {
  const root = join(import.meta.dir, "../../../../..");
  const { crons } = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")) as {
    crons: Array<{ path: string; schedule: string }>;
  };

  test("runs this route at 05:00 UTC on the 1st of each month, and nothing else", async () => {
    expect(crons).toEqual([{ path: "/api/cron/market-stats", schedule: "0 5 1 * *" }]);
  });

  test("points at a route that exists and answers GET", async () => {
    for (const { path } of crons) {
      const file = join(root, "src/app", path, "route.ts");
      expect(existsSync(file)).toBe(true);
      expect(typeof ((await import(file)) as { GET?: unknown }).GET).toBe("function");
    }
  });
});
