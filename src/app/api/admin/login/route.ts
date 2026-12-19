import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_COOKIE,
  checkLogin,
  createSessionCookie,
  SESSION_COOKIE_OPTS,
} from "@/lib/admin-auth";
import { checkRateLimit, getClientIp } from "@/lib/bot-defense";
import { INTERNAL_COOKIE, internalCookieOptions } from "@/lib/internal-device";

const schema = z.object({
  email: z.string().trim().min(1).max(200),
  password: z.string().min(1).max(1000),
});

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Email and password required" }, { status: 400 });
  }

  // Throttle brute-force attempts per IP *before* the login check, so
  // correctness doesn't matter — 5 attempts per 15 minutes.
  const ip = getClientIp(req) ?? "anonymous";
  const rateLimit = await checkRateLimit({
    key: `admin-login:${ip}`,
    max: 5,
    windowMs: 900_000,
  });
  if (rateLimit) {
    return NextResponse.json(rateLimit.body, { status: rateLimit.status });
  }

  if (!checkLogin(parsed.data.email, parsed.data.password)) {
    return NextResponse.json({ error: "Wrong email or password" }, { status: 401 });
  }

  const cookie = await createSessionCookie();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, cookie, SESSION_COOKIE_OPTS);
  // A device Anthony signs in on is his: its visits stay out of the reports
  // for 400 days (T-241). /admin/device clears it.
  res.cookies.set(INTERNAL_COOKIE, "1", internalCookieOptions());
  return res;
}
