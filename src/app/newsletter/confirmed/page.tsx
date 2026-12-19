import type { Metadata } from "next";
import Link from "next/link";
import raw from "@content/newsletter/confirmed";
import { load } from "@/content/load";
import { schema } from "@/content/schema/newsletter-confirmed";
import { getAgentProfile } from "@/lib/agent-profile";
import { NEWSLETTER_ISSUES, newsletterIssuePath } from "@/lib/newsletter-issues";
import { telHref } from "@/lib/phone";
import { Footer } from "@/components/Footer";
import { PublicShell } from "@/components/PublicShell";

// Where the River Report confirm link lands once it has worked (T-113). Only
// someone who clicked a confirm link has a reason to be here, so it stays out
// of search and the sitemap, and it carries no signup, not even the footer's
// (T-146): they just signed up.
// Its canonical is its own, not the homepage the layout would give it. Its
// words are in content/newsletter/confirmed.ts (T-210).
const copy = load(schema, raw, "newsletter/confirmed.ts");

export const metadata: Metadata = {
  title: copy.title,
  robots: { index: false, follow: false },
  alternates: { canonical: "/newsletter/confirmed" },
};

const link = "text-ink underline underline-offset-4";

export default function NewsletterConfirmedPage() {
  const cell = getAgentProfile().mobilePhone;
  const latest = NEWSLETTER_ISSUES[0];
  const { body } = copy;
  return (
    <PublicShell
      className="min-h-dvh bg-white text-ink"
      footer={<Footer showNewsletterSignup={false} />}
    >
      <div className="mx-auto max-w-2xl px-6 pt-32 pb-24 md:pt-44">
        <h1 className="font-display text-[clamp(2.25rem,5.5vw,4rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-ink">
          {copy.h1}
        </h1>
        <p className="mt-8 text-[15px] leading-[1.75] text-ink-soft md:text-[16px]">
          {body.lead}
          {latest ? (
            <Link href={newsletterIssuePath(latest.slug)} className={link}>
              {body.latestIssue}
            </Link>
          ) : (
            body.latestIssue
          )}
          {body.middle}
          <Link href={body.homeValue.href} className={link}>
            {body.homeValue.text}
          </Link>
          {body.call}
          <a href={telHref(cell)} data-placement="newsletter_confirmed" className={link}>
            {cell}
          </a>
          {body.tail}
        </p>
      </div>
    </PublicShell>
  );
}
