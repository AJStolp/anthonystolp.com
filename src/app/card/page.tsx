import type { Metadata } from "next";
import Link from "next/link";
import { contactProps, ctaProps } from "@/lib/cta";
import { Phone, MessageSquare, Mail, Download, ArrowUpRight } from "lucide-react";
import raw from "@content/pages/card";
import { load } from "@/content/load";
import { schema } from "@/content/schema/card";
import { fillSlots } from "@/content/slots";
import { getAgentProfile } from "@/lib/agent-profile";
import { VCARD_PATH } from "@/lib/contact-click";
import { OG_IMAGES } from "@/lib/og";

// Every word on this card is in content/pages/card.ts (T-213); the name,
// brokerage and license line are the agent profile's.
const copy = load(schema, raw, "pages/card.ts");

export const metadata: Metadata = {
  title: copy.seo.title,
  description: copy.seo.description,
  alternates: { canonical: "/card" },
  openGraph: {
    title: copy.seo.shareTitle,
    description: copy.seo.shareDescription,
    type: "profile",
    images: OG_IMAGES,
  },
};

export default function CardPage() {
  const p = getAgentProfile();
  const digits = p.mobilePhone.replace(/\D/g, "");
  const telHref = `tel:+1${digits}`;
  const smsHref = `sms:+1${digits}`;
  const mailHref = `mailto:${p.replyToEmail}`;

  const quickAction =
    "flex flex-col items-center gap-2 rounded-2xl border border-white/20 py-4 text-[11px] uppercase tracking-[0.16em] text-white/90 transition-colors hover:border-white/50 hover:bg-white hover:text-ink";

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-white px-5 py-12 text-ink">
      <div className="w-full max-w-sm">
        <div className="overflow-hidden rounded-[28px] bg-ink text-white shadow-2xl shadow-ink/20">
          {/* Portrait — transparent cutout sits on the ink panel */}
          <div className="flex justify-center bg-gradient-to-b from-sky-400/15 via-ink to-ink px-6 pt-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/anthony-headshot.png"
              alt={copy.photoAlt}
              width={224}
              height={224}
              className="h-56 w-auto object-contain"
            />
          </div>

          <div className="px-7 pb-8 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.38em] text-white/50">
              {copy.eyebrow}
            </p>
            <h1 className="mt-3 font-display text-[2rem] font-semibold leading-tight tracking-[-0.02em]">
              {p.name}
            </h1>
            <p className="mt-2 text-sm text-white/70">{copy.brokeredBy}</p>
            <p className="mt-1 text-sm text-white/70">
              {fillSlots(copy.serving, { area: p.serviceArea })}
            </p>

            {/* Primary: save contact */}
            <a
              href={VCARD_PATH}
              {...ctaProps("card.vcard")}
              className="mt-7 flex w-full items-center justify-center gap-2 rounded-full bg-white px-6 py-4 text-[12px] font-semibold uppercase tracking-[0.2em] text-ink transition-colors hover:bg-white/85"
            >
              <Download className="h-4 w-4" aria-hidden />
              {copy.save}
            </a>

            {/* Quick actions */}
            <div className="mt-3 grid grid-cols-3 gap-3">
              <a href={telHref} {...contactProps("call", "card")} className={quickAction}>
                <Phone className="h-5 w-5" aria-hidden />
                {copy.call}
              </a>
              <a href={smsHref} {...contactProps("text", "card")} className={quickAction}>
                <MessageSquare className="h-5 w-5" aria-hidden />
                {copy.text}
              </a>
              <a href={mailHref} {...contactProps("email", "card")} className={quickAction}>
                <Mail className="h-5 w-5" aria-hidden />
                {copy.email}
              </a>
            </div>

            {/* Funnel into the site */}
            <Link
              href="/"
              {...ctaProps("card.site")}
              className="mt-6 inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.24em] text-white/60 transition-colors hover:text-white"
            >
              {fillSlots(copy.site, { domain: p.websiteDomain })}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
        </div>

        {/* Brokerage disclosure for WI advertising compliance */}
        <p className="mt-5 text-center text-[10px] uppercase tracking-[0.24em] text-ink-soft/70">
          {p.brokerage} · {p.licenseState} #{p.licenseNumber}
        </p>
      </div>
    </main>
  );
}
