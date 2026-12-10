import type { AboutPage } from "@/content/schema/about";

export default {
  updated: "2026-12-01",
  seo: {
    title: "About · Ozaukee County Realtor",
    shareTitle: "About Anthony Stolp · Ozaukee County Realtor",
    description:
      "Anthony Stolp, Realtor serving Cedarburg, Ozaukee County, and nearby Washington County. Honest pricing, no scripts. Call or text {cell}.",
  },
  eyebrow: "About",
  h1: "Straight answers from a local agent who works the North Shore every week.",
  photo: {
    alt: "Anthony Stolp, Realtor",
    caption: "Anthony Stolp · WI #{license}",
  },
  body: [
    [
      "I'm Anthony Stolp, a Realtor based out of Germantown. My focus is the Ozaukee County North Shore: Cedarburg, Thiensville, Mequon, Grafton, Port Washington, and Saukville, plus nearby Washington County towns like West Bend, Hartford, Germantown, Jackson, and Slinger. I grew up around here and I work here every week.",
    ],
    [
      "You work directly with me from start to finish. I have the {brokerage} team behind me when I need backup, but you work with me.",
    ],
    [
      "The real estate industry has a fluff problem. Most agents lead with vague platitudes and scripts. I don't. When you ask me what your home is worth, you get a real range with the reasons I picked it, sent within 24 hours. When I show you a listing, I tell you what's wrong with it before I tell you what's right. When the timing or pricing is off, I say so.",
    ],
    [
      "The site you're on is something I'm building so the people I work with have actual tools, not lead magnets dressed up to look like tools. A free home value, personally prepared within 24 hours. New listing alerts that mean something. A direct line to me when you want to talk to a human instead of a chatbot.",
    ],
    ["If that fits the way you want to work, get in touch. If it doesn't, no hard feelings."],
    [
      "Call or text me at ",
      { text: "{cell}", href: "tel:{cell}" },
      ". You'll get me, not a call center. Or send a note below.",
    ],
  ],
  reviewLabel: "A client review",
  buttons: {
    homeValue: { text: "Ask for my home value", href: "/home-value" },
    note: { text: "Send me a note", href: "/#contact" },
  },
  profile: {
    name: "About Anthony Stolp",
    knowsAbout: [
      "Cedarburg real estate",
      "Ozaukee County real estate",
      "Home pricing",
      "Buyer representation",
    ],
  },
  breadcrumb: "About",
} satisfies AboutPage;
