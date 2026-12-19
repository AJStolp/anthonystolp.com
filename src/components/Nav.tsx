"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { lockPageScroll } from "@/components/LenisProvider";
import { ctaProps, linkCtaProps } from "@/lib/cta";
import type { SiteChromeCopy } from "@/content/schema/site-chrome";

const SCROLL_THRESHOLD = 80;
const MOBILE_NAV_ID = "mobile-nav";

type Props = {
  // The header's words, from content/site/chrome.ts (T-212). PublicShell, a
  // server component, loads them and passes them in, so this client component
  // does not carry its own copy of the file.
  copy: SiteChromeCopy["nav"];
};

export function Nav({ copy }: Props) {
  const lastY = useRef(0);
  const ticking = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const firstLink = useRef<HTMLAnchorElement>(null);
  const [hidden, setHidden] = useState(false);
  const [withBg, setWithBg] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    lastY.current = window.scrollY;
    const onScroll = () => {
      if (ticking.current) return;
      ticking.current = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const goingDown = y > lastY.current;
        if (y < SCROLL_THRESHOLD) {
          setHidden(false);
          setWithBg(false);
        } else if (goingDown && !mobileOpen) {
          setHidden(true);
        } else {
          setHidden(false);
          setWithBg(true);
        }
        lastY.current = y;
        ticking.current = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [mobileOpen]);

  // Picking a link closes the menu and hands focus back to the menu button.
  // flushSync runs the open effect's cleanup before this click reaches Lenis
  // and the router, so a same page link like /#contact can still scroll.
  const close = () => {
    flushSync(() => setMobileOpen(false));
    button.current?.focus();
  };

  // While the menu is open it behaves like a dialog: focus starts on its first
  // link, Escape closes it, and the page behind can neither scroll nor be
  // reached. Widening the window to lg hides the panel, so that closes it too,
  // or the page would be left inert behind a menu nobody can see.
  useEffect(() => {
    if (!mobileOpen) return;
    firstLink.current?.focus();

    const behind = [document.getElementById("main"), ...document.querySelectorAll("footer")]
      .filter((el): el is HTMLElement => !!el && !el.closest("header") && !el.inert);
    for (const el of behind) el.inert = true;
    const unlockScroll = lockPageScroll();

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMobileOpen(false);
      button.current?.focus();
    };
    const wide = window.matchMedia("(min-width: 64rem)");
    const onWide = () => {
      if (wide.matches) setMobileOpen(false);
    };
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);

    return () => {
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
      unlockScroll();
      for (const el of behind) el.inert = false;
    };
  }, [mobileOpen]);

  // Hiding on scroll down applies only from lg up, where the links sit in the
  // header. Below that the header always stays, with the menu button in it.
  // It never hides while it holds focus, so tabbing into it brings it back,
  // or for a visitor who asks for less motion.
  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 translate-y-0 transition-all duration-300 ${
        hidden ? "motion-safe:lg:not-focus-within:-translate-y-full" : ""
      } ${withBg || mobileOpen ? "bg-white/95 text-ink backdrop-blur-md" : "bg-white text-ink"}`}
    >
      <div className="mx-auto flex max-w-[1600px] items-center justify-between px-6 py-4 md:px-12 md:py-5">
        <Link
          href="/"
          {...ctaProps("nav.logo")}
          className="font-display text-[14px] font-semibold uppercase tracking-[0.28em] text-ink"
          onClick={() => setMobileOpen(false)}
        >
          {copy.home}
        </Link>

        <nav className="hidden items-center gap-8 lg:flex">
          {copy.links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              {...linkCtaProps("nav", l.href, "nav_desktop")}
              className="text-[11px] uppercase tracking-[0.28em] text-ink-soft/75 underline-offset-4 transition-colors hover:text-ink hover:underline"
            >
              {l.text}
            </Link>
          ))}
        </nav>

        <button
          ref={button}
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? copy.closeMenu : copy.openMenu}
          aria-expanded={mobileOpen}
          aria-controls={MOBILE_NAV_ID}
          className="flex h-9 w-9 items-center justify-center text-ink lg:hidden"
        >
          {mobileOpen ? (
            <X className="h-5 w-5" strokeWidth={1.5} />
          ) : (
            <Menu className="h-5 w-5" strokeWidth={1.5} />
          )}
        </button>
      </div>

      {/* Always in the DOM, so aria-controls always points at something.
          `hidden` takes the closed panel out of the tab order. */}
      <nav
        id={MOBILE_NAV_ID}
        hidden={!mobileOpen}
        className="border-t border-ink/10 bg-white lg:hidden"
      >
        <ul className="flex flex-col">
          {copy.links.map((l, i) => (
            <li key={l.href} className="border-b border-ink/5 last:border-b-0">
              <Link
                ref={i === 0 ? firstLink : undefined}
                href={l.href}
                {...linkCtaProps("nav", l.href, "nav_mobile")}
                onClick={close}
                className="block px-6 py-4 text-[12px] uppercase tracking-[0.28em] text-ink"
              >
                {l.text}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
