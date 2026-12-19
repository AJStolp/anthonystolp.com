import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/bot-defense";
import { bumpHit, resolveToken } from "@/lib/link-tokens";
import { redirectUrl, scanEventName } from "@/lib/short-links";
import { getSupabase } from "@/lib/supabase-server";
import { trafficFlags } from "@/lib/traffic-flags";

const VISITOR_COOKIE = "anthonystolp_vid";
const TOKEN_COOKIE = "anthonystolp_token";
const VISITOR_MAX_AGE = 60 * 60 * 24 * 365;
const TOKEN_MAX_AGE = 60 * 60 * 24 * 30;
// Scans recorded per IP per minute. A person scanning a sign twice is well
// under it; a script inflating a sign's count is not.
const SCANS_PER_MINUTE = 20;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await params;
  const row = await resolveToken(token);

  // Unknown or expired tokens land on home: we don't leak which slugs are
  // valid, but we don't dead-end a real visitor. A known token goes to its
  // target with its UTM tags set, so persistAttribution banks them. Only a
  // path on this site is ever followed (redirectUrl), never another host.
  const targetUrl = redirectUrl(row?.target_url ?? null, row?.context ?? null, req.url);
  if (!row) {
    return NextResponse.redirect(targetUrl, { status: 302 });
  }

  // Mint or reuse visitor id so the scan's event and a later /api/lead
  // submission share the same identity.
  const visitorId = req.cookies.get(VISITOR_COOKIE)?.value ?? crypto.randomUUID();

  // Only the production deployment records a scan, as /api/track records only
  // there: a dev server reads .env.local, which points at the live Supabase.
  // Recording never blocks the redirect, and a visitor over the rate limit is
  // still sent on, just not counted.
  if (process.env.VERCEL_ENV === "production") {
    await recordScan(req, token, row.agent_id, row.context, visitorId);
  }

  const res = NextResponse.redirect(targetUrl, { status: 302 });
  const secure = req.nextUrl.protocol === "https:";
  res.cookies.set(VISITOR_COOKIE, visitorId, {
    httpOnly: false,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: VISITOR_MAX_AGE,
  });
  res.cookies.set(TOKEN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: TOKEN_MAX_AGE,
  });
  return res;
}

async function recordScan(
  req: NextRequest,
  token: string,
  agentId: string | null,
  context: Record<string, unknown> | null,
  visitorId: string,
): Promise<void> {
  const ip = getClientIp(req);
  try {
    const limited = await checkRateLimit({
      key: `scan:${ip ?? "anonymous"}`,
      max: SCANS_PER_MINUTE,
      windowMs: 60_000,
    });
    if (limited) return;

    const path = `/n/${token}`;
    const userAgent = req.headers.get("user-agent") ?? null;
    const campaign = context?.utm_campaign;
    const supabase = getSupabase();
    const [insert] = await Promise.all([
      supabase.from("tracking_events").insert({
        visitor_id: visitorId,
        agent_id: agentId ?? process.env.DEFAULT_AGENT_ID ?? null,
        event: scanEventName(context),
        properties: { ...(context ?? {}), token },
        path,
        referrer: req.headers.get("referer") ?? null,
        user_agent: userAgent,
        ip,
        // A link preview fetching the short link is a bot, and Anthony
        // testing his own sign is internal (T-241).
        ...trafficFlags({
          userAgent,
          cookieHeader: req.headers.get("cookie"),
          path,
          utmCampaign: typeof campaign === "string" ? campaign : null,
        }),
      }),
      bumpHit(token).catch((err) => console.error("[/n/[token]] bumpHit failed:", err)),
    ]);
    if (insert.error) console.error("[/n/[token]] tracking insert failed:", insert.error);
  } catch (err) {
    console.error("[/n/[token]] recording the scan failed:", err);
  }
}
