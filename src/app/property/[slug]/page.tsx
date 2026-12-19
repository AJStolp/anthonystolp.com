import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicBySlug, getPublicPages, SOLD_STATUSES } from "@/lib/properties";
import { PropertySignInForm } from "@/components/PropertySignInForm";
import { PropertyPhoto } from "@/components/PropertyPhoto";
import { SaveHomeForm } from "@/components/SaveHomeForm";
import { getAgentProfile } from "@/lib/agent-profile";
import { smsHref, telHref } from "@/lib/phone";
import { ctaProps } from "@/lib/cta";
import { PublicShell } from "@/components/PublicShell";
import { ReviewQuote } from "@/components/ReviewQuote";
import { reviewForProperty } from "@/lib/reviews";
import raw from "@content/templates/property";
import { load } from "@/content/load";
import { schema } from "@/content/schema/template-property";
import { fillSlots } from "@/content/slots";

// The template's own words are in content/templates/property.ts (T-213). The
// address, price, story and photos are the listing's, from the admin.
const copy = load(schema, raw, "templates/property.ts");

// Public property page: showcase + open-house sign-in. ISR so edits (price,
// status, open-house time) refresh without a redeploy.
export const revalidate = 300;

type RouteParams = Promise<{ slug: string }>;

// The description as one line of at most `max` chars, for the meta tag. It
// ends on the last whole sentence that fits, and only when no sentence fits
// does it cut on a word with an ellipsis.
function metaDescription(s: string, max: number): string {
  const flat = s.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const sentenceEnd = cut.lastIndexOf(". ");
  if (sentenceEnd > 0) return cut.slice(0, sentenceEnd + 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 0 ? lastSpace : max).trimEnd()}…`;
}

export async function generateStaticParams() {
  const pages = await getPublicPages();
  return pages.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: RouteParams;
}): Promise<Metadata> {
  const { slug } = await params;
  const p = await getPublicBySlug(slug);
  if (!p) return { title: copy.notFound };
  const sold = SOLD_STATUSES.includes(p.status);
  const title = `${p.address} | ${sold ? STATUS_LABEL[p.status] : copy.openHouseTitle}`;
  const loc = [p.city, p.state].filter(Boolean).join(", ");
  const bedsBaths = [
    p.beds != null ? fillSlots(copy.beds, { count: `${p.beds}` }) : null,
    p.baths != null ? fillSlots(copy.baths, { count: `${p.baths}` }) : null,
  ]
    .filter(Boolean)
    .join(", ");
  const description = p.description
    ? metaDescription(p.description, 160)
    : `${p.address}${loc ? `, ${loc}` : ""}.${bedsBaths ? ` ${bedsBaths}.` : ""} ${
        sold ? copy.description.sold : copy.description.open
      }`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: p.photo_url ? [{ url: p.photo_url, alt: p.address }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    alternates: { canonical: `/property/${slug}` },
  };
}

function formatPrice(n: number | null): string | null {
  if (n == null) return null;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

const CENTRAL = "America/Chicago";

function fmtDate(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: CENTRAL,
  }).format(d);
}

function fmtTime(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: CENTRAL,
  }).format(d);
}

// "Saturday, August 1, 10:00 AM to 11:30 AM" (or just the start when no end).
function formatOpenHouse(
  startIso: string | null,
  endIso: string | null,
): string | null {
  if (!startIso) return null;
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return null;

  const base = `${fmtDate(start)}, ${fmtTime(start)}`;
  if (endIso) {
    const end = new Date(endIso);
    if (!Number.isNaN(end.getTime())) return `${base} to ${fmtTime(end)}`;
  }
  return base;
}

const STATUS_LABEL: Record<string, string> = copy.status;

export default async function PropertyPage({
  params,
}: {
  params: RouteParams;
}) {
  const { slug } = await params;
  const p = await getPublicBySlug(slug);
  if (!p) notFound();

  const price = formatPrice(p.price);
  // Pending/sold listings are no longer available: the open house is moot and
  // the price is history, so it gets labelled rather than shown bare.
  const sold = SOLD_STATUSES.includes(p.status);
  const openHouse = sold
    ? null
    : formatOpenHouse(p.open_house_at, p.open_house_end);
  const locality = [p.city, p.state].filter(Boolean).join(", ");
  const review = reviewForProperty(p.slug);
  const stats = (
    [
      p.beds != null ? { label: copy.stats.beds, value: String(p.beds) } : null,
      p.baths != null ? { label: copy.stats.baths, value: String(p.baths) } : null,
      p.sqft != null
        ? { label: copy.stats.sqft, value: p.sqft.toLocaleString("en-US") }
        : null,
    ] as ({ label: string; value: string } | null)[]
  ).filter((s): s is { label: string; value: string } => s !== null);

  // Financing partner: use the property's own lender if it sets one, otherwise
  // fall back to the agent's default preferred lender so every listing shows one.
  const dl = getAgentProfile(p.agent_id).preferredLender;
  const lender = p.lender_name
    ? {
        name: p.lender_name,
        photoUrl: p.lender_photo_url,
        contact: p.lender_contact,
        applyUrl: null as string | null,
      }
    : {
        name: dl.name,
        photoUrl: null as string | null,
        contact: fillSlots(copy.lender.contact, {
          title: dl.title,
          company: dl.company,
          nmls: dl.nmls,
          phone: dl.phone,
        }),
        applyUrl: dl.applyUrl,
      };

  // Listing structured data: Residence + Offer (price) + Event (open house).
  const SITE = "https://anthonystolp.com";
  const propUrl = `${SITE}/property/${p.slug}`;
  const photoAbs = p.photo_url
    ? p.photo_url.startsWith("http")
      ? p.photo_url
      : `${SITE}${p.photo_url}`
    : undefined;
  const postalAddress = {
    "@type": "PostalAddress",
    streetAddress: p.address,
    addressLocality: p.city ?? undefined,
    addressRegion: p.state ?? undefined,
    postalCode: p.postal_code ?? undefined,
    addressCountry: "US",
  };
  const graph: Record<string, unknown>[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE },
        { "@type": "ListItem", position: 2, name: p.address, item: propUrl },
      ],
    },
    {
      "@type": "SingleFamilyResidence",
      name: p.address,
      url: propUrl,
      ...(photoAbs ? { image: photoAbs } : {}),
      address: postalAddress,
      ...(p.beds != null ? { numberOfBedrooms: p.beds } : {}),
      ...(p.baths != null ? { numberOfBathroomsTotal: p.baths } : {}),
      ...(p.sqft != null
        ? {
            floorSize: {
              "@type": "QuantitativeValue",
              value: p.sqft,
              unitText: "sqft",
            },
          }
        : {}),
      ...(p.price != null
        ? {
            offers: {
              "@type": "Offer",
              price: p.price,
              priceCurrency: "USD",
              availability: sold
                ? "https://schema.org/SoldOut"
                : "https://schema.org/InStock",
            },
          }
        : {}),
    },
  ];
  if (p.open_house_at && !sold) {
    graph.push({
      "@type": "Event",
      name: fillSlots(copy.openHouseEvent, { address: p.address }),
      startDate: p.open_house_at,
      ...(p.open_house_end ? { endDate: p.open_house_end } : {}),
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: { "@type": "Place", name: p.address, address: postalAddress },
    });
  }
  const jsonLd = { "@context": "https://schema.org", "@graph": graph };

  return (
    <>
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
      }}
    />
    {/* pt-20 clears the fixed Nav (about 68px tall on mobile, 76px from md)
        so it does not cover the top of the photo or the status badge. */}
    <PublicShell className="min-h-screen bg-white pt-20 text-ink">
      {/* Hero photo */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-ink/5 md:aspect-[21/9]">
        {p.photo_url ? (
          <PropertyPhoto
            src={p.photo_url}
            alt={p.address}
            sizes="100vw"
            eager
            className="object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-ink/30">
            <span className="text-[11px] uppercase tracking-[0.32em]">
              {copy.noPhoto}
            </span>
          </div>
        )}
        <span className="absolute left-6 top-6 bg-ink px-4 py-2 text-[11px] font-medium uppercase tracking-[0.28em] text-white">
          {STATUS_LABEL[p.status] ?? p.status}
        </span>
      </div>

      <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-16 px-6 py-16 md:grid-cols-12 md:px-12 md:py-24">
        {/* Details */}
        <div className="md:col-span-7">
          <h1 className="font-display text-[clamp(2.25rem,4.5vw,3.75rem)] font-semibold leading-[1.04] tracking-[-0.025em]">
            {p.address}
          </h1>
          {locality && (
            <p className="mt-3 text-[15px] uppercase tracking-[0.28em] text-ink/65">
              {locality}
            </p>
          )}

          {price && (
            <div className="mt-8">
              {sold && (
                <p className="text-[11px] uppercase tracking-[0.28em] text-ink/65">
                  {copy.listPrice}
                </p>
              )}
              <p
                className={`font-display text-4xl font-semibold tracking-[-0.02em] ${sold ? "mt-2" : ""}`}
              >
                {price}
              </p>
            </div>
          )}

          <TourLine
            cell={getAgentProfile(p.agent_id).mobilePhone}
            slug={p.slug}
            address={p.address}
            sold={sold}
          />

          {stats.length > 0 && (
            <dl className="mt-10 flex flex-wrap gap-x-12 gap-y-6 border-t border-ink/10 pt-8">
              {stats.map((s) => (
                <div key={s.label}>
                  <dt className="text-[11px] uppercase tracking-[0.28em] text-ink/65">
                    {s.label}
                  </dt>
                  <dd className="mt-2 font-display text-2xl font-semibold">
                    {s.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {openHouse && (
            <div className="mt-10 border-l-2 border-accent-soft pl-5">
              <p className="text-[11px] uppercase tracking-[0.28em] text-ink/65">
                {copy.openHouse}
              </p>
              <p className="mt-2 text-lg font-medium">{openHouse}</p>
            </div>
          )}

          {p.description && (
            <div className="mt-12 max-w-2xl whitespace-pre-line text-[16px] leading-[1.8] text-ink/80">
              {p.description}
            </div>
          )}

          {/* What the client said about this sale, right after the story of it. */}
          {review && (
            <section aria-label={fillSlots(copy.reviewLabel, { role: review.role.toLowerCase() })} className="mt-12 max-w-2xl border-l-2 border-accent-soft pl-6">
              <ReviewQuote review={review} placement="property" />
            </section>
          )}

          <div className="mt-12 flex items-center gap-5 border-t border-ink/10 pt-8">
            {lender.photoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={lender.photoUrl}
                alt={lender.name}
                className="h-16 w-16 rounded-full object-cover"
              />
            )}
            <div>
              <p className="text-[11px] uppercase tracking-[0.28em] text-ink/65">
                {copy.lender.heading}
              </p>
              <p className="mt-1 text-lg font-medium">{lender.name}</p>
              {lender.contact && (
                <p className="text-[14px] text-ink/65">{lender.contact}</p>
              )}
              {lender.applyUrl && (
                <a
                  href={lender.applyUrl}
                  {...ctaProps("property.lender_apply")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.24em] text-ink/70 underline underline-offset-4 transition-colors hover:text-ink"
                >
                  {copy.lender.apply}
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Sign-in, or a sell CTA once the listing is off the market. The QR
            codes and NFC cards keep pointing here, so the page has to keep
            asking for something. */}
        <div className="md:col-span-5">
          {/* top-24 keeps the panel below the Nav when it slides back in on
              scroll up. */}
          <div className="md:sticky md:top-24">
            {sold ? (
              <div className="border border-white/15 bg-ink p-8 text-white md:p-10">
                <p className="text-[11px] uppercase tracking-[0.28em] text-white/50">
                  {copy.sold.eyebrow}
                </p>
                <p className="mt-4 font-display text-2xl font-semibold leading-[1.2] tracking-[-0.02em]">
                  {copy.sold.heading}
                </p>
                <p className="mt-5 text-[15px] leading-[1.7] text-white/70">
                  {copy.sold.body}
                </p>
                <Link
                  href={`/home-value?utm_source=property&utm_campaign=${p.slug}`}
                  {...ctaProps("property.sell_cta")}
                  className="group mt-8 inline-flex items-center justify-center gap-3 border border-white/40 px-7 py-4 text-[11px] uppercase tracking-[0.32em] text-white transition-all hover:border-white hover:bg-white hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
                >
                  {copy.sold.cta}
                  <span
                    aria-hidden
                    className="transition-transform group-hover:translate-x-1"
                  >
                    →
                  </span>
                </Link>
              </div>
            ) : (
              <PropertySignInForm propertySlug={p.slug} />
            )}
            <SaveHomeForm
              slug={p.slug}
              address={p.address}
              status={p.status}
              variant={sold ? "similar" : "save"}
            />
          </div>
        </div>
      </div>
    </PublicShell>
    </>
  );
}

// Anthony's own line, first among the ways to reach someone on a listing
// (T-078). A home on the market offers a tour; a pending or sold one asks
// about selling. ContactClickTracking reports the taps as call_click and
// text_click with this placement and the property's slug. The words name
// {cell}, the profile's; the links dial the listing agent's `cell`. The site
// has one agent, so the two are the same number.
function TourLine({
  cell,
  slug,
  address,
  sold,
}: {
  cell: string;
  slug: string;
  address: string;
  sold: boolean;
}) {
  const placement = sold ? "property_sell" : "property_tour";
  const smsBody = fillSlots(sold ? copy.tour.soldMessage : copy.tour.openMessage, { address });
  const button =
    "inline-flex min-h-11 items-center justify-center border border-ink px-6 py-3 text-[12px] uppercase tracking-[0.28em] text-ink transition-all hover:bg-ink hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white";
  return (
    <div className="mt-8">
      <p className="text-[16px] font-medium text-ink">
        {sold ? copy.tour.sold : copy.tour.open}
      </p>
      <div className="mt-4 flex gap-3">
        <a
          href={telHref(cell)}
          data-placement={placement}
          data-property-slug={slug}
          aria-label={copy.tour.callLabel}
          className={button}
        >
          {copy.tour.call}
        </a>
        <a
          href={smsHref(cell, smsBody)}
          data-placement={placement}
          data-property-slug={slug}
          aria-label={copy.tour.textLabel}
          className={button}
        >
          {copy.tour.text}
        </a>
      </div>
    </div>
  );
}
