import type { FairHousingPage } from "@/content/schema/fair-housing";

export default {
  updated: "2026-11-20",
  seo: {
    title: "Fair Housing Notice",
    shareTitle: "Fair Housing Notice · Anthony Stolp",
    description:
      "Anthony Stolp and ExSell Experts | Epique Realty support equal housing opportunity and comply with federal and Wisconsin fair housing laws.",
  },
  h1: "Fair Housing Notice",
  eyebrow: "Equal Housing Opportunity",
  commitment: {
    body: "Anthony Stolp and ExSell Experts | Epique Realty are committed to complying with the federal Fair Housing Act and the Wisconsin Open Housing Law. We do not discriminate in the sale, rental, or financing of housing on the basis of:",
    protectedClasses: [
      "Race, color, religion, sex, national origin, familial status, or disability (federal protected classes)",
      "Ancestry, age (18 and older), marital status, lawful source of income, sexual orientation, or status as a victim of domestic abuse, sexual assault, or stalking (additional Wisconsin protected classes)",
    ],
  },
  equalOpportunity: {
    heading: "Equal Housing Opportunity",
    body: "We support the principles of equal housing opportunity and welcome inquiries from all qualified prospective buyers and renters.",
  },
  reporting: {
    heading: "Reporting discrimination",
    intro: "If you believe you have experienced housing discrimination, you may file a complaint with:",
    agencies: [
      {
        text: "The U.S. Department of Housing and Urban Development (HUD): 1-800-669-9777 or",
        link: { text: "hud.gov", href: "https://www.hud.gov" },
      },
      {
        text: "The Wisconsin Department of Workforce Development, Equal Rights Division: 608-266-6860 or",
        link: { text: "dwd.wisconsin.gov/er", href: "https://dwd.wisconsin.gov/er" },
      },
    ],
  },
  contact: {
    heading: "Contact",
    body: [
      "Questions? Email ",
      { text: "anthony@exsellexperts.com", href: "mailto:anthony@exsellexperts.com" },
      " or call or text me at (262) 483-7932. Office: (262) 885-3310.",
    ],
  },
} satisfies FairHousingPage;
