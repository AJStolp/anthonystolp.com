import type { BlogIndexPage } from "@/content/schema/blog-index";

export default {
  updated: "2026-11-26",
  seo: {
    title: "Cedarburg and Ozaukee Real Estate Blog",
    description:
      "Local market updates and practical buying and selling guides for Cedarburg, Ozaukee County and nearby Washington County, WI, from Anthony Stolp.",
  },
  h1: "Cedarburg and Ozaukee County Real Estate Blog",
  intro: [
    "Straight talk on the local market. I post monthly market updates and simple guides for buyers and sellers in Cedarburg, Mequon, Grafton, Port Washington, Saukville, Thiensville, and nearby Washington County towns like West Bend, Hartford, and Germantown.",
    "Every number comes from local sources like Metro MLS and the Wisconsin REALTORS Association, and I explain what it actually means for you, whether you're thinking about selling this spring or just watching prices.",
  ],
  latest: "Latest posts",
  question: {
    heading: "Have a question about your home or your town?",
    body: [
      "Call or text me at ",
      { text: "{cell}", href: "tel:{cell}" },
      ", or ",
      { text: "get a free home value estimate", href: "/home-value" },
      ". I'm a local agent with ExSell Experts | Epique Realty, backed by a strong team when you need it.",
    ],
  },
  breadcrumb: "Blog",
} satisfies BlogIndexPage;
