import { z } from "zod";
import { Text } from "./shared";
import { SlotText } from "../slots";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^pages\/card\.ts$/;

/**
 * `content/pages/card.ts`: the digital business card, /card, that the printed card's QR code and NFC
 * tag open. The name, brokerage and license line under the card are the agent profile's, not copy.
 */
export const schema = z.strictObject({
  seo: z.strictObject({
    title: Text,
    description: Text,
    shareTitle: Text,
    shareDescription: Text,
  }),
  photoAlt: Text,
  eyebrow: Text,
  brokeredBy: Text,
  /** {area} is the agent profile's service area. */
  serving: SlotText("area"),
  save: Text,
  call: Text,
  text: Text,
  email: Text,
  /** {domain} is the site's own domain, from the agent profile. */
  site: SlotText("domain"),
});

export type CardPage = z.input<typeof schema>;
