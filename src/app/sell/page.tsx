import type { Metadata } from "next";
import Link from "next/link";
import { getAgentProfile } from "@/lib/agent-profile";
import { GUIDES } from "@/lib/communities";
import { SITE_URL, agentJsonLd, brokerageJsonLd } from "@/lib/json-ld";
import { OG_IMAGES } from "@/lib/og";
import { telHref } from "@/lib/phone";
import { reviewForProperty } from "@/lib/reviews";
import { PublicShell } from "@/components/PublicShell";
import { ReviewQuote } from "@/components/ReviewQuote";

const CELL = getAgentProfile().mobilePhone;

// The seller's own review of the sale this page shows as proof (T-176).
const SALE_REVIEW = reviewForProperty("521-alta-loma");

const DESCRIPTION = `Selling in Cedarburg, Mequon, Grafton or anywhere in Ozaukee County? Honest pricing from local sales within 24 hours, prep, photos, and negotiation. Call or text ${CELL}.`;

export const metadata: Metadata = {
  title: "Sell Your Home in Cedarburg and Ozaukee County",
  description: DESCRIPTION,
  alternates: { canonical: "/sell" },
  openGraph: {
    title: "Sell Your Home in Cedarburg and Ozaukee County · Anthony Stolp",
    description: DESCRIPTION,
    url: "/sell",
    type: "website",
    images: OG_IMAGES,
  },
  twitter: {
    card: "summary_large_image",
    title: "Sell Your Home in Cedarburg and Ozaukee County · Anthony Stolp",
    description: DESCRIPTION,
  },
};

const STEPS = [
  {
    n: "01",
    title: "Honest pricing, within 24 hours",
    body: "I look at what actually sold near you, plus the condition and updates you tell me about, and send you a range with the comparable sales behind it. You see the reasons, not just a figure.",
  },
  {
    n: "02",
    title: "Prep and staging guidance",
    body: "I walk through the house with you and tell you what is worth doing before it goes live and what to leave alone, so you don't spend money that won't come back in the price.",
  },
  {
    n: "03",
    title: "Photography that sells",
    body: "Photos taken to sell the house, because the photos are the first showing every buyer gets.",
  },
  {
    n: "04",
    title: "Listing and showings",
    body: "Your home goes on the MLS, where local agents and their buyers find it. I set up showings around your schedule and pass along what buyers said.",
  },
  {
    n: "05",
    title: "Negotiation",
    body: "When offers come in, I walk you through each one: price, terms, contingencies, and how solid the financing is. I negotiate hard for you and tell you straight when an offer is worth taking.",
  },
  {
    n: "06",
    title: "Closing",
    body: "From accepted offer to closing, I keep the inspection, the appraisal, and every deadline on track, and tell you what comes next before you have to ask.",
  },
];

// Rendered on the page and emitted as FAQPage JSON-LD from the same array, so
// the structured data never says something the page does not. The first two
// are /home-value's answers.
const FAQS = [
  {
    q: "Is the home value really free?",
    a: "Yes. No cost and no obligation. You get a price range and the nearby sales I based it on.",
  },
  {
    q: "Do I have to list with you?",
    a: "No. Use the number however you want. If you ever want to talk about selling, call or text me.",
  },
  {
    q: "What areas do you cover?",
    a: "Ozaukee County first: Cedarburg, Mequon, Thiensville, Grafton, Port Washington, and Saukville. I also help sellers in nearby Washington County towns like West Bend, Hartford, Germantown, Jackson, and Slinger.",
  },
];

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
          name: "Sell a Home",
          item: `${SITE_URL}/sell`,
        },
      ],
    },
    agentJsonLd,
    brokerageJsonLd,
    {
      "@type": "FAQPage",
      mainEntity: FAQS.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ],
};

const H2 = "font-display text-2xl font-semibold tracking-[-0.01em] text-ink";
const TEXT_LINK = "text-[14px] text-ink-soft/75 underline underline-offset-4 hover:text-ink";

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
          Sellers
        </p>
        <h1 className="mt-6 font-display text-[clamp(2.5rem,6vw,5rem)] font-semibold leading-[1.02] tracking-[-0.025em] text-ink">
          Selling a home in Cedarburg, Ozaukee County, or nearby?
        </h1>
        <p className="mt-8 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
          This is for homeowners in Cedarburg, the rest of Ozaukee County, and
          nearby Washington County. You work with me from the first number to
          the closing table, not a call center and not a script.
        </p>
        <p className="mt-4 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
          Start with an honest range for your home, based on what actually
          sold near you, sent within 24 hours. No algorithm guess and no
          pressure to list.
        </p>
        <div className="mt-10 flex flex-col gap-4 sm:flex-row">
          <Link
            href="/home-value"
            className="inline-flex items-center justify-center border border-ink bg-ink px-8 py-4 text-center text-[12px] uppercase tracking-[0.32em] text-white transition-all hover:bg-transparent hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            Get my free home value
          </Link>
          <a
            href={telHref(CELL)}
            data-placement="sell"
            className="inline-flex items-center justify-center border border-ink px-8 py-4 text-center text-[12px] uppercase tracking-[0.32em] text-ink transition-all hover:bg-ink hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            Call or text {CELL}
          </a>
        </div>
      </section>

      {/* How selling with me works */}
      <section className="mx-auto max-w-3xl px-6 py-12">
        <h2 className={H2}>How selling with me works</h2>
        <ol className="mt-8 space-y-8">
          {STEPS.map((s) => (
            <li key={s.n} className="flex gap-5">
              <span
                aria-hidden
                className="font-display text-sm font-semibold text-ink-soft/70"
              >
                {s.n}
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

      {/* Proof */}
      <section className="mx-auto max-w-3xl px-6 py-12">
        <h2 className={H2}>A recent sale</h2>
        <p className="mt-6 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
          521 Alta Loma Dr, a 3 bedroom ranch in Thiensville, went live on a
          Thursday and had an accepted offer by Sunday.
        </p>
        <p className="mt-4">
          <Link href="/property/521-alta-loma" className={TEXT_LINK}>
            See the 521 Alta Loma sale
          </Link>
        </p>
        {SALE_REVIEW ? (
          <div className="mt-10">
            <ReviewQuote review={SALE_REVIEW} />
          </div>
        ) : null}
      </section>

      {/* Situation guides */}
      <section className="mx-auto max-w-3xl px-6 py-12">
        <h2 id="guides-heading" className={H2}>
          When there&apos;s more going on than the house
        </h2>
        <p className="mt-6 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
          These guides walk through how each of these sales works in
          Wisconsin.
        </p>
        <ul aria-labelledby="guides-heading" className="mt-6 space-y-2">
          {GUIDES.map((g) => (
            <li key={g.href}>
              <Link href={g.href} className={TEXT_LINK}>
                {g.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-6 py-12 pb-24">
        <h2 className={H2}>Seller questions, answered</h2>
        <dl className="mt-6 divide-y divide-ink/10 border-t border-ink/10">
          {FAQS.map((f) => (
            <div key={f.q} className="py-6">
              <dt className="text-[15px] font-semibold text-ink">{f.q}</dt>
              <dd className="mt-2 max-w-xl text-[14px] leading-[1.7] text-ink-soft/75">
                {f.a}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-10 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
          Ready for a number?{" "}
          <Link href="/home-value" className="underline underline-offset-4 hover:text-ink">
            Get my free home value
          </Link>
          , personally prepared within 24 hours.
        </p>
      </section>
    </PublicShell>
  );
}
