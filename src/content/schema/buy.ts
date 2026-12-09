import { z } from "zod";
import { Faq, Link, Seo, Text, Updated } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^pages\/buy\.ts$/;

/** `content/pages/buy.ts`: the buyer landing page, /buy (T-211). */
export const schema = z.strictObject({
  updated: Updated,
  seo: Seo,
  eyebrow: Text,
  h1: Text,
  intro: Text,
  /** The button to the Ozaukee County search; where it goes is computed. */
  search: Text,
  pillars: z.strictObject({
    heading: Text,
    items: z.array(z.strictObject({ title: Text, body: Text })).min(1),
  }),
  /** The town links, each `linkPrefix` and the town's name; the towns come from the town pages. */
  areas: z.strictObject({ heading: Text, linkPrefix: Text }),
  faq: z.strictObject({ heading: Text, items: z.array(Faq).min(1) }),
  sellFirst: z.strictObject({ lead: Text, link: Link, tail: Text }),
  breadcrumb: Text,
});

export type BuyPage = z.input<typeof schema>;
