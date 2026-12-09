import { z } from "zod";
import { Faq, Link, Seo, Text, Updated } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^pages\/sell\.ts$/;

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
