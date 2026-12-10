/**
 * What a page says, for proving that moving its copy into content/ changed none of it (T-207).
 *
 *   bun tools/content-snapshot/snapshot.ts <base url> <out.json> [route ...]
 *   bun tools/content-snapshot/compare.ts <before.json> <after.json>
 *
 * Run it against `next build && next start` in a checkout with no .env.local, so Supabase is
 * absent and every page renders the same way twice. With no routes given it reads every fixed
 * public page in ROUTES.
 *
 * For each route it keeps four things, each normalized so markup that moved without changing what
 * a visitor or a crawler reads compares equal:
 *  - status: the HTTP status;
 *  - head: the title, and every meta name or property with its content, and the canonical link;
 *  - jsonLd: every application/ld+json block, parsed;
 *  - text: the body's visible text, with the alt, aria-label, title and placeholder attributes
 *    that a screen reader reads, in document order, whitespace collapsed.
 */
import { writeFileSync } from "node:fs";

export const ROUTES = [
  "/",
  "/about",
  "/blog",
  "/blog/cedarburg-market-nov-2026",
  "/buy",
  "/card",
  "/fair-housing",
  "/home-value",
  "/newsletter",
  "/newsletter/2026-12",
  "/newsletter/confirmed",
  "/northwoods",
  "/privacy",
  "/reviews",
  "/sell",
  "/terms",
  "/unsubscribe",
  "/a-page-that-does-not-exist",
];

export type Snapshot = {
  status: number;
  head: Record<string, string>;
  jsonLd: unknown[];
  text: string;
};

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  "#39": "'",
};

function decode(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z0-9#]+);/gi, (m, name: string) => ENTITIES[name] ?? m);
}

function squash(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function attr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"));
  return m ? decode(m[1]) : undefined;
}

export function readPage(html: string, status: number): Snapshot {
  const headHtml = html.slice(0, Math.max(html.indexOf("<body"), 0)) || html;
  const head: Record<string, string> = {};
  const title = headHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (title) head.title = squash(decode(title[1]));
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = attr(tag, "name") ?? attr(tag, "property");
    const content = attr(tag, "content");
    if (key && content !== undefined && key !== "next-size-adjust") head[`meta:${key}`] = content;
  }
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (attr(tag, "rel") === "canonical") head.canonical = attr(tag, "href") ?? "";
  }

  const jsonLd = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map(
    (m) => JSON.parse(m[1]) as unknown,
  );

  const bodyStart = html.indexOf("<body");
  const body = (bodyStart >= 0 ? html.slice(bodyStart) : html)
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<template\b[\s\S]*?<\/template>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, "");
  const parts: string[] = [];
  for (const m of body.matchAll(/<[^>]+>|[^<]+/g)) {
    const piece = m[0];
    if (piece.startsWith("<")) {
      for (const name of ["alt", "aria-label", "title", "placeholder"]) {
        const v = attr(piece, name);
        if (v) parts.push(`[${name}=${squash(v)}]`);
      }
      // A block boundary is a word boundary, so "Home</a><a>Buy" reads "Home Buy".
      parts.push(" ");
    } else {
      parts.push(decode(piece));
    }
  }
  return { status, head, jsonLd, text: squash(parts.join("")) };
}

if (import.meta.main) {
  const [base, out, ...given] = process.argv.slice(2);
  if (!base || !out) {
    console.error("usage: bun tools/content-snapshot/snapshot.ts <base url> <out.json> [route ...]");
    process.exit(2);
  }
  const routes = given.length ? given : ROUTES;
  const result: Record<string, Snapshot> = {};
  for (const route of routes) {
    const res = await fetch(new URL(route, base), { redirect: "manual" });
    result[route] = readPage(await res.text(), res.status);
  }
  writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`content-snapshot: ${routes.length} routes written to ${out}`);
}
