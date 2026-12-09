import { z } from "zod";
import { Link, Text, Updated } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^pages\/home\.ts$/;

const Service = { word: Text, short: Text, points: z.array(Text).min(1) };

/**
 * `content/pages/home.ts`: the home page, / (T-212). Its title and description are the site's
 * own, in `site/seo.ts`. The featured listing, the recent results and the town lists come from
 * the listings and the town pages; the newsletter card is the newsletter's, and the contact form
 * is `site/forms.ts`.
 */
export const schema = z.strictObject({
  updated: Updated,
  /** The WebSite structured data. */
  website: z.strictObject({ name: Text, description: Text }),
  hero: z.strictObject({
    eyebrow: Text,
    /** The h1: a light lead, then the bold rest. */
    h1: z.strictObject({ lead: Text, strong: Text }),
    intro: Text,
    homes: Text,
    value: Link,
    call: Text,
    headshotAlt: Text,
    caption: z.array(Text).min(1),
    fallbackAlt: Text,
    featured: z.strictObject({ sold: Text, cta: Text }),
  }),
  homes: z.strictObject({ heading: Text, intro: Text, alerts: Text }),
  trust: z.strictObject({
    label: Text,
    license: z.strictObject({ label: Text, text: Text }),
    brokerage: z.strictObject({ label: Text, text: Text }),
    area: z.strictObject({ label: Text, text: Text }),
    response: z.strictObject({ label: Text, text: Text }),
  }),
  reviews: z.strictObject({ heading: Text, google: Text }),
  recent: z.strictObject({ heading: Text, cta: Text }),
  approach: z.strictObject({
    eyebrow: Text,
    heading: Text,
    buy: z.strictObject({ ...Service, link: Link }),
    sell: z.strictObject({ ...Service, link: Link }),
    /** Its link is the listings search, built in the code. */
    search: z.strictObject({ ...Service, cta: Text }),
  }),
  communities: z.strictObject({
    eyebrow: Text,
    heading: Text,
    intro: Text,
    homes: Text,
    values: Text,
    washington: Text,
    /** "<lead> <cell> <tail>", the cell a link to call it. */
    alsoServing: z.strictObject({ lead: Text, tail: Text }),
    guides: Text,
  }),
});

export type HomePage = z.input<typeof schema>;
export type HomeCopy = z.output<typeof schema>;
