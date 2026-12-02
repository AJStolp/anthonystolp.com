import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase-server";
import { verifyUnsubscribeToken } from "@/lib/email-compliance";
import { NEWSLETTER_NAME, NEWSLETTER_SOURCE } from "@/lib/newsletter";

// One-click + form-submit unsubscribe target for River Report emails.
//
// Reached two ways, both POST (per RFC 8058 we never mutate on GET, so link
// pre-fetchers and security scanners can't unsubscribe people by accident):
//   1. The confirm button on /unsubscribe (browser form submit)
//   2. Gmail/Apple native one-click via the List-Unsubscribe-Post header
//
// We opt out every market-report-subscribe row sharing the lead's email, in any
// case, since one person can subscribe to multiple zips. Idempotent.

export const runtime = "nodejs";

function page(title: string, body: string, status: number): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>${title}</title>
<style>body{font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;background:#faf6ef;color:#1a1a1a;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px}main{max-width:30rem;text-align:center}h1{font-size:1.5rem;margin:0 0 .75rem}p{color:#555;line-height:1.6;margin:0}</style>
</head><body><main><h1>${title}</h1><p>${body}</p></main></body></html>`;
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

// The answer when the database fails, so nobody is told they are off the list
// while they are still on it.
function failed(step: string, error: { message: string }): Response {
  console.error(`[unsubscribe] ${step} failed:`, error.message);
  return page(
    "We could not unsubscribe you",
    "Something went wrong on our side, so you may still be on the list. Please try again in a few minutes, or reply to any of our emails with “unsubscribe” and we will take you off.",
    500,
  );
}

// One person is one email however it is capitalized, the same way the issue
// send counts people (newsletterRecipients).
function emailKey(email: string | null | undefined): string {
  return email?.trim().toLowerCase() ?? "";
}

// Emails are compared here and not with ilike, where "_" and "%" in an address
// would match other people's. Reads on from the last id because Supabase caps
// how many rows one read returns; counting an offset would skip rows if
// somebody else unsubscribed between reads.
async function subscriptionIds(
  supabase: SupabaseClient,
  person: string,
): Promise<{ ids: string[] } | { error: { message: string } }> {
  const ids: string[] = [];
  for (let lastId: string | null = null; ; ) {
    let query = supabase
      .from("funnel_leads")
      .select("id,email")
      .eq("source", NEWSLETTER_SOURCE)
      .is("unsubscribed_at", null);
    if (lastId) query = query.gt("id", lastId);
    const { data, error } = await query.order("id").limit(1000);
    if (error) return { error };
    const rows = data as { id: string; email: string | null }[];
    if (rows.length === 0) return { ids };
    for (const row of rows) if (emailKey(row.email) === person) ids.push(row.id);
    lastId = rows[rows.length - 1].id;
  }
}

export async function POST(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const lid = url.searchParams.get("lid");
  const token = url.searchParams.get("t");

  if (!lid || !token || !verifyUnsubscribeToken(lid, token)) {
    return page(
      "Invalid unsubscribe link",
      "This link is missing or invalid. Reply to any of our emails with “unsubscribe” and we will take you off the list.",
      400,
    );
  }

  const supabase = getSupabase();
  const { data: lead, error: leadError } = await supabase
    .from("funnel_leads")
    .select("id,email")
    .eq("id", lid)
    .maybeSingle();
  if (leadError) return failed("lead lookup", leadError);

  // Opt out by email across all of this person's market-report subscriptions;
  // fall back to the single row if we somehow have no email on file.
  let ids = [lid];
  const person = emailKey(lead?.email);
  if (person) {
    const found = await subscriptionIds(supabase, person);
    if ("error" in found) return failed("subscriptions lookup", found.error);
    ids = found.ids;
  }

  if (ids.length > 0) {
    const { error: updateError } = await supabase
      .from("funnel_leads")
      .update({ unsubscribed_at: new Date().toISOString() })
      .in("id", ids)
      .is("unsubscribed_at", null);
    if (updateError) return failed("update", updateError);
  }

  return page(
    "You’re unsubscribed",
    `You will no longer receive ${NEWSLETTER_NAME} from Anthony Stolp. It can take a moment to take effect across already-queued sends.`,
    200,
  );
}
