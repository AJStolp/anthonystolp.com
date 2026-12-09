import { z } from "zod";
import { Text } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^site\/seasonal\.ts$/;

/**
 * `content/site/seasonal.ts`: the home page hero's time limited line, under its two buttons
 * (T-212). It shows until `until`, a moment with its UTC offset, and then the hero shows none
 * until a new line and date are written here.
 */
export const schema = z.strictObject({
  line: Text,
  until: z.iso.datetime({ offset: true }),
});

export type SiteSeasonal = z.input<typeof schema>;
