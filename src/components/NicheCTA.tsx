import { GetAlertsLine } from "@/components/GetAlertsLine";
import { HomeValueAddressForm } from "@/components/HomeValueAddressForm";
import { ListingSearchLink } from "@/components/ListingSearchLink";
import { listingSearchForSlug } from "@/lib/listing-search";
import raw from "@content/templates/search";
import { load } from "@/content/load";
import { fillSlots } from "@/content/slots";
import { schema } from "@/content/schema/template-search";

// Its words are in content/templates/search.ts, the town page template's own
// copy, since only that template draws it (T-220).
const copy = load(schema, raw, "templates/search.ts").cta;

type Props = {
  intent: "buy" | "sell";
  slug: string;
  // Names the town on the button and the alerts line. Omitted where there is
  // no one town.
  town?: string;
};

export function NicheCTA({ intent, slug, town }: Props) {
  // A seller types the address here, and /home-value starts its form with it.
  if (intent === "sell") {
    return (
      <HomeValueAddressForm
        slug={slug}
        label={copy.sell.label}
        placeholder={town ? fillSlots(copy.sell.townPlaceholder, { town }) : copy.sell.placeholder}
        submit={copy.sell.submit}
      />
    );
  }

  // Straight to the town's listings, with the alert sign up one line below
  // for anyone who would rather be sent them (T-088).
  return (
    <>
      <ListingSearchLink
        search={listingSearchForSlug(slug)}
        placement="town_page"
        className="inline-flex items-center justify-center border border-ink bg-ink px-8 py-4 text-center text-[12px] uppercase tracking-[0.32em] text-white transition-all hover:bg-transparent hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
      >
        {town ? fillSlots(copy.buy.townLink, { town }) : copy.buy.link}
      </ListingSearchLink>
      <GetAlertsLine town={town} placement="town_page" />
    </>
  );
}
