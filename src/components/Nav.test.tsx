import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Nav } from "./Nav";

// T-157. What a screen reader is told about the menu before anybody touches
// it: the button says what it will do and names the panel it controls, and
// that panel is in the page, hidden, so the reference always resolves.
// Opening, Escape, focus and inert need a browser; they are in
// tests/e2e/accessibility.spec.ts.

const html = renderToStaticMarkup(<Nav />);

function buttonTag(): string {
  const tag = html.match(/<button\b[^>]*>/)?.[0];
  expect(tag).toBeDefined();
  return tag!;
}

describe("Nav, closed", () => {
  test("the menu button says it opens the menu", () => {
    const tag = buttonTag();
    expect(tag).toContain('aria-label="Open menu"');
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
