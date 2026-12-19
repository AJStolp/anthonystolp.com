// Which kind of page a path is, sent as page_group with every event but
// page_view (T-239), so a report can compare all town pages, or all property
// pages, without listing their paths.

export type PageGroup =
  | "home"
  | "sell"
  | "buy"
  | "home_value"
  | "town_page"
  | "town_home_value"
  | "guide"
  | "property"
  | "northwoods"
  | "about"
  | "reviews"
  | "blog"
  | "river_report"
  | "card"
  | "legal"
  | "other";

const EXACT: Record<string, PageGroup> = {
  "/": "home",
  "/sell": "sell",
  "/buy": "buy",
  "/home-value": "home_value",
  "/northwoods": "northwoods",
  "/about": "about",
  "/reviews": "reviews",
  "/card": "card",
  "/privacy": "legal",
  "/terms": "legal",
  "/fair-housing": "legal",
};

export function pageGroup(pathname: string): PageGroup {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (Object.hasOwn(EXACT, path)) return EXACT[path];
  if (path.startsWith("/search/")) {
    if (path.endsWith("-homes-for-sale")) return "town_page";
    if (path.endsWith("-home-value")) return "town_home_value";
    return "guide";
  }
  // The pages T-219 moved out of /search/ keep their group at the new address.
  if (path.startsWith("/homes-for-sale/")) return "town_page";
  if (path.startsWith("/home-value/")) return "town_home_value";
  if (path.startsWith("/guides/")) return "guide";
  if (path.startsWith("/property/")) return "property";
  if (path === "/blog" || path.startsWith("/blog/")) return "blog";
  if (path === "/newsletter" || path.startsWith("/newsletter/")) return "river_report";
  return "other";
}
