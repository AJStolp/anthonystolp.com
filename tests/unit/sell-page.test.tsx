import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import SellPage from "@/app/sell/page";
import raw from "@content/pages/sell";
import { load } from "@/content/load";
import { schema } from "@/content/schema/sell";

// The page's words are marketing's, in content/pages/sell.ts (T-207), so the
// expected text is read from there: a copy change must not fail this file.
// What it holds is the page's shape: which links, in what order, where.
const copy = load(schema, raw, "pages/sell.ts");

// T-148: /sell is the seller landing page. It explains how selling with
// Anthony works and hands the visitor to the home value form or his phone. It
// is not a second copy of the form.
//
// Only <main> is read. The footer already links every seller guide and
// carries the newsletter form, so a test reading the whole page could pass
// with an empty body and fail on a form this page never had.
//
// Written out rather than imported from src/lib/communities.ts, so an entry
// dropped from the code cannot also drop out of what is expected.
const GUIDES = [
  "/search/selling-a-house-during-divorce-wisconsin",
  "/search/selling-an-inherited-house-wisconsin",
  "/search/selling-before-foreclosure-wisconsin",
  "/search/downsizing-in-wisconsin",
];
const SOLD = "/property/521-alta-loma";
const HOME_VALUE = "/home-value";
const CELL_TEL = "tel:+12624837932";

const html = renderToStaticMarkup(<SellPage />);
const open = html.indexOf('<main id="main"');
const close = html.indexOf("</main>");
const main = html.slice(open, close);

// Every link in <main>, in the order a visitor meets them.
function links(): { href: string; text: string }[] {
  return [...main.matchAll(/<a\b[^>]*\shref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: m[1],
    text: m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(),
  }));
}

describe("/sell, inside main", () => {
  test("main is there and the footer is after it, so the slice is the body", () => {
    expect(open).toBeGreaterThan(-1);
    expect(close).toBeGreaterThan(open);
    expect(html.indexOf("<footer")).toBeGreaterThan(close);
  });

  test("the first link is the home value form and the second calls or texts Anthony", () => {
    const [first, second] = links();
    expect(first).toEqual({ href: HOME_VALUE, text: copy.primary.text });
    expect(second.href).toBe(CELL_TEL);
    expect(second.text).toBe(copy.call);
    expect(second.text).toContain("(262) 483-7932");
  });

  test("the phone link says where it sits, so a tap is attributed to /sell", () => {
    const tags = main.match(/<a\b[^>]*>/g) ?? [];
    const phone = tags.filter((t) => t.includes(`href="${CELL_TEL}"`));
    expect(phone).toHaveLength(1);
    expect(phone[0]).toContain('data-placement="sell"');
  });

  test("links all four seller guides and the 521 Alta Loma sale", () => {
    const hrefs = new Set(links().map((l) => l.href));
    for (const path of [...GUIDES, SOLD]) {
      expect(hrefs, path).toContain(path);
    }
  });

  test("has no form and nothing to type into, so no home value widget", () => {
    expect(main).not.toMatch(/<(form|input|select|textarea|iframe)\b/);
  });

  test("has one h1, about selling", () => {
    const h1s = main.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/g) ?? [];
    expect(h1s).toHaveLength(1);
    expect(h1s[0]?.replace(/<[^>]+>/g, "").replace(/&#x27;|&apos;/g, "'")).toBe(copy.h1);
  });
});
