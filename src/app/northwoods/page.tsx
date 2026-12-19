import type { Metadata } from "next";
import Image from "next/image";
import { Fragment } from "react";
import { Phone, MessageSquare, Mail } from "lucide-react";
import { LeadForm } from "@/components/LeadForm";
import { Footer } from "@/components/Footer";
import { PublicShell } from "@/components/PublicShell";
import { GetAlertsLine } from "@/components/GetAlertsLine";
import { NorthwoodsSearch } from "@/components/NorthwoodsSearch";
import raw from "@content/pages/northwoods";
import { load } from "@/content/load";
import { schema } from "@/content/schema/northwoods";
import { fillSlots } from "@/content/slots";
import { NORTHWOODS_SOURCES, NORTHWOODS_TEAM, type TeamMember } from "@/lib/northwoods";
import { getAgentProfile } from "@/lib/agent-profile";
import { telHref } from "@/lib/phone";
import { contactProps, ctaProps } from "@/lib/cta";

// Landing page for the printed Marinette County flyer. The QR code points at
// /northwoods?utm_source=flyer&utm_medium=print&utm_campaign=northwoods, which
// the site's existing attribution records on every lead from this page.

// Every word on this page is in content/pages/northwoods.ts (T-213). The team's
// names, phones and emails are in src/lib/northwoods.ts.
const copy = load(schema, raw, "pages/northwoods.ts");

const SITE_URL = "https://anthonystolp.com";
const PAGE_URL = `${SITE_URL}/northwoods`;

const OG_IMAGE = {
  url: "/images/northwoods/og-pembine.jpg",
  width: 1200,
  height: 630,
  alt: copy.seo.imageAlt,
};

export const metadata: Metadata = {
  // Absolute: the root template would append "· Anthony Stolp" a second time.
  title: { absolute: copy.seo.title },
  description: copy.seo.description,
  alternates: { canonical: "/northwoods" },
  openGraph: {
    title: copy.seo.shareTitle,
    description: copy.seo.description,
    url: "/northwoods",
    type: "website",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: copy.seo.shareTitle,
    description: copy.seo.description,
    images: [OG_IMAGE.url],
  },
};

// Drone shot of the river corridor near Pembine, Marinette County.
const HERO_PHOTO = "/images/northwoods/hero-pembine.jpg";

// Wisconsin only. The Upper Peninsula stays in the story until both hold
// Michigan licenses.
const TOWNS = copy.towns;
const WATERS = copy.waters;

// "a, b, and c", the way the copy names places.
function listOf(items: string[]): string {
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}

// "{towns}" and "{waters}" in the copy, named the way the copy names places.
function places(text: string): string {
  return fillSlots(text, { towns: listOf(TOWNS), waters: listOf(WATERS) });
}

// Rendered on the page and emitted as FAQPage JSON-LD from the same list, so
// the structured data can never say something the page does not.
const FAQS = copy.faq.items.map((f) => ({ q: f.q, a: places(f.a) }));

const areaServed = [
  { "@type": "AdministrativeArea", name: "Marinette County, Wisconsin" },
  ...TOWNS.map((t) => ({ "@type": "City", name: `${t}, Wisconsin` })),
];

// Anthony keeps the home page's id so search engines read one person; Jay
// gets this page's own.
function agentId(m: TeamMember): string {
  return m.name === "Anthony Stolp"
    ? `${SITE_URL}/#agent`
    : `${PAGE_URL}#${m.name.split(" ")[0].toLowerCase()}`;
}

const brokerage = {
  "@type": "RealEstateOrganization",
  name: getAgentProfile().brokerage,
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": `${PAGE_URL}#page`,
      url: PAGE_URL,
      name: copy.seo.title,
      description: copy.seo.description,
      primaryImageOfPage: `${SITE_URL}${OG_IMAGE.url}`,
    },
    ...NORTHWOODS_TEAM.map((m) => ({
      "@type": "RealEstateAgent",
      "@id": agentId(m),
      name: m.name,
      jobTitle: m.title,
      telephone: `+1-${m.phone.replace(/\D/g, "").replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3")}`,
      email: m.email,
      image: `${SITE_URL}${m.photo}`,
      url: PAGE_URL,
      worksFor: brokerage,
      areaServed,
    })),
    {
      "@type": "Service",
      "@id": `${PAGE_URL}#aerial-photography`,
      name: copy.aerialService.name,
      serviceType: copy.aerialService.serviceType,
      provider: NORTHWOODS_TEAM.map((m) => ({ "@id": agentId(m) })),
      areaServed,
    },
    {
      "@type": "FAQPage",
      "@id": `${PAGE_URL}#faq`,
      mainEntity: FAQS.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ],
};

const eyebrow = "text-[11px] font-medium uppercase tracking-[0.38em]";
const sectionHeading =
  "font-display text-[clamp(1.75rem,3.5vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.02em]";

export default function NorthwoodsPage() {
  return (
    <PublicShell
      className="relative w-full overflow-x-hidden bg-white text-ink"
      footer={
        <Footer
          wordmark="NORTHWOODS"
          contacts={NORTHWOODS_TEAM}
          tagline={copy.footer.tagline}
        />
      }
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      {/* 1. Hero */}
      <section className="relative flex min-h-[88svh] items-end pt-24">
        <Image
          src={HERO_PHOTO}
          alt={copy.hero.imageAlt}
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        {/* Scrim keeps the headline at AA contrast over any part of the photo. */}
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/60 to-ink/55"
        />
        <div className="relative mx-auto w-full max-w-6xl px-6 pb-14 md:px-12 md:pb-20">
          <p className="inline-block bg-ink/50 px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.22em] text-white md:tracking-[0.38em]">
            {copy.hero.eyebrow}
          </p>
          <h1 className="mt-5 max-w-4xl font-display text-[clamp(2.25rem,7vw,5rem)] font-semibold uppercase leading-[1.02] tracking-[-0.02em] text-white">
            {copy.hero.h1}
          </h1>
          <p className="mt-5 max-w-xl text-[17px] leading-[1.6] text-white md:text-[19px]">
            {copy.hero.lead}
          </p>

          {/* 2. Calls to action */}
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <NorthwoodsSearch
              kind="land"
              label={copy.hero.search}
              className="group inline-flex items-center justify-center gap-3 border border-white bg-white px-7 py-4 text-[12px] uppercase tracking-[0.24em] text-ink transition-all hover:bg-transparent hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
            />
            <a
              href="#team"
              {...ctaProps("northwoods.team")}
              className="inline-flex items-center justify-center gap-3 border border-white/60 px-7 py-4 text-[12px] uppercase tracking-[0.24em] text-white transition-all hover:border-white hover:bg-white hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
            >
              <Phone className="h-4 w-4" aria-hidden />
              {copy.hero.call}
            </a>
          </div>
          <GetAlertsLine placement="northwoods_hero" className="mt-4 text-[14px] leading-[1.6] text-white" />
        </div>
      </section>

      {/* 3. Story */}
      <section aria-labelledby="story-heading" className="border-b border-ink/10">
        <div className="mx-auto max-w-6xl px-6 py-16 md:px-12 md:py-24">
          <h2 id="story-heading" className={sectionHeading}>
            {copy.story.heading}
          </h2>
          <div className="mt-10 grid grid-cols-1 gap-10 md:mt-14 md:grid-cols-3 md:gap-10">
            {copy.story.items.map((s, i) => (
              <div key={s.title} className="border-t border-ink/15 pt-6">
                <p className="font-display text-sm font-semibold text-ink/65">
                  {String(i + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-2 text-[17px] font-semibold text-ink">{s.title}</h3>
                <p className="mt-3 text-[15px] leading-[1.75] text-ink/75">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Listing search */}
      <section
        id="search"
        aria-labelledby="search-heading"
        className="scroll-mt-20 border-b border-ink/10 bg-cream-deep"
      >
        <div className="mx-auto max-w-6xl px-6 py-16 md:px-12 md:py-20">
          <p className={`${eyebrow} text-ink/70`}>{copy.search.eyebrow}</p>
          <h2 id="search-heading" className={`mt-4 ${sectionHeading}`}>
            {copy.search.heading}
          </h2>
          <p className="mt-5 max-w-xl text-[15px] leading-[1.7] text-ink/75">
            {copy.search.body}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <NorthwoodsSearch kind="homes" label={copy.search.homes} />
            <NorthwoodsSearch kind="land" label={copy.search.land} />
          </div>
          <GetAlertsLine placement="northwoods" />
        </div>
      </section>

      {/* 5. Drone callout */}
      <section aria-labelledby="drone-heading" className="bg-ink text-white">
        <div className="mx-auto max-w-6xl px-6 py-16 md:px-12 md:py-20">
          <p className={`${eyebrow} text-white/65`}>{copy.drone.eyebrow}</p>
          <h2 id="drone-heading" className={`mt-4 ${sectionHeading}`}>
            {copy.drone.heading}
          </h2>
          <p className="mt-5 max-w-2xl text-[16px] leading-[1.7] text-white/80">
            {copy.drone.body}
          </p>
          <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/15 pt-8 text-[12px] uppercase tracking-[0.24em] text-white/90">
            {copy.drone.services.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <p className="mt-6 text-[14px] leading-[1.7] text-white/70">
            {copy.drone.serving}
          </p>
        </div>
      </section>

      {/* Rural land: the thing that sets them apart, and what land owners search for. */}
      <section
        id="land"
        aria-labelledby="land-heading"
        className="scroll-mt-20 border-b border-ink/10"
      >
        <div className="mx-auto max-w-6xl px-6 py-16 md:px-12 md:py-24">
          <p className={`${eyebrow} text-ink-soft/70`}>{copy.land.eyebrow}</p>
          <h2 id="land-heading" className={`mt-4 max-w-3xl ${sectionHeading}`}>
            {copy.land.heading}
          </h2>
          <div className="mt-6 max-w-2xl space-y-5 text-[16px] leading-[1.75] text-ink/75">
            {copy.land.body.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
          <ol className="mt-12 grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-10">
            {copy.land.steps.map((step, i) => (
              <li key={step.title} className="border-t border-ink/15 pt-6">
                <p className="font-display text-sm font-semibold text-ink/65">
                  {String(i + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-2 text-[17px] font-semibold text-ink">{step.title}</h3>
                <p className="mt-3 text-[15px] leading-[1.75] text-ink/75">{step.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-12 max-w-3xl text-[14px] leading-[1.7] text-ink/70">
            {places(copy.land.places)}
          </p>
          <a
            href="#contact"
            {...ctaProps("northwoods.contact")}
            className="group mt-8 inline-flex w-full items-center justify-center gap-3 border border-ink bg-ink px-8 py-4 text-[12px] uppercase tracking-[0.28em] text-white transition-all hover:bg-transparent hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white sm:w-auto"
          >
            {copy.land.cta}
            <span aria-hidden className="transition-transform group-hover:translate-x-1">
              →
            </span>
          </a>
        </div>
      </section>

      {/* 6. Team */}
      <section
        id="team"
        aria-labelledby="team-heading"
        className="scroll-mt-20 border-b border-ink/10"
      >
        <div className="mx-auto max-w-6xl px-6 py-16 md:px-12 md:py-24">
          <p className={`${eyebrow} text-ink-soft/70`}>{copy.team.eyebrow}</p>
          <h2 id="team-heading" className={`mt-4 ${sectionHeading}`}>
            {copy.team.heading}
          </h2>
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-8">
            {NORTHWOODS_TEAM.map((m) => (
              <TeamCard key={m.name} member={m} />
            ))}
          </div>
          <p className="mt-6 text-[11px] uppercase tracking-[0.24em] text-ink-soft/70">
            {getAgentProfile().brokerage}
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq-heading" className="border-b border-ink/10 bg-cream-deep">
        <div className="mx-auto max-w-3xl px-6 py-16 md:px-12 md:py-24">
          <h2 id="faq-heading" className={sectionHeading}>
            {copy.faq.heading}
          </h2>
          <dl className="mt-8 divide-y divide-ink/10 border-t border-ink/10">
            {FAQS.map((f) => (
              <div key={f.q} className="py-6">
                <dt className="text-[16px] font-semibold text-ink">{f.q}</dt>
                <dd className="mt-2 text-[15px] leading-[1.75] text-ink/75">{f.a}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* 7. Contact form. Also the target of "Get alerts" (T-088); the form
          keeps its own id="contact" for the links that already use it. */}
      <div id="alerts" className="scroll-mt-20">
        <LeadForm
          source={NORTHWOODS_SOURCES.contact}
          heading={copy.form.heading.map((line, i) => (
            <Fragment key={line}>
              {i > 0 ? <br /> : null}
              {line}
            </Fragment>
          ))}
          intro={copy.form.intro}
          cell={getAgentProfile().mobilePhone}
          messagePlaceholder={copy.form.placeholder}
        />
      </div>
    </PublicShell>
  );
}

function TeamCard({ member: m }: { member: TeamMember }) {
  const tel = telHref(m.phone);
  const sms = tel.replace("tel:", "sms:");
  const action =
    "flex flex-col items-center gap-2 rounded-2xl border border-white/20 py-4 text-[11px] uppercase tracking-[0.16em] text-white/90 transition-colors hover:border-white/50 hover:bg-white hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";

  return (
    <div className="overflow-hidden rounded-[24px] bg-ink text-white">
      <div className="flex h-56 items-end justify-center bg-gradient-to-b from-sky-400/15 via-ink to-ink px-6 pt-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={m.photo}
          alt={m.name}
          width={208}
          height={208}
          className="h-52 w-auto object-contain"
        />
      </div>
      <div className="px-6 pb-7 text-center md:px-8">
        <h3 className="font-display text-[1.75rem] font-semibold tracking-[-0.02em]">{m.name}</h3>
        <p className="mt-1 text-[12px] uppercase tracking-[0.24em] text-white/65">{m.title}</p>
        <a href={tel} {...contactProps("call", "northwoods_team")} className="mt-4 block text-[17px] text-white hover:underline">
          {m.phone}
        </a>
        <a
          href={`mailto:${m.email}`}
          {...contactProps("email", "northwoods_team")}
          className="mt-1 block break-all text-[14px] text-white/75 hover:text-white hover:underline"
        >
          {m.email}
        </a>
        <div className="mt-6 grid grid-cols-3 gap-3">
          <a href={tel} {...contactProps("call", "northwoods_team")} className={action} aria-label={`Call ${m.name}`}>
            <Phone className="h-5 w-5" aria-hidden />
            Call
          </a>
          <a href={sms} {...contactProps("text", "northwoods_team")} className={action} aria-label={`Text ${m.name}`}>
            <MessageSquare className="h-5 w-5" aria-hidden />
            Text
          </a>
          <a href={`mailto:${m.email}`} {...contactProps("email", "northwoods_team")} className={action} aria-label={`Email ${m.name}`}>
            <Mail className="h-5 w-5" aria-hidden />
            Email
          </a>
        </div>
      </div>
    </div>
  );
}
