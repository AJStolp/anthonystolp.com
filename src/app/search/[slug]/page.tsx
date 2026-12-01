import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { NicheCTA } from "@/components/NicheCTA";
import { ListingAlertCard } from "@/components/ListingAlertCard";
import { TownPageTiles } from "@/components/TownTiles";
import { townSearchForSlug } from "@/lib/listing-search";
import {
  getActiveBySlug,
  getActiveDirectory,
  getActiveSlugs,
  type NicheIntent,
} from "@/lib/niche-pages";
import { getGeoSnapshot, type GeoSnapshot } from "@/lib/market-data/geo-stats";
import { nearbyFor, sellerGuidesFor } from "@/lib/communities";
import { OG_IMAGES } from "@/lib/og";
import { getAgentProfile } from "@/lib/agent-profile";
import { telHref } from "@/lib/phone";

export const revalidate = 3600; // ISR: refresh published pages hourly

const SITE_URL = "https://anthonystolp.com";

type RouteParams = Promise<{ slug: string }>;

export async function generateStaticParams() {
  const slugs = await getActiveSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: RouteParams;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await getActiveBySlug(slug);
  if (!page) return { title: "Not found", robots: { index: false } };
  return {
    title: page.title,
    description: page.meta_desc ?? undefined,
    openGraph: {
      title: page.title,
      description: page.meta_desc ?? undefined,
      images: page.og_image ? [{ url: page.og_image }] : OG_IMAGES,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.meta_desc ?? undefined,
      images: page.og_image ? [page.og_image] : OG_IMAGES,
    },
    alternates: { canonical: `/search/${slug}` },
  };
}

// "Cedarburg, WI" -> "Cedarburg"
function shortGeo(geo: string | null): string {
  return (geo ?? "").replace(/,\s*WI$/i, "").trim() || "your area";
}

function usd(n: number | null): string | null {
  if (n == null) return null;
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

function buildFaqs(
  intent: NicheIntent,
  geoShort: string,
): { q: string; a: string }[] {
  if (intent === "sell") {
    return [
      {
        q: `How much is my home in ${geoShort} worth?`,
        a: `It depends on your home's condition, updates, and exact location, not just the zip code. The snapshot above is a real starting point, and an online estimate gets you in the range. To get an actual number I walk the home, look at what is selling block by block, and price it to the current market. Ask me for a free, no obligation estimate.`,
      },
      {
        q: `How fast are homes selling in ${geoShort}?`,
        a: `Days on market moves with the season and with price. The figure above reflects the latest Redfin window for this area. Homes that are priced right and shown well tend to move faster than the average, and that is the part I focus on with you.`,
      },
      {
        q: `What does it cost to sell with you?`,
        a: `I keep it straightforward and walk you through commission, closing costs, and your likely net before you list, so there are no surprises at the table. No scripts and no pressure. Reach out and I will give you honest numbers for your situation.`,
      },
    ];
  }
  return [
    {
      q: `What do homes cost in ${geoShort}?`,
      a: `Prices vary a lot by neighborhood, lot, and condition, so treat the snapshot above as a baseline rather than a quote. Tell me your budget and must-haves and I will send live listings that actually fit, not whatever is trending.`,
    },
    {
      q: `How competitive is the ${geoShort} market?`,
      a: `Inventory and days on market above tell most of the story. When listings are tight, good homes go quickly, so being ready to move matters. I help you act fast when the right one shows up without overpaying for it.`,
    },
    {
      q: `How do I start looking in ${geoShort}?`,
      a: `Tell me what you are after and your timeframe and I will set up a search tailored to you, then we tour the ones worth your time. No pressure and no spam. Start with the search above or just reach out.`,
    },
  ];
}

// Markdown-lite body parser: a line starting "## " opens a new section heading;
// blank lines separate paragraphs; consecutive non-blank lines join into one.
function parseBody(body: string): { h2?: string; paras: string[] }[] {
  const sections: { h2?: string; paras: string[] }[] = [];
  let cur: { h2?: string; paras: string[] } = { paras: [] };
  let buf: string[] = [];
  const flushPara = () => {
    const t = buf.join(" ").trim();
    if (t) cur.paras.push(t);
    buf = [];
  };
  for (const line of body.replace(/\r\n/g, "\n").split("\n")) {
    if (line.startsWith("## ")) {
      flushPara();
      if (cur.h2 || cur.paras.length) sections.push(cur);
      cur = { h2: line.slice(3).trim(), paras: [] };
    } else if (line.trim() === "") {
      flushPara();
    } else {
      buf.push(line.trim());
    }
  }
  flushPara();
  if (cur.h2 || cur.paras.length) sections.push(cur);
  return sections;
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-ink/10 p-5">
      <p className="text-[11px] uppercase tracking-[0.28em] text-ink-soft/70">
        {label}
      </p>
      <p className="mt-2 font-display text-2xl font-semibold tracking-[-0.01em] text-ink">
        {value}
      </p>
    </div>
  );
}

function MarketSnapshot({
  snap,
  geoShort,
}: {
  snap: GeoSnapshot;
  geoShort: string;
}) {
  const price =
    snap.medianPrice != null
      ? usd(snap.medianPrice)
      : snap.medianPriceLow != null && snap.medianPriceHigh != null
        ? `${usd(snap.medianPriceLow)} to ${usd(snap.medianPriceHigh)}`
        : null;

  const tiles: { label: string; value: string }[] = [];
  if (price) tiles.push({ label: "Median sale price", value: price });
  if (snap.medianDom != null)
    tiles.push({ label: "Median days on market", value: `${snap.medianDom}` });
  if (snap.inventory != null)
    tiles.push({ label: "Active listings", value: `${snap.inventory}` });
  if (snap.homesSold != null)
    tiles.push({ label: "Homes sold", value: `${snap.homesSold}` });
  if (snap.yoyPct != null)
    tiles.push({
      label: "Price vs. last year",
      value: `${snap.yoyPct >= 0 ? "+" : ""}${Math.round(snap.yoyPct * 100)}%`,
    });

  if (tiles.length === 0) return null;

  return (
    <section className="mt-16 w-full">
      <h2 className="font-display text-2xl font-semibold tracking-[-0.01em] text-ink">
        {snap.areaLabel ?? geoShort} market snapshot
      </h2>
      <p className="mt-2 text-[13px] leading-[1.6] text-ink-soft/70">
        Based on Redfin&rsquo;s rolling 90 day data through {snap.periodLabel}
        {snap.zipCount > 1 ? `, across ${snap.zipCount} zip codes` : ""}.
        {snap.areaNote ? ` ${snap.areaNote}` : ""}
      </p>
      <p className="mt-1 text-[13px] leading-[1.6] text-ink-soft/70">
        Updated{" "}
        <time dateTime={snap.pulledAt}>
          {new Date(snap.pulledAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            timeZone: "America/Chicago",
          })}
        </time>
        .
      </p>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <StatTile key={t.label} label={t.label} value={t.value} />
        ))}
      </div>
      <p className="mt-4 text-[11px] leading-[1.6] text-ink-soft/70">
        Data from{" "}
        <a
          href="https://www.redfin.com/news/data-center/"
          className="underline underline-offset-2 hover:text-ink-soft/80"
        >
          Redfin Data Center
        </a>
        . Past performance does not predict future results.
      </p>
    </section>
  );
}

export default async function NichePage({ params }: { params: RouteParams }) {
  const { slug } = await params;
  const page = await getActiveBySlug(slug);
  if (!page) notFound();

  const geoShort = shortGeo(page.geo);
  // Page-specific FAQs override the generated buy/sell templates.
  const faqs =
    page.faqs && page.faqs.length > 0
      ? page.faqs
      : buildFaqs(page.intent, geoShort);
  // A guide is marked as one. Body copy alone does not make a page a guide:
  // city pages carry body copy and keep their city treatment.
  const isGuide = page.is_guide;
  // Buy pages for one town get the listing alert sign up (T-078); guides,
  // seller pages and pages with no town do not.
  const listingAlerts = page.intent === "buy" && Boolean(page.geo) && !isGuide;
  const tileTown = townSearchForSlug(page.slug);
  const area = page.geo ?? (page.intent === "sell" ? "Sellers" : "Buyers");
  const eyebrow = isGuide ? `Seller guide · ${area}` : area;
  // Every sell page offers the seller guides: a guide the other three, a town
  // home value page all four (T-160).
  const guides = sellerGuidesFor(page.slug, page.intent);

  const [snap, directory] = await Promise.all([
    getGeoSnapshot(page.geo),
    getActiveDirectory(),
  ]);

  // The page changes when its copy is edited or its market numbers are pulled.
  const dateModified =
    snap && Date.parse(snap.pulledAt) > Date.parse(page.updated_at)
      ? snap.pulledAt
      : page.updated_at;

  // Same geo, opposite intent — the strongest internal link.
  const crossLink = directory.find(
    (d) => d.geo === page.geo && d.intent !== page.intent,
  );
  // Other areas, same intent, own county first. A guide gets every town's
  // home value page (T-160).
  const nearby = nearbyFor(page.slug, page.intent);

  const graph: Record<string, unknown>[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        {
          "@type": "ListItem",
          position: 2,
          name: page.h1,
          item: `${SITE_URL}/search/${page.slug}`,
        },
      ],
    },
    // One agent entity for the whole site, declared on the homepage. This is a
    // typed reference to it: the shared @id makes it the same agent, not a
    // second one, and the @type keeps the page saying a RealEstateAgent is
    // behind it. Its details live on the homepage node only.
    { "@type": "RealEstateAgent", "@id": `${SITE_URL}/#agent` },
    {
      "@type": "FAQPage",
      dateModified,
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];

  // Guide pages are Articles too.
  if (isGuide) {
    graph.push({
      "@type": "Article",
      headline: page.h1,
      description: page.meta_desc ?? undefined,
      author: { "@type": "Person", name: "Anthony Stolp", url: SITE_URL },
      publisher: {
        "@type": "RealEstateOrganization",
        name: "ExSell Experts | Epique Realty",
      },
      datePublished: page.created_at,
      dateModified,
      mainEntityOfPage: `${SITE_URL}/search/${page.slug}`,
    });
  }

  const jsonLd = { "@context": "https://schema.org", "@graph": graph };

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <main id="main" className="min-h-dvh bg-white text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <Nav />

      <section className="mx-auto flex max-w-3xl flex-col items-start px-6 pt-32 pb-16 md:pt-44 md:pb-28">
        <p className="text-[11px] font-medium uppercase tracking-[0.38em] text-ink-soft/70">
          {eyebrow}
        </p>
        <h1 className="mt-6 font-display text-[clamp(2.5rem,6vw,5rem)] font-semibold leading-[1.02] tracking-[-0.025em] text-ink">
          {page.h1}
        </h1>
        {page.hero_copy ? (
          <p className="mt-8 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
            {page.hero_copy}
          </p>
        ) : null}
        <div className="mt-10">
          <NicheCTA
            intent={page.intent}
            slug={page.slug}
            town={page.geo && !isGuide ? geoShort : undefined}
          />
          {page.geo && !isGuide ? <CityPhoneLine /> : null}
        </div>

        {/* The seven homes for sale pages show their town and its neighbors
            as tiles, above the rest of the page (T-094). */}
        {tileTown ? <TownPageTiles town={tileTown} /> : null}

        {/* Long-form body content, on guides and city pages alike */}
        {page.body ? (
          <section className="mt-16 w-full max-w-2xl">
            {parseBody(page.body).map((b, i) => (
              <div key={i} className={i > 0 ? "mt-10" : ""}>
                {b.h2 ? (
                  <h2 className="font-display text-2xl font-semibold tracking-[-0.01em] text-ink">
                    {b.h2}
                  </h2>
                ) : null}
                {b.paras.map((p, j) => (
                  <p
                    key={j}
                    className="mt-4 text-[15px] leading-[1.7] text-ink-soft/80"
                  >
                    {p}
                  </p>
                ))}
                {/* A guide reader is a likely seller, so the first section
                    ends on the home value page (T-092). */}
                {isGuide && i === 0 ? <GuideHomeValueLine /> : null}
              </div>
            ))}
          </section>
        ) : null}

        {snap ? <MarketSnapshot snap={snap} geoShort={geoShort} /> : null}

        {/* "Get alerts" under the button lands here: the first of the two
            cards carries the page's one id="alerts" (T-088). */}
        {listingAlerts ? (
          <div id="alerts" className="w-full scroll-mt-20">
            <ListingAlertCard town={geoShort} />
          </div>
        ) : null}
        {/* Many town buyers have a home to sell first (T-092). */}
        {listingAlerts ? <TownHomeValueLine town={geoShort} /> : null}

        {/* FAQ */}
        <section className="mt-16 w-full">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.01em] text-ink">
            {isGuide ? "Common questions" : `${geoShort} questions, answered`}
          </h2>
          <dl className="mt-6 divide-y divide-ink/10 border-t border-ink/10">
            {faqs.map((f) => (
              <div key={f.q} className="py-6">
                <dt className="text-[15px] font-semibold text-ink">{f.q}</dt>
                <dd className="mt-2 max-w-xl text-[14px] leading-[1.7] text-ink-soft/75">
                  {f.a}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Legal/tax disclaimer — guide pages only */}
        {isGuide ? (
          <section className="mt-14 w-full max-w-2xl">
            <p className="border-l-2 border-ink/15 pl-4 text-[13px] leading-[1.7] text-ink-soft/70">
              This page is general information, not legal or tax advice. Every
              situation is different, so please talk to a qualified attorney or
              CPA about yours. I handle the real estate side and help keep the
              process organized.
            </p>
          </section>
        ) : null}

        {/* Internal links */}
        {crossLink || nearby.length > 0 || guides.length > 0 ? (
          <section className="mt-16 w-full">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.01em] text-ink">
              Keep exploring
            </h2>
            {guides.length > 0 ? (
              <h3 className="mt-6 text-[15px] font-semibold text-ink">
                Seller guides
              </h3>
            ) : null}
            {guides.length > 0 ? (
              <ul className="mt-4 space-y-2">
                {guides.map((g) => (
                  <li key={g.href}>
                    <Link
                      href={g.href}
                      className="text-[15px] text-ink-soft/80 underline underline-offset-4 hover:text-ink"
                    >
                      {g.label}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            {crossLink ? (
              <p className="mt-6 text-[15px] leading-[1.7] text-ink-soft/80">
                {page.intent === "sell" ? (
                  <Link
                    href={`/search/${crossLink.slug}`}
                    className="underline underline-offset-4 hover:text-ink"
                  >
                    Browse homes for sale in {geoShort}
                  </Link>
                ) : (
                  <Link
                    href={`/search/${crossLink.slug}`}
                    className="underline underline-offset-4 hover:text-ink"
                  >
                    See what your {geoShort} home is worth
                  </Link>
                )}
              </p>
            ) : null}
            {isGuide && nearby.length > 0 ? (
              <h3 className="mt-6 text-[15px] font-semibold text-ink">
                Home values in Ozaukee and Washington County
              </h3>
            ) : null}
            {nearby.length > 0 ? (
              <ul
                className={`${isGuide ? "mt-4" : "mt-6"} grid grid-cols-1 gap-2 sm:grid-cols-2`}
              >
                {nearby.map((d) => (
                  <li key={d.href}>
                    <Link
                      href={d.href}
                      className="text-[14px] text-ink-soft/75 underline-offset-4 hover:text-ink hover:underline"
                    >
                      {d.label}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        {listingAlerts ? <ListingAlertCard town={geoShort} /> : null}
      </section>
      <Footer />
      </main>
    </>
  );
}

// Under the main action on the 14 city pages, for anyone who would rather
// talk than scroll to the footer for a number.
function CityPhoneLine() {
  const cell = getAgentProfile().mobilePhone;
  return (
    <p className="mt-5 text-[15px] leading-[1.6] text-ink-soft">
      Rather talk it through? Call or text me at{" "}
      <a
        href={telHref(cell)}
        data-placement="city_top"
        className="underline underline-offset-4"
      >
        {cell}
      </a>
      . You&apos;ll get me, not a call center.
    </p>
  );
}

const HOME_VALUE_LINK = "underline underline-offset-4 hover:text-ink";

function TownHomeValueLine({ town }: { town: string }) {
  const article = /^[aeiou]/i.test(town) ? "an" : "a";
  return (
    <p className="mt-8 text-[15px] leading-[1.7] text-ink-soft/80">
      Selling {article} {town} home before you buy?{" "}
      <Link href="/home-value" className={HOME_VALUE_LINK}>
        See what your home is worth
      </Link>
      .
    </p>
  );
}

function GuideHomeValueLine() {
  return (
    <p className="mt-4 text-[15px] leading-[1.7] text-ink-soft/80">
      Want a straight number before you decide anything?{" "}
      <Link href="/home-value" className={HOME_VALUE_LINK}>
        Get my free home value
      </Link>
      , personally prepared within 24 hours.
    </p>
  );
}
