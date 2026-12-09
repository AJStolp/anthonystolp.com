import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Footer } from "./Footer";
import raw from "@content/site/chrome";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-chrome";

// The footer's words are in content/site/chrome.ts (T-212), so each link is
// found by its label there: a copy change must not fail this file.
const { siteLinks } = load(schema, raw, "site/chrome.ts").footer;
const label = (href: string) => siteLinks.find((l) => l.href === href)!.text;
const hrefsOf = (html: string, text: string) =>
  [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"[^>]*>([^<]*)<\/a>/g)]
    .filter((m) => m[2] === text)
    .map((m) => m[1]);

// T-148: Sell in the footer goes to the seller page, /sell, which leads to the
// home value form. It used to go straight to /home-value.

const html = renderToStaticMarkup(<Footer />);

describe("Footer site links", () => {
  test("Sell goes to /sell", () => {
    expect(hrefsOf(html, label("/sell"))).toEqual(["/sell"]);
  });

  // T-147: the reviews page is reached from every page's footer.
  test("Reviews goes to /reviews", () => {
    expect(hrefsOf(html, label("/reviews"))).toEqual(["/reviews"]);
  });
});
