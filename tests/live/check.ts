// The live lead check's plain parts (T-218): which forms it submits, the
// address and campaign each submission carries, when it may run at all, and
// the results table. Nothing here imports Playwright or reaches a server, so
// bun proves it (tests/unit/live-lead-check.test.ts).

import { getAgentProfile } from "../../src/lib/agent-profile";
import { isFactoryCheckout } from "../playwright-target";

/** Every form that posts to /api/lead, in the order the check submits them. */
export const LIVE_SOURCES = [
  "contact-form",
  "northwoods",
  "home-value",
  "listing-alert",
  "save-home",
  "similar-homes",
  "open-house",
  "market-report-subscribe",
] as const;

export type LiveSource = (typeof LIVE_SOURCES)[number];

/** A run's stamp, the minute it started in UTC: 202612181530. */
export function runStamp(now: Date = new Date()): string {
  return now.toISOString().slice(0, 16).replace(/\D/g, "");
}

/**
 * The address a source is submitted from: Anthony's own, with a + tag that
 * starts with e2e, so /api/lead marks the row and the person is_test
 * (src/lib/test-lead.ts) and every email lands in his inbox (D2).
 */
export function liveEmail(stamp: string, source: LiveSource): string {
  const own = getAgentProfile().replyToEmail;
  const at = own.lastIndexOf("@");
  return `${own.slice(0, at)}+e2e-${stamp}-${source}${own.slice(at)}`;
}

/** The campaign every page is opened with, a test by the same rule. */
export function liveCampaign(stamp: string): string {
  return `e2e-live-${stamp}`;
}

/** The query every page is opened with. */
export function liveQuery(stamp: string): string {
  return `utm_source=e2e&utm_medium=live-check&utm_campaign=${liveCampaign(stamp)}`;
}

/**
 * Why the check may not run here, or null when it may. It runs only when a
 * person asks for it by name: never in CI, never in a factory checkout, and
 * never without both E2E_LIVE=1 and a target named in PLAYWRIGHT_BASE_URL.
 */
export function liveRunProblem(env: Record<string, string | undefined>, dir: string): string | null {
  if (env.CI) return "The live lead check never runs in CI.";
  if (isFactoryCheckout(dir)) return "The live lead check never runs in a factory checkout (.worktrees/T-NNN).";
  if (env.E2E_LIVE !== "1") {
    return "The live lead check submits real forms. Set E2E_LIVE=1 to run it on purpose.";
  }
  if (!env.PLAYWRIGHT_BASE_URL) {
    return "Name the site to check in PLAYWRIGHT_BASE_URL: http://localhost:3000 with bun dev running, a preview URL, or production with Anthony's go ahead.";
  }
  return null;
}

/** What one source's submission came to. */
export type LiveResult = {
  source: LiveSource;
  /** "form" when the page's own form was filled in, "api" when posted directly. */
  how: "form" | "api" | "skipped";
  status: number | null;
  accepted: boolean;
  funnelLeadId: string | null;
  rowIsTest: boolean | null;
  crmLeadId: string | null;
  crmIsTest: boolean | null;
  notificationId: string | null;
  note: string;
};

const cell = (value: string | number | boolean | null): string =>
  value === null || value === "" ? "none" : String(value).replace(/\|/g, "\\|");

/** The results as a Markdown table, for a note on the ticket. */
export function resultsTable(stamp: string, target: string, results: LiveResult[]): string {
  const head = [
    `Live lead check ${stamp} against ${target}`,
    "",
    "| source | how | status | accepted | funnel_leads id | is_test | leads id | leads is_test | email sent (Resend id) | note |",
    "|---|---|---|---|---|---|---|---|---|---|",
  ];
  const rows = results.map((r) =>
    [
      r.source,
      r.how,
      r.status,
      r.accepted ? "yes" : "no",
      r.funnelLeadId,
      r.rowIsTest,
      r.crmLeadId,
      r.crmIsTest,
      r.notificationId,
      r.note,
    ]
      .map(cell)
      .join(" | "),
  );
  return [...head, ...rows.map((r) => `| ${r} |`)].join("\n");
}

/** Whether a result proves its source's whole path. */
export function passed(result: LiveResult): boolean {
  // The River Report saves its person only once the confirm link is opened.
  return (
    result.how !== "skipped" &&
    result.status === 200 &&
    result.accepted &&
    result.funnelLeadId !== null &&
    result.rowIsTest === true &&
    result.crmLeadId !== null &&
    result.crmIsTest === true &&
    result.notificationId !== null
  );
}
