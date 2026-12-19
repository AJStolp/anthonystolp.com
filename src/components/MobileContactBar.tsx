"use client";

import { usePathname } from "next/navigation";
import type { SiteChromeCopy } from "@/content/schema/site-chrome";
import { contactProps } from "@/lib/cta";
import { smsHref, telHref } from "@/lib/phone";

// Pages with their own call and text buttons, or no visitors to convert.
const HIDDEN_ON = ["/admin", "/card"];

// One thumb tap to call or text Anthony, on phones only (hidden from md up).
// ContactClickTracking reports the taps as call_click and text_click with
// placement sticky_bar. The spacer keeps the bar from covering the bottom of
// the footer and the consent checkboxes.
//
// Its words, the text message's opening line included, are in
// content/site/chrome.ts (T-212); the root layout loads them and passes them in.
export function MobileContactBar({
  cell,
  copy,
}: {
  cell: string;
  copy: SiteChromeCopy["contactBar"];
}) {
  const pathname = usePathname() ?? "";
  if (HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return null;
  }

  return (
    <>
      <div
        aria-hidden
        className="md:hidden"
        style={{ height: "calc(3.25rem + env(safe-area-inset-bottom))" }}
      />
      <nav
        aria-label={copy.label}
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 border-t border-ink/10 bg-white/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <a
          href={telHref(cell)}
          {...contactProps("call", "sticky_bar")}
          aria-label={copy.callLabel}
          className="flex items-center justify-center py-4 text-[12px] uppercase tracking-[0.28em] text-ink"
        >
          {copy.call}
        </a>
        <a
          href={smsHref(cell, copy.textMessage)}
          {...contactProps("text", "sticky_bar")}
          aria-label={copy.textLabel}
          className="flex items-center justify-center bg-ink py-4 text-[12px] uppercase tracking-[0.28em] text-white"
        >
          {copy.text}
        </a>
      </nav>
    </>
  );
}
