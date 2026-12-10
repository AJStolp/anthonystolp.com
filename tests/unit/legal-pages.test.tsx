import { describe, expect, test } from "bun:test";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PrivacyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";
import FairHousingPage from "@/app/fair-housing/page";
import privacyRaw from "@/content/locked/privacy";
import termsRaw from "@/content/locked/terms";
import fairHousingRaw from "@/content/locked/fair-housing";
import { load } from "@/content/load";
import { schema as legal } from "@/content/schema/legal";
import { schema as fairHousingSchema } from "@/content/schema/fair-housing";

// T-214: the legal pages read every word from src/content/locked/, so the
// expected text is read from there too, and a change to the copy fails
// nothing here. What this holds is the shape: one h1, the sections in the
// file's order, the "Last updated" date taken from the file's `updated`, and
// links that go where they always have.
const privacy = load(legal, privacyRaw, "locked/privacy.ts");
const terms = load(legal, termsRaw, "locked/terms.ts");
const fairHousing = load(fairHousingSchema, fairHousingRaw, "locked/fair-housing.ts");

// <main> only, as text with React's separators and tags gone, and its links.
function read(page: ReactElement) {
  const html = renderToStaticMarkup(page).replace(/<!-- -->/g, "");
  const main = html.slice(html.indexOf('<main id="main"'), html.indexOf("</main>"));
  const text = (s: string) =>
    s.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  return {
    main,
    h1s: [...main.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => text(m[1])),
    h2s: [...main.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => text(m[1])),
    text: text(main),
    links: [...main.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
      attrs: m[1],
      href: /\shref="([^"]+)"/.exec(m[1])?.[1],
      text: text(m[2]),
    })),
  };
}

describe.each([
  ["/privacy", PrivacyPage, privacy],
  ["/terms", TermsPage, terms],
] as const)("%s", (_path, Page, copy) => {
  const page = read(<Page />);

  test("has one h1, the file's heading", () => {
    expect(page.h1s).toEqual([copy.h1]);
  });

  test("dates itself from the file's updated, the date the sitemap gives", () => {
    const [y, m, d] = copy.updated.split("-").map(Number);
    const written = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
    expect(page.text).toContain(`${copy.lastUpdated} ${written}`);
  });

  test("draws every section of the file, in order, and every list item", () => {
    expect(page.h2s).toEqual(copy.sections.map((s) => s.heading));
    for (const item of copy.sections.flatMap((s) => s.body.flatMap((b) => ("list" in b ? b.list : [])))) {
      expect(page.main).toContain(`<li>${item.replace(/'/g, "&#x27;")}</li>`);
    }
  });

  test("its only links are the email ones the file names", () => {
    const fileLinks = copy.sections.flatMap((s) =>
      s.body.flatMap((b) => ("p" in b ? b.p.flatMap((r) => (typeof r === "string" || !r.href ? [] : [r])) : [])),
    );
    expect(fileLinks.length).toBeGreaterThan(0);
    expect(page.links.map(({ href, text }) => ({ href, text }))).toEqual(
      fileLinks.map((r) => ({ href: r.href, text: r.text })),
    );
    for (const l of page.links) expect(l.href).toStartWith("mailto:");
  });
});

describe("/fair-housing", () => {
  const page = read(<FairHousingPage />);

  test("has one h1 and the file's three section headings, in order", () => {
    expect(page.h1s).toEqual([fairHousing.h1]);
    expect(page.h2s).toEqual([
      fairHousing.equalOpportunity.heading,
      fairHousing.reporting.heading,
      fairHousing.contact.heading,
    ]);
  });

  test("lists every protected class the file names", () => {
    for (const c of fairHousing.commitment.protectedClasses) {
      expect(page.text).toContain(c);
    }
  });

  test("each agency's link opens in a new tab, without handing it this page", () => {
    const outside = page.links.filter((l) => l.href?.startsWith("https://"));
    expect(outside.map(({ href, text }) => ({ href, text }))).toEqual(fairHousing.reporting.agencies.map((a) => a.link));
    for (const l of outside) {
      expect(l.attrs).toContain('target="_blank"');
      expect(l.attrs).toContain('rel="noopener noreferrer"');
    }
  });

  test("ends with the contact email the file names", () => {
    const [email] = fairHousing.contact.body.flatMap((r) => (typeof r === "string" || !r.href ? [] : [r]));
    expect(page.links.at(-1)).toMatchObject({ href: email.href, text: email.text });
  });
});
