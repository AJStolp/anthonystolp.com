import { NextResponse } from "next/server";
import { z } from "zod";
import { checkOrigin, checkRateLimit, getClientIp } from "@/lib/bot-defense";
import { landingPath, normalizeUtmValue, UTM_PARAMS } from "@/lib/landing-path";
import { getSupabase } from "@/lib/supabase-server";

const schema = z.object({
  visitorId: z.string().min(8).max(128),
  event: z.string().min(1).max(64),
  properties: z
    .record(z.string(), z.unknown())
    .refine((p) => JSON.stringify(p).length <= 4000, "properties too large")
    .optional(),
  path: z.string().max(2048).optional(),
  referrer: z.string().max(2048).optional(),
});

const UTM_KEYS: ReadonlySet<string> = new Set(UTM_PARAMS);

// An event's properties with each UTM value trimmed, lowercased and cut at 100
// characters, as /api/lead stores them (T-240). An empty one is dropped.
function normalizeUtmProperties(properties: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (UTM_KEYS.has(key) && typeof value === "string") {
      const normalized = normalizeUtmValue(value);
      if (normalized) out[key] = normalized;
    } else {
      out[key] = value;
    }
  }
  return out;
}

export async function POST(req: Request) {
  // Only the production deployment records events. A local dev server reads
  // .env.local, which points at the live Supabase, so without this every test
  // page view lands in production tracking_events; preview deploys are left
  // out too. Checked before the rate limiter, which calls Supabase as well.
  if (process.env.VERCEL_ENV !== "production") {
    return NextResponse.json({ ok: true, skipped: true });
  }

  // Track is high-volume legit usage (every page view), so we only gate on
  // origin. Rate limit and honeypot don't apply here.
  const originFailure = checkOrigin(req);
  if (originFailure) {
    return NextResponse.json(originFailure.body, { status: originFailure.status });
  }

  // Anti-flood (not anti-usage): generous per-IP cap for legit page-view volume.
  const clientIp = getClientIp(req) ?? "anonymous";
  const rateLimit = await checkRateLimit({
    key: `track:${clientIp}`,
    max: 60,
    windowMs: 60_000,
  });
  if (rateLimit) {
    return NextResponse.json(rateLimit.body, { status: rateLimit.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  }
  const { visitorId, event, properties, path, referrer } = parsed.data;

  const userAgent = req.headers.get("user-agent") ?? null;
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    null;

  let supabase;
  try {
    supabase = getSupabase();
  } catch {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const { error } = await supabase.from("tracking_events").insert({
    visitor_id: visitorId,
    agent_id: process.env.DEFAULT_AGENT_ID ?? null,
    event,
    properties: properties ? normalizeUtmProperties(properties) : null,
    // The path with only its UTM tags and click ids (T-240): the earliest
    // page_view per visitor is their first touch, and a query can hold what a
    // visitor typed, as ?address= once did.
    path: path ? landingPath(path) : null,
    referrer: referrer ?? null,
    user_agent: userAgent,
    ip,
  });

  if (error) {
    console.error("[track] insert failed:", error);
    return NextResponse.json({ error: "Insert failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
