import { describe, expect, mock, test } from "bun:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// No database, as at build time: the home page's reads fall back to empty, the
// way trySupabase() is meant to. Set here because other test files mock this
// module with partial fakes, and bun shares a mocked module across files.
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    throw new Error("no Supabase in the page shell tests");
  },
}));

// WCAG 2.4.1, Bypass Blocks (T-151). Each public page is rendered from its own
// module, the way Next calls it, and the markup is read for the three things a
// keyboard user depends on: a skip link before anything else they can tab to,
// one #main for it to land on, and no header, nav or footer inside that main,
// so the link actually skips them.
//
// The home page, search and property pages read Supabase. With no database the
// home page renders empty bands and still counts; search and property 404, so
// they are left to the browser spec in tests/e2e/accessibility.spec.ts.

type Page = (props: never) => ReactNode | Promise<ReactNode>;

const PAGES: [string, () => Promise<{ default: Page }>, unknown?][] = [
  ["/", () => import("../../src/app/page")],
  ["/buy", () => import("../../src/app/buy/page")],
  ["/home-value", () => import("../../src/app/home-value/page")],
  ["/northwoods", () => import("../../src/app/northwoods/page")],
  ["/about", () => import("../../src/app/about/page")],
  ["/privacy", () => import("../../src/app/privacy/page")],
  ["/terms", () => import("../../src/app/terms/page")],
  ["/fair-housing", () => import("../../src/app/fair-housing/page")],
  [
    "/unsubscribe",
    () => import("../../src/app/unsubscribe/page"),
    { searchParams: Promise.resolve({}) },
  ],
  ["/blog", () => import("../../src/app/blog/page")],
  [
    "/blog/cedarburg-market-nov-2026",
    () => import("../../src/app/blog/cedarburg-market-nov-2026/page"),
  ],
  ["/newsletter", () => import("../../src/app/newsletter/page")],
  ["/newsletter/2026-12", () => import("../../src/app/newsletter/2026-12/page")],
  ["/newsletter/confirmed", () => import("../../src/app/newsletter/confirmed/page")],
];

const SKIP_LINK = '<a href="#main" class="skip-link">Skip to content</a>';
// What a Tab can land on, near enough for server markup.
const FOCUSABLE = /<(a|button|input|select|textarea)\b|tabindex="0"/;

async function render(load: () => Promise<{ default: Page }>, props: unknown) {
  const { default: Page } = await load();
  return renderToStaticMarkup(await Page((props ?? {}) as never));
}

describe("every public page renders through the shell", () => {
  for (const [path, load, props] of PAGES) {
    test(`${path}: skip link first, one #main, chrome outside it`, async () => {
      const html = await render(load, props);

      // The skip link is the first thing a Tab reaches, and there is one.
      expect(html.split(SKIP_LINK)).toHaveLength(2);
      expect(html.search(FOCUSABLE)).toBe(html.indexOf(SKIP_LINK));

      // Exactly one target, and it is the main landmark.
      expect(html.match(/id="main"/g)).toHaveLength(1);
      const open = html.indexOf('<main id="main"');
      const close = html.indexOf("</main>");
      expect(open).toBeGreaterThan(-1);
      expect(html.indexOf("<main", open + 1)).toBe(-1);

      // Nothing the link is meant to skip is inside main.
      expect(html.slice(open, close)).not.toMatch(/<(header|nav|footer)\b/);

      // The header comes before main and the footer after it.
      const header = html.indexOf("<header");
      expect(header).toBeGreaterThan(-1);
      expect(header).toBeLessThan(open);
      expect(html.indexOf("<footer")).toBeGreaterThan(close);
    });
  }
});
