import { z } from "zod";
import { Text } from "./shared";
import { SlotText } from "../slots";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^templates\/property\.ts$/;

/** "{address}" is the listing's street address. */
const AddressText = SlotText("address");

/**
 * `content/templates/property.ts`: the fixed words of every listing page under /property/. The
 * address, price, story and photos are the listing's own, from the admin; these are the words the
 * template puts around them.
 */
export const schema = z.strictObject({
  notFound: Text,
  /** The title's second half while the listing is on the market; once sold, its status. */
  openHouseTitle: Text,
  /** Ends the description of a listing that has none of its own. */
  description: z.strictObject({ open: Text, sold: Text }),
  /** {count} is the listing's number of bedrooms or bathrooms. */
  beds: SlotText("count"),
  baths: SlotText("count"),
  status: z.strictObject({
    coming_soon: Text,
    active: Text,
    pending: Text,
    sold: Text,
    closed: Text,
  }),
  noPhoto: Text,
  listPrice: Text,
  stats: z.strictObject({ beds: Text, baths: Text, sqft: Text }),
  openHouse: Text,
  openHouseEvent: AddressText,
  /** The label on the client's review; {role} is "seller" or "buyer". */
  reviewLabel: SlotText("role"),
  lender: z.strictObject({
    heading: Text,
    /** The site's own preferred lender, when the listing names none of its own. */
    contact: SlotText("title", "company", "nmls", "phone"),
    apply: Text,
  }),
  /** The panel that takes the sign-in form's place once the listing is pending or sold. */
  sold: z.strictObject({
    eyebrow: Text,
    heading: Text,
    body: Text,
    cta: Text,
  }),
  /** The line under the price, and the call and text buttons under it. */
  tour: z.strictObject({
    open: Text,
    sold: Text,
    call: Text,
    text: Text,
    callLabel: Text,
    textLabel: Text,
    /** What a text from the button starts with. */
    openMessage: AddressText,
    soldMessage: AddressText,
  }),
  /**
   * The open house sign in, while the listing is on the market. The text and terms consent wording,
   * what a field says when it is filled in wrong, and the hidden field for bots stay in the code.
   */
  signIn: z.strictObject({
    eyebrow: Text,
    heading: Text,
    intro: Text,
    name: Text,
    email: Text,
    phone: Text,
    phoneHint: Text,
    /** The question, and its three answers. */
    hasAgent: Text,
    hasAgentOptions: z.strictObject({ no: Text, yes: Text, agent: Text }),
    submit: Text,
    sending: Text,
    /** Shown when the sign in fails and the server gives no reason of its own. */
    failed: Text,
    /** What takes the form's place once someone has signed in. */
    done: z.strictObject({ eyebrow: Text, heading: Text, body: Text }),
  }),
  /**
   * The button under the sign in that opens a short email form: `save` while the listing is on the
   * market, `similar` once it is pending or sold. The terms consent wording, what a field says when
   * it is filled in wrong, and the hidden field for bots stay in the code.
   */
  saveHome: z.strictObject({
    save: z.strictObject({ button: Text, intro: Text, submit: Text, done: Text }),
    similar: z.strictObject({ button: Text, intro: Text, submit: Text, done: Text }),
    firstName: Text,
    lastName: Text,
    email: Text,
    sending: Text,
    /** Shown when the form fails and the server gives no reason of its own. */
    failed: Text,
  }),
});

export type PropertyTemplate = z.input<typeof schema>;
