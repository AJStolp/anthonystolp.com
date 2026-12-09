import { z } from "zod";
import { Link, Text } from "./shared";

/** The content files this schema reads. */
export const files = /^newsletter\/confirmed\.ts$/;

/**
 * `content/newsletter/confirmed.ts`: /newsletter/confirmed, where a River Report confirm link lands
 * (T-210). The paragraph is read in order: lead, the latest issue's link, middle, the home value
 * link, then `call`, Anthony's cell as a call link, and `tail`. The latest issue's address is the
 * site's, from the issue list.
 */
export const schema = z.strictObject({
  title: Text,
  h1: Text,
  body: z.strictObject({
    lead: Text,
    latestIssue: Text,
    middle: Text,
    homeValue: Link,
    call: Text,
    tail: Text,
  }),
});

export type NewsletterConfirmedPage = z.input<typeof schema>;
