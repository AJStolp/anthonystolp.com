import { z } from "zod";
import { Runs, SeoDescription, Text, Updated } from "./shared";

/** The locked files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^locked\/(privacy|terms)\.ts$/;

/**
 * One piece of a section, drawn in the order the file lists them: a paragraph (runs, so it can hold
 * an email link), a bulleted list, or a paragraph set in bold, as the privacy policy's text consent
 * promise is.
 */
const Block = z.union([
  z.strictObject({ p: Runs }),
  z.strictObject({ list: z.array(Text).min(1) }),
  z.strictObject({ bold: Text }),
]);

/**
 * `src/content/locked/privacy.ts` and `src/content/locked/terms.ts`: the privacy policy, /privacy,
 * and the terms of service, /terms (T-214). Legal copy, so only engineering changes it. The date
 * after `lastUpdated` is `updated`, written out, so the page and the sitemap cannot disagree.
 */
export const schema = z.strictObject({
  updated: Updated,
  seo: z.strictObject({
    title: Text,
    description: SeoDescription,
    shareTitle: Text,
    shareDescription: Text,
  }),
  h1: Text,
  lastUpdated: Text,
  sections: z.array(z.strictObject({ heading: Text, body: z.array(Block).min(1) })).min(1),
});

export type LegalPage = z.input<typeof schema>;
