import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import HomeValuePage from "@/app/home-value/page";
import { Communities } from "@/components/Communities";
import raw from "@content/pages/home";
import { load } from "@/content/load";
import { schema } from "@/content/schema/home";
import { pageAt } from "../moved-pages";

// The section's words are in content/pages/home.ts (T-212).
const home = load(schema, raw, "pages/home.ts");

// T-160: the sell hub and the homepage linked the town home value pages and
// the seller guides from the footer only. These render the server HTML and
// read only what comes before the footer. The footer carries every one of
// these links already, so a test reading the whole page could not fail.
//
// Written out rather than imported from src/lib/communities.ts, so an entry
// dropped from the code cannot also drop out of what is expected.
const HOME_VALUES = [
  "cedarburg",
  "mequon",
  "thiensville",
  "grafton",
  "port-washington",
  "saukville",
  "ozaukee-county",
  "west-bend",
  "hartford",
  "germantown",
].map((s) => pageAt(`${s}-home-value`));
const GUIDES = [
  "/search/selling-a-house-during-divorce-wisconsin",
  "/guides/selling-an-inherited-house-wisconsin", // moved by T-219
  "/search/selling-before-foreclosure-wisconsin",
  "/search/downsizing-in-wisconsin",
];

function hrefs(html: string): Set<string> {
  return new Set([...html.matchAll(/<a\b[^>]*\shref="([^"#?]+)/g)].map((m) => m[1]));
}

describe("/home-value, before the footer", () => {
  const html = renderToStaticMarkup(<HomeValuePage />);
  const footer = html.indexOf("<footer");
  const body = html.slice(0, footer);

  test("the footer is there, so the slice is the body", () => {
    expect(footer).toBeGreaterThan(0);
  });

  test("links every town and county home value page and every seller guide", () => {
    const links = hrefs(body);
    for (const path of [...HOME_VALUES, ...GUIDES]) {
      expect(links, path).toContain(path);
    }
  });

  test("the links sit below the home value form and its questions", () => {
    const first = Math.min(...[...HOME_VALUES, ...GUIDES].map((path) => body.indexOf(`href="${path}"`)));
    expect(first).toBeGreaterThan(-1);
    expect(first).toBeGreaterThan(body.indexOf('id="faq"'));
  });
});

describe("the homepage Communities section", () => {
  const html = renderToStaticMarkup(<Communities copy={home.communities} />);

  test("links all four seller guides", () => {
    const links = hrefs(html);
    for (const path of GUIDES) {
      expect(links, path).toContain(path);
    }
  });

  test("keeps the guides inside its one section, so the e2e slice still reads all of it", () => {
    expect(html.match(/<section\b/g)).toHaveLength(1);
    const end = html.indexOf("</section>");
    for (const path of GUIDES) {
      expect(html.indexOf(`href="${path}"`), path).toBeLessThan(end);
    }
  });
});
