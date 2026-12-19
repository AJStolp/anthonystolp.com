import type { Metadata } from "next";
import Link from "next/link";
import { ctaProps } from "@/lib/cta";
import raw from "@content/pages/about";
import { Runs } from "@/content/runs";
import { load } from "@/content/load";
import { schema } from "@/content/schema/about";
import { OG_IMAGES } from "@/lib/og";
import {
  BROKERAGE_ID,
  SITE_URL,
  WEBSITE_ID,
  agentCredential,
  agentJsonLd,
  agentSameAs,
  brokerageJsonLd,
} from "@/lib/json-ld";
import { PublicShell } from "@/components/PublicShell";
import { ReviewQuote } from "@/components/ReviewQuote";
import { REVIEWS } from "@/lib/reviews";

// Every word on this page is in content/pages/about.ts (T-211).
const copy = load(schema, raw, "pages/about.ts");
// A call link in the copy, drawn in the page's link style (T-221).
const CALL_LINK = "text-ink underline underline-offset-4";

export const metadata: Metadata = {
  title: copy.seo.title,
  description: copy.seo.description,
  alternates: { canonical: "/about" },
  openGraph: {
    title: copy.seo.shareTitle,
    description: copy.seo.description,
    type: "profile",
    images: OG_IMAGES,
  },
};

const PAGE_URL = `${SITE_URL}/about`;

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    agentJsonLd,
    brokerageJsonLd,
    {
      "@type": "ProfilePage",
      "@id": `${PAGE_URL}#webpage`,
      name: copy.profile.name,
      isPartOf: { "@id": WEBSITE_ID },
      mainEntity: { "@id": `${PAGE_URL}#person` },
      breadcrumb: { "@id": `${PAGE_URL}#breadcrumb` },
    },
    {
      "@type": "Person",
      "@id": `${PAGE_URL}#person`,
      name: agentJsonLd.name,
      jobTitle: "Realtor",
      url: PAGE_URL,
      image: agentJsonLd.image,
      telephone: agentJsonLd.telephone,
      email: agentJsonLd.email,
      worksFor: { "@id": BROKERAGE_ID },
      hasCredential: agentCredential,
      knowsAbout: copy.profile.knowsAbout,
      // TODO: add the Google Business Profile URL to sameAs once it's verified (ContentEngine will send it)
      sameAs: agentSameAs,
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${PAGE_URL}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: copy.breadcrumb, item: PAGE_URL },
      ],
    },
  ],
};

export default function AboutPage() {
  const review = REVIEWS[0];
  return (
    <PublicShell className="min-h-dvh bg-white pt-28 pb-24 text-ink md:pt-36">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <div className="mx-auto max-w-5xl px-6 md:px-12">
        <p className="text-[11px] font-medium uppercase tracking-[0.38em] text-ink-soft/70">
          {copy.eyebrow}
        </p>

        <h1 className="mt-6 font-display text-[clamp(2.25rem,5.5vw,4.5rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-ink">
          {copy.h1}
        </h1>

        <div className="mt-12 grid grid-cols-1 items-start gap-12 md:grid-cols-2">
          <div className="md:order-2">
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-3xl bg-ink">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/anthony-headshot.png"
                alt={copy.photo.alt}
                className="absolute inset-x-0 bottom-0 mx-auto h-full w-auto object-contain object-bottom"
              />
            </div>
            <p className="mt-3 text-[10px] uppercase tracking-[0.28em] text-ink-soft/70">
              {copy.photo.caption}
            </p>
          </div>

          <div className="space-y-6 text-[15px] leading-[1.75] text-ink-soft md:order-1 md:text-[16px]">
            {copy.body.map((p, i) => (
              <p key={i}>
                <Runs runs={p} linkClassName={CALL_LINK} placement="about" />
              </p>
            ))}
          </div>
        </div>

        {review ? (
          <section aria-label={copy.reviewLabel} className="mt-16 border-t border-ink/10 pt-12">
            <ReviewQuote review={review} placement="about" />
          </section>
        ) : null}

        <div className="mt-16 grid grid-cols-1 gap-4 md:grid-cols-2">
          <Link
            href={copy.buttons.homeValue.href}
            {...ctaProps("about.home_value")}
            className="group inline-flex items-center justify-between border border-ink bg-ink px-6 py-5 text-[11px] uppercase tracking-[0.32em] text-white transition-all hover:bg-transparent hover:text-ink"
          >
            <span>
              {copy.buttons.homeValue.text}
            </span>
            <span aria-hidden className="transition-transform group-hover:translate-x-1">
              →
            </span>
          </Link>
          <Link
            href={copy.buttons.note.href}
            {...ctaProps("about.note")}
            className="group inline-flex items-center justify-between border border-ink px-6 py-5 text-[11px] uppercase tracking-[0.32em] text-ink transition-all hover:bg-ink hover:text-white"
          >
            <span>{copy.buttons.note.text}</span>
            <span aria-hidden className="transition-transform group-hover:translate-x-1">
              →
            </span>
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
