import { z } from "zod";
import { Seo, Text, Updated } from "./shared";
import { SlotText } from "../slots";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^pages\/reviews\.ts$/;

/**
 * `content/pages/reviews.ts`: the words around the reviews on /reviews. The reviews themselves are
 * in `src/content/locked/reviews.ts`, which no bot changes.
 */
export const schema = z.strictObject({
  updated: Updated,
  seo: Seo.extend({ shareTitle: Text }),
  eyebrow: Text,
  h1: Text,
  intro: Text,
  /** The link under each review to where it was published; {source} is the site's name. */
  readOn: SlotText("source"),
  breadcrumb: Text,
});

export type ReviewsPage = z.input<typeof schema>;
