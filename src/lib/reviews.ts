// Real client reviews only, word for word. Never write, paraphrase, combine or
// polish one. A review sent to Anthony privately is used with the client's
// permission under their first name and last initial. A review published on a
// verified review site keeps the name, date and property that site shows, and
// links back to it.
//
// The quote is kept as the client's own paragraphs. The excerpt is the part
// shown on other pages, and it must be a run of the quote's own words: a test
// fails if it is not.
//
// No aggregateRating or Review schema for these: Google ignores self serving
// review markup and can flag it. The RealSatisfied profile is in the agent's
// sameAs instead (src/lib/json-ld.ts).
export type Review = {
  // Stable id, also the anchor on /reviews.
  id: string;
  paragraphs: string[];
  excerpt: string;
  name: string;
  // "Seller" or "Buyer", as the source labels the client.
  role: string;
  property: string;
  // The /property page this review belongs on, when there is one.
  propertySlug?: string;
  // YYYY-MM-DD
  date: string;
  source: { name: string; url: string };
};

export const REALSATISFIED_PROFILE_URL =
  "https://www.realsatisfied.com/real-estate-agent/anthony-stolp";

export const REVIEWS: Review[] = [
  {
    id: "521-alta-loma",
    // Copied from the RealSatisfied profile on 2026-12-01, both paragraphs.
    paragraphs: [
      "Tony was professional, courteous, and extremely knowledgeable throughout the entire process. He was always responsive, returned phone calls in a timely manner, and kept me well informed every step of the way. His communication was excellent, and I always felt that I was in good hands.",
      "I would highly recommend Anthony to anyone looking for a professional, knowledgeable, and reliable real estate agent. He made the entire experience smooth and stress-free.",
    ],
    excerpt:
      "I would highly recommend Anthony to anyone looking for a professional, knowledgeable, and reliable real estate agent. He made the entire experience smooth and stress-free.",
    name: "Mark Mrozinski",
    role: "Seller",
    property: "521 Alta Loma Dr, Thiensville, WI 53092",
    propertySlug: "521-alta-loma",
    date: "2026-09-29",
    source: { name: "RealSatisfied", url: REALSATISFIED_PROFILE_URL },
  },
];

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
