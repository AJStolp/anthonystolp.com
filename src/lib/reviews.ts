import { z } from "zod";
import raw from "@/content/locked/reviews";
import { schema, type Review } from "@/content/schema/locked-reviews";

// Real client reviews only, word for word, kept in src/content/locked/reviews.ts
// (T-213), which only engineering changes. Its schema holds each excerpt to a
// run of its own review's words.
//
// No aggregateRating or Review schema for these: Google ignores self serving
// review markup and can flag it. The RealSatisfied profile is in the agent's
// sameAs instead (src/lib/json-ld.ts).
export type { Review };

export const REALSATISFIED_PROFILE_URL =
  "https://www.realsatisfied.com/real-estate-agent/anthony-stolp";

// Parsed, never passed through load(): a review is the client's words, so no
// {token} in one is ever filled.
const parsed = schema.safeParse(raw);
if (!parsed.success) {
  throw new Error(`locked/reviews.ts:\n${z.prettifyError(parsed.error)}`);
}

// The day a review was last added or changed, for /reviews' lastmod.
export const REVIEWS_UPDATED = parsed.data.updated;

export const REVIEWS: Review[] = parsed.data.reviews;

// The review for a /property page, if one was written about that home.
export function reviewForProperty(
  slug: string,
  reviews: Review[] = REVIEWS,
): Review | null {
  return reviews.find((r) => r.propertySlug === slug) ?? null;
}

// "September 29, 2026". Read as a calendar date, so no time zone moves it.
export function reviewDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

// The Google review page, once Anthony's Business Profile is live.
export const GOOGLE_REVIEWS_URL = "";
