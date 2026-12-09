import { z } from "zod";
import { Seo, Text, Updated } from "./shared";

/** The content files this schema reads. */
export const files = /^newsletter\/archive\.ts$/;

/**
 * `content/newsletter/archive.ts`: /newsletter, every River Report issue (T-210). The list of
 * issues is `content/newsletter/issues.ts`.
 */
export const schema = z.strictObject({
  updated: Updated,
  seo: Seo,
  h1: Text,
  intro: Text,
  issuesHeading: Text,
  // The breadcrumb's name for /newsletter, on this page and on every issue's.
  breadcrumb: Text,
});

export type NewsletterArchivePage = z.input<typeof schema>;
