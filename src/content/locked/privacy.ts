import type { LegalPage } from "@/content/schema/legal";

export default {
  updated: "2026-11-20",
  seo: {
    title: "Privacy Policy",
    description:
      "How Anthony Stolp Real Estate collects, uses, and protects the personal information you share through anthonystolp.com and its contact and home-value forms.",
    shareTitle: "Privacy Policy · Anthony Stolp",
    shareDescription: "How Anthony Stolp Real Estate collects, uses, and protects your personal information.",
  },
  h1: "Privacy Policy",
  lastUpdated: "Last updated:",
  sections: [
    {
      heading: "Who we are",
      body: [
        {
          p: [
            "Anthony Stolp is a licensed real estate agent in the State of Wisconsin (License #114204-94), affiliated with ExSell Experts | Epique Realty in Germantown, WI (“we,” “us,” or “our”). This Privacy Policy explains what information we collect through anthonystolp.com (the “Site”) and how we use it.",
          ],
        },
      ],
    },
    {
      heading: "Information we collect",
      body: [
        {
          p: [
            "When you submit a form on this site (the contact form, the monthly market report signup, a listing alert request, or an open house sign in), we collect information you voluntarily provide, including:",
          ],
        },
        {
          list: [
            "Name",
            "Email address",
            "Phone number (optional)",
            "Your stated intent (buy, sell, both, or exploring)",
            "Any message you choose to share",
            "Your zip code and home search timeframe, if you provide them",
          ],
        },
        {
          p: [
            "We may also automatically collect basic technical information through standard web logs (IP address, browser type, page visits) for security and analytics purposes.",
          ],
        },
      ],
    },
    {
      heading: "How we use your information",
      body: [
        { p: ["We use your information to:"] },
        {
          list: [
            "Respond to your inquiry about real estate services",
            "Schedule appointments, showings, or consultations",
            "Send you information about properties or market updates relevant to your inquiry",
            "Comply with legal and regulatory requirements",
          ],
        },
        { p: ["We will not sell your personal information to third parties."] },
      ],
    },
    {
      heading: "How we share your information",
      body: [
        { p: ["We may share your information with:"] },
        {
          list: [
            "Our brokerage (Epique Realty) for compliance and supervisory purposes",
            "Service providers who help us operate the website, email, and CRM systems (e.g., Supabase, Resend) under confidentiality obligations",
            "Government authorities if required by law",
          ],
        },
      ],
    },
    {
      heading: "SMS / Text Messaging",
      body: [
        {
          p: [
            "If you opt in to receive text messages by checking the SMS consent box on one of our forms, you may receive messages from Anthony Stolp regarding real estate services, property inquiries, scheduling, and related communications.",
          ],
        },
        {
          list: [
            "Message frequency varies.",
            "Message and data rates may apply.",
            "You can opt out of SMS messages at any time by replying STOP to any message we send.",
            "Reply HELP for assistance.",
          ],
        },
        { bold: "Text messaging originator opt-in data and consent will not be shared with any third parties." },
      ],
    },
    {
      heading: "Cookies and analytics",
      body: [
        {
          p: [
            "This website may use cookies and similar technologies to remember your preferences and analyze how visitors use the Site. You can disable cookies in your browser settings; some Site features may not work without them.",
          ],
        },
      ],
    },
    {
      heading: "Your rights",
      body: [
        {
          p: [
            "You may request access to, correction of, or deletion of your personal information by emailing ",
            { text: "anthony@exsellexperts.com", href: "mailto:anthony@exsellexperts.com" },
            ". We'll respond within a reasonable time and as required by applicable law.",
          ],
        },
      ],
    },
    {
      heading: "Children's privacy",
      body: [
        {
          p: [
            "This website is not intended for children under 13. We do not knowingly collect personal information from children.",
          ],
        },
      ],
    },
    {
      heading: "Changes to this policy",
      body: [
        {
          p: [
            "We may update this Privacy Policy from time to time. The “Last updated” date at the top reflects the most recent changes.",
          ],
        },
      ],
    },
    {
      heading: "Contact",
      body: [
        {
          p: [
            "Questions about this Privacy Policy? Email ",
            { text: "anthony@exsellexperts.com", href: "mailto:anthony@exsellexperts.com" },
            " or call or text me at (262) 483-7932. Office: (262) 885-3310.",
          ],
        },
      ],
    },
  ],
} satisfies LegalPage;
