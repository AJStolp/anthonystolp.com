import { z } from "zod";
import { Link, Runs, Seo, Text, Updated } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^pages\/about\.ts$/;

/** `content/pages/about.ts`: Anthony's about page, /about (T-211). */
export const schema = z.strictObject({
  updated: Updated,
  seo: Seo,
  eyebrow: Text,
  h1: Text,
  photo: z.strictObject({ alt: Text, caption: Text }),
  /** The paragraphs beside the photo, each a list of runs, so one can hold a call link. */
  body: z.array(Runs).min(1),
  /** What a screen reader calls the client review under the text; the review itself is locked. */
  reviewLabel: Text,
  buttons: z.strictObject({ homeValue: Link, note: Link }),
  /** What the page's structured data says about it, beside the agent profile's own facts. */
  profile: z.strictObject({ name: Text, knowsAbout: z.array(Text).min(1) }),
  breadcrumb: Text,
});

export type AboutPage = z.input<typeof schema>;
