// Our own lead records (T-193): one row in `leads` for each person. The site
// forms, the admin and the bots' API all save through here. Server only.
//
// Opt outs (do not contact, call, text or email, and a phone marked DNC) are
// only ever turned on here. Turning one off is Anthony's, in the admin.

import type { SupabaseClient } from "@supabase/supabase-js";

export const STAGES = ["new", "contacted", "warm", "nurture", "client", "closed", "dead"] as const;
export const ACTIVITY_TYPES = ["call", "voicemail", "email", "text", "meeting"] as const;
export const OUTCOMES = ["talked", "no answer", "bad number", "dnc"] as const;
export const OPT_OUTS = ["do_not_contact", "do_not_call", "do_not_text", "do_not_email"] as const;

export type Stage = (typeof STAGES)[number];
export type OptOut = (typeof OPT_OUTS)[number];

export const POSSIBLE_DUPLICATE_TAG = "Possible duplicate";

export type LeadDetails = {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  source: string;
  tags?: string[];
  smsConsent?: boolean | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  county?: string | null;
  mlsNumber?: string | null;
  listingStatus?: string | null;
};

export type SavedLead = { id: string; created: boolean };

type Failure = { message: string } | null;

function check(error: Failure, doing: string): void {
  if (error) throw new Error(`${doing}: ${error.message}`);
}

const clean = (value: string | null | undefined): string | null => value?.trim() || null;

/** Digits only, without a leading US 1, or null when it cannot be a phone. */
export function phoneDigits(value: string | null | undefined): string | null {
  const digits = (value ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return digits.length >= 7 && digits.length <= 15 ? digits : null;
}

export function plainEmail(value: string | null | undefined): string | null {
  return clean(value)?.toLowerCase() ?? null;
}

/** Leads that hold this value, the oldest first. */
async function leadsWith(
  db: SupabaseClient,
  table: "lead_emails" | "lead_phones",
  column: "email" | "phone",
  value: string | null,
): Promise<string[]> {
  if (!value) return [];
  const { data, error } = await db
    .from(table)
    .select("lead_id,created_at")
    .eq(column, value)
    .order("created_at", { ascending: true });
  check(error, `matching on ${column}`);
  return (data ?? []).map((row) => row.lead_id as string);
}

/**
 * The person this email and phone belong to. When the email is one person's
 * and the phone another's, nobody is picked and `conflict` is true: joining
 * two people by mistake is worse than having one twice.
 */
async function findPerson(
  db: SupabaseClient,
  email: string | null,
  phone: string | null,
): Promise<{ id: string | null; conflict: boolean }> {
  const byEmail = await leadsWith(db, "lead_emails", "email", email);
  const byPhone = await leadsWith(db, "lead_phones", "phone", phone);
  if (byEmail.length && byPhone.length) {
    const both = byEmail.find((id) => byPhone.includes(id));
    return both ? { id: both, conflict: false } : { id: null, conflict: true };
  }
  return { id: byEmail[0] ?? byPhone[0] ?? null, conflict: false };
}

/** The details that are filled in, as columns. */
function columnsOf(details: LeadDetails): Record<string, string> {
  const all = {
    first_name: clean(details.firstName),
    last_name: clean(details.lastName),
    address: clean(details.address),
    city: clean(details.city),
    state: clean(details.state),
    postal_code: clean(details.postalCode),
    county: clean(details.county),
    mls_number: clean(details.mlsNumber),
    listing_status: clean(details.listingStatus),
  };
  return Object.fromEntries(
    Object.entries(all).filter((entry): entry is [string, string] => entry[1] !== null),
  );
}

async function addContact(
  db: SupabaseClient,
  leadId: string,
  email: string | null,
  phone: string | null,
): Promise<void> {
  if (email) {
    const { error } = await db
      .from("lead_emails")
      .upsert({ lead_id: leadId, email }, { onConflict: "lead_id,email", ignoreDuplicates: true });
    check(error, "saving the email");
  }
  if (phone) {
    const { error } = await db
      .from("lead_phones")
      .upsert({ lead_id: leadId, phone }, { onConflict: "lead_id,phone", ignoreDuplicates: true });
    check(error, "saving the phone");
  }
}

/**
 * Finds the person or adds them. A person already here keeps every detail they
 * have: only blank ones are filled in, and new tags are added.
 */
export async function saveLead(db: SupabaseClient, details: LeadDetails): Promise<SavedLead> {
  const email = plainEmail(details.email);
  const phone = phoneDigits(details.phone);
  const columns = columnsOf(details);
  const tags = [...new Set((details.tags ?? []).map((tag) => tag.trim()).filter(Boolean))];
  const { id, conflict } = await findPerson(db, email, phone);

  if (id) {
    const { data: known, error } = await db.from("leads").select("*").eq("id", id).single();
    check(error, "reading the lead");
    const patch: Record<string, unknown> = Object.fromEntries(
      Object.entries(columns).filter(([column]) => !known[column]),
    );
    const had = (known.tags ?? []) as string[];
    const added = tags.filter((tag) => !had.includes(tag));
    if (added.length) patch.tags = [...had, ...added];
    if (details.smsConsent === true && !known.sms_consent) patch.sms_consent = true;
    if (Object.keys(patch).length) {
      const { error: updateError } = await db.from("leads").update(patch).eq("id", id);
      check(updateError, "updating the lead");
    }
    await addContact(db, id, email, phone);
    return { id, created: false };
  }

  const { data, error } = await db
    .from("leads")
    .insert({
      ...columns,
      agent_id: process.env.DEFAULT_AGENT_ID || null,
      source: details.source,
      tags: conflict ? [...tags, POSSIBLE_DUPLICATE_TAG] : tags,
      sms_consent: details.smsConsent === true,
    })
    .select("id")
    .single();
  check(error, "adding the lead");
  const newId = data!.id as string;
  await addContact(db, newId, email, phone);
  return { id: newId, created: true };
}

export async function addNote(
  db: SupabaseClient,
  leadId: string,
  body: string,
  author: string,
): Promise<string> {
  const { data, error } = await db
    .from("lead_notes")
    .insert({ lead_id: leadId, body, author })
    .select("id")
    .single();
  check(error, "adding the note");
  return data!.id as string;
}

export type Activity = {
  type: (typeof ACTIVITY_TYPES)[number];
  outcome?: (typeof OUTCOMES)[number] | null;
  direction?: "in" | "out" | null;
  body?: string | null;
  happenedAt?: string | null;
};

/** Logs an activity. A call that ended in DNC also turns on do not call. */
export async function logActivity(
  db: SupabaseClient,
  leadId: string,
  activity: Activity,
  author: string,
): Promise<string> {
  if (activity.outcome === "dnc") await updateLead(db, leadId, { optOuts: ["do_not_call"] });
  const { data, error } = await db
    .from("lead_activities")
    .insert({
      lead_id: leadId,
      type: activity.type,
      outcome: activity.outcome ?? null,
      direction: activity.direction ?? null,
      body: clean(activity.body),
      author,
      happened_at: activity.happenedAt ?? new Date().toISOString(),
    })
    .select("id")
    .single();
  check(error, "logging the activity");
  return data!.id as string;
}

export type LeadChanges = {
  stage?: Stage;
  score?: number | null;
  grade?: string | null;
  tags?: string[];
  /** Opt outs to turn on. There is no way here to turn one off. */
  optOuts?: OptOut[];
};

export async function updateLead(
  db: SupabaseClient,
  leadId: string,
  { optOuts = [], ...changes }: LeadChanges,
): Promise<void> {
  const patch: Record<string, unknown> = { ...changes };
  for (const name of optOuts) patch[name] = true;
  if (!Object.keys(patch).length) return;
  const { error } = await db.from("leads").update(patch).eq("id", leadId);
  check(error, "updating the lead");
}

export async function leadExists(db: SupabaseClient, leadId: string): Promise<boolean> {
  const { data, error } = await db.from("leads").select("id").eq("id", leadId).maybeSingle();
  check(error, "finding the lead");
  return data !== null;
}

/**
 * Saves a site form's person, with the form's details as a note, and points
 * the form's own row at them. Never throws: a failure here must not cost the
 * form or its email.
 */
export async function saveFormLead(
  getDb: () => SupabaseClient,
  details: LeadDetails & { note?: string | null },
  funnelLeadId: string | null,
): Promise<void> {
  try {
    const db = getDb();
    const { id } = await saveLead(db, details);
    if (funnelLeadId) {
      const { error } = await db
        .from("funnel_leads")
        .update({ crm_lead_id: id })
        .eq("id", funnelLeadId);
      check(error, "pointing the form at the lead");
    }
    if (details.note) await addNote(db, id, details.note, "anthonystolp.com");
  } catch (err) {
    console.error(`[leads] ${details.source} person not saved:`, err);
  }
}
