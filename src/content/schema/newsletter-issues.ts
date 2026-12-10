import { z } from "zod";
import { SeoDescription, Text } from "./shared";

/** The content files this schema reads. */
export const files = /^newsletter\/issues\.ts$/;

/**
 * `content/newsletter/issues.ts`: every River Report issue, newest first (T-210), and the words
 * every issue's page and email share. Each issue's body is `content/newsletter/<slug>.ts`.
 */
export const schema = z.strictObject({
  // The line above an issue's title: "The River Report, Issue 1".
  masthead: z.strictObject({ name: Text, issue: Text }),
  issues: z
    .array(
      z.strictObject({
        // The issue's year and month, the last part of its URL: /newsletter/2026-12.
        slug: z.string().regex(/^\d{4}-\d{2}$/),
        title: Text,
        description: SeoDescription,
        datePublished: z.iso.date(),
        // The email's subject line and the preview line an inbox shows after it. Never on the page.
        subject: Text,
        preheader: Text,
      }),
    )
    .min(1),
});

export type NewsletterIssues = z.input<typeof schema>;
