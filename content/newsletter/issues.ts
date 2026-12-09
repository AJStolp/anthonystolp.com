import type { NewsletterIssues } from "@/content/schema/newsletter-issues";

// Every issue of The River Report, newest first. The /newsletter archive, the sitemap, the confirm
// page and each issue's own page read an issue's title, description and publish date from here.
// Its body, and the day its copy last changed, are in <slug>.ts beside this file.
//
// subject and preheader are the email's, never shown on the site: the inbox's subject line and the
// preview line after it.

export default {
  masthead: { name: "The River Report", issue: "Issue" },
  issues: [
    {
      slug: "2026-12",
      title: "The River Report: December 2026",
      description:
        "Ozaukee sold more homes in October while Washington County prices climbed. Plus the Firemen's Park vote. Anthony Stolp's monthly local market newsletter.",
      datePublished: "2026-11-27",
      subject: "Ozaukee sold more homes in October. Washington County sold fewer.",
      preheader:
        "Plus the county's $2 million Firemen's Park purchase, and what Cedarburg looks like heading into winter.",
    },
  ],
} satisfies NewsletterIssues;
