// Short links for printed pieces (T-248): yard signs, riders, open house
// signs, flyers, postcards and business cards. Each is a link_tokens row whose
// context carries the four UTM tags; /n/<token> sends the visitor to a page of
// ours with those tags on the URL, so persistAttribution banks them exactly as
// it banks an ad click.
//
// Pure functions only, so the redirect, the admin route and the tests share
// one definition of a safe target and one way of building the redirect.

import { z } from "zod";

/** The four UTM tags a printed piece carries, as stored in context. */
export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content"] as const;
export type UtmKey = (typeof UTM_KEYS)[number];
export type PrintUtms = Record<UtmKey, string>;

const MAX_TARGET_LENGTH = 512;

/**
 * A target is a path on this site and nothing else: it starts with exactly one
 * "/", never "//" (a protocol relative URL to another host) and never a
 * backslash, which browsers read as a slash, so "/\evil.example" is
 * "//evil.example" too. No scheme, no host, no whitespace or control
 * characters. Anything else is refused, so /n/<token> is never an open
 * redirect.
 */
export function isSafeTargetPath(value: string): boolean {
  if (value.length === 0 || value.length > MAX_TARGET_LENGTH) return false;
  if (value[0] !== "/") return false;
  if (value[1] === "/") return false;
  if (value.includes("\\")) return false;
  if (/[\s\u0000-\u001f\u007f]/.test(value)) return false;
  // The WHATWG parser must agree it stays on our origin.
  const probe = "https://site.invalid";
  try {
    return new URL(value, probe).origin === probe;
  } catch {
    return false;
  }
}

// Lowercase words joined by hyphens, underscores or dots, as the Dec 7 UTM
// standard writes them (sign, print, yard-sell, sign-014). Keeping them to
// this shape also keeps names, emails and street addresses out of the tags.
const utmValue = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9._-]{0,79}$/, "Use lowercase letters, numbers, hyphens, underscores or dots.");

export const ShortLinkInput = z.object({
  targetPath: z
    .string()
    .trim()
    .refine(isSafeTargetPath, "The target must be a path on this site that starts with a single /."),
  utm_source: utmValue,
  utm_medium: utmValue,
  utm_campaign: utmValue,
  utm_content: utmValue,
});
export type ShortLinkInput = z.infer<typeof ShortLinkInput>;

/** The UTM tags a token's context holds, when it holds all four. */
export function utmsFrom(context: Record<string, unknown> | null): PrintUtms | null {
  if (!context) return null;
  const out: Partial<PrintUtms> = {};
  for (const key of UTM_KEYS) {
    const value = context[key];
    if (typeof value !== "string" || value === "") return null;
    out[key] = value;
  }
  return out as PrintUtms;
}

/**
 * Where /n/<token> sends a visitor: the stored target on the request's own
 * origin, with the token's UTM tags set on it (replacing any the target had).
 * A target that is not a safe path lands on the home page, as an unknown
 * token does.
 */
export function redirectUrl(
  target: string | null,
  context: Record<string, unknown> | null,
  requestUrl: string,
): URL {
  const safe = target !== null && isSafeTargetPath(target) ? target : "/";
  const url = new URL(safe, requestUrl);
  const utms = target !== null && safe === target ? utmsFrom(context) : null;
  if (utms) for (const key of UTM_KEYS) url.searchParams.set(key, utms[key]);
  return url;
}

/**
 * The tracking_events row name for a scan. A farm postcard keeps the
 * farm_visit it always wrote; every other printed piece is a campaign landing.
 */
export function scanEventName(context: Record<string, unknown> | null): "farm_visit" | "campaign_landing" {
  return context?.kind === "farm" ? "farm_visit" : "campaign_landing";
}
