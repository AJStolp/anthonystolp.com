import { z } from "zod";
import { Href, Text, Updated } from "./shared";

/** The content files this schema reads: one per River Report issue, named for its month. */
export const files = /^newsletter\/\d{4}-\d{2}\.ts$/;

/**
 * A River Report link. `utm`, on a tagged link, is the campaign and content tags the email adds,
 * with utm_medium "email". The archive page adds none: it is a page of this site (T-240).
 */
const IssueLink = z.strictObject({
  text: Text,
  href: Href,
  utm: z.strictObject({ campaign: Text, content: Text }).optional(),
});

/**
 * A run of a paragraph: words, bold words, a line break, or a link. A call link is
 * `{ text: "{cell}", href: "tel:{cell}" }` and a text link `{ text: "{cell}", href: "sms:{cell}" }`,
 * with `?body=` and the words the text starts with, as on every other page (T-221).
 */
const Inline = z.union([
  Text,
  z.strictObject({ strong: Text }),
  z.strictObject({ br: z.literal(true) }),
  IssueLink,
]);

const Block = z.discriminatedUnion("kind", [
  // The big opening number.
  z.strictObject({ kind: z.literal("figure"), text: Text }),
  z.strictObject({ kind: z.literal("p"), content: z.array(Inline).min(1) }),
  z.strictObject({ kind: z.literal("h2"), text: Text }),
  // A table of numbers. `id` names it on the page; the first column of each row is its label.
  z.strictObject({
    kind: z.literal("table"),
    id: z.string().regex(/^[a-z0-9-]+$/),
    caption: Text,
    columns: z.array(Text).length(5),
    rows: z.array(z.array(Text).length(5)).min(1),
  }),
  // Where the email puts a subscriber's "Your zip" section. Nothing on the page.
  z.strictObject({ kind: z.literal("zip") }),
  // The closing line about who writes the issue.
  z.strictObject({ kind: z.literal("about"), text: Text }),
  z.strictObject({
    kind: z.literal("sources"),
    items: z.array(z.strictObject({ label: Text, href: Href })).min(1),
  }),
]);

/**
 * `content/newsletter/<year>-<month>.ts`: one issue's body (T-210). Its archive page and its email
 * both draw these blocks, so they cannot say different things. Its title, description, dates,
 * subject and preheader are its entry in `content/newsletter/issues.ts`.
 */
export const schema = z.strictObject({
  updated: Updated,
  // Issue 1, 2, ...: the line above the title, on the page and in the email.
  number: z.number().int().positive(),
  // The page's last breadcrumb, as "December 2026".
  breadcrumb: Text,
  // The places the issue is about, for its structured data.
  about: z.array(Text).min(1),
  blocks: z.array(Block).min(1),
});

export type NewsletterIssueContent = z.input<typeof schema>;
