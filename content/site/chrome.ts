import type { SiteChrome } from "@/content/schema/site-chrome";

export default {
  skipLink: "Skip to content",
  nav: {
    home: "{name}",
    links: [
      { text: "Buy", href: "/buy" },
      { text: "Sell", href: "/sell" },
      { text: "Northwoods", href: "/northwoods" },
      { text: "Newsletter", href: "/newsletter" },
      { text: "About", href: "/about" },
      { text: "Contact", href: "/#contact" },
    ],
    openMenu: "Open menu",
    closeMenu: "Close menu",
  },
  contactBar: {
    label: "Call or text Anthony",
    call: "Call Anthony",
    callLabel: "Call Anthony at {cell}",
    text: "Text Anthony",
    textLabel: "Text Anthony at {cell}",
    textMessage: "Hi Anthony, I found you on your website.",
  },
  footer: {
    office: {
      heading: "Head Office",
      lines: ["{brokerage}", "Germantown, WI"],
      license: "WI License #{license}",
    },
    email: { heading: "Email Me", teamHeading: "Email Us", address: "anthony@exsellexperts.com" },
    call: {
      heading: "Call Me",
      teamHeading: "Call Us",
      cell: "Call or text Anthony:",
      office: "Office:",
      teamMember: "Call or text {first}:",
    },
    siteHeading: "Site",
    siteLinks: [
      { text: "Home", href: "/" },
      { text: "Buy", href: "/buy" },
      { text: "Sell", href: "/sell" },
      { text: "Newsletter", href: "/newsletter" },
      { text: "About", href: "/about" },
      { text: "Reviews", href: "/reviews" },
      { text: "How I work", href: "/#approach" },
      { text: "Contact", href: "/#contact" },
    ],
    communities: { heading: "Communities", homes: "homes for sale", values: "home values" },
    guidesHeading: "Seller guides",
    marketUpdates: { heading: "Market updates", all: { text: "All posts", href: "/blog" } },
    wordmark: "ANTHONY STOLP",
    credits: [
      { label: "Also by me", link: { text: "unChonk", href: "https://unchonk.com" } },
      { label: "Drone + 3D + photo", link: { text: "Polar Lights Imaging", href: "https://polarlightsimaging.com" } },
    ],
    copyright: "© {year} {name}",
    legalLinks: [
      { text: "Privacy", href: "/privacy" },
      { text: "Terms", href: "/terms" },
      { text: "Fair Housing Notice", href: "/fair-housing" },
    ],
    equalHousing: "Equal Housing Opportunity",
    backToTop: "Back to top",
  },
} satisfies SiteChrome;
