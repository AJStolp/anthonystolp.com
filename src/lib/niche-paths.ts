// Where each niche_pages row is served. Every page lives at /search/{slug},
// except the five below, moved to paths of their own as a test of whether the
// /search/ URL is what keeps Google from indexing them (T-219). A moved page
// still reads its own row by slug: only its address changed.
//
// Everything that names a page's URL goes through nichePath: links, the
// sitemap, the canonical and the structured data. The old /search/ URL of a
// moved page answers 301 to the new one (next.config.ts), so it never 404s.

const MOVED: ReadonlyMap<string, string> = new Map([
  ["cedarburg-home-value", "/home-value/cedarburg-wi"],
  ["cedarburg-homes-for-sale", "/homes-for-sale/cedarburg-wi"],
  ["ozaukee-county-home-value", "/home-value/ozaukee-county-wi"],
  ["germantown-home-value", "/home-value/germantown-wi"],
  ["selling-an-inherited-house-wisconsin", "/guides/selling-an-inherited-house-wisconsin"],
]);

// The folders under src/app that serve a moved page, as /{section}/{segment}.
export type MovedSection = "home-value" | "homes-for-sale" | "guides";

export function nichePath(slug: string): string {
  return MOVED.get(slug) ?? `/search/${slug}`;
}

export function isMoved(slug: string): boolean {
  return MOVED.has(slug);
}

// The slug served at /{section}/{segment}, or null when no page moved there.
export function movedSlug(section: MovedSection, segment: string): string | null {
  const path = `/${section}/${segment}`;
  for (const [slug, to] of MOVED) if (to === path) return slug;
  return null;
}

// Each moved page under one section, as its slug and its last path segment.
export function movedUnder(section: MovedSection): { slug: string; segment: string }[] {
  const prefix = `/${section}/`;
  return [...MOVED]
    .filter(([, to]) => to.startsWith(prefix))
    .map(([slug, to]) => ({ slug, segment: to.slice(prefix.length) }));
}

// The permanent redirect from each moved page's old /search/ URL. 301, as the
// ticket asks, rather than Next's default 308 for `permanent: true`.
export function movedRedirects(): { source: string; destination: string; statusCode: 301 }[] {
  return [...MOVED].map(([slug, to]) => ({
    source: `/search/${slug}`,
    destination: to,
    statusCode: 301,
  }));
}
