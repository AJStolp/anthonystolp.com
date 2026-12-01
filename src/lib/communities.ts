// The towns and seller guides every page links to, so a crawler that starts on
// any page reaches all of the /search/ pages. Each slug must match an active
// niche_pages row; tests/e2e/internal-links.spec.ts checks every link is a 200.

import type { NicheIntent } from "./niche-pages";

export type Community = {
  name: string;
  // /search/{slug}-homes-for-sale and /search/{slug}-home-value
  slug: string;
  zip?: string;
};

export const COMMUNITIES: Community[] = [
  { name: "Cedarburg", slug: "cedarburg", zip: "53012" },
  { name: "Mequon", slug: "mequon", zip: "53092 · 53097" },
  { name: "Thiensville", slug: "thiensville", zip: "53092" },
  { name: "Grafton", slug: "grafton", zip: "53024" },
  { name: "Port Washington", slug: "port-washington", zip: "53074" },
  { name: "Saukville", slug: "saukville", zip: "53080" },
  { name: "Ozaukee County", slug: "ozaukee-county" },
];

// Kept apart from the Ozaukee set: the homepage shows them as their own
// cluster, and hot-lead.ts names them on its own.
export const WASHINGTON_COMMUNITIES: Community[] = [
  { name: "West Bend", slug: "west-bend", zip: "53090 · 53095" },
  { name: "Hartford", slug: "hartford", zip: "53027" },
  { name: "Germantown", slug: "germantown", zip: "53022" },
];

export const GUIDES: { label: string; href: string }[] = [
  { label: "Selling during a divorce", href: "/search/selling-a-house-during-divorce-wisconsin" },
  { label: "Selling an inherited house", href: "/search/selling-an-inherited-house-wisconsin" },
  { label: "Selling before foreclosure", href: "/search/selling-before-foreclosure-wisconsin" },
  { label: "Downsizing in Wisconsin", href: "/search/downsizing-in-wisconsin" },
];

export const homesHref = (slug: string) => `/search/${slug}-homes-for-sale`;
export const valueHref = (slug: string) => `/search/${slug}-home-value`;

export type PageLink = { label: string; href: string };

const COUNTIES = [COMMUNITIES, WASHINGTON_COMMUNITIES];

// The same-intent places a /search/ page links to in its body: every other
// town and county page, its own county first. There are only ten, so all of
// them fit, and no place drops out because of where it sits in a list (T-160).
// A page that is not a place, such as a seller guide, gets all ten.
export function nearbyFor(pageSlug: string, intent: NicheIntent): PageLink[] {
  const path = `/search/${pageSlug}`;
  const isSelf = (c: Community) => homesHref(c.slug) === path || valueHref(c.slug) === path;
  const own = COUNTIES.findIndex((county) => county.some(isSelf));
  const ordered = own > 0 ? [COUNTIES[own], ...COUNTIES.filter((_, i) => i !== own)] : COUNTIES;
  return ordered.flat().filter((c) => !isSelf(c)).map((c) =>
    intent === "sell"
      ? { label: `${c.name} home values`, href: valueHref(c.slug) }
      : { label: `Homes for sale in ${c.name}`, href: homesHref(c.slug) },
  );
}

// Every sell page links the seller guides, other than itself. Buy pages do not.
export function sellerGuidesFor(pageSlug: string, intent: NicheIntent): PageLink[] {
  if (intent !== "sell") return [];
  return GUIDES.filter((g) => g.href !== `/search/${pageSlug}`);
}
