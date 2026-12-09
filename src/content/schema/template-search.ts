import { z } from "zod";
import { Link, Text } from "./shared";
import { SlotText } from "../slots";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^templates\/search\.ts$/;

/** "{geo}" is the page's town, "Cedarburg" for "Cedarburg, WI", or `geoFallback` when it has none. */
const GeoText = SlotText("geo");
const GeoFaq = z.strictObject({ q: GeoText, a: GeoText });

/** A line that ends on a link: `lead`, a space, the link, then `tail`. */
const LinkLine = <L extends z.ZodType>(lead: L) => z.strictObject({ lead, link: Link, tail: Text });

/**
 * `content/templates/search.ts`: the fixed words of every town and guide page under /search/. Each
 * page's own title, heading, body and FAQ are written in the admin and kept in Supabase; these are
 * the words the template puts around them.
 */
export const schema = z.strictObject({
  notFound: Text,
  geoFallback: Text,
  /**
   * The button under the heading. A sell page's is an address box that starts /home-value with what
   * is typed; a buy page's is a link to its listings. {town} is the page's town; a guide, or a page
   * with no town, gets the line without one.
   */
  cta: z.strictObject({
    sell: z.strictObject({
      /** The address box's label, read by screen readers. */
      label: Text,
      placeholder: Text,
      townPlaceholder: SlotText("town"),
      submit: Text,
    }),
    buy: z.strictObject({ link: Text, townLink: SlotText("town") }),
  }),
  eyebrow: z.strictObject({
    /** On a guide; {area} is the page's place, or `buyers` or `sellers` when it has none. */
    guide: SlotText("area"),
    buyers: Text,
    sellers: Text,
  }),
  phoneLine: z.strictObject({ lead: Text, tail: Text }),
  guideHomeValue: LinkLine(Text),
  /** {article} is "a" or "an", whichever reads right before the town's name. */
  townHomeValue: LinkLine(SlotText("article", "town")),
  snapshot: z.strictObject({
    heading: SlotText("area"),
    /** {period} is the last month of the data; {zips} is `zips`, or nothing for one zip code. */
    basis: SlotText("period", "zips"),
    zips: SlotText("count"),
    pulled: z.strictObject({ lead: Text, tail: Text }),
    priceRange: SlotText("low", "high"),
    tiles: z.strictObject({
      price: Text,
      daysOnMarket: Text,
      inventory: Text,
      sold: Text,
      yearOverYear: Text,
    }),
    source: LinkLine(Text),
  }),
  /** Asked on a page whose own FAQ is empty, by its intent. */
  faq: z.strictObject({
    heading: GeoText,
    guideHeading: Text,
    buy: z.array(GeoFaq).min(1),
    sell: z.array(GeoFaq).min(1),
  }),
  guideDisclaimer: Text,
  explore: z.strictObject({
    heading: Text,
    guides: Text,
    homesFor: GeoText,
    valueOf: GeoText,
    homeValues: Text,
  }),
});

export type SearchTemplate = z.input<typeof schema>;
