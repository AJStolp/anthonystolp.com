import type { NewsletterSignupCopy } from "@/content/schema/newsletter-signup";

// The River Report signup: the card on the homepage, /home-value, the blog and the newsletter pages,
// and the one line row in the site footer.

export default {
  errors: {
    email: "That email doesn't look right. Mind checking it?",
    consent: "Check the box so I know it's OK to email you.",
    server: "Something went wrong on my end. Try again, or text me at {cell}.",
  },
  // What a button says while the signup is on its way.
  sending: "Sending",
  card: {
    eyebrow: "Monthly newsletter",
    heading: "The River Report",
    intro:
      "Once a month I send a short email on what's actually happening in Ozaukee and Washington County real estate. A little local news and the numbers that matter. Pick Cedarburg (53012) or Grafton (53024) for a quick monthly read on your zip code. Every number has a source. No daily blasts, no sales pitch.",
    sentHeading: "Almost done. Check your email.",
    sentBefore: "I just sent a confirm link to ",
    sentAfter: ". Click it and you're on the list. The River Report goes out the first Tuesday of the month.",
    sentHelp: "Don't see it? Check promotions or spam, or text me at {cell}.",
    email: "Email",
    firstName: "First name (optional)",
    zip: "Your zip (optional)",
    zipPlaceholder: "Pick a zip for your local numbers",
    consent: [
      "Send me The River Report once a month. I agree to the ",
      { text: "Terms", href: "/terms" },
      " and ",
      { text: "Privacy Policy", href: "/privacy" },
      ". Unsubscribe any time.",
    ],
    button: "Send me The River Report",
    // Under the card on the blog: text or call Anthony for what a street's homes sold for.
    street: {
      heading: "Curious what your neighbors sold for?",
      body: "Text me your street and I'll send what nearby homes sold for. No forms, no spam, just the numbers.",
      text: "Text me your street",
      call: "Call {cell}",
      homeValue: [
        "Or get a ",
        { text: "free home value", href: "/home-value" },
        ", personally prepared within 24 hours.",
      ],
    },
  },
  compact: {
    heading: "The River Report: Ozaukee and Washington County real estate, once a month.",
    sent: "Check your email for a confirm link.",
    email: "Email",
    placeholder: "Your email",
    button: "Sign up",
    consent: [
      "Send me the monthly newsletter. ",
      { text: "Terms", href: "/terms" },
      " and ",
      { text: "Privacy", href: "/privacy" },
      ". Unsubscribe any time.",
    ],
  },
} satisfies NewsletterSignupCopy;
