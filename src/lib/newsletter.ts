// The River Report: the one monthly email from the site (T-113). Shared by
// the confirm and welcome emails, the compliance footer and the pages
// /api/unsubscribe and /api/newsletter/confirm answer with, so the name is
// written once in code. The site's pages and the issue emails write it in
// their copy, in content/newsletter/ (T-210).

export const NEWSLETTER_NAME = "The River Report";

// The lead source every signup is stored under. The name predates the
// newsletter and stays on purpose: every row already saved carries it, and
// the issue send and /api/unsubscribe filter funnel_leads on it.
export const NEWSLETTER_SOURCE = "market-report-subscribe";

// The text a "Text me your street" link fills in, on the signup card and in
// an issue's "Your street" section.
export const STREET_SMS_BODY = "Hi Anthony, my street is ";

// Zip choices for the signup card. When multi-tenant, read from the agent
// profile's targetZips.
export const NEWSLETTER_ZIPS = [
  { value: "53012", label: "Cedarburg (53012)" },
  { value: "53024", label: "Grafton (53024)" },
] as const;
