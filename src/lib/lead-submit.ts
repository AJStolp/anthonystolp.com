// How every site form posts to /api/lead, and how it reads the answer (T-217).
// One helper so every form makes the same check: a form shows its success
// only when the server answered ok and said `accepted: true`. Anything else,
// including the honeypot's silent 200, which carries no `accepted`, is a
// failure the form shows as its own neutral error. Safe in the browser.

/**
 * The hidden trap field's name, in the form and in the JSON body. Chosen so
 * no browser or password manager autofills it, as they did `company`.
 */
export const HONEYPOT_FIELD = "hp_ref_x7";

export type LeadReply = { accepted: true; leadId: string | null } | { accepted: false };

/** Reads /api/lead's answer: accepted only on an ok status with `accepted: true`. */
export async function readLeadReply(res: Response): Promise<LeadReply> {
  if (!res.ok) return { accepted: false };
  const data = (await res.json().catch(() => null)) as {
    accepted?: unknown;
    leadId?: unknown;
  } | null;
  if (data?.accepted !== true) return { accepted: false };
  return { accepted: true, leadId: typeof data.leadId === "string" ? data.leadId : null };
}

/**
 * Posts a form to /api/lead with its honeypot value. Throws only when the
 * request itself fails, which a form shows as the same error.
 */
export async function postLead(
  fields: Record<string, unknown>,
  honeypot: string,
): Promise<LeadReply> {
  const res = await fetch("/api/lead", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...fields, [HONEYPOT_FIELD]: honeypot }),
  });
  return readLeadReply(res);
}
