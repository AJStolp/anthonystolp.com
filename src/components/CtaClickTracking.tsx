"use client";

import { useEffect } from "react";
import { ctaClickFor } from "@/lib/cta-click";
import { track } from "@/lib/track";

// Mounted once at the root layout, beside ContactClickTracking (T-239). A click
// on anything carrying data-cta-id sends cta_click, so a CTA needs no click
// handler of its own and a server component can carry one. What counts, and
// what is sent, is decided in src/lib/cta-click.ts.
export function CtaClickTracking() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const click = ctaClickFor(e.target, window.location.href);
      if (click) track({ event: "cta_click", properties: click });
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
