"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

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

    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  return <>{children}</>;
}
