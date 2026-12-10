import { FIELD_TONES } from "@/components/Field";
import { GetAlertsLine } from "@/components/GetAlertsLine";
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
  // A seller types the address here, and /home-value starts its form with
  // it, so they never type it twice.
  if (intent === "sell") {
    return (
      <form
        action="/home-value"
        method="get"
        className="flex w-full max-w-xl flex-col gap-3 sm:flex-row"
      >
        <label htmlFor={`hv-address-${slug}`} className="sr-only">
          {copy.sell.label}
        </label>
        <input
          id={`hv-address-${slug}`}
          name="address"
          required
          autoComplete="street-address"
          placeholder={town ? fillSlots(copy.sell.townPlaceholder, { town }) : copy.sell.placeholder}
          className={`min-w-0 flex-1 border border-ink/30 bg-white px-4 py-4 text-[15px] text-ink outline-none ${FIELD_TONES.light.placeholder} focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-ink/60`}
        />
        <input type="hidden" name="utm_source" value="niche" />
        <input type="hidden" name="utm_campaign" value={slug} />
        <button
          type="submit"
          className="group inline-flex items-center justify-center gap-3 whitespace-nowrap border border-ink bg-ink px-8 py-4 text-[12px] uppercase tracking-[0.32em] text-white transition-all hover:bg-transparent hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
        >
          {copy.sell.submit}
          <span aria-hidden className="transition-transform group-hover:translate-x-1">
            →
          </span>
        </button>
      </form>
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
      <GetAlertsLine town={town} />
    </>
  );
}
