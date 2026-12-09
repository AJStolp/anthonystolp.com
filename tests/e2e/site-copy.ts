import chromeRaw from "../../content/site/chrome";
import formsRaw from "../../content/site/forms";
import homeRaw from "../../content/pages/home";
import sectionsRaw from "../../content/site/sections";
import seasonalRaw from "../../content/site/seasonal";
import seoRaw from "../../content/site/seo";
import { load } from "../../src/content/load";
import { schema as chromeSchema } from "../../src/content/schema/site-chrome";
import { schema as formsSchema } from "../../src/content/schema/site-forms";
import { schema as homeSchema } from "../../src/content/schema/home";
import { schema as sectionsSchema } from "../../src/content/schema/site-sections";
import { schema as seasonalSchema } from "../../src/content/schema/site-seasonal";
import { schema as seoSchema } from "../../src/content/schema/site-seo";

export { fillSlots } from "../../src/content/slots";

// The site wide words and the home page's are marketing's, in content/ (T-212).
// The specs read what they expect from here, filled the way the site fills
// them, so a copy change cannot fail a spec; what a spec holds is the page's
// shape: which links, in what order, where they go.
export const chrome = load(chromeSchema, chromeRaw, "site/chrome.ts");
export const forms = load(formsSchema, formsRaw, "site/forms.ts");
export const home = load(homeSchema, homeRaw, "pages/home.ts");
export const sections = load(sectionsSchema, sectionsRaw, "site/sections.ts");
export const seasonal = load(seasonalSchema, seasonalRaw, "site/seasonal.ts");
export const seo = load(seoSchema, seoRaw, "site/seo.ts");

/** A nav or footer link's label, by where it goes. */
export function navLabel(href: string): string {
  const link = chrome.nav.links.find((l) => l.href === href);
  if (!link) throw new Error(`no nav link to ${href} in content/site/chrome.ts`);
  return link.text;
}

/** `text` as a regular expression that matches it literally. */
export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
