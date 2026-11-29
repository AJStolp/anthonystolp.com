// Server-only Lofty CRM client. Creates leads via the Lofty Open API.
//
// Auth uses a personal API key (Lofty → Settings → Integrations → API) passed
// as `Authorization: token <key>`, which Lofty documents for server-side
// scripts. The create-lead docs mention a Bearer token, so if `token` is
// rejected we retry once with `Bearer` — this resolves the doc ambiguity
// automatically without a config change.
//
// Callers treat this as best-effort: a Lofty failure must never block a lead
// from being saved. Nothing here throws; failures return null and are logged.

export const LOFTY_LEADS_URL = "https://api.lofty.com/v1.0/leads";

// The source every site form's lead carries in Lofty, one per form, all under
// "anthonystolp.com" so a Lofty rule or report can match the whole site
// (T-137).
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

function postLofty(
  body: Record<string, unknown>,
  auth: string,
): Promise<Response> {
  return fetch(LOFTY_LEADS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth },
    body: JSON.stringify(body),
  });
}

// Creates a lead in Lofty. Returns the new lead id, or null when the API key
// is unset or the call fails. Lofty silently truncates firstName/lastName to
// 30 chars and tags to 64, so we pre-truncate to keep values intact.
export async function createLoftyLead(
  input: LoftyLeadInput,
): Promise<string | null> {
  const apiKey = process.env.LOFTY_API_KEY;
  if (!apiKey) {
    console.warn("[lofty] LOFTY_API_KEY not set; skipping Lofty push");
    return null;
  }

  const body: Record<string, unknown> = {
    firstName: input.firstName.slice(0, 30),
  };
  const phone = input.phone?.trim();
  const tags = [...(input.tags ?? [])];
  if (!phone) tags.push(NO_PHONE_TAG);
  if (input.smsConsent === true) tags.push(SMS_CONSENT_TAG);

  if (input.lastName) body.lastName = input.lastName.slice(0, 30);
  if (input.email) body.emails = [input.email];
  if (phone) body.phones = [phone];
  body.source = input.source;
  if (tags.length) body.tags = tags.map((t) => t.slice(0, 64));
  if (input.note) body.content = input.note;

  try {
    let res = await postLofty(body, `token ${apiKey}`);
    if (res.status === 401) {
      res = await postLofty(body, `Bearer ${apiKey}`);
    }
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error(
        `[lofty] create-lead non-2xx: ${res.status} ${text.slice(0, 300)}`,
      );
      return null;
    }
    const data = (await res.json().catch(() => null)) as
      | { id?: string; leadId?: string }
      | null;
    return data?.id ?? data?.leadId ?? null;
  } catch (err) {
    console.error("[lofty] create-lead request failed:", err);
    return null;
  }
}
