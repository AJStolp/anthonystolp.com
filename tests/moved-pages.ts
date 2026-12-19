// The five town and guide pages T-219 moved out of /search/, and where each
// went. Written out rather than imported from src/lib/niche-paths.ts, so a page
// dropped from the code cannot also drop out of what the tests expect.
export const MOVED_PAGES: Readonly<Record<string, string>> = {
  "cedarburg-home-value": "/home-value/cedarburg-wi",
  "cedarburg-homes-for-sale": "/homes-for-sale/cedarburg-wi",
  "ozaukee-county-home-value": "/home-value/ozaukee-county-wi",
  "germantown-home-value": "/home-value/germantown-wi",
  "selling-an-inherited-house-wisconsin": "/guides/selling-an-inherited-house-wisconsin",
};

// The URL a niche_pages row is served at, as the tests expect it.
export const pageAt = (slug: string): string => MOVED_PAGES[slug] ?? `/search/${slug}`;
