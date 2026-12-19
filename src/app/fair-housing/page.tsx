import type { Metadata } from "next";
import raw from "@/content/locked/fair-housing";
import { load } from "@/content/load";
import { Runs } from "@/content/runs";
import { schema } from "@/content/schema/fair-housing";
import { OG_IMAGES } from "@/lib/og";
import { PublicShell } from "@/components/PublicShell";

// Every word on this page is in src/content/locked/fair-housing.ts, which only
// engineering changes (T-214).
const copy = load(schema, raw, "locked/fair-housing.ts");

const H2 = "font-display text-2xl font-semibold tracking-[-0.01em] text-ink";
const LINK = "underline underline-offset-2 hover:text-ink/65";

export const metadata: Metadata = {
  title: copy.seo.title,
  description: copy.seo.description,
  alternates: { canonical: "/fair-housing" },
  openGraph: {
    title: copy.seo.shareTitle,
    description: copy.seo.description,
    url: "/fair-housing",
    type: "article",
    images: OG_IMAGES,
  },
};

export default function FairHousingPage() {
  return (
    <PublicShell className="relative w-full overflow-x-hidden bg-white text-ink">
      <article className="mx-auto max-w-3xl px-6 pb-24 pt-40 md:pb-32 md:pt-48">
        <h1 className="font-display text-[clamp(2.5rem,5vw,4rem)] font-semibold leading-[1.05] tracking-[-0.025em]">
          {copy.h1}
        </h1>
        <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.38em] text-ink/65">
          {copy.eyebrow}
        </p>

        <div className="mt-12 space-y-10 text-[15px] leading-[1.75] text-ink/80">
          <section>
            <p>{copy.commitment.body}</p>
            <ul className="mt-3 list-disc space-y-1 pl-6">
              {copy.commitment.protectedClasses.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className={H2}>{copy.equalOpportunity.heading}</h2>
            <p className="mt-3">{copy.equalOpportunity.body}</p>
          </section>

          <section>
            <h2 className={H2}>{copy.reporting.heading}</h2>
            <p className="mt-3">{copy.reporting.intro}</p>
            <ul className="mt-3 list-disc space-y-2 pl-6">
              {copy.reporting.agencies.map((a) => (
                <li key={a.link.href}>
                  {a.text}{" "}
                  <a
                    href={a.link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={LINK}
                  >
                    {a.link.text}
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className={H2}>{copy.contact.heading}</h2>
            <p className="mt-3">
              <Runs runs={copy.contact.body} linkClassName={LINK} placement="fair_housing" />
            </p>
          </section>
        </div>
      </article>
    </PublicShell>
  );
}
