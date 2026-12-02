import type { Metadata } from "next";
import Link from "next/link";
import { NewsletterIssueBody } from "@/components/NewsletterIssueBody";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { getAgentProfile } from "@/lib/agent-profile";
import { AGENT_ID, SITE_URL } from "@/lib/json-ld";
import { getNewsletterIssue, newsletterIssuePath } from "@/lib/newsletter-issues";
import { OG_IMAGES } from "@/lib/og";
import { PublicShell } from "@/components/PublicShell";
import { ISSUE_BODY } from "./content";

// Issue 1 of The River Report, the archive copy. Its words are in ./content.ts,
// which the email draws from too (T-115). The subject, the preheader and each
// subscriber's zip section belong to the email and are not on this page.
//
// Title, description and dates come from this issue's entry in the issue list.
const ISSUE = getNewsletterIssue("2026-12");
const PATH = newsletterIssuePath(ISSUE.slug);
const PAGE_URL = `${SITE_URL}${PATH}`;
// The layout appends " · Anthony Stolp".
const TITLE = ISSUE.title;
const DESCRIPTION = ISSUE.description;
const PUBLISHED = ISSUE.datePublished;
const CONTENT_DATE = ISSUE.dateModified;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "article",
    url: PATH,
    publishedTime: PUBLISHED,
    modifiedTime: CONTENT_DATE,
    images: OG_IMAGES,
  },
};

// The author is a reference to the one agent entity the other pages define in
// full (src/lib/json-ld.ts), not a second copy of it.
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Article",
      "@id": `${PAGE_URL}#article`,
      headline: TITLE,
      description: DESCRIPTION,
      datePublished: PUBLISHED,
      dateModified: CONTENT_DATE,
      author: { "@type": "RealEstateAgent", "@id": AGENT_ID },
      about: [
        { "@type": "AdministrativeArea", name: "Ozaukee County, WI" },
        { "@type": "AdministrativeArea", name: "Washington County, WI" },
      ],
      mainEntityOfPage: PAGE_URL,
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${PAGE_URL}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Newsletter", item: `${SITE_URL}/newsletter` },
        { "@type": "ListItem", position: 3, name: "December 2026", item: PAGE_URL },
      ],
    },
  ],
};

export default function RiverReportDecember2026Page() {
  const cell = getAgentProfile().mobilePhone;
  return (
    <PublicShell className="min-h-dvh bg-white text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <article className="mx-auto max-w-2xl px-6 pt-32 pb-24 md:pt-44">
        <p className="text-[11px] uppercase tracking-[0.28em] text-ink/65">
          <Link href="/newsletter" className="hover:underline underline-offset-4">
            The River Report
          </Link>
          , Issue {ISSUE_BODY.number}
        </p>
        <h1 className="mt-4 font-display text-[clamp(2.25rem,5.5vw,4rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-ink">
          {TITLE}
        </h1>

        <div className="mt-10 space-y-5 text-[15px] leading-[1.75] text-ink-soft md:text-[16px]">
          <NewsletterIssueBody blocks={ISSUE_BODY.blocks(cell)} />
        </div>

        <div className="mt-16">
          <NewsletterSignup variant="card" placement="newsletter_issue" cell={cell} />
        </div>
      </article>
    </PublicShell>
  );
}
