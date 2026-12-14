import type { HomeValuePage } from "@/content/schema/home-value";

export default {
  updated: "2026-12-14",
  seo: {
    title: "What's your Cedarburg home worth?",
    shareTitle: "What's your home worth? · Anthony Stolp",
    description:
      "Free home value for Cedarburg, Ozaukee County, and nearby Washington County. An honest range from Anthony Stolp, sent within 24 hours.",
  },
  eyebrow: "Free home value for Cedarburg, Ozaukee County, and nearby Washington County",
  h1: ["What's your", "home worth?"],
  intro: {
    live: "Get an instant range from real comparable sales below. Want a personal analysis? Drop me your info after, no pressure.",
    manual:
      "Tell me the address and I'll email you an honest range within 24 hours, based on what is actually selling nearby. No algorithm guess, no pressure.",
  },
  coverage: [
    "I cover Cedarburg, Mequon, Thiensville, Grafton, Port Washington, Saukville, and nearby Washington County towns like West Bend, Hartford, Germantown, Jackson, and Slinger. Rather talk it through? Call or text me at ",
    { text: "{cell}", href: "tel:{cell}" },
    ".",
  ],
  faq: {
    heading: "Questions",
    items: [
      {
        q: "Is the home value really free?",
        a: ["Yes. No cost and no obligation. You get a price range and the nearby sales I based it on."],
      },
      {
        q: "How is this different from an online estimate?",
        a: [
          "Online estimates are an algorithm guessing from public records. I look at what actually sold near you, plus the condition and updates you tell me about, and I send a range with the reasons behind it.",
        ],
      },
      {
        q: "Do I have to list with you?",
        a: [
          "No. Use the number however you want. If you ever want to talk about selling, call or text me at ",
          { text: "{cell}", href: "tel:{cell}" },
          ".",
        ],
      },
    ],
  },
  areas: {
    heading: "Home values by town",
    ozaukee: "Ozaukee County",
    washington: "Washington County",
    townLink: "home values",
    guidesHeading: "Seller guides",
  },
  service: {
    name: "Free home value estimate",
    type: "Home valuation",
    description:
      "An honest price range for your home based on what is actually selling nearby, emailed within 24 hours. No algorithm guess, no pressure.",
  },
  breadcrumb: "Home value",
  form: {
    frameTitle: "Free instant home value estimate",
    poweredBy: "estimate by bndryiq",
    analysis: {
      eyebrow: "Next",
      heading: "Talk to Anthony",
      lead: "about",
      yourHome: "your home",
      tail: ".",
      body: "The instant estimate above is a good range. A personal analysis is better. I look at your specific finishes, recent upgrades, and the condition of comps that the algorithm cannot see, then email you a tighter number plus a strategy if you are considering selling.",
    },
    about: "About",
    fields: {
      address: "Home address",
      addressPlaceholder: "Street, city",
      name: "Name",
      email: "Email",
      phone: "Phone (optional)",
      phoneHint: "Only if you'd like a text follow-up",
      timeframe: "Thinking about selling",
      timeframePrompt: "Pick one",
      notes: "Recent upgrades or notes (optional)",
      notesPlaceholder: "New roof, kitchen reno, anything that affects value.",
      riverReport: "Also send me The River Report, Anthony's monthly market email.",
    },
    buttons: {
      ask: "Ask for my home value",
      talk: "Talk to Anthony",
      sending: "Sending...",
    },
    done: {
      eyebrow: "Sent",
      heading: ["Got it.", "Check your inbox."],
      withEstimate: "I'll personally email you a tighter, more strategic analysis",
      withoutEstimate: "I'll personally email you an honest range",
      forAddress: "for",
      tail: "within 24 hours. If you have a moment, reply to that email with any upgrades or context I should know about.",
      range: "Instant range",
      rangeJoin: "to",
      comps: "comparable sales · by bndryiq",
    },
  },
} satisfies HomeValuePage;
