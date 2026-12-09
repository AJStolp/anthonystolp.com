import type { SiteSeo } from "@/content/schema/site-seo";

export default {
  siteName: "{name}",
  tagline: "Cedarburg and Ozaukee County Realtor",
  description:
    "Buying or selling in Cedarburg, Mequon, Grafton, or anywhere in Ozaukee County? Straight answers, real local comps, and a free home value from {name}.",
  socialDescription:
    "Straight answers, real local comps, and a free home value for Cedarburg, Mequon, Grafton, Port Washington, and the rest of Ozaukee County.",
  publisher: "{brokerage}",
  keywords: [
    "Milwaukee realtor",
    "Greater Milwaukee real estate",
    "Ozaukee County realtor",
    "Washington County WI realtor",
    "Waukesha County realtor",
    "Sheboygan County realtor",
    "Germantown WI real estate",
    "buy a home Milwaukee",
    "sell a home Milwaukee",
    "Wisconsin realtor",
    "Anthony Stolp",
    "ExSell Experts",
    "Epique Realty",
  ],
  category: "real estate",
  shareImage: {
    alt: "{name} · Cedarburg and Ozaukee County Realtor · Find where you belong.",
    eyebrow: "{name} · Cedarburg and Ozaukee County Realtor",
    headline: ["Find where", "you belong."],
    sub: "Buying or selling across Ozaukee, Washington, Waukesha, Sheboygan and the Greater Milwaukee area.",
    domain: "anthonystolp.com",
    brokerage: "ExSell Experts · Epique Realty",
  },
} satisfies SiteSeo;
