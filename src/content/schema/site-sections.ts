import { z } from "zod";
import { SlotText } from "../slots";
import { Link, Text } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^site\/sections\.ts$/;

/**
 * `content/site/sections.ts`: the sections more than one page draws (T-212). `{town}` is the town
 * a section is for, filled by the page. The town names are the town pages', not copy.
 */
export const schema = z.strictObject({
  /** The town tiles: the home page's grid, and a town page's own town and its neighbors. */
  townTiles: z.strictObject({
    seeHomes: Text,
    buyerGuide: SlotText("town"),
    townHeading: SlotText("town"),
    northwoods: z.strictObject({
      name: Text,
      blurb: Text,
      homes: Text,
      land: Text,
      guide: Link,
    }),
  }),
  /** The line under a listings link offering the alert sign up, on /buy, /northwoods and town pages. */
  alertsLine: z.strictObject({ ask: Text, askTown: SlotText("town"), link: Text }),
  /** Under a client's quote on the home page, /about, /sell and a property page. */
  reviewQuote: z.strictObject({ fullReview: Text }),
});

export type SiteSections = z.input<typeof schema>;
