import { z } from "zod";
import { Runs, Seo, Text, Updated } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^pages\/home-value\.ts$/;

/** A heading drawn over two lines, in order. */
const Lines = z.array(Text).min(1);

/**
 * The home value form's words (`src/components/HomeValueFunnel.tsx`). Its error messages, its
 * consent lines and the timeframe choices stay in the code: the choices are the values the lead
 * email reads back, and the consent lines are the same legal wording every form carries.
 */
export const Form = z.strictObject({
  frameTitle: Text,
  poweredBy: Text,
  /** The step after an instant estimate, while bndryiq is live. */
  analysis: z.strictObject({
    eyebrow: Text,
    heading: Text,
    /** The heading's second line: `lead`, then the street or `yourHome`, then `tail`. */
    lead: Text,
    yourHome: Text,
    tail: Text,
    body: Text,
  }),
  /** The label before the address the form is about. */
  about: Text,
  fields: z.strictObject({
    address: Text,
    addressPlaceholder: Text,
    name: Text,
    email: Text,
    phone: Text,
    phoneHint: Text,
    timeframe: Text,
    timeframePrompt: Text,
    notes: Text,
    notesPlaceholder: Text,
    riverReport: Text,
  }),
  buttons: z.strictObject({ ask: Text, talk: Text, sending: Text }),
  done: z.strictObject({
    eyebrow: Text,
    heading: Lines,
    /** `withEstimate` or `withoutEstimate`, then `forAddress` and the address when there is one, then `tail`. */
    withEstimate: Text,
    withoutEstimate: Text,
    forAddress: Text,
    tail: Text,
    range: Text,
    /** Between the low and the high price. */
    rangeJoin: Text,
    /** After the number of sales the estimate used. */
    comps: Text,
  }),
});

/** `content/pages/home-value.ts`: the home value page, /home-value, and its form (T-211). */
export const schema = z.strictObject({
  updated: Updated,
  seo: Seo,
  eyebrow: Text,
  h1: Lines,
  /** Which one shows follows BNDRYIQ_LIVE in `src/lib/home-value.ts`, so the copy matches the form. */
  intro: z.strictObject({ live: Text, manual: Text }),
  /** A list of runs, so it can hold a call link. */
  coverage: Runs,
  /** Each answer a list of runs, so it can hold a call link; the structured data reads its words. */
  faq: z.strictObject({ heading: Text, items: z.array(z.strictObject({ q: Text, a: Runs })).min(1) }),
  /** The town links, each the town's name and `townLink`; the towns are computed. */
  areas: z.strictObject({
    heading: Text,
    ozaukee: Text,
    washington: Text,
    townLink: Text,
    guidesHeading: Text,
  }),
  /** The structured data's Service, the free home value. */
  service: z.strictObject({ name: Text, type: Text, description: Text }),
  breadcrumb: Text,
  form: Form,
});

export type HomeValuePage = z.input<typeof schema>;
export type HomeValueForm = z.output<typeof Form>;
