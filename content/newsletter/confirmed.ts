import type { NewsletterConfirmedPage } from "@/content/schema/newsletter-confirmed";

export default {
  title: "You're on the list for The River Report",
  h1: "You're on the list.",
  body: {
    lead: "The River Report goes out the first Tuesday of the month. While you're here, ",
    latestIssue: "see the latest issue",
    middle: ", or ",
    homeValue: { text: "get a free home value", href: "/home-value" },
    call: ". Questions? Call or text me at ",
    tail: ".",
  },
} satisfies NewsletterConfirmedPage;
