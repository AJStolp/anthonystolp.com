import { z } from "zod";
import { Link, Text } from "./shared";

/** The content files this schema reads. */
export const files = /^newsletter\/signup\.ts$/;

/** A sentence with plain links in it, read in order: the consent line and the home value line. */
const Line = z.array(z.union([Text, Link])).min(1);

/**
 * `content/newsletter/signup.ts`: the River Report signup (T-210), the card on pages and the one line
 * row in the footer. The thank you line names the address the visitor typed between `sentBefore`
 * and `sentAfter`.
 */
export const schema = z.strictObject({
  errors: z.strictObject({ email: Text, consent: Text, server: Text }),
  sending: Text,
  card: z.strictObject({
    eyebrow: Text,
    heading: Text,
    intro: Text,
    sentHeading: Text,
    sentBefore: Text,
    sentAfter: Text,
    sentHelp: Text,
    email: Text,
    firstName: Text,
    zip: Text,
    zipPlaceholder: Text,
    consent: Line,
    button: Text,
    street: z.strictObject({
      heading: Text,
      body: Text,
      text: Text,
      call: Text,
      homeValue: Line,
    }),
  }),
  compact: z.strictObject({
    heading: Text,
    sent: Text,
    email: Text,
    placeholder: Text,
    button: Text,
    consent: Line,
  }),
});

export type NewsletterSignupCopy = z.input<typeof schema>;
