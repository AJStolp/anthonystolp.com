import type { Metadata } from "next";
import Link from "next/link";
import { ctaProps, linkCtaProps } from "@/lib/cta";
import raw from "@content/pages/sell";
import { load } from "@/content/load";
import { Runs } from "@/content/runs";
import { runsText } from "@/content/schema/shared";
import { schema } from "@/content/schema/sell";
import { getAgentProfile } from "@/lib/agent-profile";
import { GUIDES } from "@/lib/communities";
import { SITE_URL, agentJsonLd, brokerageJsonLd } from "@/lib/json-ld";
import { OG_IMAGES } from "@/lib/og";
import { telHref } from "@/lib/phone";
import { reviewForProperty } from "@/lib/reviews";
import { PublicShell } from "@/components/PublicShell";
import { ReviewQuote } from "@/components/ReviewQuote";

// Every word on this page is in content/pages/sell.ts (T-207).
const copy = load(schema, raw, "pages/sell.ts");

const CELL = getAgentProfile().mobilePhone;

// An FAQ answer is plain words, or runs when it holds a link (T-278).
const FAQ = copy.faq.items.map((f) => ({ q: f.q, a: typeof f.a === "string" ? [f.a] : f.a }));

// The seller's own review of the sale this page shows as proof (T-176).
const SALE_REVIEW = reviewForProperty("521-alta-loma");

export const metadata: Metadata = {
  title: copy.seo.title,
  description: copy.seo.description,
  alternates: { canonical: "/sell" },
  openGraph: {
    title: copy.seo.shareTitle,
    description: copy.seo.description,
    url: "/sell",
    type: "website",
    images: OG_IMAGES,
  },
  twitter: {
    card: "summary_large_image",
    title: copy.seo.shareTitle,
    description: copy.seo.description,
  },
};

// The FAQs are rendered on the page and emitted as FAQPage JSON-LD from the
// same list, so the structured data never says something the page does not.
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        {
          "@type": "ListItem",
          position: 2,
          name: copy.breadcrumb,
          item: `${SITE_URL}/sell`,
        },
      ],
    },
    agentJsonLd,
    brokerageJsonLd,
    {
      "@type": "FAQPage",
      mainEntity: FAQ.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: runsText(f.a) },
      })),
    },
  ],
};

const H2 = "font-display text-2xl font-semibold tracking-[-0.01em] text-ink";
const TEXT_LINK = "text-[14px] text-ink-soft/75 underline underline-offset-4 hover:text-ink";
const INLINE_LINK = "underline underline-offset-4 hover:text-ink";

// The seller landing page (T-148). It explains how a sale with Anthony runs
// and sends the visitor to the home value form or his phone. It has no form
// of its own: /home-value is the form, and its 24 hour personal range is the
// point, so there is no instant estimate here either.
export default function SellPage() {
  return (
    <PublicShell className="min-h-dvh bg-white text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      {/* Who this is for, and the two ways to start */}
      <section className="mx-auto flex max-w-3xl flex-col items-start px-6 pt-32 pb-16 md:pt-44 md:pb-24">
        <p className="text-[11px] font-medium uppercase tracking-[0.38em] text-ink-soft/70">
          {copy.eyebrow}
        </p>
        <h1 className="mt-6 font-display text-[clamp(2.5rem,6vw,5rem)] font-semibold leading-[1.02] tracking-[-0.025em] text-ink">
          {copy.h1}
        </h1>
        {copy.intro.map((p, i) => (
          <p key={i} className={`${i === 0 ? "mt-8" : "mt-4"} max-w-xl text-[15px] leading-[1.7] text-ink-soft/80`}>
            {p}
          </p>
        ))}
        <div className="mt-10 flex flex-col gap-4 sm:flex-row">
          <Link
            href={copy.primary.href}
            {...ctaProps("sell.primary")}
            className="inline-flex items-center justify-center border border-ink bg-ink px-8 py-4 text-center text-[12px] uppercase tracking-[0.32em] text-white transition-all hover:bg-transparent hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            {copy.primary.text}
          </Link>
          <a
            href={telHref(CELL)}
            data-placement="sell"
            className="inline-flex items-center justify-center border border-ink px-8 py-4 text-center text-[12px] uppercase tracking-[0.32em] text-ink transition-all hover:bg-ink hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            {copy.call}
          </a>
        </div>
      </section>

      {/* How selling with me works */}
      <section className="mx-auto max-w-3xl px-6 py-12">
        <h2 className={H2}>{copy.steps.heading}</h2>
        <ol className="mt-8 space-y-8">
          {copy.steps.items.map((s, i) => (
            <li key={s.title} className="flex gap-5">
              <span
                aria-hidden
                className="font-display text-sm font-semibold text-ink-soft/70"
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="text-[15px] font-semibold text-ink">{s.title}</h3>
                <p className="mt-2 max-w-xl text-[14px] leading-[1.7] text-ink-soft/75">
                  {s.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Selling in Germantown (T-224), drawn once its words are in content/pages/sell.ts */}
      {copy.germantown ? (
        <section className="mx-auto max-w-3xl px-6 py-12">
          <h2 className={H2}>{copy.germantown.heading}</h2>
          <p className="mt-6 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
            <Runs runs={copy.germantown.body} linkClassName={`${INLINE_LINK} whitespace-nowrap`} placement="sell" />
          </p>
          <Link
            href={copy.germantown.button.href}
            {...ctaProps("sell.germantown")}
            className="mt-8 inline-flex min-h-11 w-full items-center justify-center border border-ink px-8 py-4 text-center text-[12px] uppercase tracking-[0.32em] text-ink transition-all hover:bg-ink hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white sm:w-auto"
          >
            {copy.germantown.button.text}
          </Link>
        </section>
      ) : null}

      {/* Proof */}
      <section className="mx-auto max-w-3xl px-6 py-12">
        <h2 className={H2}>{copy.sale.heading}</h2>
        <p className="mt-6 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
          {copy.sale.body}
        </p>
        <p className="mt-4">
          <Link href={copy.sale.link.href} {...ctaProps("sell.sale")} className={TEXT_LINK}>
            {copy.sale.link.text}
          </Link>
        </p>
        {SALE_REVIEW ? (
          <div className="mt-10">
            <ReviewQuote review={SALE_REVIEW} placement="sell" />
          </div>
        ) : null}
      </section>

      {/* Situation guides */}
      <section className="mx-auto max-w-3xl px-6 py-12">
        <h2 id="guides-heading" className={H2}>
          {copy.guides.heading}
        </h2>
        <p className="mt-6 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
          {copy.guides.intro}
        </p>
        <ul aria-labelledby="guides-heading" className="mt-6 space-y-2">
          {GUIDES.map((g) => (
            <li key={g.href}>
              <Link href={g.href} {...linkCtaProps("sell", g.href)} className={TEXT_LINK}>
                {g.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-6 py-12 pb-24">
        <h2 className={H2}>{copy.faq.heading}</h2>
        <dl className="mt-6 divide-y divide-ink/10 border-t border-ink/10">
          {FAQ.map((f) => (
            <div key={f.q} className="py-6">
              <dt className="text-[15px] font-semibold text-ink">{f.q}</dt>
              <dd className="mt-2 max-w-xl text-[14px] leading-[1.7] text-ink-soft/75">
                <Runs runs={f.a} linkClassName={INLINE_LINK} placement="sell" />
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-10 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
          {copy.closing.lead}{" "}
          <Link href={copy.closing.link.href} {...ctaProps("sell.closing")} className={INLINE_LINK}>
            {copy.closing.link.text}
          </Link>
          {copy.closing.tail}
        </p>
      </section>
    </PublicShell>
  );
}
