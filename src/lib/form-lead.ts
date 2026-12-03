// The person a site form names, as each form's lib builds it and
// saveFormLead (src/lib/leads.ts) saves it.

// The name of each site form, one per form, all under "anthonystolp.com". It is
// the lead's source, and a tag on it, so one form's leads can be listed (T-137).
export const FORM_SOURCE = {
  contact: "anthonystolp.com Contact",
  northwoods: "anthonystolp.com Northwoods",
  homeValue: "anthonystolp.com Home Value",
  listingAlert: "anthonystolp.com Listing Alert",
  savedHome: "anthonystolp.com Saved Home",
  similarHomes: "anthonystolp.com Similar Homes",
  openHouse: "anthonystolp.com Open House",
  newsletter: "anthonystolp.com Newsletter",
} as const;

export type FormSource = (typeof FORM_SOURCE)[keyof typeof FORM_SOURCE];

export type FormLead = {
  // Null for a River Report signup that gave no name.
  firstName: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  source: FormSource;
  tags?: string[];
  note?: string | null;
  smsConsent?: boolean | null;
};
