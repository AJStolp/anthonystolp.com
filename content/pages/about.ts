import type { AboutPage } from "@/content/schema/about";

export default {
  updated: "2026-12-15",
  seo: {
    title: "About · Cedarburg Realtor",
    shareTitle: "About Anthony Stolp · Cedarburg Realtor",
    description:
      "Hi, I'm Anthony Stolp, a Cedarburg Realtor. I've lived in Cedarburg for more than 30 years. I help buyers and sellers nearby. Call or text {cell}.",
  },
  eyebrow: "About",
  h1: "Hi, I'm Anthony. I've lived in Cedarburg for more than 30 years.",
  photo: {
    alt: "Anthony Stolp, Cedarburg Realtor",
    caption: "Anthony Stolp · Cedarburg, WI · WI #{license}",
  },
  body: [
    [
      "I'm a Realtor with {brokerage}, and I work out of the team's office in Germantown. But Cedarburg is home. I spend most of my time there and in the towns around it, like Thiensville, Mequon, Grafton, Port Washington, and Saukville. I also help folks over in Washington County, in West Bend, Hartford, Germantown, Jackson, and Slinger.",
    ],
    [
      "When you work with me, you work with me. I'm the one you'll hear from, from our first conversation all the way to closing. And when a question comes up that deserves a second opinion, I have a team of top agents I can lean on. So you get one person who knows your situation, with good people right behind me.",
    ],
    [
      "Mostly, I just try to be straight with people. If you want to know what your home is worth, I'll put together a real range myself, with the reasons behind it, and send it to you within 24 hours. If we're walking through a house together, I'll tell you what's wrong with it before I tell you what's right. And if I think the timing or the price isn't right, I'll say so.",
    ],
    [
      "I built this site to be actually useful, the kind of thing I'd want if I were buying or selling. You can ask me for a ",
      { text: "free home value", href: "/home-value" },
      ", and I'll prepare it myself within 24 hours. You can sign up for new listing alerts, so you hear about homes in your town when they hit the market. And if you'd like to see how things went for someone else, you can ",
      { text: "read what my clients have said", href: "/reviews" },
      ".",
    ],
    [
      "Whether you're ",
      { text: "thinking about selling", href: "/sell" },
      ", ",
      { text: "looking for a place to buy", href: "/buy" },
      ", or just wondering what's possible, I'd love to hear from you. No pressure, and no sales pitch. Just a friendly conversation about what you're hoping to do.",
    ],
    [
      "Call or text me at ",
      { text: "{cell}", href: "tel:{cell}" },
      ", or ",
      { text: "send me a note", href: "/#contact" },
      ". Talk soon.",
    ],
  ],
  reviewLabel: "A client review",
  buttons: {
    homeValue: { text: "Get my free home value", href: "/home-value" },
    note: { text: "Send me a note", href: "/#contact" },
  },
  profile: {
    name: "About Anthony Stolp",
    knowsAbout: [
      "Cedarburg real estate",
      "Ozaukee County real estate",
      "Washington County real estate",
      "Home pricing",
      "Buyer representation",
      "Seller representation",
    ],
  },
  breadcrumb: "About",
} satisfies AboutPage;
