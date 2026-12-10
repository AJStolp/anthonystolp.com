import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Nav } from "./Nav";
import raw from "@content/site/chrome";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-chrome";

// The header's words are in content/site/chrome.ts (T-212), so the expected
// labels are read from there: a copy change must not fail this file.
const copy = load(schema, raw, "site/chrome.ts").nav;
const sell = copy.links.find((l) => l.href === "/sell")!;

// T-157. What a screen reader is told about the menu before anybody touches
// it: the button says what it will do and names the panel it controls, and
// that panel is in the page, hidden, so the reference always resolves.
// Opening, Escape, focus and inert need a browser; they are in
// tests/e2e/accessibility.spec.ts.

const html = renderToStaticMarkup(<Nav copy={copy} />);

function buttonTag(): string {
  const tag = html.match(/<button\b[^>]*>/)?.[0];
  expect(tag).toBeDefined();
  return tag!;
}

describe("Nav, closed", () => {
  test("the menu button says it opens the menu", () => {
    const tag = buttonTag();
    expect(tag).toContain(`aria-label="${copy.openMenu}"`);
    expect(tag).toContain('aria-expanded="false"');
  });

  test("the menu button controls the mobile panel, which is present and hidden", () => {
    expect(buttonTag()).toContain('aria-controls="mobile-nav"');
    const panels = html.match(/<nav\b[^>]*\bid="mobile-nav"[^>]*>/g) ?? [];
    expect(panels).toHaveLength(1);
    expect(panels[0]).toMatch(/\bhidden=""/);
    expect(html.match(/id="mobile-nav"/g)).toHaveLength(1);
  });
});

// T-148: Sell goes to the seller page, which leads to the home value form.
describe("Nav links", () => {
  test("Sell goes to /sell in the desktop links and the mobile menu", () => {
    expect(sell).toBeDefined();
    const sells = [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"[^>]*>([^<]*)<\/a>/g)]
      .filter((m) => m[2] === sell.text)
      .map((m) => m[1]);
    expect(sells).toEqual(["/sell", "/sell"]);
  });
});
