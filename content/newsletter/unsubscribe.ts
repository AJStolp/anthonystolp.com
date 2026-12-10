import type { UnsubscribePage } from "@/content/schema/unsubscribe";

export default {
  seo: {
    title: "Unsubscribe",
    description: "Unsubscribe from The River Report, Anthony Stolp's monthly email.",
  },
  h1: "Unsubscribe",
  ready:
    "Click the button below and you will no longer receive The River Report from Anthony Stolp. This will not affect anything else.",
  button: "Unsubscribe me",
  missing:
    "This unsubscribe link is missing its details. Please open the link directly from one of our emails, or reply to any email with “unsubscribe” and we will take you off the list.",
} satisfies UnsubscribePage;
