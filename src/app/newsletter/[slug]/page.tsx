import type { Metadata } from "next";
import Link from "next/link";
import { ctaProps } from "@/lib/cta";
import { notFound } from "next/navigation";
import rawArchive from "@content/newsletter/archive";
import { load } from "@/content/load";
import { schema as archiveSchema } from "@/content/schema/newsletter-archive";
import { NewsletterIssueBody } from "@/components/NewsletterIssueBody";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { getAgentProfile } from "@/lib/agent-profile";
import { AGENT_ID, SITE_URL } from "@/lib/json-ld";
import {
  NEWSLETTER_ISSUES,
  NEWSLETTER_MASTHEAD,
  getNewsletterIssueBody,
  newsletterIssuePath,
} from "@/lib/newsletter-issues";
import { OG_IMAGES } from "@/lib/og";
import { PublicShell } from "@/components/PublicShell";

// A River Report issue, the archive copy (T-132). Its words are in
// content/newsletter/<slug>.ts, which its email draws from too (T-115, T-210).
// The subject, the preheader and each subscriber's zip section belong to the
// email and are not on this page. Title, description and dates are the issue's
// entry in content/newsletter/issues.ts. Every issue is built at build time,
// and a month with no issue is a 404.

type Params = Promise<{ slug: string }>;

export const dynamicParams = false;

export function generateStaticParams() {
  return NEWSLETTER_ISSUES.map(({ slug }) => ({ slug }));
}

const archive = load(archiveSchema, rawArchive, "newsletter/archive.ts");

function issueFor(slug: string) {
  const issue = NEWSLETTER_ISSUES.find((i) => i.slug === slug);
  const body = getNewsletterIssueBody(slug);
  if (!issue || !body) notFound();
  return { issue, body };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { issue } = issueFor((await params).slug);
  const path = newsletterIssuePath(issue.slug);
  // The layout appends " · Anthony Stolp".
  return {
    title: issue.title,
    description: issue.description,
    alternates: { canonical: path },
    openGraph: {
      title: issue.title,
      description: issue.description,
      type: "article",
      url: path,
      publishedTime: issue.datePublished,
      modifiedTime: issue.dateModified,
      images: OG_IMAGES,
    },
  };
}

export default async function NewsletterIssuePage({ params }: { params: Params }) {
  const { issue, body } = issueFor((await params).slug);
  const pageUrl = `${SITE_URL}${newsletterIssuePath(issue.slug)}`;
  const cell = getAgentProfile().mobilePhone;

  // The author is a reference to the one agent entity the other pages define in
  // full (src/lib/json-ld.ts), not a second copy of it.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${pageUrl}#article`,
        headline: issue.title,
        description: issue.description,
        datePublished: issue.datePublished,
        dateModified: issue.dateModified,
        author: { "@type": "RealEstateAgent", "@id": AGENT_ID },
        about: body.about.map((name) => ({ "@type": "AdministrativeArea", name })),
        mainEntityOfPage: pageUrl,
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: archive.breadcrumb, item: `${SITE_URL}/newsletter` },
          { "@type": "ListItem", position: 3, name: body.breadcrumb, item: pageUrl },
        ],
      },
    ],
  };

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
          <Link href="/newsletter" {...ctaProps("river_report.archive")} className="hover:underline underline-offset-4">
            {NEWSLETTER_MASTHEAD.name}
          </Link>
          , {NEWSLETTER_MASTHEAD.issue} {body.number}
        </p>
        <h1 className="mt-4 font-display text-[clamp(2.25rem,5.5vw,4rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-ink">
          {issue.title}
        </h1>

        <div className="mt-10 space-y-5 text-[15px] leading-[1.75] text-ink-soft md:text-[16px]">
          <NewsletterIssueBody blocks={body.blocks} />
        </div>

        <div className="mt-16">
          <NewsletterSignup variant="card" placement="newsletter_issue" cell={cell} />
        </div>
      </article>
    </PublicShell>
  );
}
