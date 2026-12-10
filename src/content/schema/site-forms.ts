import { z } from "zod";
import { SlotText } from "../slots";
import { Text } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^site\/forms\.ts$/;

/**
 * `content/site/forms.ts`: the words of the two forms more than one page uses (T-212): the
 * contact form, on the home page and (with its own heading and intro) /northwoods, and the listing
 * alert card, on the home page, /buy and the town pages. What a field says when it is filled in
 * wrong, and the text and terms consent wording, stay in the code.
 */
export const schema = z.strictObject({
  contact: z.strictObject({
    eyebrow: Text,
    /** The heading's lines, with a line break between each. */
    heading: z.array(Text).min(1),
    /** "<lead> <cell><tail>", the cell a link to call it. */
    intro: z.strictObject({ lead: Text, tail: Text }),
    email: Text,
    name: Text,
    emailLabel: Text,
    phone: Text,
    phoneHint: Text,
    intent: Text,
    intents: z.strictObject({ buy: Text, sell: Text, both: Text, exploring: Text }),
    message: Text,
    messagePlaceholder: Text,
    riverReport: Text,
    send: Text,
    sending: Text,
    failed: Text,
    sent: z.strictObject({
      eyebrow: Text,
      heading: Text,
      /** "<lead> <cell><tail>", the cell a link to call it. */
      lead: Text,
      tail: Text,
      again: Text,
    }),
  }),
  listingAlert: z.strictObject({
    heading: SlotText("town"),
    intro: SlotText("town"),
    done: SlotText("town"),
    town: Text,
    chooseTown: Text,
    firstName: Text,
    lastName: Text,
    email: Text,
    price: Text,
    anyPrice: Text,
    beds: Text,
    anyBeds: Text,
    riverReport: Text,
    submit: SlotText("town"),
    sending: Text,
    failed: Text,
  }),
});

export type SiteForms = z.input<typeof schema>;
