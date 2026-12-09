import aboutRaw from "../../../content/pages/about";
import buyRaw from "../../../content/pages/buy";
import homeValueRaw from "../../../content/pages/home-value";
import { load } from "../../../src/content/load";
import { schema as aboutSchema } from "../../../src/content/schema/about";
import { schema as buySchema } from "../../../src/content/schema/buy";
import { schema as homeValueSchema } from "../../../src/content/schema/home-value";

// The words of /buy, /home-value and /about, read from content/ with their
// tokens filled, as the pages read them (T-211). They are marketing's, so the
// specs take the expected words from here and hold the pages' shape: a copy
// change must not fail a spec.
export const buy = load(buySchema, buyRaw, "pages/buy.ts");
export const homeValue = load(homeValueSchema, homeValueRaw, "pages/home-value.ts");
export const about = load(aboutSchema, aboutRaw, "pages/about.ts");

/** Text as React writes it into server HTML. */
export function asHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

/** Text as a regular expression source that matches it and nothing else. */
export function literal(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
