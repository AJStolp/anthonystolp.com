"use client";

import {
  listingSearchUrl,
  type ListingPlacement,
  type ListingSearch,
} from "@/lib/listing-search";
import { track } from "@/lib/track";

// A plain link to an AgentFire listing search, in the server HTML and in the
// same tab, so it works before hydration and with JavaScript off. The click
// is recorded and never stopped: no preventDefault, no email gate (T-088).
// Its id is `listings.<search>` (T-239); the click sends search_outbound with
// it, and data-listing-search keeps CtaClickTracking from also sending
// cta_click.
export function ListingSearchLink({
  search,
  placement,
  className,
  children,
}: {
  search: ListingSearch;
  placement: ListingPlacement;
  className?: string;
  children: React.ReactNode;
}) {
  const ctaId = `listings.${search}`;
  return (
    <a
      href={listingSearchUrl(search, placement)}
      data-cta-id={ctaId}
      data-placement={placement}
      data-listing-search=""
      onClick={() =>
        track({
          event: "search_outbound",
          properties: { town: search, source: "direct", placement, cta_id: ctaId },
        })
      }
      className={className}
    >
      {children}
    </a>
  );
}
