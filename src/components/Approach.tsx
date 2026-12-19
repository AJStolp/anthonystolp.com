"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { ArrowRight, Check } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { FALLBACK_SEARCH, listingSearchUrl } from "@/lib/listing-search";
import { track } from "@/lib/track";
import type { HomeCopy } from "@/content/schema/home";

type Copy = HomeCopy["approach"];

type Service = {
  n: string;
  key: "buy" | "sell" | "search";
  word: string;
  short: string;
  points: string[];
  cta: string;
  image: string;
  // What the photo shows. Each card is a link, so its photo is not decorative
  // (T-146). The alt travels with the photo, which is the code's.
  alt: string;
  href: string;
};

// The three cards' words are in content/pages/home.ts (T-212). Their order,
// photos, the photos' alt text and the listings search link are the code's.
function services(copy: Copy): Service[] {
  const { buy, sell, search } = copy;
  return [
    {
      n: "01",
      key: "buy",
      word: buy.word,
      short: buy.short,
      points: buy.points,
      cta: buy.link.text,
      image: "/images/services/buy.webp",
      alt: "Aerial view of a wooded property beside a lake, its boundary outlined",
      href: buy.link.href,
    },
    {
      n: "02",
      key: "sell",
      word: sell.word,
      short: sell.short,
      points: sell.points,
      cta: sell.link.text,
      image: "/images/services/home.webp",
      alt: "A two story home with a stone front and wood garage doors among pine trees",
      href: sell.link.href,
    },
    {
      n: "03",
      key: "search",
      word: search.word,
      short: search.short,
      points: search.points,
      cta: search.cta,
      image: "/images/services/aerial.webp",
      alt: "Aerial view of a forested, rocky shoreline on a large lake",
      href: listingSearchUrl(FALLBACK_SEARCH, "hero"),
    },
  ];
}

// Its words are passed in by the page, so this client component does not carry
// its own copy of the content file.
export function Approach({ copy }: { copy: Copy }) {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!sectionRef.current) return;
    gsap.registerPlugin(ScrollTrigger);

    // Only for visitors who have not asked for less motion (T-153).
    const mm = gsap.matchMedia(sectionRef);
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(
        ".svc-fade",
        { y: 32, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.9,
          ease: "expo.out",
          stagger: 0.09,
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 75%",
          },
        },
      );
    });

    return () => mm.revert();
  }, []);

  return (
    <section
      id="approach"
      ref={sectionRef}
      aria-labelledby="approach-heading"
      className="border-b border-ink/10 bg-white"
    >
      <div className="mx-auto max-w-6xl px-6 py-16 md:px-12 md:py-20">
        <p className="text-[10px] font-medium uppercase tracking-[0.32em] text-ink-soft/70">
          {copy.eyebrow}
        </p>
        <h2
          id="approach-heading"
          className="mt-3 max-w-xl font-display text-[clamp(1.75rem,3vw,2.5rem)] font-semibold leading-[1.15] tracking-[-0.02em]"
        >
          {copy.heading}
        </h2>

        <div className="mt-10 grid grid-cols-1 gap-6 md:mt-12 md:grid-cols-3 md:gap-8">
          {services(copy).map((s) => {
            // The listings search opens in the same tab, with no gate, and the
            // click is recorded without stopping it (T-088).
            const isSearch = s.key === "search";
            const isExternal = s.href.startsWith("http");
            return (
              <a
                key={s.key}
                href={s.href}
                target={isExternal && !isSearch ? "_blank" : undefined}
                rel={isExternal && !isSearch ? "noopener noreferrer" : undefined}
                onClick={
                  isSearch
                    ? () =>
                        track({
                          event: "search_outbound",
                          properties: {
                            town: FALLBACK_SEARCH,
                            source: "direct",
                            placement: "hero",
                          },
                        })
                    : undefined
                }
                className="svc-fade group flex flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_18px_50px_-14px_rgba(26,28,28,0.3)] transition-shadow duration-500 hover:shadow-[0_26px_64px_-14px_rgba(26,28,28,0.36)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-4 focus-visible:ring-offset-white"
              >
                {/* Photo — badge straddles the lower edge, so it lives outside
                    the overflow-hidden wrapper that clips the hover zoom. */}
                <div className="relative w-full">
                  <div className="aspect-[4/3] w-full overflow-hidden bg-ink/5">
                    <Image
                      src={s.image}
                      alt={s.alt}
                      width={640}
                      height={480}
                      sizes="(min-width: 768px) 33vw, 100vw"
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                    />
                  </div>
                  <span
                    aria-hidden
                    className="absolute -bottom-5 left-6 grid h-10 w-10 place-items-center rounded-full bg-ink text-[11px] font-semibold tracking-[0.08em] text-white ring-4 ring-white"
                  >
                    {s.n}
                  </span>
                </div>

                <div className="flex flex-1 flex-col px-6 pb-6 pt-9">
                  <h3 className="font-display text-2xl font-semibold leading-tight tracking-[-0.02em] text-ink">
                    {s.word}
                  </h3>
                  <p className="mt-2 text-[15px] leading-[1.6] text-ink/70">
                    {s.short}
                  </p>

                  <ul className="mt-5 space-y-2.5 border-t border-ink/10 pt-5">
                    {s.points.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2.5 text-[13px] leading-[1.5] text-ink-soft"
                      >
                        <Check
                          aria-hidden
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent"
                          strokeWidth={2.5}
                        />
                        {point}
                      </li>
                    ))}
                  </ul>

                  <span className="mt-6 inline-flex items-center gap-2 pt-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-ink/70 transition-colors group-hover:text-accent">
                    {s.cta}
                    <ArrowRight
                      aria-hidden
                      className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
                      strokeWidth={2}
                    />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}
