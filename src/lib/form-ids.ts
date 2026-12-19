// Every lead form's id (T-242), stored on the CRM lead's attribution row as
// form_id. The ids are T-243's list, so the events that ticket adds and the
// CRM row name a form the same way. An id is never built from a form's words.
//
// A form may send its own id in the /api/lead payload as `formId`. One that is
// not registered here is stored as "unknown", never refused. A form that sends
// none is named from its `source`, and for a River Report signup its
// `placement`, by formIdFor().

import { NEWSLETTER_SOURCE } from "./newsletter";

// The forms that save a person, by the `source` they post to /api/lead.
const BY_SOURCE = {
  "contact-form": "contact_home",
  northwoods: "contact_northwoods",
  "home-value": "home_value",
  "listing-alert": "listing_alert",
  "save-home": "save_home",
  "similar-homes": "similar_homes",
  "open-house": "open_house_signin",
} as const;

// Where a River Report signup card or footer form sits: NewsletterSignup's
// `placement`.
export const NEWSLETTER_PLACEMENTS = [
  "home",
  "home_value",
  "blog",
  "blog_post",
  "newsletter_archive",
  "newsletter_issue",
  "footer",
] as const;

const LEAD_FORM_IDS = Object.values(BY_SOURCE);

export const FORM_IDS: ReadonlySet<string> = new Set([
  ...LEAD_FORM_IDS,
  // T-216's short form, if it ships as its own component, and the town page's
  // address box, which posts no lead but is a form T-243 names.
  "home_value_short",
  "niche_address",
  ...NEWSLETTER_PLACEMENTS.map((placement) => `newsletter_${placement}`),
  // The "Also send me The River Report" box on a lead form (T-138), named for
  // the form it sits on.
  ...LEAD_FORM_IDS.map((form) => `newsletter_${form}_checkbox`),
]);

export const UNKNOWN_ID = "unknown";

export function isRegisteredFormId(id: string): boolean {
  return FORM_IDS.has(id);
}

/**
 * The form a submission came from, read from its source and placement, or
 * null for a source that is not a lead form (a listing search). A River
 * Report signup made by a lead form's box carries that form's source as its
 * placement, so it is that form's `_checkbox` id.
 */
export function formIdFor(source: string, placement: string | undefined): string | null {
  if (Object.hasOwn(BY_SOURCE, source)) return BY_SOURCE[source as keyof typeof BY_SOURCE];
  if (source !== NEWSLETTER_SOURCE) return null;
  if (!placement) return UNKNOWN_ID;
  if ((NEWSLETTER_PLACEMENTS as readonly string[]).includes(placement)) return `newsletter_${placement}`;
  if (Object.hasOwn(BY_SOURCE, placement)) {
    return `newsletter_${BY_SOURCE[placement as keyof typeof BY_SOURCE]}_checkbox`;
  }
  return UNKNOWN_ID;
}
