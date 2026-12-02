import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-auth";
import { NEWSLETTER_ISSUES } from "@/lib/newsletter-issues";
import { sendAllPhrase, sendIssueTest, sendIssueToAll } from "@/lib/newsletter-send";
import { getSupabase } from "@/lib/supabase-server";

// Long enough for a full list, 100 emails per request to Resend.
export const maxDuration = 300;

const Body = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("test"), zip: z.string().regex(/^\d{5}$/).optional() }),
  z.object({ mode: z.literal("all"), confirm: z.string() }),
]);

type RouteParams = { params: Promise<{ slug: string }> };

// Sends a River Report issue: a test copy to the agent, or the issue to every
// confirmed subscriber who has not had it.
export async function POST(req: NextRequest, { params }: RouteParams) {
  const unauth = await requireAdmin(req);
  if (unauth) return unauth;

  const { slug } = await params;
  const issue = NEWSLETTER_ISSUES.find((i) => i.slug === slug);
  if (!issue) return NextResponse.json({ error: "No such issue." }, { status: 404 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Nothing was sent. mode must be "test" or "all".' }, { status: 400 });
  }
  const body = parsed.data;
  if (body.mode === "all" && body.confirm !== sendAllPhrase(slug)) {
    return NextResponse.json(
      { error: `Nothing was sent. Type ${sendAllPhrase(slug)} to confirm.` },
      { status: 400 },
    );
  }

  try {
    const db = getSupabase();
    const result =
      body.mode === "test"
        ? await sendIssueTest(db, issue, body.zip)
        : await sendIssueToAll(db, issue);
    return NextResponse.json(result, { status: result.ok ? 200 : result.refused ? 503 : 502 });
  } catch (err) {
    console.error("[newsletter] send failed:", err);
    return NextResponse.json(
      { error: "The send stopped on an unexpected error. Check the logs and Resend before trying again." },
      { status: 500 },
    );
  }
}
