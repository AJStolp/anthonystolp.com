import { z } from "zod";
import { SlotText } from "../slots";
import { Link, Text } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^site\/chrome\.ts$/;

/**
 * `content/site/chrome.ts`: the frame around every public page (T-212): the skip link, the
 * header, the call and text bar on phones, and the footer. The town and guide lists in the
 * footer are built from the town pages; the footer's River Report sign up is the newsletter's.
 */
export const schema = z.strictObject({
  skipLink: Text,
  nav: z.strictObject({
    home: Text,
    links: z.array(Link).min(1),
    openMenu: Text,
    closeMenu: Text,
  }),
  contactBar: z.strictObject({
    label: Text,
    call: Text,
    callLabel: Text,
    text: Text,
    textLabel: Text,
    textMessage: Text,
  }),
  footer: z.strictObject({
    office: z.strictObject({ heading: Text, lines: z.array(Text).min(1), license: Text }),
    email: z.strictObject({ heading: Text, teamHeading: Text, address: Text }),
    call: z.strictObject({
      heading: Text,
      teamHeading: Text,
      cell: Text,
      office: Text,
      /** One line per Northwoods team member; {first} is their first name. */
      teamMember: SlotText("first"),
    }),
    siteHeading: Text,
    siteLinks: z.array(Link).min(1),
    communities: z.strictObject({ heading: Text, homes: Text, values: Text }),
    guidesHeading: Text,
    marketUpdates: z.strictObject({ heading: Text, all: Link }),
    wordmark: Text,
    credits: z.array(z.strictObject({ label: Text, link: Link })).min(1),
    /** {year} is this year. */
    copyright: SlotText("year"),
    legalLinks: z.array(Link).min(1),
    equalHousing: Text,
    backToTop: Text,
  }),
});

export type SiteChrome = z.input<typeof schema>;
export type SiteChromeCopy = z.output<typeof schema>;
