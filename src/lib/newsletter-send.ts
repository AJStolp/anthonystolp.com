// Sends a River Report issue (T-115): once to each confirmed subscriber, or a
// test copy to the agent.
//
// What keeps it to once each: a person's row goes into newsletter_sends before
// their email goes to Resend, and that table allows one row per issue and
// email. Whoever saves the row sends the email, so two clicks at once, or a
// second click after a run that stopped, cannot both send it.
//
// When Resend clearly refuses an email (nothing was sent), the row is removed
// so a later run can try again. When it is not clear whether an email went out
// (a timeout, a 5xx, a run that died), the row stays and is never tried again.
// Those are reported as `unclear`, for a person to check in Resend.

import type { SupabaseClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { getAgentProfile, type AgentProfile } from "./agent-profile";
import { NEWSLETTER_SOURCE } from "./newsletter";
import { renderIssueEmail, type ZipSection } from "./newsletter-email";
import type { NewsletterIssue } from "./newsletter-issues";
import { newsletterSender, type Message } from "./newsletter-mail";

const SENDS = "newsletter_sends";
const BATCH = 100; // Resend's most per request.

// A test email's unsubscribe link carries this id, which no lead has, so
// clicking it unsubscribes nobody.
export const NOBODY_LEAD_ID = "00000000-0000-4000-8000-000000000000";

// What an admin types before "Send to all". The server checks it too.
export const sendAllPhrase = (slug: string) => `SEND ${slug}`;

// ── Who gets it ────────────────────────────────────────────────────────────

export type Recipient = { leadId: string; email: string; zip: string | null };

/**
 * Everyone who confirmed and has not unsubscribed, once each however their
 * email was capitalized. Someone with several rows is their most recent row,
 * and gets the zip from the most recent row that has one.
 */
export async function newsletterRecipients(db: SupabaseClient): Promise<Recipient[]> {
  const byEmail = new Map<string, Recipient>();
  // Supabase caps how many rows one read returns, so read until there are none.
  for (let at = 0; ; ) {
    const { data, error } = await db
      .from("funnel_leads")
      .select("id,email,postal_code")
      .eq("source", NEWSLETTER_SOURCE)
      .is("unsubscribed_at", null)
      .not("newsletter_confirmed_at", "is", null)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(at, at + 999);
    if (error) throw new Error(`could not read subscribers: ${error.message}`);
    const rows = (data ?? []) as { id: string; email: string | null; postal_code: string | null }[];
    if (rows.length === 0) return [...byEmail.values()];
    for (const row of rows) {
      const email = row.email?.trim();
      if (!email) continue;
      const seen = byEmail.get(email.toLowerCase());
      if (!seen) byEmail.set(email.toLowerCase(), { leadId: row.id, email, zip: row.postal_code });
      else if (!seen.zip) seen.zip = row.postal_code;
    }
    at += rows.length;
  }
}

/** The approved zip sections for an issue's own month, by zip. */
export async function issueZipSections(
  db: SupabaseClient,
  issue: NewsletterIssue,
): Promise<Map<string, ZipSection>> {
  const { data, error } = await db
    .from("market_reports")
    .select("zip,body_html,body_text")
    .eq("month", `${issue.slug}-01`)
    .eq("status", "ready");
  if (error) throw new Error(`could not read zip sections: ${error.message}`);
  const rows = (data ?? []) as { zip: string; body_html: string; body_text: string }[];
  return new Map(
    rows.map((r) => [r.zip, { zip: r.zip, bodyHtml: r.body_html, bodyText: r.body_text }]),
  );
}

function sectionFor(sections: Map<string, ZipSection>, zip: string | null | undefined) {
  return zip ? (sections.get(zip) ?? null) : null;
}

// ── Send ───────────────────────────────────────────────────────────────────

export type SendResult = {
  ok: boolean;
  // Why it stopped or never started. Empty when ok.
  error?: string;
  // True when it refused before sending anything.
  refused?: boolean;
  sent: number;
  // Had already been sent this issue, or another run has them.
  skipped: number;
  // Addresses Resend would not take. Nothing was sent to them.
  rejected: string[];
  // Addresses with a saved row and no word from Resend that it took the email.
  unclear: string[];
};

const refuse = (error: string): SendResult => ({
  ok: false,
  refused: true,
  error: `Nothing was sent. ${error}`,
  sent: 0,
  skipped: 0,
  rejected: [],
  unclear: [],
});

const why = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** One copy to the agent, as a subscriber in that zip (or with no zip) sees it. */
export async function sendIssueTest(
  db: SupabaseClient,
  issue: NewsletterIssue,
  zip?: string,
): Promise<SendResult> {
  const agent = getAgentProfile();
  const sender = newsletterSender(agent);
  if (!sender.ok) return refuse(`${sender.reason}.`);
  let message: Message;
  try {
    const sections = await issueZipSections(db, issue);
    message = issueMessage(issue, agent, sections, {
      leadId: NOBODY_LEAD_ID,
      email: agent.replyToEmail,
      zip: zip ?? null,
    });
  } catch (err) {
    return refuse(`${why(err)}.`);
  }
  const { error } = await new Resend(sender.apiKey).emails.send({
    from: sender.from,
    replyTo: agent.replyToEmail,
    ...message,
  });
  if (error) {
    const reason = `Resend returned an error: ${error.message}`;
    return { ok: false, error: reason, sent: 0, skipped: 0, rejected: [], unclear: [] };
  }
  return { ok: true, sent: 1, skipped: 0, rejected: [], unclear: [] };
}

/** The issue to every subscriber who has not been sent it yet. */
export async function sendIssueToAll(
  db: SupabaseClient,
  issue: NewsletterIssue,
): Promise<SendResult> {
  const agent = getAgentProfile();
  const sender = newsletterSender(agent);
  if (!sender.ok) return refuse(`${sender.reason}.`);

  const { error: tableError } = await db.from(SENDS).select("issue_slug").limit(1);
  if (tableError) {
    return refuse(
      `The ${SENDS} table could not be read (${tableError.message}). Migration 0017_newsletter_sends.sql may not be applied.`,
    );
  }

  // Every email is built before any row is saved, so a failure here leaves
  // nothing behind.
  let queue: { key: string; message: Message }[];
  try {
    const sections = await issueZipSections(db, issue);
    queue = (await newsletterRecipients(db)).map((r) => ({
      key: r.email.toLowerCase(),
      message: issueMessage(issue, agent, sections, r),
    }));
  } catch (err) {
    return refuse(`${why(err)}.`);
  }

  const resend = new Resend(sender.apiKey);
  const result: SendResult = { ok: true, sent: 0, skipped: 0, rejected: [], unclear: [] };
  const stop = (error: string) => {
    result.ok = false;
    result.error = error;
  };

  for (let at = 0; at < queue.length && result.ok; at += BATCH) {
    const batch = queue.slice(at, at + BATCH);

    // Only the rows this run saved come back; people already saved do not.
    const { data: saved, error: saveError } = await db
      .from(SENDS)
      .upsert(
        batch.map((b) => ({ issue_slug: issue.slug, email: b.key })),
        { onConflict: "issue_slug,email", ignoreDuplicates: true },
      )
      .select("email");
    if (saveError) {
      stop(`Stopped: could not save who was next (${saveError.message}). Nothing was sent to them.`);
      break;
    }
    const savedKeys = new Set((saved as { email: string }[]).map((r) => r.email));
    const mine = batch.filter((b) => savedKeys.has(b.key));
    result.skipped += batch.length - mine.length;
    if (mine.length === 0) continue;

    let res: Awaited<ReturnType<typeof sendBatch>>;
    try {
      res = await sendBatch(resend, sender.from, agent, mine.map((m) => m.message));
    } catch (err) {
      stop(`Stopped: the request to Resend failed (${why(err)}).`);
      break;
    }
    if (res.error) {
      stop(`Stopped: Resend returned an error (${res.error.message}).`);
      // A clear no: nothing went out, so these people can be tried again.
      if (clearlyNotSent(res.error.statusCode)) await release(db, issue, mine.map((m) => m.key));
      break;
    }

    // Resend takes the good addresses, returning their ids in order, and lists
    // the ones it would not take by position.
    const refusedAt = new Set((res.data.errors ?? []).map((e) => e.index));
    const taken = mine.filter((_, i) => !refusedAt.has(i));
    const notTaken = mine.filter((_, i) => refusedAt.has(i)).map((m) => m.key);
    if (res.data.data.length !== taken.length) {
      stop("Stopped: Resend did not answer for every email in the batch.");
      break;
    }
    result.sent += taken.length;
    result.rejected.push(...notTaken);
    if (notTaken.length > 0) await release(db, issue, notTaken);
    if (taken.length === 0) continue;

    const sentAt = new Date().toISOString();
    const { error: recordError } = await db.from(SENDS).upsert(
      taken.map((m, i) => ({
        issue_slug: issue.slug,
        email: m.key,
        resend_id: res.data.data[i].id,
        sent_at: sentAt,
      })),
      { onConflict: "issue_slug,email" },
    );
    if (recordError) {
      stop(`Stopped: this batch went out but saving that failed (${recordError.message}). Nobody in it will be sent a second copy.`);
    }
  }

  const { data: open, error: openError } = await db
    .from(SENDS)
    .select("email")
    .eq("issue_slug", issue.slug)
    .is("sent_at", null);
  if (openError) stop(`${result.error ?? ""} Could not check for unclear sends (${openError.message}).`.trim());
  else result.unclear = (open as { email: string }[]).map((r) => r.email);
  if (result.ok && (result.rejected.length > 0 || result.unclear.length > 0)) {
    stop("Finished, but some people need a look.");
  }
  return result;
}

function issueMessage(
  issue: NewsletterIssue,
  agent: AgentProfile,
  sections: Map<string, ZipSection>,
  to: Recipient,
): Message {
  const zipSection = sectionFor(sections, to.zip);
  return { to: to.email, ...renderIssueEmail({ issue, agent, leadId: to.leadId, zipSection }) };
}

// Permissive: one bad address is reported on its own and does not hold up the
// other 99.
function sendBatch(resend: Resend, from: string, agent: AgentProfile, messages: Message[]) {
  return resend.batch.send(
    messages.map((m) => ({ from, replyTo: agent.replyToEmail, ...m })),
    { batchValidation: "permissive" },
  );
}

// Resend answered and said no. 408 is a timeout, so it is not clear. No code
// at all means the answer never arrived.
function clearlyNotSent(statusCode: number | null | undefined): boolean {
  return typeof statusCode === "number" && statusCode >= 400 && statusCode < 500 && statusCode !== 408;
}

async function release(db: SupabaseClient, issue: NewsletterIssue, emails: string[]) {
  const { error } = await db
    .from(SENDS)
    .delete()
    .eq("issue_slug", issue.slug)
    .in("email", emails);
  // The rows stay, so these people show up as unclear.
  if (error) console.error("[newsletter] could not release refused sends:", error);
}
