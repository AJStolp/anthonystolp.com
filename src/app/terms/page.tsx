import type { Metadata } from "next";
import raw from "@/content/locked/terms";
import { load } from "@/content/load";
import { schema } from "@/content/schema/legal";
import { LegalSections, lastUpdated } from "@/components/LegalSections";
import { OG_IMAGES } from "@/lib/og";
import { PublicShell } from "@/components/PublicShell";

// Every word on this page is in src/content/locked/terms.ts, which only
// engineering changes (T-214).
const copy = load(schema, raw, "locked/terms.ts");

export const metadata: Metadata = {
  title: copy.seo.title,
  description: copy.seo.description,
  alternates: { canonical: "/terms" },
  openGraph: {
    title: copy.seo.shareTitle,
    description: copy.seo.shareDescription,
    url: "/terms",
    type: "article",
    images: OG_IMAGES,
  },
};

export default function TermsPage() {
  return (
    <PublicShell className="relative w-full overflow-x-hidden bg-white text-ink">
      <article className="mx-auto max-w-3xl px-6 pb-24 pt-40 md:pb-32 md:pt-48">
        <h1 className="font-display text-[clamp(2.5rem,5vw,4rem)] font-semibold leading-[1.05] tracking-[-0.025em]">
          {copy.h1}
        </h1>
        <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.38em] text-ink/65">
          {copy.lastUpdated} {lastUpdated(copy.updated)}
        </p>

        <LegalSections sections={copy.sections} />
      </article>
    </PublicShell>
  );
}
