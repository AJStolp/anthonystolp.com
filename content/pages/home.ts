import type { HomePage } from "@/content/schema/home";

export default {
  updated: "2026-12-01",
  website: {
    name: "{name}",
    description: "Honest guidance for buyers and sellers across southeast Wisconsin.",
  },
  hero: {
    eyebrow: "Cedarburg · Ozaukee County · North Shore",
    h1: { lead: "Your partner for", strong: "Cedarburg and Ozaukee County real estate." },
    intro:
      "Helping buyers and sellers in Cedarburg, Ozaukee County, and nearby Washington County towns like West Bend, Hartford, and Germantown. You work directly with me from the first call to closing. No scripts, just straight answers.",
    homes: "See homes for sale",
    value: { text: "What's my home worth?", href: "/home-value" },
    call: "Call or text Anthony: {cell}",
    headshotAlt: "{name}, Realtor",
    caption: ["{name}, Realtor", "{brokerage}"],
    fallbackAlt: "Wisconsin lakefront home at dusk, autumn foliage and lit interior",
    featured: { sold: "Recently sold", cta: "See the listing" },
  },
  homes: {
    heading: "Homes for sale now",
    intro: "Every active home on the MLS, no sign up needed. Pick a town.",
    alerts: "Want new listings in your town sent to you first?",
  },
  trust: {
    label: "Credibility",
    license: { label: "Licensed", text: "WI Real Estate License #{license}" },
    brokerage: { label: "Brokerage", text: "{brokerage}" },
    area: {
      label: "Service area",
      text: "Ozaukee and Washington counties first, plus Waukesha, Sheboygan, and the Northwoods",
    },
    response: { label: "Response", text: "I reply the same day" },
  },
  reviews: { heading: "What clients say", google: "Read more reviews on Google" },
  recent: { heading: "Recent results", cta: "See the listing" },
  approach: {
    eyebrow: "How I work",
    heading: "Three ways to start.",
    buy: {
      word: "Buy",
      short: "Buy without overpaying.",
      points: ["Inspection coordination", "Appraisal and financing timeline", "Offer strategy and negotiation"],
      link: { text: "How I help buyers", href: "/buy" },
    },
    sell: {
      word: "Sell",
      short: "Sell on your terms.",
      points: ["Pricing built on local comps", "Staging and prep guidance", "Photography that sells"],
      link: { text: "Get my home value", href: "/home-value" },
    },
    search: {
      word: "Search",
      short: "Find the one that fits.",
      points: [
        "New listings sent to you as they hit the MLS",
        "Set up by town, price, and beds",
        "My honest notes on the ones worth seeing",
      ],
      cta: "Browse listings",
    },
  },
  communities: {
    eyebrow: "Communities I serve",
    heading: "Cedarburg, the Ozaukee County North Shore, and nearby Washington County.",
    intro: "Pick your town to see what's for sale, or find out what your home is worth.",
    homes: "homes for sale",
    values: "home values",
    washington: "Washington County",
    alsoServing: {
      lead: "Also serving Jackson and Slinger. Call or text me at",
      tail: "for listings or a home value in either.",
    },
    guides: "Seller guides",
  },
} satisfies HomePage;
