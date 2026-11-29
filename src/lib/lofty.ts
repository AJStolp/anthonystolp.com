// Server-only Lofty CRM client. Creates leads in Lofty through the n8n relay
// (automation/lofty-site-leads/).
//
// Lofty restricts an API key called from changing hosting provider IPs, which
// is what Vercel functions run from, so the site never calls api.lofty.com.
// It POSTs the lead to an n8n webhook on a fixed IP, which holds the Lofty key
// and makes the create-lead call (T-139). The webhook checks the shared secret
// in the X-Lofty-Relay-Secret header and answers with Lofty's status and the
// new lead id.
//
// Callers treat this as best-effort: a Lofty failure must never block a lead
// from being saved. Nothing here throws; failures return null and are logged.

export const LOFTY_RELAY_SECRET_HEADER = "X-Lofty-Relay-Secret";

// The name of each site form, one per form, all under "anthonystolp.com" so a
// Lofty rule or report can match the whole site (T-137). Callers pass one as
// the lead's source, and createLoftyLead sends it to Lofty as a tag.
export const LOFTY_SOURCE = {
  contact: "anthonystolp.com Contact",
  northwoods: "anthonystolp.com Northwoods",
  homeValue: "anthonystolp.com Home Value",
  listingAlert: "anthonystolp.com Listing Alert",
  savedHome: "anthonystolp.com Saved Home",
  similarHomes: "anthonystolp.com Similar Homes",
  openHouse: "anthonystolp.com Open House",
  newsletter: "anthonystolp.com Newsletter",
} as const;

export type LoftySource = (typeof LOFTY_SOURCE)[keyof typeof LOFTY_SOURCE];

// Lofty files a lead under a source name only when it already knows the name;
// any other name files as Other (T-141, measured 2026-11-28). So the Source
// field Lofty gets is one it knows: Open House for open house sign ins and
// Website for every other form.
function loftySourceFor(form: LoftySource): "Open House" | "Website" {
  return form === LOFTY_SOURCE.openHouse ? "Open House" : "Website";
}

// Added to every lead it applies to, whatever the form. Lofty's "My Market
// Leads" rule needs a phone, so an email only lead is tagged for a rule of
// its own. SMS consent is the form's checkbox, stored as
// funnel_leads.sms_consent.
export const NO_PHONE_TAG = "No phone";
export const SMS_CONSENT_TAG = "SMS consent";

export type LoftyLeadInput = {
  firstName: string;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  source: LoftySource;
  tags?: string[];
  note?: string | null;
  smsConsent?: boolean | null;
};

// Creates a lead in Lofty. Returns the new lead id, or null when the relay is
// not configured or the call fails. Lofty silently truncates
// firstName/lastName to 30 chars and tags to 64, so we pre-truncate to keep
// values intact.
export async function createLoftyLead(
  input: LoftyLeadInput,
): Promise<string | null> {
  const url = process.env.LOFTY_RELAY_URL;
  const secret = process.env.LOFTY_RELAY_SECRET;
  if (!url || !secret) {
    const missing = [
      !url && "LOFTY_RELAY_URL",
      !secret && "LOFTY_RELAY_SECRET",
    ].filter(Boolean);
    console.warn(`[lofty] ${missing.join(" and ")} not set; skipping Lofty push`);
    return null;
  }

  const body: Record<string, unknown> = {
    firstName: input.firstName.slice(0, 30),
  };
  const phone = input.phone?.trim();
  const tags = [...(input.tags ?? [])];
  if (!phone) tags.push(NO_PHONE_TAG);
  if (input.smsConsent === true) tags.push(SMS_CONSENT_TAG);
  tags.push(input.source);

  if (input.lastName) body.lastName = input.lastName.slice(0, 30);
  if (input.email) body.emails = [input.email];
  if (phone) body.phones = [phone];
  body.source = loftySourceFor(input.source);
  body.tags = tags.map((t) => t.slice(0, 64));
  if (input.note) body.content = input.note;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [LOFTY_RELAY_SECRET_HEADER]: secret,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error(
        `[lofty] relay create-lead non-2xx: ${res.status} ${text.slice(0, 300)}`,
      );
      return null;
    }
    const data = (await res.json().catch(() => null)) as
      | { status?: number; id?: string | null }
      | null;
    return data?.id ?? null;
  } catch (err) {
    console.error("[lofty] relay create-lead request failed:", err);
    return null;
  }
}
