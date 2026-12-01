import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { PublicShell } from "./PublicShell";

// WCAG 2.4.1, Bypass Blocks (T-151). The shell is the one place the skip link
// and the landmark order are decided, so these render it, with its real Nav and
// Footer, and read the markup it produces.

const render = (node: React.ReactNode) => renderToStaticMarkup(node);

/** The markup between `<main ...>` and `</main>`. */
function mainOf(html: string): string {
  const open = html.indexOf("<main");
  const close = html.indexOf("</main>");
  expect(open).toBeGreaterThanOrEqual(0);
  expect(close).toBeGreaterThan(open);
  return html.slice(open, close);
}

describe("PublicShell", () => {
  const html = render(
    <PublicShell className="bg-white">
      <h1>Page content</h1>
    </PublicShell>,
  );

  test("opens with a skip link to #main", () => {
    expect(html.startsWith('<a href="#main" class="skip-link">Skip to content</a>')).toBe(
      true,
    );
  });

  test("renders skip link, then header, then main, then footer, in that order", () => {
    const at = {
      skip: html.indexOf('<a href="#main" class="skip-link">'),
      header: html.indexOf("<header"),
      main: html.indexOf("<main"),
      mainEnd: html.indexOf("</main>"),
      footer: html.indexOf("<footer"),
    };
    expect(at.skip).toBe(0);
    expect(at.header).toBeGreaterThan(at.skip);
    expect(at.main).toBeGreaterThan(html.indexOf("</header>"));
    expect(at.footer).toBeGreaterThan(at.mainEnd);
  });

  test("main is the link's target and can take focus", () => {
    expect(html).toMatch(/<main id="main" tabindex="-1" class="bg-white focus:outline-none">/);
    expect(html.match(/id="main"/g)).toHaveLength(1);
  });

  test("main holds the page content and no header, nav or footer", () => {
    const main = mainOf(html);
    expect(main).toContain("<h1>Page content</h1>");
    expect(main).not.toMatch(/<(header|nav|footer)\b/);
  });

  test("a page with no header still gets the skip link and #main", () => {
    const bare = render(
      <PublicShell header={null}>
        <p>Listing</p>
      </PublicShell>,
    );
    expect(bare).not.toContain("<header");
    expect(bare.startsWith('<a href="#main" class="skip-link">')).toBe(true);
    expect(mainOf(bare)).toContain("<p>Listing</p>");
    expect(bare.indexOf("<footer")).toBeGreaterThan(bare.indexOf("</main>"));
  });

  test("a custom footer replaces the default and still sits after main", () => {
    const custom = render(
      <PublicShell footer={<footer>Northwoods footer</footer>}>
        <p>Northwoods</p>
      </PublicShell>,
    );
    expect(custom.match(/<footer\b/g)).toHaveLength(1);
    expect(custom).toContain("<footer>Northwoods footer</footer>");
    expect(custom.indexOf("<footer")).toBeGreaterThan(custom.indexOf("</main>"));
  });
});
