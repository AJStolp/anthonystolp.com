import { describe, expect, mock, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import raw from "@content/pages/northwoods";
import { load } from "@/content/load";
import { schema } from "@/content/schema/northwoods";

// T-213: /northwoods reads every word from content/pages/northwoods.ts, so the
// expected words come from there and a copy change cannot fail this file.
// What it holds is that the structured data says what the page says: the
// towns the page names are the towns it serves, and the FAQ is the page's.
mock.module("@/lib/supabase-server", () => ({
  getSupabase: () => {
    throw new Error("no Supabase in the Northwoods page test");
  },
}));

const copy = load(schema, raw, "pages/northwoods.ts");
const { default: NorthwoodsPage } = await import("@/app/northwoods/page");

const html = renderToStaticMarkup(<NorthwoodsPage />);
const main = html.slice(html.indexOf('<main id="main"'), html.indexOf("</main>"));
type Node = { "@type": string; areaServed?: unknown; mainEntity?: unknown };
const graph = (
  JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]) as {
    "@graph": Node[];
  }
)["@graph"];

function text(s: string): string {
  return s
    .replace(/<br\/?>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

describe("/northwoods", () => {
  test("every agent and the aerial service serve Marinette County and each town the page names", () => {
    const expected = [
      { "@type": "AdministrativeArea", name: "Marinette County, Wisconsin" },
      ...copy.towns.map((t) => ({ "@type": "City", name: `${t}, Wisconsin` })),
    ];
    const serving = graph.filter((n) => n["@type"] === "RealEstateAgent" || n["@type"] === "Service");
    expect(serving).toHaveLength(3);
    for (const node of serving) expect(node.areaServed).toEqual(expected);
  });

  test("the FAQ structured data is the FAQ on the page, in order", () => {
    const faq = graph.find((n) => n["@type"] === "FAQPage")!.mainEntity as {
      name: string;
      acceptedAnswer: { text: string };
    }[];
    const shown = [...main.matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/g)].map((m) => [
      text(m[1]),
      text(m[2]),
    ]);
    expect(faq).toHaveLength(copy.faq.items.length);
    expect(faq.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(shown);
  });

  test("the towns and waters are named the way the copy names places, a, b, and c", () => {
    const words = text(main);
    const towns = `${copy.towns.slice(0, -1).join(", ")}, and ${copy.towns.at(-1)}`;
    const waters = `${copy.waters.slice(0, -1).join(", ")}, and ${copy.waters.at(-1)}`;
    expect(words).toContain(copy.land.places.replace("{towns}", towns).replace("{waters}", waters));
    expect(words).not.toMatch(/\{[a-z]+\}/i);
  });

  test("has one h1, the copy's", () => {
    const h1s = main.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/g) ?? [];
    expect(h1s.map(text)).toEqual([copy.hero.h1]);
  });
});
