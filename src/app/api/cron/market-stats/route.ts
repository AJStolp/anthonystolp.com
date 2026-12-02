import { NextResponse } from "next/server";
import { DEFAULT_AGENT_ID, getAgentProfile } from "@/lib/agent-profile";
import { fetchRedfinZipStatsWithDiagnostics } from "@/lib/market-data/redfin";
import { upsertMarketStats } from "@/lib/market-data";

// Allow up to 5 minutes for the cron to stream the Redfin file.
// Hobby plan caps at 60s; pro/enterprise can go higher.
export const maxDuration = 300;

// Monthly cron entry. Triggered by Vercel Cron (see vercel.json).
//
// Saves Redfin's numbers for each target zip into market_stats, which the town
// pages (/search/[slug]) read.
//
// Verified via CRON_SECRET header to prevent random invocations.

export async function GET(req: Request) {
  // Verify the cron secret. Vercel cron sends this header automatically once
  // CRON_SECRET is set in project env vars.
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const provided = req.headers.get("authorization");
    if (provided !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const agent = getAgentProfile(DEFAULT_AGENT_ID);

  // Run on the 1st of each month. `month` is last month, and only labels the
  // result: Redfin gives a rolling 90-day window per zip, and each saved row
  // carries the month its own window begins.
  const now = new Date();
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const month = target.toISOString().slice(0, 10);
  // Floor: ignore rows older than 6 months so a long-stale zip doesn't get
  // saved as "current."
  const sinceDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 6, 1),
  );
  const sinceMonth = sinceDate.toISOString().slice(0, 10);

  const summary: { month: string; ingest: unknown } = { month, ingest: null };

  // The Redfin national zip-tracker is multi-GB; the fetcher streams it and
  // keeps one row per target zip.
  // REDFIN_DISABLED=true env flag lets us bypass for break-glass scenarios.
  if (process.env.REDFIN_DISABLED === "true") {
    summary.ingest = { skipped: "REDFIN_DISABLED=true" };
  } else {
    try {
      const fetched = await fetchRedfinZipStatsWithDiagnostics({
        targetZips: agent.targetZips,
        sinceMonth,
      });
      if (fetched.rows.length > 0) {
        const upsert = await upsertMarketStats(
          fetched.rows,
          "redfin",
          agent.agentId,
        );
        summary.ingest = { ...upsert, diagnostics: fetched.diagnostics };
      } else {
        summary.ingest = {
          warning: `Redfin returned 0 rows for ${month}. Data may not be published yet for this month.`,
          diagnostics: fetched.diagnostics,
        };
      }
    } catch (err) {
      summary.ingest = {
        error: err instanceof Error ? err.message : "Redfin fetch failed",
      };
    }
  }

  return NextResponse.json(summary);
}
