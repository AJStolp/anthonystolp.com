// How every site form posts to /api/lead, and how it reads the answer (T-217).
// One helper so every form makes the same check: a form shows its success
// only when the server answered ok and said `accepted: true`. Anything else,
// including the honeypot's silent 200, which carries no `accepted`, is a
// failure the form shows as its own neutral error. Safe in the browser.
//
// Every form names itself with its form id (src/lib/form-ids.ts), sent as
// `formId`, so the lead and the form's events say the same form (T-243).

import type { FormErrorType } from "./track";
import type { FormId } from "./form-ids";

/**
 * The hidden trap field's name, in the form and in the JSON body. Chosen so
 * no browser or password manager autofills it, as they did `company`.
 */
export const HONEYPOT_FIELD = "hp_ref_x7";

// A refused answer keeps its status, so the form can say why in its
// lead_form_error: the server's limit, or anything else.
export type LeadReply =
  | { accepted: true; leadId: string | null }
  | { accepted: false; status: number };

/** Reads /api/lead's answer: accepted only on an ok status with `accepted: true`. */
export async function readLeadReply(res: Response): Promise<LeadReply> {
  if (!res.ok) return { accepted: false, status: res.status };
  const data = (await res.json().catch(() => null)) as {
    accepted?: unknown;
    leadId?: unknown;
  } | null;
  if (data?.accepted !== true) return { accepted: false, status: res.status };
  return { accepted: true, leadId: typeof data.leadId === "string" ? data.leadId : null };
}

/**
 * Why a submit the server did not accept failed (T-243): its limit on how
 * often one visitor may send, 429, or anything else, including the honeypot's
 * silent 200 and a request that never reached it.
 */
export function leadErrorType(reply: LeadReply | null): Exclude<FormErrorType, "validation"> {
  return reply && !reply.accepted && reply.status === 429 ? "rate_limit" : "server";
}

/**
 * Posts a form to /api/lead with its honeypot value. Throws only when the
 * request itself fails, which a form shows as the same error.
 */
export async function postLead(
  fields: Record<string, unknown> & { formId: FormId },
  honeypot: string,
): Promise<LeadReply> {
  const res = await fetch("/api/lead", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...fields, [HONEYPOT_FIELD]: honeypot }),
  });
  return readLeadReply(res);
}
