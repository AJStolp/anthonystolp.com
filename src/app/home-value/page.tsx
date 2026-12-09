import type { Metadata } from "next";
import Link from "next/link";
import { Fragment, Suspense } from "react";
import raw from "@content/pages/home-value";
import { Runs } from "@/content/runs";
import { load } from "@/content/load";
import { schema } from "@/content/schema/home-value";
import { runsText } from "@/content/schema/shared";
import { HomeValueFunnel } from "@/components/HomeValueFunnel";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { getAgentProfile } from "@/lib/agent-profile";
import { BNDRYIQ_LIVE } from "@/lib/home-value";
import {
  COMMUNITIES,
  GUIDES,
  WASHINGTON_COMMUNITIES,
  valueHref,
} from "@/lib/communities";
import {
  AGENT_ID,
  SITE_URL,
  WEBSITE_ID,
  agentJsonLd,
  brokerageJsonLd,
} from "@/lib/json-ld";
import { OG_IMAGES } from "@/lib/og";
import { PublicShell } from "@/components/PublicShell";

// Every word on this page and in its form is in content/pages/home-value.ts
// (T-211).
const copy = load(schema, raw, "pages/home-value.ts");
// A call link in the copy, drawn in the page's link style (T-221).
const CALL_LINK = "text-ink underline underline-offset-4";

export const metadata: Metadata = {
  title: copy.seo.title,
  description: copy.seo.description,
  alternates: { canonical: "/home-value" },
  openGraph: {
    title: copy.seo.shareTitle,
    description: copy.seo.description,
    url: "/home-value",
    images: OG_IMAGES,
  },
};

const PAGE_URL = `${SITE_URL}/home-value`;

const CELL = getAgentProfile().mobilePhone;

// The FAQs are rendered on the page and emitted as FAQPage JSON-LD from the
// same list, so the structured data can never say something the page does
// not. Google only allows FAQ markup for questions shown on the page (T-104).
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    agentJsonLd,
    brokerageJsonLd,
    {
      "@type": "WebPage",
      "@id": `${PAGE_URL}#webpage`,
      name: copy.seo.title,
      description: copy.seo.description,
      isPartOf: { "@id": WEBSITE_ID },
      mainEntity: { "@id": `${PAGE_URL}#service` },
      breadcrumb: { "@id": `${PAGE_URL}#breadcrumb` },
    },
    {
      "@type": "Service",
      "@id": `${PAGE_URL}#service`,
      name: copy.service.name,
      serviceType: copy.service.type,
      description: copy.service.description,
      provider: { "@id": AGENT_ID },
      areaServed: [
        "Cedarburg, WI",
        "Mequon, WI",
        "Thiensville, WI",
        "Grafton, WI",
        "Port Washington, WI",
        "Saukville, WI",
        "Ozaukee County, WI",
        "West Bend, WI",
        "Hartford, WI",
        "Germantown, WI",
        "Jackson, WI",
        "Slinger, WI",
      ],
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${PAGE_URL}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: copy.breadcrumb, item: PAGE_URL },
      ],
    },
    {
      "@type": "FAQPage",
      "@id": `${PAGE_URL}#faq`,
      mainEntity: copy.faq.items.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: runsText(f.a) },
      })),
    },
  ],
};

// The heading and intro are rendered here, on the server, so they are in the
// HTML Google fetches. Only the form waits on the browser: it reads an address
// typed elsewhere through useSearchParams, which needs a Suspense boundary.
export default function HomeValuePage() {
  const cell = CELL;
  return (
    <PublicShell className="relative w-full overflow-x-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <section className="relative w-full bg-white pb-32 pt-32 md:pt-40">
        <div className="mx-auto w-full max-w-3xl px-6 md:px-12">
          <p className="text-[11px] font-medium uppercase leading-[1.8] tracking-[0.38em] text-ink-soft/70">
            {copy.eyebrow}
          </p>
          <h1 className="mt-6 font-display text-[clamp(2.5rem,6vw,5rem)] font-semibold leading-[1.02] tracking-[-0.025em] text-ink">
            {copy.h1.map((line, i) => (
              <Fragment key={i}>
                {i > 0 ? <br /> : null}
                {line}
              </Fragment>
            ))}
          </h1>
          <p className="mt-8 max-w-md text-[15px] leading-[1.7] text-ink-soft/80">
            {BNDRYIQ_LIVE ? copy.intro.live : copy.intro.manual}
          </p>
          <p className="mt-4 max-w-md text-[15px] leading-[1.7] text-ink-soft/80">
            <Runs runs={copy.coverage} linkClassName={CALL_LINK} placement="home_value" />
          </p>
          <Suspense fallback={<div className="min-h-[60vh]" aria-hidden />}>
            <HomeValueFunnel cell={cell} copy={copy.form} />
          </Suspense>
        </div>
      </section>
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="relative w-full bg-white pb-24"
      >
        <div className="mx-auto w-full max-w-3xl px-6 md:px-12">
          <h2
            id="faq-heading"
            className="font-display text-2xl font-semibold tracking-[-0.01em] text-ink"
          >
            {copy.faq.heading}
          </h2>
          <div className="mt-6 divide-y divide-ink/10 border-t border-ink/10">
            {copy.faq.items.map((f) => (
              <div key={f.q} className="py-6">
                <h3 className="text-[15px] font-semibold text-ink">{f.q}</h3>
                <p className="mt-2 max-w-xl text-[14px] leading-[1.7] text-ink-soft/75">
                  <Runs runs={f.a} linkClassName={CALL_LINK} placement="home_value" />
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <AreaLinks />
      {/* Below the FAQ, never above the home value form (T-113). */}
      <div className="relative w-full bg-white pb-24">
        <div className="mx-auto w-full max-w-3xl px-6 md:px-12">
          <NewsletterSignup variant="card" placement="home_value" cell={cell} />
        </div>
      </div>
    </PublicShell>
  );
}

const AREA_LINK =
  "text-[15px] text-ink-soft/80 underline underline-offset-4 hover:text-ink";

// Every town and county home value page and every seller guide, in the body
// rather than only the footer, so this hub passes its links on to them
// (T-160). Below the form, like everything else after the FAQ.
function AreaLinks() {
  const counties = [
    { id: "home-values-ozaukee", name: copy.areas.ozaukee, places: COMMUNITIES },
    { id: "home-values-washington", name: copy.areas.washington, places: WASHINGTON_COMMUNITIES },
  ];
  return (
    <section
      id="areas"
      aria-labelledby="areas-heading"
      className="relative w-full bg-white pb-24"
    >
      <div className="mx-auto w-full max-w-3xl px-6 md:px-12">
        <h2
          id="areas-heading"
          className="font-display text-2xl font-semibold tracking-[-0.01em] text-ink"
        >
          {copy.areas.heading}
        </h2>
        {counties.map((county) => (
          <div key={county.id}>
            <h3
              id={county.id}
              className="mt-8 text-[15px] font-semibold text-ink"
            >
              {county.name}
            </h3>
            <ul
              aria-labelledby={county.id}
              className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {county.places.map((c) => (
                <li key={c.slug}>
                  <Link href={valueHref(c.slug)} className={AREA_LINK}>
                    {c.name} {copy.areas.townLink}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <h2
          id="guides-heading"
          className="mt-14 font-display text-2xl font-semibold tracking-[-0.01em] text-ink"
        >
          {copy.areas.guidesHeading}
        </h2>
        <ul aria-labelledby="guides-heading" className="mt-6 space-y-2">
          {GUIDES.map((g) => (
            <li key={g.href}>
              <Link href={g.href} className={AREA_LINK}>
                {g.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
