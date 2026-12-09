import { z } from "zod";
import { SeoDescription, Text } from "./shared";

/** The content files this schema reads (`content:check` holds every file to exactly one). */
export const files = /^site\/seo\.ts$/;

/**
 * `content/site/seo.ts`: what the root layout tells search engines and link previews about the
 * whole site (T-212), and the words drawn on the site's share image, /opengraph-image. A page with
 * its own title gets "<its title> · <siteName>".
 */
export const schema = z.strictObject({
  siteName: Text,
  tagline: Text,
  description: SeoDescription,
  socialDescription: SeoDescription,
  publisher: Text,
  keywords: z.array(Text).min(1),
  category: Text,
  shareImage: z.strictObject({
    alt: Text,
    eyebrow: Text,
    headline: z.array(Text).min(1),
    sub: Text,
    domain: Text,
    brokerage: Text,
  }),
});

export type SiteSeo = z.input<typeof schema>;
