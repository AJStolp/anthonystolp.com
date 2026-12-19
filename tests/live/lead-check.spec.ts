import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { confirmToken } from "../../src/lib/newsletter-mail";
import {
  LIVE_SOURCES,
  liveCampaign,
  liveEmail,
  liveQuery,
  liveRunProblem,
  passed,
  resultsTable,
  runStamp,
  type LiveResult,
  type LiveSource,
} from "./check";
import { drive, firstName, isFinishedLeadPost, lastName, pageFor, type DriveContext } from "./forms";

// The live lead check (T-218): one real submission through each form that
// posts to /api/lead, from Anthony's address with an e2e + tag, so every row
// and person it makes is marked is_test (src/lib/test-lead.ts) and every email
// lands in his own inbox. For each form it records the answer, the
// funnel_leads row, the person in leads, and the Resend id of the "new lead"
// email, and writes the table to live-lead-check/. Test rows are never
// deleted; they stay marked.
//
// It runs only through playwright.live.config.ts, which refuses without
// E2E_LIVE=1 and a PLAYWRIGHT_BASE_URL, in CI, and in a factory checkout. Run
// it locally or against a preview first. Production only with Anthony's go
// ahead, run and watched by a person:
//
//   E2E_LIVE=1 PLAYWRIGHT_BASE_URL=http://localhost:3000 bun run check:live-leads
//
// Every request to another origin is aborted, so no GA4, Google Ads, Meta or
// Ahrefs tag ever sees these submissions and no ad platform counts one as a
// conversion. The site's own /api/track records nothing from them either: it
// sends no event from an automated browser (T-241).
//
// Reading the rows needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the
// target's database, and confirming the River Report signup needs the
// target's UNSUBSCRIBE_SECRET (or CRON_SECRET); all three come from
// .env.local. Without them the check still submits, and says what it could
// not read.

const problem = liveRunProblem(process.env, __dirname);
test.skip(problem !== null, problem ?? "");

const STAMP = runStamp();
const TARGET = process.env.PLAYWRIGHT_BASE_URL ?? "";
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(TARGET.replace(/\/$/, ""));
const results: LiveResult[] = [];

// /api/lead allows 10 posts a minute from one address; one every 7 seconds
// stays under it.
const SPACING_MS = 7_000;
let lastPost = 0;

function database(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function listing(db: SupabaseClient | null, statuses: string[]): Promise<{ slug: string; address: string } | null> {
  if (!db) return null;
  const { data } = await db
    .from("properties")
    .select("slug, address")
    .in("status", statuses)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as { slug: string; address: string } | null) ?? null;
}

let ctxPromise: Promise<{ db: SupabaseClient | null; active: string | null; sold: { slug: string; address: string } | null }> | null =
  null;
function setup() {
  ctxPromise ??= (async () => {
    const db = database();
    const active =
      process.env.LIVE_ACTIVE_SLUG ??
      (LOCAL ? "e2e-fixture-active" : ((await listing(db, ["active", "coming_soon"]))?.slug ?? null));
    const sold = process.env.LIVE_SOLD_SLUG
      ? { slug: process.env.LIVE_SOLD_SLUG, address: "" }
      : await listing(db, ["sold", "pending"]);
    return { db, active, sold };
  })();
  return ctxPromise;
}

async function pace(): Promise<void> {
  const wait = lastPost + SPACING_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastPost = Date.now();
}

/** The fields a form sends, for a form the check has no page to open for. */
function directBody(source: LiveSource, email: string, sold: { slug: string; address: string } | null) {
  return {
    source,
    funnelStep: "completed",
    name: `${firstName} ${lastName(STAMP)}`,
    firstName,
    lastName: lastName(STAMP),
    email,
    termsConsent: true,
    hp_ref_x7: "",
    utm: { source: "e2e", medium: "live-check", campaign: liveCampaign(STAMP) },
    landingPage: `${TARGET}/live-lead-check`,
    ...(source === "open-house" ? { hasAgent: "no", propertySlug: sold?.slug } : {}),
    ...(source === "save-home" ? { propertySlug: sold?.slug, address: sold?.address, propertyStatus: "active" } : {}),
    ...(source === "similar-homes"
      ? { propertySlug: sold?.slug, address: sold?.address, propertyStatus: "sold" }
      : {}),
  };
}

async function submit(page: Page, request: APIRequestContext, source: LiveSource, ctx: DriveContext, sold: { slug: string; address: string } | null) {
  await pace();
  if (pageFor(source, ctx)) {
    const answer = page.waitForResponse(
      (r) => isFinishedLeadPost(r.url(), r.request().method(), r.request().postData()),
      { timeout: 30_000 },
    );
    await drive(page, source, ctx);
    const res = await answer;
    return { how: "form" as const, status: res.status(), body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
  }
  const res = await request.post("/api/lead", {
    data: directBody(source, ctx.email, sold),
    headers: { origin: new URL(TARGET).origin },
  });
  return { how: "api" as const, status: res.status(), body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

async function poll<T>(read: () => Promise<T | null>, ms = 30_000): Promise<T | null> {
  const until = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (value !== null || Date.now() > until) return value;
    await new Promise((r) => setTimeout(r, 1_500));
  }
}

async function row(db: SupabaseClient, id: string) {
  const { data } = await db.from("funnel_leads").select("is_test, crm_lead_id").eq("id", id).maybeSingle();
  return data as { is_test: boolean; crm_lead_id: string | null } | null;
}

async function confirmSignup(request: APIRequestContext, leadId: string): Promise<string> {
  let token: string;
  try {
    token = confirmToken(leadId);
  } catch {
    return "no UNSUBSCRIBE_SECRET or CRON_SECRET here, so the confirm link was not opened";
  }
  const res = await request.get(`/api/newsletter/confirm?lid=${leadId}&t=${token}`, { maxRedirects: 0 });
  const to = res.headers().location ?? "";
  if (res.status() === 303 && to.endsWith("/newsletter/confirmed")) return "confirmed";
  return `the confirm link answered ${res.status()}${res.status() === 400 ? ": this machine's secret is not the target's" : ""}`;
}

test.describe("Live lead check", () => {
  test.beforeEach(async ({ context }) => {
    const origin = new URL(TARGET).origin;
    await context.route(
      (url) => url.origin !== origin,
      (route) => route.abort(),
    );
  });

  for (const source of LIVE_SOURCES) {
    test(`${source}: saved, marked test, emailed, and its person saved`, async ({ page, request }) => {
      test.setTimeout(120_000);
      const { db, active, sold } = await setup();
      const ctx: DriveContext = {
        stamp: STAMP,
        email: liveEmail(STAMP, source),
        query: liveQuery(STAMP),
        activeSlug: active,
        soldSlug: sold?.slug ?? null,
      };
      const notes: string[] = [];
      const result: LiveResult = {
        source,
        how: "skipped",
        status: null,
        accepted: false,
        funnelLeadId: null,
        rowIsTest: null,
        crmLeadId: null,
        crmIsTest: null,
        notificationId: null,
        note: "",
      };
      try {
        const sent = await submit(page, request, source, ctx, sold);
        result.how = sent.how;
        if (sent.how === "api") notes.push("no listing on the market to open, so the form's fields were posted directly");
        result.status = sent.status;
        result.accepted = sent.body.accepted === true;
        result.funnelLeadId = typeof sent.body.leadId === "string" ? sent.body.leadId : null;
        result.notificationId = typeof sent.body.notificationId === "string" ? sent.body.notificationId : null;
        if (!result.accepted) notes.push(`answer: ${JSON.stringify(sent.body).slice(0, 120)}`);

        if (result.funnelLeadId && source === "market-report-subscribe") {
          notes.push(await confirmSignup(request, result.funnelLeadId));
        }
        if (result.funnelLeadId && !db) {
          notes.push("no SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY here, so the rows were not read");
        }
        if (result.funnelLeadId && db) {
          const id = result.funnelLeadId;
          const first = await row(db, id);
          result.rowIsTest = first?.is_test ?? null;
          const saved = await poll(async () => (await row(db, id))?.crm_lead_id ?? null);
          result.crmLeadId = saved;
          if (saved) {
            const { data } = await db.from("leads").select("is_test").eq("id", saved).maybeSingle();
            result.crmIsTest = (data as { is_test: boolean } | null)?.is_test ?? null;
          } else {
            notes.push("no person in leads after 30 seconds");
          }
        }
      } catch (err) {
        notes.push(`failed: ${String(err).split("\n")[0]!.slice(0, 160)}`);
      }
      result.note = notes.join("; ");
      results.push(result);
      expect.soft(passed(result), `${source}: ${result.note || "incomplete"}`).toBe(true);
    });
  }

  test.afterAll(() => {
    if (!results.length) return;
    const table = resultsTable(STAMP, TARGET, results);
    const dir = resolve(__dirname, "../../live-lead-check");
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, `${STAMP}.md`), `${table}\n`);
    writeFileSync(resolve(dir, `${STAMP}.json`), `${JSON.stringify({ stamp: STAMP, target: TARGET, results }, null, 2)}\n`);
    console.log(`\n${table}\n\nWritten to live-lead-check/${STAMP}.md`);
  });
});
