import { describe, expect, mock, test } from "bun:test";

// T-248: the short link list credits each token with its scans and the leads
// whose submission carried its cookie, counted once per CRM person.
const tokens = [
  { token: "SignA", target_url: "/sell", context: { kind: "print" }, agent_id: null, expires_at: null, hit_count: 7, last_hit_at: "2026-12-17T10:00:00Z", created_at: "2026-12-10T00:00:00Z" },
  { token: "SignB", target_url: "/buy", context: { kind: "print" }, agent_id: null, expires_at: null, hit_count: 0, last_hit_at: null, created_at: "2026-12-09T00:00:00Z" },
];
const leads = [
  { token: "SignA", crm_lead_id: "p1" },
  { token: "SignA", crm_lead_id: "p1" },
  { token: "SignA", crm_lead_id: null },
  { token: "Other", crm_lead_id: "p2" },
];
const asked: string[] = [];

mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => ({
    from: (table: string) => ({
      select: (cols: string) => {
        asked.push(`${table}: ${cols}`);
        const data = table === "link_tokens" ? tokens : leads;
        return {
          order: async () => ({ data, error: null }),
          not: async (col: string, op: string, val: null) => {
            asked.push(`${table} where ${col} ${op} not ${val}`);
            return { data, error: null };
          },
        };
      },
    }),
  }),
}));

const { listTokens, createToken } = await import("./link-tokens");

describe("listTokens", () => {
  test("gives each token its scans, submissions and distinct people", async () => {
    const list = await listTokens();
    expect(list.map((t) => [t.token, t.hit_count, t.submissions, t.people])).toEqual([
      ["SignA", 7, 3, 1],
      ["SignB", 0, 0, 0],
    ]);
    expect(asked).toContain("funnel_leads: crm_lead_id, token:raw->link_token->>token");
    expect(asked).toContain("funnel_leads where raw->link_token is not null");
  });
});

describe("createToken", () => {
  test.each(["//evil.example", "/\\evil.example", "https://anthonystolp.com/sell"])(
    "refuses the target %p before touching the database",
    async (targetUrl) => {
      await expect(createToken({ targetUrl })).rejects.toThrow("must be a path on this site");
    },
  );
});
