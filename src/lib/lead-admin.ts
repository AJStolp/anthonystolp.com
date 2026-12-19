// What the admin reads and changes about a lead (T-194). Server only. Unlike
// leads.ts, an opt out can be turned off here, because this is Anthony.

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ATTRIBUTION_COLUMNS,
  cameFrom,
  firstSourceOf,
  lastTouch,
  type AttributionFields,
} from "./lead-attribution";
import type { OptOut, PhoneStatus, Stage } from "./lead-fields";

export type Person = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  county: string | null;
  mls_number: string | null;
  listing_status: string | null;
  source: string;
  stage: Stage;
  score: number | null;
  tags: string[];
  do_not_contact: boolean;
  do_not_call: boolean;
  do_not_text: boolean;
  do_not_email: boolean;
  sms_consent: boolean;
  // Saved from a test submission (T-217).
  is_test: boolean;
  created_at: string;
};
export type PersonPhone = { id: string; phone: string; status: PhoneStatus };
export type PersonEmail = { id: string; email: string };
// A first touch, as the People list filters on it (T-242).
export type Touch = { source: string | null; medium: string | null; campaign: string | null };
export type ListedPerson = Person & {
  phones: PersonPhone[];
  emails: PersonEmail[];
  // The "Came from" line of their earliest form, or null when no form of
  // theirs is on record (a Lofty import, or added by hand).
  came_from: string | null;
  // The first touch of every form of theirs.
  touches: Touch[];
};
// One form's attribution, as the person's page shows it.
export type PersonAttribution = { id: string; at: string; came_from: string; last_touch: string | null };
export type HistoryItem = {
  id: string;
  kind: "note" | "call" | "voicemail" | "email" | "text" | "meeting";
  outcome: string | null;
  direction: "in" | "out" | null;
  automatic: boolean;
  body: string | null;
  author: string;
  at: string;
};
// Their forms' attribution, the newest first.
export type PersonDetail = ListedPerson & { history: HistoryItem[]; attribution: PersonAttribution[] };

const PERSON_COLUMNS =
  "id,first_name,last_name,address,city,state,postal_code,county,mls_number,listing_status,source,stage,score,tags,do_not_contact,do_not_call,do_not_text,do_not_email,sms_consent,is_test,created_at";

function check(error: { message: string } | null, doing: string): void {
  if (error) throw new Error(`${doing}: ${error.message}`);
}

// Supabase answers at most 1,000 rows at a time.
const PAGE = 1000;
async function everyRow<T>(
  read: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
  doing: string,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await read(rows.length, rows.length + PAGE - 1);
    check(error, doing);
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

function byLead<T extends { lead_id: string }>(rows: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) map.set(row.lead_id, [...(map.get(row.lead_id) ?? []), row]);
  return map;
}

type AttributionRow = AttributionFields & { id: string; lead_id: string; created_at: string };
const ATTRIBUTION_SELECT = ["id", "lead_id", "created_at", ...ATTRIBUTION_COLUMNS].join(",");

const touchOf = (row: AttributionRow): Touch => ({
  source: firstSourceOf(row),
  medium: row.first_medium,
  campaign: row.first_campaign,
});

/** The came from line and the touches of one person's rows, oldest first. */
function attributionSummary(rows: AttributionRow[]): Pick<ListedPerson, "came_from" | "touches"> {
  const oldest = [...rows].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  return { came_from: oldest[0] ? cameFrom(oldest[0]) : null, touches: oldest.map(touchOf) };
}

type PhoneRow = PersonPhone & { lead_id: string };
type EmailRow = PersonEmail & { lead_id: string };
const phoneOf = ({ id, phone, status }: PhoneRow): PersonPhone => ({ id, phone, status });
const emailOf = ({ id, email }: EmailRow): PersonEmail => ({ id, email });

/** Everyone, the newest first. */
export async function listPeople(db: SupabaseClient): Promise<ListedPerson[]> {
  const [people, phones, emails, attribution] = await Promise.all([
    everyRow<Person>(
      (a, b) => db.from("leads").select(PERSON_COLUMNS).order("created_at", { ascending: false }).order("id").range(a, b),
      "reading leads",
    ),
    everyRow<PhoneRow>(
      (a, b) => db.from("lead_phones").select("id,lead_id,phone,status,position").order("position").order("id").range(a, b),
      "reading phones",
    ),
    everyRow<EmailRow>(
      (a, b) => db.from("lead_emails").select("id,lead_id,email,position").order("position").order("id").range(a, b),
      "reading emails",
    ),
    everyRow<AttributionRow>(
      (a, b) => db.from("lead_attribution").select(ATTRIBUTION_SELECT).order("created_at").order("id").range(a, b),
      "reading attribution",
    ),
  ]);
  const phonesOf = byLead(phones);
  const emailsOf = byLead(emails);
  const attributionOf = byLead(attribution);
  return people.map((person) => ({
    ...person,
    phones: (phonesOf.get(person.id) ?? []).map(phoneOf),
    emails: (emailsOf.get(person.id) ?? []).map(emailOf),
    ...attributionSummary(attributionOf.get(person.id) ?? []),
  }));
}

type NoteRow = { id: string; body: string; author: string; created_at: string };
type ActivityRow = {
  id: string;
  type: Exclude<HistoryItem["kind"], "note">;
  outcome: string | null;
  direction: "in" | "out" | null;
  automatic: boolean;
  body: string | null;
  author: string;
  happened_at: string;
};

/** One person with their whole history, the newest first, or null. */
export async function getPerson(db: SupabaseClient, id: string): Promise<PersonDetail | null> {
  const { data, error } = await db.from("leads").select(PERSON_COLUMNS).eq("id", id).maybeSingle();
  check(error, "reading the lead");
  if (!data) return null;

  const [phones, emails, notes, activities, attribution] = await Promise.all([
    everyRow<PhoneRow>(
      (a, b) => db.from("lead_phones").select("id,lead_id,phone,status").eq("lead_id", id).order("position").order("id").range(a, b),
      "reading phones",
    ),
    everyRow<EmailRow>(
      (a, b) => db.from("lead_emails").select("id,lead_id,email").eq("lead_id", id).order("position").order("id").range(a, b),
      "reading emails",
    ),
    everyRow<NoteRow>(
      (a, b) => db.from("lead_notes").select("id,body,author,created_at").eq("lead_id", id).order("id").range(a, b),
      "reading notes",
    ),
    everyRow<ActivityRow>(
      (a, b) => db.from("lead_activities").select("id,type,outcome,direction,automatic,body,author,happened_at").eq("lead_id", id).order("id").range(a, b),
      "reading activity",
    ),
    everyRow<AttributionRow>(
      (a, b) => db.from("lead_attribution").select(ATTRIBUTION_SELECT).eq("lead_id", id).order("id").range(a, b),
      "reading attribution",
    ),
  ]);
  const history: HistoryItem[] = [
    ...notes.map((n) => ({
      id: n.id, kind: "note" as const, outcome: null, direction: null, automatic: false,
      body: n.body, author: n.author, at: n.created_at,
    })),
    ...activities.map((a) => ({
      id: a.id, kind: a.type, outcome: a.outcome, direction: a.direction, automatic: a.automatic,
      body: a.body, author: a.author, at: a.happened_at,
    })),
  ].sort((x, y) => Date.parse(y.at) - Date.parse(x.at));

  return {
    ...(data as unknown as Person),
    phones: phones.map(phoneOf),
    emails: emails.map(emailOf),
    ...attributionSummary(attribution),
    history,
    attribution: [...attribution]
      .sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at))
      .map((row) => ({ id: row.id, at: row.created_at, came_from: cameFrom(row), last_touch: lastTouch(row) })),
  };
}

export type PersonChanges = { stage?: Stage; tags?: string[] } & Partial<Record<OptOut, boolean>>;

/** False when there is no such person. */
export async function changePerson(db: SupabaseClient, id: string, changes: PersonChanges): Promise<boolean> {
  const { data, error } = await db.from("leads").update(changes).eq("id", id).select("id").maybeSingle();
  check(error, "changing the lead");
  return data !== null;
}

/** False when that phone is not this person's. */
export async function setPhoneStatus(
  db: SupabaseClient,
  id: string,
  phoneId: string,
  status: PhoneStatus,
): Promise<boolean> {
  const { data, error } = await db
    .from("lead_phones")
    .update({ status })
    .eq("id", phoneId)
    .eq("lead_id", id)
    .select("id")
    .maybeSingle();
  check(error, "changing the phone");
  return data !== null;
}

// ── Spreadsheet ────────────────────────────────────────────────────────────

// Excel runs a cell that starts with one of these as a formula. A quote in
// front makes it plain text.
const FORMULA = /^[\s]*[=+\-@]|^[\t\r]/;

export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = FORMULA.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

const yes = (value: boolean): string => (value ? "Yes" : "");

const COLUMNS: [heading: string, value: (p: ListedPerson) => unknown][] = [
  ["First name", (p) => p.first_name],
  ["Last name", (p) => p.last_name],
  ["Stage", (p) => p.stage],
  ["Do not contact", (p) => yes(p.do_not_contact)],
  ["Do not call", (p) => yes(p.do_not_call)],
  ["Do not text", (p) => yes(p.do_not_text)],
  ["Do not email", (p) => yes(p.do_not_email)],
  ["SMS consent", (p) => yes(p.sms_consent)],
  ["Phones", (p) => p.phones.map((x) => `${x.phone} (${x.status})`).join("; ")],
  ["Emails", (p) => p.emails.map((x) => x.email).join("; ")],
  ["Address", (p) => p.address],
  ["City", (p) => p.city],
  ["State", (p) => p.state],
  ["Zip", (p) => p.postal_code],
  ["County", (p) => p.county],
  ["MLS number", (p) => p.mls_number],
  ["Listing status", (p) => p.listing_status],
  ["Source", (p) => p.source],
  ["Score", (p) => p.score],
  ["Tags", (p) => p.tags.join("; ")],
  ["Added", (p) => p.created_at.slice(0, 10)],
];

/** Starts with a byte order mark, so Excel reads accents correctly. */
export function peopleCsv(people: ListedPerson[]): string {
  const lines = [COLUMNS.map(([heading]) => heading), ...people.map((p) => COLUMNS.map(([, value]) => value(p)))];
  return `﻿${lines.map((cells) => cells.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
