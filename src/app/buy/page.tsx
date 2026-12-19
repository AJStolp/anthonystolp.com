import type { Metadata } from "next";
import Link from "next/link";
import { ctaProps, linkCtaProps } from "@/lib/cta";
import { GetAlertsLine } from "@/components/GetAlertsLine";
import { ListingAlertCard } from "@/components/ListingAlertCard";
import { ListingSearchLink } from "@/components/ListingSearchLink";
import { ALERT_TOWNS } from "@/lib/alert-towns";
import { agentJsonLd, brokerageJsonLd } from "@/lib/json-ld";
import { COMMUNITIES } from "@/lib/communities";
import { getActiveDirectory } from "@/lib/niche-pages";
import { nichePath } from "@/lib/niche-paths";
import { OG_IMAGES } from "@/lib/og";
import { PublicShell } from "@/components/PublicShell";
import raw from "@content/pages/buy";
import { load } from "@/content/load";
import { schema } from "@/content/schema/buy";

export const revalidate = 3600;

const SITE_URL = "https://anthonystolp.com";

// Every word on this page is in content/pages/buy.ts (T-211).
const copy = load(schema, raw, "pages/buy.ts");

export const metadata: Metadata = {
  title: copy.seo.title,
  description: copy.seo.description,
  alternates: { canonical: "/buy" },
  openGraph: {
    title: copy.seo.shareTitle,
    description: copy.seo.description,
    url: "/buy",
    type: "website",
    images: OG_IMAGES,
  },
  twitter: {
    card: "summary_large_image",
    title: copy.seo.shareTitle,
    description: copy.seo.description,
  },
};

function shortGeo(geo: string | null): string {
  return (geo ?? "").replace(/,\s*WI$/i, "").trim() || "the area";
}

// The homepage's town order, so both pages list the towns the same way. A
// town the homepage does not list goes last, alphabetically.
function townRank(geo: string | null): number {
  const i = COMMUNITIES.findIndex((c) => c.name === shortGeo(geo));
  return i === -1 ? COMMUNITIES.length : i;
}

export default async function BuyPage() {
  const directory = await getActiveDirectory();
  const areas = directory
    .filter((d) => d.intent === "buy")
    .sort(
      (a, b) =>
        townRank(a.geo) - townRank(b.geo) ||
        shortGeo(a.geo).localeCompare(shortGeo(b.geo)),
    );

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
            item: `${SITE_URL}/buy`,
          },
        ],
      },
      agentJsonLd,
      brokerageJsonLd,
      {
        "@type": "FAQPage",
        mainEntity: copy.faq.items.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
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

      <section className="mx-auto flex max-w-3xl flex-col items-start px-6 pt-32 pb-16 md:pt-44 md:pb-24">
        <p className="text-[11px] font-medium uppercase tracking-[0.38em] text-ink-soft/70">
          {copy.eyebrow}
        </p>
        <h1 className="mt-6 font-display text-[clamp(2.5rem,6vw,5rem)] font-semibold leading-[1.02] tracking-[-0.025em] text-ink">
          {copy.h1}
        </h1>
        <p className="mt-8 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
          {copy.intro}
        </p>
        <div className="mt-10">
          <ListingSearchLink
            search="ozaukee-county"
            placement="buy"
            className="inline-flex items-center justify-center border border-ink bg-ink px-8 py-4 text-center text-[12px] uppercase tracking-[0.32em] text-white transition-all hover:bg-transparent hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            {copy.search}
          </ListingSearchLink>
          <GetAlertsLine placement="buy" />
        </div>
      </section>

      {/* "Get alerts" above lands here, on the page's one id="alerts"
          (T-103), with the homepage's town dropdown. */}
      <div className="mx-auto max-w-3xl px-6">
        <div id="alerts" className="w-full scroll-mt-20">
          <ListingAlertCard town="Ozaukee County" towns={ALERT_TOWNS} placement="buy" />
        </div>
      </div>

      {/* Why buy with me */}
      <section className="mx-auto max-w-3xl px-6 py-12">
        <h2 className="font-display text-2xl font-semibold tracking-[-0.01em] text-ink">
          {copy.pillars.heading}
        </h2>
        <div className="mt-8 space-y-8">
          {copy.pillars.items.map((p, i) => (
            <div key={p.title} className="flex gap-5">
              <span className="font-display text-sm font-semibold text-ink-soft/70">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="text-[15px] font-semibold text-ink">
                  {p.title}
                </h3>
                <p className="mt-2 max-w-xl text-[14px] leading-[1.7] text-ink-soft/75">
                  {p.body}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Explore by area */}
      {areas.length > 0 ? (
        <section className="mx-auto max-w-3xl px-6 py-12">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.01em] text-ink">
            {copy.areas.heading}
          </h2>
          <ul className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {areas.map((d) => (
              <li key={d.slug}>
                <Link
                  href={nichePath(d.slug)}
                  {...linkCtaProps("buy", nichePath(d.slug))}
                  className="text-[14px] text-ink-soft/75 underline-offset-4 hover:text-ink hover:underline"
                >
                  {copy.areas.linkPrefix} {shortGeo(d.geo)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-6 py-12 pb-24">
        <h2 className="font-display text-2xl font-semibold tracking-[-0.01em] text-ink">
          {copy.faq.heading}
        </h2>
        <dl className="mt-6 divide-y divide-ink/10 border-t border-ink/10">
          {copy.faq.items.map((f) => (
            <div key={f.q} className="py-6">
              <dt className="text-[15px] font-semibold text-ink">{f.q}</dt>
              <dd className="mt-2 max-w-xl text-[14px] leading-[1.7] text-ink-soft/75">
                {f.a}
              </dd>
            </div>
          ))}
        </dl>
        {/* Many buyers have a home to sell first (T-092). */}
        <p className="mt-10 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
          {copy.sellFirst.lead}{" "}
          <Link
            href={copy.sellFirst.link.href}
            {...ctaProps("buy.sell_first")}
            className="underline underline-offset-4 hover:text-ink"
          >
            {copy.sellFirst.link.text}
          </Link>
          {copy.sellFirst.tail}
        </p>
      </section>
    </PublicShell>
  );
}
