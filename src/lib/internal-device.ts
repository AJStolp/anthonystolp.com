// The device mark that keeps Anthony's own visits out of the reports (T-241).
//
// A successful admin login sets `as_internal=1` on that device for 400 days,
// and /admin/device sets or clears it by hand. While it is set, /api/track
// writes the device's events with is_internal = true, and the gtag snippet in
// Pixels configures GA4 with traffic_type "internal", which GA4's internal
// traffic filter drops.
//
// The snippet reads the mark in the browser, so the cookie cannot be
// HttpOnly. It holds no secret and grants nothing: anyone could set it, and
// all it does is mark their own visits as not a visitor's. The admin session
// is a different cookie and is untouched by it.

export const INTERNAL_COOKIE = "as_internal";

/** 400 days, the longest a browser keeps a cookie. */
export const INTERNAL_COOKIE_MAX_AGE = 60 * 60 * 24 * 400;

export function internalCookieOptions() {
  return {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: INTERNAL_COOKIE_MAX_AGE,
  };
}

const MARK = new RegExp(`(?:^|;\\s*)${INTERNAL_COOKIE}=1(?:;|$)`);

/** Whether a Cookie header, or document.cookie, carries the mark. */
export function hasInternalMark(cookieHeader: string | null | undefined): boolean {
  return MARK.test(cookieHeader ?? "");
}
