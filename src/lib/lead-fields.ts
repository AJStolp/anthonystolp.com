// The values a lead's fields may hold, shared by the server and the admin page.

export const STAGES = ["new", "contacted", "warm", "nurture", "client", "closed", "dead"] as const;
export const ACTIVITY_TYPES = ["call", "voicemail", "email", "text", "meeting"] as const;
export const OUTCOMES = ["talked", "no answer", "bad number", "dnc"] as const;
export const OPT_OUTS = ["do_not_contact", "do_not_call", "do_not_text", "do_not_email"] as const;
export const PHONE_STATUSES = ["good", "bad", "dnc", "unknown"] as const;

export type Stage = (typeof STAGES)[number];
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export type Outcome = (typeof OUTCOMES)[number];
export type OptOut = (typeof OPT_OUTS)[number];
export type PhoneStatus = (typeof PHONE_STATUSES)[number];

export const OPT_OUT_LABEL: Record<OptOut, string> = {
  do_not_contact: "Do not contact",
  do_not_call: "Do not call",
  do_not_text: "Do not text",
  do_not_email: "Do not email",
};
