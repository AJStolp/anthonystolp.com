import type { SiteSections } from "@/content/schema/site-sections";

export default {
  townTiles: {
    seeHomes: "See homes",
    buyerGuide: "{town} buyer guide",
    townHeading: "{town} homes for sale now",
    northwoods: {
      name: "Northwoods",
      blurb: "Homes, cabins and land in Marinette County",
      homes: "See homes and cabins",
      land: "See land",
      guide: { text: "Northwoods guide", href: "/northwoods" },
    },
  },
  alertsLine: {
    ask: "Want new listings sent to you first?",
    askTown: "Want new {town} listings sent to you first?",
    link: "Get alerts",
  },
  reviewQuote: { fullReview: "Read the full review" },
} satisfies SiteSections;
