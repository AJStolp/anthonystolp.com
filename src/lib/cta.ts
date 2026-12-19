// Every call to action on the site has a cta_id, set in code on the element as
// data-cta-id, and a data-placement saying where it sits (T-239). The delegated
// listener in CtaClickTracking reads both on a click and sends cta_click, so a
// server component can carry one without a click handler of its own.
//
// An id is never built from a CTA's words: copy lives in content/ and changes
// without engineering, and a report keyed on it would split every time it did.
// There are two kinds of id, both checked by tests/unit/cta-registry.test.tsx:
//
// - A fixed id in CTAS, one button or link the code draws by hand, with the
//   placements it may sit in and the intent it serves. ctaProps() takes only
//   these, so a typo fails type-check.
// - A link in a list the code does not hand draw (the nav, the footer, a
//   paragraph of content's runs, a page's town links): `<family>.<href slug>`,
//   built by linkCtaProps() from where the link goes, never from its words.
//   Its intent is the family's, or read from the destination.

export type CtaIntent = "sell" | "buy" | "contact" | "newsletter" | "explore";

type FixedCta = { placements: readonly string[]; intent: CtaIntent };

export const CTAS = {
  "nav.logo": { placements: ["nav"], intent: "explore" },

  "hero.homes": { placements: ["hero"], intent: "buy" },
  "hero.value": { placements: ["hero"], intent: "sell" },
  "hero.featured": { placements: ["hero"], intent: "explore" },

  "approach.buy": { placements: ["approach"], intent: "buy" },
  "approach.sell": { placements: ["approach"], intent: "sell" },
  "approach.search": { placements: ["approach"], intent: "buy" },

  "results.property": { placements: ["recent_results"], intent: "explore" },
  "reviews.google": { placements: ["home_reviews"], intent: "explore" },
  "reviews.quote": {
    placements: ["home_reviews", "sell", "about", "property"],
    intent: "explore",
  },

  "home_tiles.northwoods_guide": { placements: ["home_tiles"], intent: "buy" },
  "home_tiles.town_guide": { placements: ["home_tiles"], intent: "buy" },

  "alerts_line.link": {
    placements: ["town_page", "buy", "northwoods_hero", "northwoods"],
    intent: "buy",
  },
  "niche.sell_submit": { placements: ["town_page"], intent: "sell" },

  "sell.primary": { placements: ["sell"], intent: "sell" },
  "sell.sale": { placements: ["sell"], intent: "sell" },
  "sell.closing": { placements: ["sell"], intent: "sell" },

  "buy.sell_first": { placements: ["buy"], intent: "sell" },

  "about.home_value": { placements: ["about"], intent: "sell" },
  "about.note": { placements: ["about"], intent: "contact" },

  "northwoods.team": { placements: ["northwoods_hero"], intent: "contact" },
  "northwoods.contact": { placements: ["northwoods"], intent: "contact" },

  "card.vcard": { placements: ["card"], intent: "contact" },
  "card.site": { placements: ["card"], intent: "explore" },

  "property.sell_cta": { placements: ["property_sold"], intent: "sell" },
  "property.lender_apply": { placements: ["property"], intent: "buy" },

  "town.source": { placements: ["town_page"], intent: "explore" },
  "town.home_value": { placements: ["town_page"], intent: "sell" },
  "town.guide_home_value": { placements: ["town_page"], intent: "sell" },

  "river_report.archive": { placements: ["river_report"], intent: "newsletter" },
} as const satisfies Record<string, FixedCta>;

export type CtaId = keyof typeof CTAS;
export type CtaPlacement<I extends CtaId> = (typeof CTAS)[I]["placements"][number];

type CtaFamily = { placements: readonly string[]; intent?: CtaIntent };

// Each family's placements. A family with no intent takes it from the link's
// destination, as a footer link to /sell serves a seller and one to /buy a buyer.
export const CTA_FAMILIES = {
  nav: { placements: ["nav_desktop", "nav_mobile"] },
  footer: { placements: ["footer"] },
  // Every AgentFire listing search, `listings.<search>`. ListingSearchLink sets
  // it; the click sends search_outbound with the id, never cta_click.
  listings: {
    placements: ["hero", "buy", "town_page", "northwoods", "home_tiles", "town_tiles"],
    intent: "buy",
  },
  communities: { placements: ["communities"] },
  sell: { placements: ["sell"] },
  buy: { placements: ["buy"] },
  about: { placements: ["about"] },
  home_value: { placements: ["home_value"] },
  town: { placements: ["town_page"] },
  river_report: { placements: ["river_report"] },
  blog: { placements: ["blog"] },
  blog_post: { placements: ["blog_post"] },
  legal: { placements: ["legal"] },
  fair_housing: { placements: ["fair_housing"] },
} as const satisfies Record<string, CtaFamily>;

export type CtaFamilyName = keyof typeof CTA_FAMILIES;
export type CtaFamilyPlacement<F extends CtaFamilyName> =
  (typeof CTA_FAMILIES)[F]["placements"][number];

export type CtaDataProps = { "data-cta-id": string; "data-placement": string };

// Phone, text and mail links (T-244). Each one says where it sits and carries
// `<placement>.<call|text|email>` as its id, drawn by contactProps() in code
// and by the content renderers for a link written in content/, so a content
// editor never writes an attribute. A tap sends call_click, text_click or
// email_click (src/lib/contact-click.ts), never cta_click.
export const CONTACT_KINDS = ["call", "text", "email"] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];

export const CONTACT_PLACEMENTS = [
  "sticky_bar",
  "hero",
  "footer",
  "city_top",
  "communities",
  "contact_form",
  "sell",
  "property_tour",
  "property_sell",
  "card",
  "northwoods_team",
  "newsletter_confirmed",
  "newsletter_street_call",
  "newsletter_street_sms",
  "river_report",
  // Content's runs, drawn by src/content/runs.tsx.
  "about",
  "home_value",
  "blog",
  "blog_post",
  "legal",
  "fair_housing",
] as const;
export type ContactPlacement = (typeof CONTACT_PLACEMENTS)[number];

// What a link's href makes it: a call, a text, an email, or none of them.
export function contactKind(href: string): ContactKind | null {
  const scheme = /^(tel|sms|mailto):/i.exec(href)?.[1]?.toLowerCase();
  if (scheme === "tel") return "call";
  if (scheme === "sms") return "text";
  if (scheme === "mailto") return "email";
  return null;
}

export function contactProps(kind: ContactKind, placement: ContactPlacement): CtaDataProps {
  return { "data-cta-id": `${placement}.${kind}`, "data-placement": placement };
}

// The attributes for a phone, text or mail link, from its href. Any other
// link gets none.
export function contactPropsFor(href: string, placement: ContactPlacement): Partial<CtaDataProps> {
  const kind = contactKind(href);
  return kind ? contactProps(kind, placement) : {};
}

function contactCta(id: string): FixedCta | null {
  const dot = id.lastIndexOf(".");
  const placement = id.slice(0, dot);
  const kind = id.slice(dot + 1);
  if (dot < 0 || !(CONTACT_KINDS as readonly string[]).includes(kind)) return null;
  if (!(CONTACT_PLACEMENTS as readonly string[]).includes(placement)) return null;
  return { placements: [placement], intent: "contact" };
}

// The attributes for a fixed CTA. A CTA with one placement needs none named.
export function ctaProps<I extends CtaId>(
  id: I,
  placement: CtaPlacement<I> = CTAS[id].placements[0] as CtaPlacement<I>,
): CtaDataProps {
  return { "data-cta-id": id, "data-placement": placement };
}

// The attributes for a link in a list, its id read from where it goes.
export function linkCtaProps<F extends CtaFamilyName>(
  family: F,
  href: string,
  placement: CtaFamilyPlacement<F> = CTA_FAMILIES[family].placements[0] as CtaFamilyPlacement<F>,
): CtaDataProps {
  return { "data-cta-id": linkCtaId(family, href), "data-placement": placement };
}

export function linkCtaId(family: CtaFamilyName, href: string): string {
  return `${family}.${hrefSlug(href)}`;
}

const SITE = "https://anthonystolp.com";

// Where a link goes, as an id: "/" is "home", "/#contact" "contact",
// "/search/cedarburg-homes-for-sale" "search-cedarburg-homes-for-sale", and an
// external link its host, "bndryiq-com". The query string never counts.
export function hrefSlug(href: string): string {
  let url: URL;
  try {
    url = new URL(href, SITE);
  } catch {
    return "link";
  }
  const parts: string[] = [];
  if (url.origin !== SITE) parts.push(url.hostname.replace(/^www\./, ""));
  parts.push(...url.pathname.split("/").filter(Boolean));
  if (url.hash.length > 1) parts.push(url.hash.slice(1));
  const slug = parts
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "home";
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function familyOf(id: string): CtaFamily | null {
  const dot = id.indexOf(".");
  if (dot < 0) return null;
  const family = id.slice(0, dot);
  if (!Object.hasOwn(CTA_FAMILIES, family)) return null;
  return SLUG.test(id.slice(dot + 1)) ? CTA_FAMILIES[family as CtaFamilyName] : null;
}

function fixed(id: string): FixedCta | null {
  return Object.hasOwn(CTAS, id) ? CTAS[id as CtaId] : null;
}

// Whether an id, and the placement it was drawn with, are registered.
export function isRegisteredCta(id: string, placement?: string): boolean {
  const known = fixed(id) ?? contactCta(id) ?? familyOf(id);
  if (!known) return false;
  return placement === undefined || known.placements.includes(placement);
}

// What a click on this CTA is for. A fixed id says; a family's link says if its
// family does, or is read from where it goes.
export function ctaIntent(id: string, destination: string | undefined): CtaIntent {
  const known = fixed(id) ?? contactCta(id) ?? familyOf(id);
  if (known && "intent" in known && known.intent) return known.intent;
  return intentForDestination(destination);
}

export function intentForDestination(destination: string | undefined): CtaIntent {
  if (!destination) return "explore";
  if (destination.includes("exsellexperts.com")) return "buy";
  if (!destination.startsWith("/")) return "explore";
  const [path, hash = ""] = destination.split("#");
  if (path === "/sell" || path.startsWith("/home-value") || path.endsWith("-home-value")) {
    return "sell";
  }
  if (path === "/buy" || path.endsWith("-homes-for-sale") || path.startsWith("/property/")) {
    return "buy";
  }
  if (hash === "contact" || path === "/card") return "contact";
  if (path.startsWith("/newsletter")) return "newsletter";
  return "explore";
}
