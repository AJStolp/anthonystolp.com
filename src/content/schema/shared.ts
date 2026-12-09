import { z } from "zod";
import { TOKENS } from "../tokens";

/**
 * The pieces every content type is built from (T-207). Every object is strict, so a content file
 * that adds a key no code reads fails `content:check` and the build, instead of being ignored.
 */

/** Any {name} in copy must be one the loader fills from the agent profile (`src/content/tokens.ts`). */
export const Text = z
  .string()
  .min(1)
  .superRefine((text, ctx) => {
    for (const [, name] of text.matchAll(/\{([^}]*)\}/g)) {
      if (!Object.hasOwn(TOKENS, name)) {
        ctx.addIssue({
          code: "custom",
          message: `unknown token {${name}}: the tokens are ${Object.keys(TOKENS).map((t) => `{${t}}`).join(", ")}`,
        });
      }
    }
  });

/** A page of ours ("/sell"), the web ("https://..."), a phone number or an email address. */
export const Href = z.string().regex(/^(\/|https?:\/\/|mailto:|tel:)/, "an href starts with /, http(s)://, mailto: or tel:");

/** A run of text, or a run that links somewhere, is bold, or is italic. */
const Run = z.union([
  Text,
  z.strictObject({
    text: Text,
    href: Href.optional(),
    strong: z.literal(true).optional(),
    em: z.literal(true).optional(),
  }),
]);
export const Inline = Run;
export type Inline = z.infer<typeof Inline>;

/** A paragraph: one or more runs, read in order. */
export const Runs = z.array(Inline).min(1);

/** A link a page draws as a button or a text link. */
export const Link = z.strictObject({ text: Text, href: Href });

/**
 * A meta description. `content:check` measures it with its tokens filled: past 160 characters it
 * warns, because a search result cuts it off there, and past 230 it fails.
 */
export const SeoDescription = Text;

/**
 * A page's title and description. `title` is what the page's <title> says; `shareTitle`, when the
 * page has one, is what a link preview says instead.
 */
export const Seo = z.strictObject({
  title: Text,
  description: SeoDescription,
  shareTitle: Text.optional(),
});

/** A question and its answer. A page draws them and emits the same list as FAQPage JSON-LD. */
export const Faq = z.strictObject({ q: Text, a: Text });

/**
 * The day this copy last changed, YYYY-MM-DD. The sitemap gives it to search engines as the page's
 * lastmod, so a change to the copy changes it too.
 */
export const Updated = z.iso.date();
