"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// The running instance, so lockPageScroll can pause it. Null under reduced
// motion and before mount.
let current: Lenis | null = null;

/**
 * Stop the page behind an open menu from scrolling, and return the undo.
 *
 * `overflow: hidden` alone is not enough while Lenis runs: it takes the wheel
 * itself and scrolls with `window.scrollTo`, which overflow does not stop. So
 * Lenis is paused as well, and the overflow covers touch and reduced motion,
 * where there is no Lenis.
 */
export function lockPageScroll(): () => void {
  const root = document.documentElement;
  const before = root.style.overflow;
  const lenis = current;
  root.style.overflow = "hidden";
  lenis?.stop();
  return () => {
    root.style.overflow = before;
    lenis?.start();
  };
}

export function LenisProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    // A visitor who asks for less motion gets the browser's own scrolling:
    // no Lenis, no ticker hook (T-153). Read once at mount, so a change to
    // the setting mid visit applies on the next page load. Same page links
    // like the hero's href="#homes" then jump, since globals.css sets no
    // smooth scroll-behavior of its own.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Lenis drives the page's scrolling, so CSS scroll-behavior has no say.
    // anchors makes a same page link glide to its target (T-089), stopping
    // at the target's scroll-margin-top.
    const lenis = new Lenis({
      lerp: 0.08,
      smoothWheel: true,
      anchors: true,
    });

    lenis.on("scroll", ScrollTrigger.update);
    current = lenis;

    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      if (current === lenis) current = null;
    };
  }, []);

  return <>{children}</>;
}
