import { z } from "zod";
import { Link, Runs, Seo, Text, Updated } from "./shared";

/** The locked file this schema reads (`content:check` holds every file to exactly one). */
export const files = /^locked\/fair-housing\.ts$/;

/**
 * `src/content/locked/fair-housing.ts`: the fair housing notice, /fair-housing (T-214). Legal
 * copy, so only engineering changes it. Its link previews use `seo.description` as they always
 * have, so it has no share description of its own.
 */
export const schema = z.strictObject({
  updated: Updated,
  seo: Seo,
  h1: Text,
  eyebrow: Text,
  commitment: z.strictObject({ body: Text, protectedClasses: z.array(Text).min(1) }),
  equalOpportunity: z.strictObject({ heading: Text, body: Text }),
  reporting: z.strictObject({
    heading: Text,
    intro: Text,
    agencies: z.array(z.strictObject({ text: Text, link: Link })).min(1),
  }),
  contact: z.strictObject({ heading: Text, body: Runs }),
});

export type FairHousingPage = z.input<typeof schema>;
