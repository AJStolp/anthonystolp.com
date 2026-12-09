import type { PropertyTemplate } from "@/content/schema/template-property";

export default {
  notFound: "Property not found",
  openHouseTitle: "Open House",
  description: {
    open: "Open house details and quick sign-in.",
    sold: "See the details and what it took to get here.",
  },
  beds: "{count} bed",
  baths: "{count} bath",
  status: {
    coming_soon: "Coming Soon",
    active: "Active",
    pending: "Sale Pending",
    sold: "Sold",
    closed: "Closed",
  },
  noPhoto: "Photos coming soon",
  listPrice: "List price",
  stats: { beds: "Beds", baths: "Baths", sqft: "Sq Ft" },
  openHouse: "Open House",
  openHouseEvent: "Open House: {address}",
  reviewLabel: "The {role}'s review",
  lender: {
    heading: "Financing partner",
    contact: "{title}, {company} · NMLS #{nmls} · Call or text {phone}",
    apply: "Start your preapproval",
  },
  sold: {
    eyebrow: "Thinking about selling?",
    heading: "This one did not sit on the market.",
    body: "What a home sells for, and how fast, comes down to how it is priced against what buyers are actually paying right now. Start with an honest read on your number and the comparable sales behind it.",
    cta: "Ask for my home value",
  },
  tour: {
    open: "Want a tour? Call or text me at {cell}",
    sold: "Thinking about selling? Call or text me at {cell}",
    call: "Call",
    text: "Text",
    callLabel: "Call Anthony at {cell}",
    textLabel: "Text Anthony at {cell}",
    openMessage: "Hi Anthony, I'd like to tour {address}.",
    soldMessage: "Hi Anthony, I saw {address} and I'm thinking about selling.",
  },
} satisfies PropertyTemplate;
