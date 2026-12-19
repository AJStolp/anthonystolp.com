"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { persistAttribution } from "@/lib/attribution";
import { track } from "@/lib/track";
import { getOrCreateVisitorId } from "@/lib/visitor";

// Mounted once at the root layout. Mints the visitor cookie on first load
// and fires a page_view on every route change. Search params are captured
// in the track call via window.location, so we don't need useSearchParams
// (which would force a Suspense boundary).

export function TrackingInit() {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    getOrCreateVisitorId();
    // Runs before the page_view below, so an ad click is banked even if the
    // visitor navigates away from the landing page before converting, and the
    // visitor's first page load is kept as their first touch (T-240).
    persistAttribution();
    // The listings email gate is gone (T-088); clear the key it left behind.
    // Remove this line after 2027-01-01.
    try { localStorage.removeItem("as_gate_seen") } catch {}
  }, []);

  useEffect(() => {
    if (!pathname) return;
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    track({ event: "page_view" });
  }, [pathname]);

  return null;
}
