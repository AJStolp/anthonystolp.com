import { z } from "zod";
import { Link, Runs, Seo, Text, Updated } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^pages\/sell\.ts$/;

/**
 * A question and its answer. An answer is plain words, or a list of runs when it holds a link
 * (T-278), as on /home-value. The page's FAQPage structured data reads the answer's words alone.
 */
const Faq = z.strictObject({ q: Text, a: z.union([Text, Runs]) });

/** `content/pages/sell.ts`: the seller landing page, /sell (T-148). */
export const schema = z.strictObject({
  updated: Updated,
  seo: Seo,
  eyebrow: Text,
  h1: Text,
  intro: z.array(Text).min(1),
  primary: Link,
  call: Text,
  steps: z.strictObject({
    heading: Text,
    items: z.array(z.strictObject({ title: Text, body: Text })).min(1),
  }),
  sale: z.strictObject({ heading: Text, body: Text, link: Link }),
  guides: z.strictObject({ heading: Text, intro: Text }),
  faq: z.strictObject({ heading: Text, items: z.array(Faq).min(1) }),
  closing: z.strictObject({ lead: Text, link: Link, tail: Text }),
  breadcrumb: Text,
});

export type SellPage = z.input<typeof schema>;
