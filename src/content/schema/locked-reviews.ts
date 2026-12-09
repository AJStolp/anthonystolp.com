import { z } from "zod";
import { Updated } from "./shared";

/**
 * The content files this schema reads. `src/content/locked/` is engineering's: no bot changes a
 * review. `content:check` names a file there `locked/...`.
 */
export const files = /^locked\/reviews\.ts$/;

/** A client's own words: any text, never refused for what it says, because it is never edited. */
const Quoted = z.string().min(1);

const Review = z
  .strictObject({
    /** Stable, and the anchor /reviews gives it, which other pages link to. */
    id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "an id is lowercase words joined by hyphens"),
    /** The review as the client wrote it, one string per paragraph. */
    paragraphs: z.array(Quoted).min(1),
    /** What other pages show: a run of the review's own words. */
    excerpt: Quoted,
    name: Quoted,
    /** "Seller" or "Buyer", as the source labels the client. */
    role: Quoted,
    property: Quoted,
    /** The /property page this review belongs on, when there is one. */
    propertySlug: z.string().min(1).optional(),
    /** The day the client wrote it, as the source shows it. */
    date: z.iso.date(),
    source: z.strictObject({ name: Quoted, url: z.url() }),
  })
  .refine((r) => r.paragraphs.join(" ").includes(r.excerpt), {
    message: "the excerpt must be a run of the review's own words",
    path: ["excerpt"],
  });

/** `src/content/locked/reviews.ts`: real client reviews, word for word (T-147, T-213). */
export const schema = z.strictObject({
  /** The day a review was last added or changed. /reviews' lastmod is this or its copy's, the later. */
  updated: Updated,
  reviews: z.array(Review),
});

export type LockedReviews = z.input<typeof schema>;
export type Review = z.output<typeof Review>;
