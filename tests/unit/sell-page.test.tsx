import { describe, expect, mock, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import SellPage from "@/app/sell/page";
import raw from "@content/pages/sell";
import { load } from "@/content/load";
import { schema, type SellPage as SellCopy } from "@/content/schema/sell";
import { runsText, type Inline } from "@/content/schema/shared";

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
  "/guides/selling-an-inherited-house-wisconsin", // moved by T-219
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

  test("every phone link says where it sits, and the one under the heading is attributed to /sell", () => {
    const tags = main.match(/<a\b[^>]*>/g) ?? [];
    const phone = tags.filter((t) => t.includes(`href="${CELL_TEL}"`));
    expect(phone.length).toBeGreaterThan(0);
    expect(phone[0]).toContain('data-placement="sell"');
    for (const tag of phone) expect(tag).toMatch(/data-placement="sell(_[a-z]+)?"/);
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

// T-278: an FAQ answer is plain words, or runs when it holds a link. The
// page draws each answer's words and links inside its <dd>, and the FAQPage
// structured data carries the same words without the link.
type Answer = string | Inline[];
const asRuns = (a: Answer): Inline[] => (typeof a === "string" ? [a] : a);
const decode = (s: string) => s.replace(/<!-- -->/g, "").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"');

function faqOf(page: string) {
  const dds = [...page.matchAll(/<dd\b[^>]*>([\s\S]*?)<\/dd>/g)].map((m) => m[1]);
  return dds.map((dd) => ({
    text: decode(dd.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim(),
    links: [...dd.matchAll(/<a\b[^>]*\shref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ href: m[1], text: decode(m[2]) })),
  }));
}

function faqJsonLd(page: string): { name: string; acceptedAnswer: { text: string } }[] {
  const nodes = [...page.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => (JSON.parse(m[1]) as { "@graph": Record<string, unknown>[] })["@graph"],
  );
  return nodes.find((n) => n["@type"] === "FAQPage")!.mainEntity as { name: string; acceptedAnswer: { text: string } }[];
}

function expectFaq(page: string, items: { q: string; a: Answer }[]) {
  expect(faqOf(page.slice(page.indexOf('<main id="main"'), page.indexOf("</main>")))).toEqual(
    items.map((f) => ({
      text: runsText(asRuns(f.a)),
      links: asRuns(f.a).flatMap((r) => (typeof r !== "string" && r.href ? [{ href: r.href, text: r.text }] : [])),
    })),
  );
  expect(faqJsonLd(page).map((e) => [e.name, e.acceptedAnswer.text])).toEqual(items.map((f) => [f.q, runsText(asRuns(f.a))]));
}

describe("/sell FAQ", () => {
  test("draws every answer in the file, and its structured data says the same words", () => {
    expectFaq(html, copy.faq.items);
  });

  // The page reads its copy once, when it loads, so a fixture copy is loaded
  // into a second instance of the page and the real file put back after.
  test("an answer that holds a link draws it in the answer, and the structured data keeps only the words", async () => {
    const areas: Inline[] = [
      "Ozaukee County first. Selling in Germantown? Here is ",
      { text: "how I price a Germantown home", href: "/blog/selling-a-home-in-germantown-wi" },
      ".",
    ];
    const items = raw.faq.items.map((f, i) => (i === raw.faq.items.length - 1 ? { ...f, a: areas } : f));
    mock.module("@content/pages/sell", () => ({ default: { ...raw, faq: { ...raw.faq, items } } }));
    try {
      // The query makes Bun load the page again, apart from the instance above.
      const second = "@/app/sell/page?faq-link";
      const { default: Page } = (await import(second)) as typeof import("@/app/sell/page");
      const page = renderToStaticMarkup(<Page />);
      expectFaq(page, items);
      expect(faqOf(page).at(-1)!.links).toEqual([
        { href: "/blog/selling-a-home-in-germantown-wi", text: "how I price a Germantown home" },
      ]);
    } finally {
      mock.module("@content/pages/sell", () => ({ default: raw }));
    }
  });
});

// T-224: the Germantown seller section. Its words are marketing's and go in
// content/pages/sell.ts; until they are there the page draws nothing for it.
// A fixture section is loaded into its own instance of the page, as above.
describe("/sell Germantown section", () => {
  const fixture = {
    heading: "Selling a home in Germantown, WI",
    body: ["Fixture words about Germantown. Call me at ", { text: "{cell}", href: "tel:{cell}" }, "."],
    button: { text: "Get my Germantown home value", href: "/home-value/germantown-wi" },
  } satisfies NonNullable<SellCopy["germantown"]>;

  async function render(section: typeof fixture | undefined, query: string): Promise<string> {
    const { germantown: _ignored, ...rest }: SellCopy = raw;
    mock.module("@content/pages/sell", () => ({ default: section ? { ...rest, germantown: section } : rest }));
    try {
      const { default: Page } = (await import(`@/app/sell/page?${query}`)) as typeof import("@/app/sell/page");
      const page = renderToStaticMarkup(<Page />);
      return page.slice(page.indexOf('<main id="main"'), page.indexOf("</main>"));
    } finally {
      mock.module("@content/pages/sell", () => ({ default: raw }));
    }
  }

  const sections = (body: string) => [...body.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/g)];
  const h2 = (section: string) => decode(/<h2\b[^>]*>([\s\S]*?)<\/h2>/.exec(section)?.[1] ?? "");

  test("with no section in the file, the page draws none and has one phone link", async () => {
    const body = await render(undefined, "germantown-none");
    expect(body).not.toContain("sell.germantown");
    expect(sections(body).map((m) => h2(m[2]))).not.toContain(fixture.heading);
    expect(body.split(`href="${CELL_TEL}"`)).toHaveLength(2);
  });

  test("sits right after How selling with me works and before the recent sale, in the page's own wrapper", async () => {
    const body = await render(fixture, "germantown-order");
    const all = sections(body);
    const headings = all.map((m) => h2(m[2]));
    const at = headings.indexOf(fixture.heading);
    expect(at).toBeGreaterThan(0);
    expect(headings[at - 1]).toBe(copy.steps.heading);
    expect(headings[at + 1]).toBe(copy.sale.heading);
    expect(all[at][1]).toContain('class="mx-auto max-w-3xl px-6 py-12"');
    expect(all[at][2]).toMatch(/<h2 class="font-display text-2xl font-semibold tracking-\[-0\.01em\] text-ink">/);
  });

  test("the paragraph's phone number calls Anthony, attributed to this section", async () => {
    const body = await render(fixture, "germantown-call");
    const section = sections(body).find((m) => h2(m[2]) === fixture.heading)![2];
    const call = /<a\b[^>]*href="(tel:[^"]+)"[^>]*>([^<]*)<\/a>/.exec(section)!;
    expect(call[1]).toBe(CELL_TEL);
    expect(call[2]).toBe("(262) 483-7932");
    expect(call[0]).toContain('data-placement="sell"');
  });

  test("the button is an outline button to the Germantown home value page, not a second solid one", async () => {
    const body = await render(fixture, "germantown-button");
    const section = sections(body).find((m) => h2(m[2]) === fixture.heading)![2];
    const button = /<a\b[^>]*href="\/home-value\/germantown-wi"[^>]*>([^<]*)<\/a>/.exec(section)!;
    expect(button[1]).toBe(fixture.button.text);
    expect(button[0]).toContain('data-cta-id="sell.germantown"');
    expect(button[0]).toContain('data-placement="sell"');
    const classes = /class="([^"]*)"/.exec(button[0])![1].split(" ");
    for (const c of [
      "border",
      "border-ink",
      "px-8",
      "py-4",
      "text-[12px]",
      "uppercase",
      "tracking-[0.32em]",
      "text-ink",
      "hover:bg-ink",
      "hover:text-white",
      "focus-visible:ring-2",
      "min-h-11",
      "w-full",
      "sm:w-auto",
      "mt-8",
    ]) {
      expect(classes, c).toContain(c);
    }
    expect(classes).not.toContain("bg-ink");
    expect(classes).not.toContain("text-white");
  });
});

describe("the Germantown section's schema", () => {
  const section = {
    heading: "Selling a home in Germantown, WI",
    body: ["Call me at ", { text: "{cell}", href: "tel:{cell}" }, "."],
    button: { text: "Get my Germantown home value", href: "/home-value/germantown-wi" },
  };

  test("takes a heading, a paragraph with a call link, and a button", () => {
    expect(schema.safeParse({ ...raw, germantown: section }).success).toBe(true);
  });

  test("refuses a paragraph whose phone number is not a call link", () => {
    const parsed = schema.safeParse({ ...raw, germantown: { ...section, body: ["Call me at {cell}."] } });
    expect(parsed.success).toBe(false);
    expect(parsed.error!.issues[0].message).toContain('href: "tel:{cell}"');
  });

  test("refuses a key the page does not read", () => {
    expect(schema.safeParse({ ...raw, germantown: { ...section, intro: "x" } }).success).toBe(false);
  });
});
