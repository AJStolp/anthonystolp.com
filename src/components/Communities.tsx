import Link from "next/link";
import { getAgentProfile } from "@/lib/agent-profile";
import {
  COMMUNITIES,
  GUIDES,
  WASHINGTON_COMMUNITIES,
  homesHref,
  valueHref,
  type Community,
} from "@/lib/communities";
import { telHref } from "@/lib/phone";
import { contactProps, linkCtaProps } from "@/lib/cta";
import type { HomeCopy } from "@/content/schema/home";

type Copy = HomeCopy["communities"];

// A server component so the links are in the HTML a crawler fetches, not
// added after JavaScript runs. Its words are in content/pages/home.ts (T-212);
// the towns and guides are the town pages'.
export function Communities({ copy }: { copy: Copy }) {
  const cell = getAgentProfile().mobilePhone;
  return (
    <section
      id="communities"
      aria-labelledby="communities-heading"
      className="border-b border-ink/10 bg-white"
    >
      <div className="mx-auto max-w-6xl px-6 py-16 md:px-12 md:py-20">
        <p className="text-[10px] font-medium uppercase tracking-[0.32em] text-ink-soft/70">
          {copy.eyebrow}
        </p>
        <h2
          id="communities-heading"
          className="mt-3 max-w-xl font-display text-[clamp(1.75rem,3vw,2.5rem)] font-semibold leading-[1.15] tracking-[-0.02em]"
        >
          {copy.heading}
        </h2>
        <p className="mt-4 max-w-xl text-[15px] leading-[1.7] text-ink/70">
          {copy.intro}
        </p>

        {/* Each card draws its own right and bottom edge, so the empty cells
            after the seventh town stay white instead of showing a grey block. */}
        <ul className="mt-10 grid grid-cols-1 border-t border-l border-ink/10 sm:grid-cols-2 lg:grid-cols-3 md:mt-12">
          {COMMUNITIES.map((c) => (
            <CommunityCard key={c.slug} c={c} copy={copy} />
          ))}
        </ul>

        <h3
          id="communities-washington"
          className="mt-12 font-display text-xl font-semibold tracking-[-0.01em] text-ink md:mt-14"
        >
          {copy.washington}
        </h3>
        <ul
          aria-labelledby="communities-washington"
          className="mt-6 grid grid-cols-1 border-t border-l border-ink/10 sm:grid-cols-2 lg:grid-cols-3"
        >
          {WASHINGTON_COMMUNITIES.map((c) => (
            <CommunityCard key={c.slug} c={c} copy={copy} />
          ))}
        </ul>

        {/* Plain text until Jackson and Slinger have pages of their own. */}
        <p className="mt-8 max-w-2xl text-[15px] leading-[1.7] text-ink/70">
          {copy.alsoServing.lead}{" "}
          <a
            href={telHref(cell)}
            {...contactProps("call", "communities")}
            className="text-ink underline underline-offset-4"
          >
            {cell}
          </a>{" "}
          {copy.alsoServing.tail}
        </p>

        {/* The guides in the body, not only the footer (T-160). An h3 and a
            list, not a section: the e2e test reads this section up to its
            first closing tag. */}
        <h3
          id="communities-guides"
          className="mt-12 font-display text-xl font-semibold tracking-[-0.01em] text-ink md:mt-14"
        >
          {copy.guides}
        </h3>
        <ul
          aria-labelledby="communities-guides"
          className="mt-4 flex flex-col gap-1 text-[15px]"
        >
          {GUIDES.map((g) => (
            <li key={g.href}>
              <Link
                href={g.href}
                {...linkCtaProps("communities", g.href)}
                className="py-1 text-ink/70 underline underline-offset-4 hover:text-ink"
              >
                {g.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function CommunityCard({ c, copy }: { c: Community; copy: Copy }) {
  return (
    <li className="border-r border-b border-ink/10 p-6">
      <p className="font-display text-xl font-semibold tracking-[-0.01em] text-ink">
        {c.name}
      </p>
      {c.zip ? (
        <p className="mt-1 text-[11px] uppercase tracking-[0.28em] text-ink-soft/70">
          {c.zip}
        </p>
      ) : null}
      <div className="mt-4 flex flex-col gap-1 text-[14px]">
        <Link
          href={homesHref(c.slug)}
          {...linkCtaProps("communities", homesHref(c.slug))}
          className="py-1 text-ink underline-offset-4 hover:underline"
        >
          {c.name} {copy.homes}
        </Link>
        <Link
          href={valueHref(c.slug)}
          {...linkCtaProps("communities", valueHref(c.slug))}
          className="py-1 text-ink/70 underline-offset-4 hover:text-ink hover:underline"
        >
          {c.name} {copy.values}
        </Link>
      </div>
    </li>
  );
}
