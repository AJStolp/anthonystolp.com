"use client";

import { useEffect } from "react";
import { clickEventFor } from "@/lib/contact-click";
import type { NumberLabels } from "@/lib/number-labels";
import { track } from "@/lib/track";

// Mounted once at the root layout. A tap on any tel:, sms: or mailto: link
// anywhere on the site sends call_click, text_click or email_click, the vCard
// on /card sends contact_card_save, and a link out to another site sends
// external_click (T-244), so no link needs a click handler of its own and
// server components can carry one. A link says where it sits with
// data-placement and data-cta-id. What counts, and what is sent, is decided in
// src/lib/contact-click.ts.
//
// `numbers` is the agent's own numbers by digits (src/lib/number-labels.ts),
// so a tap reports cell, office or ai_line and never the number.
export function ContactClickTracking({ numbers }: { numbers: NumberLabels }) {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const click = clickEventFor(e.target, window.location.href, numbers);
      if (click) track(click);
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, [numbers]);

  return null;
}
