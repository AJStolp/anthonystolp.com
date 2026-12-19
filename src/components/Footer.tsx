import Link from "next/link";
import { Fragment } from "react";

import { BackToTop } from "./BackToTop";
import { NewsletterSignup } from "./NewsletterSignup";
import raw from "@content/site/chrome";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-chrome";
import { fillSlots } from "@/content/slots";
import { getAgentProfile } from "@/lib/agent-profile";
import { telHref } from "@/lib/phone";
import { contactProps, linkCtaProps } from "@/lib/cta";
import { BLOG_POSTS, blogPostPath } from "@/lib/blog-posts";
import {
  COMMUNITIES,
  GUIDES,
  WASHINGTON_COMMUNITIES,
  homesHref,
  valueHref,
} from "@/lib/communities";

// The footer's words are in content/site/chrome.ts (T-212). The town, guide and
// post lists are built from the town pages and the blog.
const copy = load(schema, raw, "site/chrome.ts").footer;

type Props = {
  // The large name across the bottom. The Northwoods page passes its own.
  wordmark?: string;
  // Optional line under the wordmark.
  tagline?: string;
  // The Northwoods page lists each person's email and cell, in place of
  // Anthony's alone and the office line. Every other page passes nothing.
  contacts?: { name: string; email: string; phone: string }[];
};

export function Footer({ wordmark = copy.wordmark, tagline, contacts }: Props = {}) {
  const year = new Date().getFullYear();
  const { mobilePhone: cell, phone: office } = getAgentProfile();

  return (
    <footer className="relative w-full">
      {/* Footer proper, white */}
      <div className="bg-white text-ink">
      <div className="mx-auto w-full max-w-[1600px] px-6 pt-20 pb-8 md:px-12 md:pt-24">
        {/* Top grid — left: contact row; right: nav columns */}
        <div className="grid grid-cols-1 gap-16 md:grid-cols-12 md:gap-12">
          {/* LEFT: three contact blocks */}
          <div className="md:col-span-7 lg:col-span-8">
            <div className="grid max-w-2xl grid-cols-1 gap-10 sm:grid-cols-3 sm:gap-8">
              <div>
                <p className="text-[11px] uppercase tracking-[0.32em] text-ink/65">
                  {copy.office.heading}
                </p>
                <p className="mt-4 text-sm leading-[1.7] text-ink/75">
                  {copy.office.lines.map((line, i) => (
                    <Fragment key={i}>
                      {line}
                      <br />
                    </Fragment>
                  ))}
                  <span className="text-ink/65">{copy.office.license}</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.32em] text-ink/65">
                  {contacts ? copy.email.teamHeading : copy.email.heading}
                </p>
                {contacts ? (
                  <ul className="mt-4 space-y-2">
                    {contacts.map((c) => (
                      <li key={c.email}>
                        <a
                          href={`mailto:${c.email}`}
                          {...contactProps("email", "footer")}
                          className="block break-all text-sm text-ink/75 transition-colors hover:text-ink"
                        >
                          {c.email}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <a
                    href={`mailto:${copy.email.address}`}
                    {...contactProps("email", "footer")}
                    className="mt-4 block text-sm text-ink/75 transition-colors hover:text-ink"
                  >
                    {copy.email.address}
                  </a>
                )}
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.32em] text-ink/65">
                  {contacts ? copy.call.teamHeading : copy.call.heading}
                </p>
                {contacts ? (
                  <ul className="mt-4 space-y-2">
                    {contacts.map((c) => (
                      <li key={c.phone}>
                        <a
                          href={telHref(c.phone)}
                          {...contactProps("call", "footer")}
                          className="block text-sm text-ink/75 transition-colors hover:text-ink"
                        >
                          {fillSlots(copy.call.teamMember, { first: c.name.split(" ")[0] })}{" "}
                          <span className="whitespace-nowrap">{c.phone}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <>
                    <a
                      href={telHref(cell)}
                      {...contactProps("call", "footer")}
                      className="mt-4 block text-sm text-ink/75 transition-colors hover:text-ink"
                    >
                      {copy.call.cell}{" "}
                      <span className="whitespace-nowrap">{cell}</span>
                    </a>
                    <a
                      href={telHref(office)}
                      {...contactProps("call", "footer")}
                      className="mt-2 block text-sm text-ink/75 transition-colors hover:text-ink"
                    >
                      {copy.call.office}{" "}
                      <span className="whitespace-nowrap">{office}</span>
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT: site nav */}
          <div className="md:col-span-5 lg:col-span-4 md:text-right">
            <h3 className="sr-only">{copy.siteHeading}</h3>
            <ul className="space-y-3 text-sm text-ink/75">
              {copy.siteLinks.map((l) => (
                <li key={l.text}>
                  <Link href={l.href} {...linkCtaProps("footer", l.href)} className="transition-colors hover:text-ink">
                    {l.text}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Every city page and seller guide, so a crawler starting on any page reaches them all */}
        <div className="mt-16 grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-12">
          <nav aria-label={copy.communities.heading} className="md:col-span-2">
            <p className="text-[11px] uppercase tracking-[0.32em] text-ink/65">
              {copy.communities.heading}
            </p>
            <ul className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2 text-sm text-ink/75 sm:grid-cols-2">
              {[...COMMUNITIES, ...WASHINGTON_COMMUNITIES].flatMap((c) => [
                <li key={homesHref(c.slug)}>
                  <Link href={homesHref(c.slug)} {...linkCtaProps("footer", homesHref(c.slug))} className="transition-colors hover:text-ink">
                    {c.name} {copy.communities.homes}
                  </Link>
                </li>,
                <li key={valueHref(c.slug)}>
                  <Link href={valueHref(c.slug)} {...linkCtaProps("footer", valueHref(c.slug))} className="transition-colors hover:text-ink">
                    {c.name} {copy.communities.values}
                  </Link>
                </li>,
              ])}
            </ul>
          </nav>
          {/* One column, so the grid keeps its three */}
          <div className="space-y-10">
            <nav aria-label={copy.guidesHeading}>
              <p className="text-[11px] uppercase tracking-[0.32em] text-ink/65">
                {copy.guidesHeading}
              </p>
              <ul className="mt-4 space-y-2 text-sm text-ink/75">
                {GUIDES.map((g) => (
                  <li key={g.href}>
                    <Link href={g.href} {...linkCtaProps("footer", g.href)} className="transition-colors hover:text-ink">
                      {g.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <nav aria-label={copy.marketUpdates.heading}>
              <p className="text-[11px] uppercase tracking-[0.32em] text-ink/65">
                {copy.marketUpdates.heading}
              </p>
              <ul className="mt-4 space-y-2 text-sm text-ink/75">
                {/* Every post, so a crawler reaches each one from every page
                    rather than only from the sitemap. */}
                {BLOG_POSTS.map((p) => (
                  <li key={p.slug}>
                    <Link href={blogPostPath(p.slug)} {...linkCtaProps("footer", blogPostPath(p.slug))} className="transition-colors hover:text-ink">
                      {p.footerLabel}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href={copy.marketUpdates.all.href} {...linkCtaProps("footer", copy.marketUpdates.all.href)} className="transition-colors hover:text-ink">
                    {copy.marketUpdates.all.text}
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
        </div>

        {/* Huge wordmark */}
        <div className="relative mt-20 md:mt-28">
          <div
            aria-hidden="true"
            className="font-display text-ink leading-none tracking-[-0.045em] font-bold"
            style={{ fontSize: "clamp(2.5rem, 8vw, 7rem)" }}
          >
            {wordmark}
          </div>
          {tagline ? (
            <p className="mt-4 text-[11px] uppercase tracking-[0.32em] text-ink/65">
              {tagline}
            </p>
          ) : null}
        </div>

        {/* Small credits — AJ's other projects + partner shoutouts */}
        <div className="mt-12 flex flex-col gap-3 text-[10px] uppercase tracking-[0.28em] text-ink/65">
          {copy.credits.map((credit) => (
            <div
              key={credit.label}
              className="flex flex-col gap-2 md:flex-row md:items-center md:gap-6"
            >
              <span>{credit.label}</span>
              <a
                href={credit.link.href}
                {...linkCtaProps("footer", credit.link.href)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 transition-colors hover:text-ink/80"
              >
                {credit.link.text}
                <span aria-hidden>→</span>
              </a>
            </div>
          ))}
        </div>

        {/* The River Report, site wide, above the legal links */}
        <div className="mt-12 border-t border-ink/10 pt-10">
          <NewsletterSignup variant="compact" placement="footer" cell={cell} />
        </div>

        {/* Legal row */}
        <div className="mt-6 flex flex-col gap-4 border-t border-ink/10 pt-6 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[10px] uppercase tracking-[0.28em] text-ink/65">
            <span>{fillSlots(copy.copyright, { year })}</span>
            {copy.legalLinks.map((l) => (
              <a key={l.href} href={l.href} {...linkCtaProps("footer", l.href)} className="hover:text-ink">
                {l.text}
              </a>
            ))}
            <span>{copy.equalHousing}</span>
          </div>

          <BackToTop label={copy.backToTop} />
        </div>
      </div>
      </div>
    </footer>
  );
}
