import { z } from "zod";
import { Seo, Text, Updated } from "./shared";
import { SlotText } from "../slots";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^pages\/northwoods\.ts$/;

/** "{towns}" and "{waters}": the page fills them from `towns` and `waters`, as "a, b, and c". */
const Places = SlotText("towns", "waters");

/** A titled card, as in the story and the rural land steps. */
const Card = z.strictObject({ title: Text, body: Text });

/** `content/pages/northwoods.ts`: the Marinette County page, /northwoods, in the family "we". */
export const schema = z.strictObject({
  updated: Updated,
  seo: Seo.extend({ shareTitle: Text, imageAlt: Text }),
  hero: z.strictObject({
    imageAlt: Text,
    eyebrow: Text,
    h1: Text,
    lead: Text,
    search: Text,
    call: Text,
  }),
  story: z.strictObject({ heading: Text, items: z.array(Card).min(1) }),
  search: z.strictObject({
    eyebrow: Text,
    heading: Text,
    body: Text,
    homes: Text,
    land: Text,
  }),
  drone: z.strictObject({
    eyebrow: Text,
    heading: Text,
    body: Text,
    services: z.array(Text).min(1),
    serving: Text,
  }),
  /**
   * The towns and waters the page names. The page's structured data serves each town. Wisconsin
   * only: the Upper Peninsula stays in the story until both hold Michigan licenses.
   */
  towns: z.array(Text).min(2),
  waters: z.array(Text).min(2),
  land: z.strictObject({
    eyebrow: Text,
    heading: Text,
    body: z.array(Text).min(1),
    steps: z.array(Card).min(1),
    places: Places,
    cta: Text,
  }),
  team: z.strictObject({ eyebrow: Text, heading: Text }),
  faq: z.strictObject({
    heading: Text,
    items: z.array(z.strictObject({ q: Text, a: Places })).min(1),
  }),
  form: z.strictObject({
    heading: z.array(Text).min(1),
    intro: Text,
    placeholder: Text,
  }),
  footer: z.strictObject({ tagline: Text }),
  aerialService: z.strictObject({ name: Text, serviceType: Text }),
});

export type NorthwoodsPage = z.input<typeof schema>;
