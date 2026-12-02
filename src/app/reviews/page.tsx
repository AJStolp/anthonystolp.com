import type { Metadata } from "next";
import Link from "next/link";
import { OG_IMAGES } from "@/lib/og";
import { REVIEWS, reviewDate } from "@/lib/reviews";
import { SITE_URL, WEBSITE_ID, agentJsonLd, brokerageJsonLd } from "@/lib/json-ld";
import { PublicShell } from "@/components/PublicShell";

const DESCRIPTION =
  "Reviews of Anthony Stolp from the clients who bought and sold with him, in their own words, each linked to where it was published.";

export const metadata: Metadata = {
  title: "Client Reviews",
  description: DESCRIPTION,
  alternates: { canonical: "/reviews" },
  openGraph: {
    title: "Client Reviews · Anthony Stolp",
    description: DESCRIPTION,
    images: OG_IMAGES,
  },
};

const PAGE_URL = `${SITE_URL}/reviews`;

// No Review or aggregateRating nodes: see src/lib/reviews.ts.
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    agentJsonLd,
    brokerageJsonLd,
    {
      "@type": "WebPage",
      "@id": `${PAGE_URL}#webpage`,
      url: PAGE_URL,
      name: "Client Reviews",
      isPartOf: { "@id": WEBSITE_ID },
      about: { "@id": agentJsonLd["@id"] },
      breadcrumb: { "@id": `${PAGE_URL}#breadcrumb` },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${PAGE_URL}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Reviews", item: PAGE_URL },
      ],
    },
  ],
};

// Every review in src/lib/reviews.ts, whole, newest first. Adding one there
// adds it here.
export default function ReviewsPage() {
  const reviews = [...REVIEWS].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <PublicShell className="min-h-dvh bg-white pt-28 pb-24 text-ink md:pt-36">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <div className="mx-auto max-w-3xl px-6 md:px-12">
        <p className="text-[11px] font-medium uppercase tracking-[0.38em] text-ink-soft/70">
          Reviews
        </p>
        <h1 className="mt-6 font-display text-[clamp(2.25rem,5.5vw,4.5rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-ink">
          What clients say, in their own words.
        </h1>
        <p className="mt-6 text-[15px] leading-[1.75] text-ink-soft md:text-[16px]">
          Each review is shown as the client wrote it, with a link to where it
          was published.
        </p>

        <ul className="mt-16 space-y-16">
          {reviews.map((r) => (
            <li key={r.id}>
              <article id={r.id} className="scroll-mt-28 border-t border-ink/10 pt-10">
                <figure>
                  <blockquote className="space-y-5 font-display text-[clamp(1.25rem,2.2vw,1.5rem)] leading-[1.5] tracking-[-0.01em] text-ink">
                    {r.paragraphs.map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                  </blockquote>
                  <figcaption className="mt-8 text-[15px] leading-[1.7] text-ink-soft">
                    <span className="font-medium text-ink">{r.name}</span>, {r.role}
                    <br />
                    {r.propertySlug ? (
                      <Link
                        href={`/property/${r.propertySlug}`}
                        className="text-ink underline underline-offset-4"
                      >
                        {r.property}
                      </Link>
                    ) : (
                      r.property
                    )}
                    <br />
                    <time dateTime={r.date}>{reviewDate(r.date)}</time>
                  </figcaption>
                </figure>
                <a
                  href={r.source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-6 inline-block text-[14px] text-ink underline underline-offset-4"
                >
                  Read it on {r.source.name}
                </a>
              </article>
            </li>
          ))}
        </ul>
      </div>
    </PublicShell>
  );
}
