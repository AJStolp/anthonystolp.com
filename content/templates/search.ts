import type { SearchTemplate } from "@/content/schema/template-search";

export default {
  notFound: "Not found",
  geoFallback: "your area",
  cta: {
    sell: {
      label: "Your home address",
      placeholder: "Your home address",
      townPlaceholder: "Your {town} address",
      submit: "Ask for my home value",
    },
    buy: {
      link: "See homes for sale",
      townLink: "See all {town} homes for sale",
    },
  },
  eyebrow: {
    guide: "Seller guide · {area}",
    buyers: "Buyers",
    sellers: "Sellers",
  },
  phoneLine: {
    lead: "Rather talk it through? Call or text me at",
    tail: ". You'll get me, not a call center.",
  },
  guideHomeValue: {
    lead: "Want a straight number before you decide anything?",
    link: { text: "Get my free home value", href: "/home-value" },
    tail: ", personally prepared within 24 hours.",
  },
  townHomeValue: {
    lead: "Selling {article} {town} home before you buy?",
    link: { text: "See what your home is worth", href: "/home-value" },
    tail: ".",
  },
  snapshot: {
    heading: "{area} market snapshot",
    basis: "Based on Redfin’s rolling 90 day data through {period}{zips}.",
    zips: ", across {count} zip codes",
    pulled: { lead: "Updated", tail: "." },
    priceRange: "{low} to {high}",
    tiles: {
      price: "Median sale price",
      daysOnMarket: "Median days on market",
      inventory: "Active listings",
      sold: "Homes sold",
      yearOverYear: "Price vs. last year",
    },
    source: {
      lead: "Data from",
      link: { text: "Redfin Data Center", href: "https://www.redfin.com/news/data-center/" },
      tail: ". Past performance does not predict future results.",
    },
  },
  faq: {
    heading: "{geo} questions, answered",
    guideHeading: "Common questions",
    buy: [
      {
        q: "What do homes cost in {geo}?",
        a: "Prices vary a lot by neighborhood, lot, and condition, so treat the snapshot above as a baseline rather than a quote. Tell me your budget and must-haves and I will send live listings that actually fit, not whatever is trending.",
      },
      {
        q: "How competitive is the {geo} market?",
        a: "Inventory and days on market above tell most of the story. When listings are tight, good homes go quickly, so being ready to move matters. I help you act fast when the right one shows up without overpaying for it.",
      },
      {
        q: "How do I start looking in {geo}?",
        a: "Tell me what you are after and your timeframe and I will set up a search tailored to you, then we tour the ones worth your time. No pressure and no spam. Start with the search above or just reach out.",
      },
    ],
    sell: [
      {
        q: "How much is my home in {geo} worth?",
        a: "It depends on your home's condition, updates, and exact location, not just the zip code. The snapshot above is a real starting point, and an online estimate gets you in the range. To get an actual number I walk the home, look at what is selling block by block, and price it to the current market. Ask me for a free, no obligation estimate.",
      },
      {
        q: "How fast are homes selling in {geo}?",
        a: "Days on market moves with the season and with price. The figure above reflects the latest Redfin window for this area. Homes that are priced right and shown well tend to move faster than the average, and that is the part I focus on with you.",
      },
      {
        q: "What does it cost to sell with you?",
        a: "I keep it straightforward and walk you through commission, closing costs, and your likely net before you list, so there are no surprises at the table. No scripts and no pressure. Reach out and I will give you honest numbers for your situation.",
      },
    ],
  },
  guideDisclaimer:
    "This page is general information, not legal or tax advice. Every situation is different, so please talk to a qualified attorney or CPA about yours. I handle the real estate side and help keep the process organized.",
  explore: {
    heading: "Keep exploring",
    guides: "Seller guides",
    homesFor: "Browse homes for sale in {geo}",
    valueOf: "See what your {geo} home is worth",
    homeValues: "Home values in Ozaukee and Washington County",
  },
} satisfies SearchTemplate;
