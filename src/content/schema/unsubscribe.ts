import { z } from "zod";
import { Text } from "./shared";

/** The content files this schema reads. */
export const files = /^newsletter\/unsubscribe\.ts$/;

/**
 * `content/newsletter/unsubscribe.ts`: /unsubscribe, where the unsubscribe link in a River Report
 * email lands (T-210). `ready` shows with a link that carries its details, `missing` without.
 */
export const schema = z.strictObject({
  seo: z.strictObject({ title: Text, description: Text }),
  h1: Text,
  ready: Text,
  button: Text,
  missing: Text,
});

export type UnsubscribePage = z.input<typeof schema>;
