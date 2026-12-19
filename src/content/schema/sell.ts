import { z } from "zod";
import { Link, Runs, Seo, Text, Updated, type Inline } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^pages\/sell\.ts$/;

/**
 * A question and its answer. An answer is plain words, or a list of runs when it holds a link
 * (T-278), as on /home-value. The page's FAQPage structured data reads the answer's words alone.
 */
const Faq = z.strictObject({ q: Text, a: z.union([Text, Runs]) });

/**
 * The Germantown seller section (T-224): its heading, one paragraph whose phone number is a call
 * link, and an outline button to the Germantown home value page. Optional, so /sell draws nothing
 * there until the approved words are written into `content/pages/sell.ts`.
 */
const isCall = (run: Inline) => typeof run !== "string" && run.href?.startsWith("tel:") === true;
const Germantown = z.strictObject({
  heading: Text,
  body: Runs.refine((runs) => runs.some(isCall), {
    message: 'the paragraph\'s phone number is a call link: { text: "{cell}", href: "tel:{cell}" }',
  }),
  button: Link,
});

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
  germantown: Germantown.optional(),
  sale: z.strictObject({ heading: Text, body: Text, link: Link }),
  guides: z.strictObject({ heading: Text, intro: Text }),
  faq: z.strictObject({ heading: Text, items: z.array(Faq).min(1) }),
  closing: z.strictObject({ lead: Text, link: Link, tail: Text }),
  breadcrumb: Text,
});

export type SellPage = z.input<typeof schema>;
