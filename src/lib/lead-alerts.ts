// An alert to Anthony when /api/lead loses part of a lead (T-218): the form's
// row was not saved, the person was not saved, or the "new lead" email did not
// go out. Before this a failure reached only the Vercel logs.
//
// Every failure writes one tracking_events row, event lead_alert, and the
// first one per source in a 15 minute window also emails Anthony, with a
// subject that starts [ALERT]. Neither depends on the other: when Supabase is
// down the email and the server log are the record, and when Resend is down
// the row and the server log are. The route runs this in after(), so it never
// slows or changes the answer the form gets. Nothing here throws.
//
// The window: at most one alert email per source, and per test or real, in
// each fixed 15 minute window, counted by the same increment_rate_limit RPC
// the lead form's rate limit uses, so every server instance shares the count.
// When that RPC cannot answer, as when Supabase is the thing that failed, each
// instance counts on its own (checkRateLimit's in memory fallback). Because
// the window is fixed, two alerts for one source can land closer together
// than 15 minutes when they straddle a window's edge, never more than two in
// any 15 minutes. A test submission's failures have their own count, so the
// live lead check (tests/live) never hides a real failure from Anthony.

import type { SupabaseClient } from "@supabase/supabase-js";

import { getAgentProfile } from "@/lib/agent-profile";
import { checkRateLimit } from "@/lib/bot-defense";
import { UNKNOWN_VISITOR } from "@/lib/lead-rejections";

/** The event name. Not a conversion, and not in src/lib/track.ts. */
export const LEAD_ALERT_EVENT = "lead_alert";

/** At most one alert email per source in a window this long. */
export const ALERT_WINDOW_MS = 15 * 60_000;

/** Every alert's subject starts with this, so a mail rule can catch it. */
export const ALERT_MARKER = "[ALERT]";

/**
 * What was lost: the form's funnel_leads row ("save"), the person in leads
 * ("person"), or the "new lead" email to Anthony ("email").
 */
export type LeadFailure = "save" | "person" | "email";

export type LeadAlert = {
  failure: LeadFailure;
  /** The form's source, or "other" for one the route does not know. */
  source: string;
  /** How the source reads in Anthony's email, e.g. "Contact form". */
  sourceLabel: string;
  error: unknown;
  isTest: boolean;
  /** The funnel_leads row, when it was saved. */
  leadId?: string | null;
  visitorId?: string | null;
  /** Who sent the form, so Anthony can reach them when the email is lost. */
  name?: string | null;
  email?: string | null;
  phone?: string | null;
};

export type AlertMail = { subject: string; text: string };

export type AlertDeps = {
  getDb: () => SupabaseClient;
  /** Sends the email to Anthony; throws when it did not go. */
  send: (mail: AlertMail) => Promise<void>;
  /** Whether this window's alert for `key` has not gone out yet. */
  allow: (key: string) => Promise<boolean>;
  now?: () => Date;
};

const WHAT: Record<LeadFailure, string> = {
  save: "Lead not saved",
  person: "Lead person not saved",
  email: "Lead email failed",
};

const WHY: Record<LeadFailure, string> = {
  save: "The form's row did not save to funnel_leads. The \"new lead\" email still went out if Resend was up, so check your inbox for it.",
  person: "The form's row saved, but the person did not save to leads, so they are missing from the People tab in /admin/leads.",
  email: "The \"new lead\" email did not go out, and the visitor was shown an error. Their row is in /admin/leads if it saved.",
};

/** A short, single line account of an error: its name or code and message. */
export function describeError(err: unknown): string {
  let text: string;
  if (err instanceof Error) {
    text = `${err.name}: ${err.message}`;
  } else if (err && typeof err === "object") {
    const e = err as Record<string, unknown>;
    const label = [e.name, e.code, e.statusCode].filter((v) => v != null && v !== "").join(" ");
    const message = typeof e.message === "string" ? e.message : JSON.stringify(err);
    text = label ? `${label}: ${message}` : message;
  } else {
    text = String(err);
  }
  return text.replace(/\s+/g, " ").trim().slice(0, 300);
}

/** The window's key: one count per source, and tests apart from real leads. */
export function alertKey(alert: Pick<LeadAlert, "source" | "isTest">): string {
  return `lead_alert:${alert.isTest ? "test:" : ""}${alert.source}`;
}

/** The tracking_events row for one failure. The submitted body is not stored. */
export function alertRow(alert: LeadAlert, emailed: boolean) {
  const properties: Record<string, string | boolean> = {
    failure: alert.failure,
    source: alert.source,
    error: describeError(alert.error),
    emailed,
  };
  if (alert.isTest) properties.is_test = true;
  return {
    visitor_id: alert.visitorId?.trim().slice(0, 128) || UNKNOWN_VISITOR,
    agent_id: getAgentProfile().agentId,
    lead_id: alert.leadId ?? null,
    event: LEAD_ALERT_EVENT,
    properties,
    path: "/api/lead",
  };
}

export type AlertRow = ReturnType<typeof alertRow>;

/** The email to Anthony. */
export function alertMail(alert: LeadAlert, at: Date): AlertMail {
  const test = alert.isTest ? " (test submission)" : "";
  const rows: Array<[string, string]> = [
    ["What failed", WHAT[alert.failure]],
    ["Form", alert.sourceLabel],
    ["When", at.toISOString()],
    ["Error", describeError(alert.error)],
  ];
  if (alert.leadId) rows.push(["Lead id", alert.leadId]);
  if (alert.name) rows.push(["Name", alert.name]);
  if (alert.email) rows.push(["Email", alert.email]);
  if (alert.phone) rows.push(["Phone", alert.phone]);
  if (alert.isTest) rows.push(["Test", "Yes, marked is_test by src/lib/test-lead.ts"]);
  return {
    subject: `${ALERT_MARKER} ${WHAT[alert.failure]}: ${alert.sourceLabel}${test}`,
    text: [
      WHY[alert.failure],
      "",
      ...rows.map(([k, v]) => `${k.padEnd(12)}: ${v}`),
      "",
      `More failures from this form in the next ${ALERT_WINDOW_MS / 60_000} minutes are logged as lead_alert rows in tracking_events without another email.`,
    ].join("\n"),
  };
}

/**
 * Records one failure and, when the window allows, emails Anthony. Never
 * throws: every step that fails is logged and the others still run.
 */
export async function raiseLeadAlert(alert: LeadAlert, deps: AlertDeps): Promise<void> {
  const at = deps.now?.() ?? new Date();
  console.error(
    `[lead-alert] ${alert.failure} failed for ${alert.source}${alert.isTest ? " (test)" : ""}: ${describeError(alert.error)}`,
  );

  let allowed = false;
  try {
    allowed = await deps.allow(alertKey(alert));
  } catch (err) {
    // The window could not be read at all: alert rather than stay silent.
    console.error("[lead-alert] window check failed, alerting anyway:", err);
    allowed = true;
  }

  let emailed = false;
  if (allowed) {
    try {
      await deps.send(alertMail(alert, at));
      emailed = true;
    } catch (err) {
      console.error("[lead-alert] alert email not sent:", err);
    }
  }

  try {
    const { error } = await deps.getDb().from("tracking_events").insert(alertRow(alert, emailed));
    if (error) console.error("[lead-alert] lead_alert row not recorded:", error);
  } catch (err) {
    console.error("[lead-alert] lead_alert row not recorded:", err);
  }
}

/** The window, on the shared rate limit counter. */
export async function alertWindowAllows(key: string): Promise<boolean> {
  const limited = await checkRateLimit({ key, max: 1, windowMs: ALERT_WINDOW_MS });
  return limited === null;
}
