import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Footer } from "./Footer";

// T-148: Sell in the footer goes to the seller page, /sell, which leads to the
// home value form. It used to go straight to /home-value.

const html = renderToStaticMarkup(<Footer />);

describe("Footer site links", () => {
  test("Sell goes to /sell", () => {
    const sells = [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"[^>]*>Sell<\/a>/g)].map((m) => m[1]);
    expect(sells).toEqual(["/sell"]);
  });

  // T-147: the reviews page is reached from every page's footer.
  test("Reviews goes to /reviews", () => {
    const reviews = [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"[^>]*>Reviews<\/a>/g)].map((m) => m[1]);
    expect(reviews).toEqual(["/reviews"]);
  });
});
