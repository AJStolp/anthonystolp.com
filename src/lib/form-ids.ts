// Every lead form's id, form_id, and the placements each may sit in (T-243).
// The form events (src/lib/lead-form-events.ts) carry it, every success event
// carries it, and every form sends it to /api/lead as `formId`, where the CRM
// lead's attribution row stores it (T-242). An id is never built from a
// form's words: copy changes without engineering, and a report keyed on it
// would split every time it did.
//
// The ids are a typed union, so a form drawn with an id that is not here
// fails type-check. FORM_IDS is the same list at run time, for a server that
// has to check an id it was sent.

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

export type LeadFormSource = keyof typeof BY_SOURCE;
export type SourceFormId = (typeof BY_SOURCE)[LeadFormSource];

// Where a River Report signup card or footer form sits: NewsletterSignup's
// `placement`. Its form id is `newsletter_<placement>`.
export const NEWSLETTER_PLACEMENTS = [
  "home",
  "home_value",
  "blog",
  "blog_post",
  "newsletter_archive",
  "newsletter_issue",
  "footer",
] as const;

export type NewsletterPlacement = (typeof NEWSLETTER_PLACEMENTS)[number];

// Every form other than a River Report signup, with the placements it may be
// drawn in. The first is the one a form uses when it names none.
export const LEAD_FORMS = {
  contact_home: { placements: ["home"] },
  contact_northwoods: { placements: ["northwoods"] },
  home_value: { placements: ["home_value"] },
  // T-216's short form, if it ships as its own component.
  home_value_short: { placements: ["home_value", "sell"] },
  // The homepage's card, /buy's, and a town page's two: the one under the
  // button's "Get alerts" line and the one at the end of the page.
  listing_alert: { placements: ["home", "buy", "town_page", "town_page_end"] },
  save_home: { placements: ["property"] },
  similar_homes: { placements: ["property"] },
  open_house_signin: { placements: ["property"] },
  // The town page's address box, a GET form that goes on to /home-value.
  niche_address: { placements: ["town_page"] },
} as const satisfies Record<string, { placements: readonly string[] }>;

export type LeadFormId = keyof typeof LEAD_FORMS;

// The "Also send me The River Report" box on a lead form (T-138), named for
// the form it sits on. Ticking it makes a signup of its own on the server, so
// it reports a submit of its own.
export type NewsletterCheckboxId = `newsletter_${SourceFormId}_checkbox`;

export type FormId = LeadFormId | `newsletter_${NewsletterPlacement}` | NewsletterCheckboxId;

export type FormPlacement<F extends LeadFormId> = (typeof LEAD_FORMS)[F]["placements"][number];

// Any placement a form may report: a lead form's, or a signup's own.
export type AnyFormPlacement = FormPlacement<LeadFormId> | NewsletterPlacement;

const LEAD_FORM_IDS = Object.values(BY_SOURCE);

export const FORM_IDS: ReadonlySet<string> = new Set<string>([
  ...(Object.keys(LEAD_FORMS) as LeadFormId[]),
  ...NEWSLETTER_PLACEMENTS.map((placement): FormId => `newsletter_${placement}`),
  ...LEAD_FORM_IDS.map((form): FormId => `newsletter_${form}_checkbox`),
]);

export const UNKNOWN_ID = "unknown";

export function isRegisteredFormId(id: string): id is FormId {
  return FORM_IDS.has(id);
}

/** The form id a lead form posting this source reports. */
export function sourceFormId<S extends LeadFormSource>(source: S): (typeof BY_SOURCE)[S] {
  return BY_SOURCE[source];
}

/** The id of the River Report box on the form with this id. */
export function newsletterCheckboxId(form: SourceFormId): NewsletterCheckboxId {
  return `newsletter_${form}_checkbox`;
}

/** The id of the River Report signup drawn in this placement. */
export function newsletterFormId(placement: NewsletterPlacement): FormId {
  return `newsletter_${placement}`;
}

/**
 * The form a submission came from, read from its source and placement, or
 * null for a source that is not a lead form (a listing search). A River
 * Report signup made by a lead form's box carries that form's source as its
 * placement, so it is that form's `_checkbox` id.
 */
export function formIdFor(source: string, placement: string | undefined): FormId | typeof UNKNOWN_ID | null {
  if (Object.hasOwn(BY_SOURCE, source)) return BY_SOURCE[source as LeadFormSource];
  if (source !== NEWSLETTER_SOURCE) return null;
  if (!placement) return UNKNOWN_ID;
  if ((NEWSLETTER_PLACEMENTS as readonly string[]).includes(placement)) {
    return newsletterFormId(placement as NewsletterPlacement);
  }
  if (Object.hasOwn(BY_SOURCE, placement)) {
    return newsletterCheckboxId(BY_SOURCE[placement as LeadFormSource]);
  }
  return UNKNOWN_ID;
}
