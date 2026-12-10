import type { SellPage } from "@/content/schema/sell";

export default {
  updated: "2026-12-09",
  seo: {
    title: "Sell Your Home in Cedarburg and Ozaukee County",
    shareTitle: "Sell Your Home in Cedarburg and Ozaukee County · Anthony Stolp",
    description:
      "Selling in Cedarburg, Mequon, Grafton or anywhere in Ozaukee County? Honest pricing from local sales within 24 hours, prep, photos, and negotiation. Call or text {cell}.",
  },
  eyebrow: "Sellers",
  h1: "Selling a home in Cedarburg, Ozaukee County, or nearby?",
  intro: [
    "This is for homeowners in Cedarburg, the rest of Ozaukee County, and nearby Washington County. You work with me from the first number to the closing table, not a call center and not a script.",
    "Start with an honest range for your home, based on what actually sold near you, sent within 24 hours. No algorithm guess and no pressure to list.",
  ],
  primary: { text: "Get my free home value", href: "/home-value" },
  call: "Call or text {cell}",
  steps: {
    heading: "How selling with me works",
    items: [
      {
        title: "Honest pricing, within 24 hours",
        body: "I look at what actually sold near you, plus the condition and updates you tell me about, and send you a range with the comparable sales behind it. You see the reasons, not just a figure.",
      },
      {
        title: "Prep and staging guidance",
        body: "I walk through the house with you and tell you what is worth doing before it goes live and what to leave alone, so you don't spend money that won't come back in the price.",
      },
      {
        title: "Photography that sells",
        body: "Photos taken to sell your house, because the photos are the first showing every buyer gets.",
      },
      {
        title: "Listing and showings",
        body: "Your home goes on the MLS, where local agents and their buyers find it. I set up showings around your schedule and pass along what buyers said.",
      },
      {
        title: "Negotiation",
        body: "When offers come in, I walk you through each one: price, terms, contingencies, and how solid the financing is. I negotiate hard for you and tell you straight when an offer is worth taking.",
      },
      {
        title: "Closing",
        body: "From accepted offer to closing, I keep the inspection, the appraisal, and every deadline on track, and tell you what comes next before you have to ask.",
      },
    ],
  },
  sale: {
    heading: "A recent sale",
    body: "521 Alta Loma Dr, a 3 bedroom ranch in Thiensville, went live on a Thursday and had an accepted offer by Sunday.",
    link: { text: "See the 521 Alta Loma sale", href: "/property/521-alta-loma" },
  },
  guides: {
    heading: "When there's more going on than the house",
    intro: "These guides walk through how each of these sales works in Wisconsin.",
  },
  faq: {
    heading: "Seller questions, answered",
    items: [
      {
        q: "Is the home value really free?",
        a: "Yes. No cost and no obligation. You get a price range and the nearby sales I based it on.",
      },
      {
        q: "Do I have to list with you?",
        a: "No. Use the number however you want. If you ever want to talk about selling, call or text me.",
      },
      {
        q: "What areas do you cover?",
        a: "Ozaukee County first: Cedarburg, Mequon, Thiensville, Grafton, Port Washington, and Saukville. I also help sellers in nearby Washington County towns like West Bend, Hartford, Germantown, Jackson, and Slinger.",
      },
    ],
  },
  closing: {
    lead: "Ready for a number?",
    link: { text: "Get my free home value", href: "/home-value" },
    tail: ", personally prepared within 24 hours.",
  },
  breadcrumb: "Sell a Home",
} satisfies SellPage;
