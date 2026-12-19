// A submission /api/lead turned away, recorded as a tracking_events row
// (T-217): a tripped honeypot, a foreign origin, a rate limit or a body that
// failed validation. Before this a honeypot drop left nothing but a log line
// with no address in it, so a real person whose autofill filled the trap was
// lost without a trace.
//
// Best effort: the row is built while the request is in hand and written
// after the response, and a write that fails is logged and dropped. Nothing
// here may fail or slow the answer. The submitted body is never stored; only
// its source, its visitor id and, for a honeypot, a short prefix of the trap.

import type { SupabaseClient } from "@supabase/supabase-js";

import { getAgentProfile } from "@/lib/agent-profile";
import { getClientIp, type RejectReason } from "@/lib/bot-defense";

/** The event name. Not a conversion, and not in src/lib/track.ts. */
export const LEAD_REJECTED_EVENT = "lead_rejected";

/** tracking_events.visitor_id is required; a body without one is filed here. */
export const UNKNOWN_VISITOR = "unknown";

export type Rejection = { reason: RejectReason; trap?: string };

function text(value: unknown, max: number): string | null {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
}

/** The tracking_events row for one turned away submission. */
export function rejectionRow(req: Request, body: unknown, rejection: Rejection) {
  const fields = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const properties: Record<string, string> = { reason: rejection.reason };
  const source = text(fields.source, 64);
  if (source) properties.source = source;
  if (rejection.trap !== undefined) properties.trap = rejection.trap;
  return {
    visitor_id: text(fields.visitorId, 128) ?? UNKNOWN_VISITOR,
    agent_id: getAgentProfile().agentId,
    event: LEAD_REJECTED_EVENT,
    properties,
    path: "/api/lead",
    referrer: text(req.headers.get("referer"), 2048),
    user_agent: text(req.headers.get("user-agent"), 512),
    ip: getClientIp(req),
  };
}

export type RejectionRow = ReturnType<typeof rejectionRow>;

/** Writes the row. Never throws. */
export async function recordRejection(
  getDb: () => SupabaseClient,
  row: RejectionRow,
): Promise<void> {
  try {
    const { error } = await getDb().from("tracking_events").insert(row);
    if (error) console.error("[lead] rejection not recorded:", error);
  } catch (err) {
    console.error("[lead] rejection not recorded:", err);
  }
}
