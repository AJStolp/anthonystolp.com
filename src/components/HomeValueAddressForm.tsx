"use client";

import type { FormEvent } from "react";
import { FIELD_TONES } from "@/components/Field";
import { handOffAddress } from "@/lib/address-handoff";
import { ctaProps } from "@/lib/cta";
import { leadFormError, leadFormSubmit, onLeadFormStart } from "@/lib/lead-form-events";

type Props = {
  slug: string;
  label: string;
  placeholder: string;
  submit: string;
};

// The town page's address box. A seller types the address here, and
// /home-value starts its form with it, so they never type it twice.
//
// It goes there through sessionStorage, never the URL, because GA4 and the
// Ahrefs script record every page URL (T-250). With JavaScript off it is still
// a GET form, so the address arrives as ?address= and the funnel cuts it from
// the address bar; neither script runs without JavaScript anyway.
//
// It is the niche_address form (T-243): a focus sends lead_form_start, the
// browser refusing an empty box sends lead_form_error, and a submit sends
// lead_form_submit beside the button's cta_click. Both go by sendBeacon, so
// the move to /home-value does not cut them off.
const FORM_ID = "niche_address";
const PLACEMENT = "town_page";

export function HomeValueAddressForm({ slug, label, placeholder, submit }: Props) {
  const onStart = onLeadFormStart(FORM_ID, PLACEMENT);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    const data = new FormData(e.currentTarget);
    const address = String(data.get("address") ?? "").trim();
    if (address) leadFormSubmit(FORM_ID, PLACEMENT);
    // Storage refused: the form submits the old way rather than lose it.
    if (!address || !handOffAddress(address)) return;
    e.preventDefault();
    // It carries no UTM tags: the box is a link of ours, and a link of ours
    // never names the visitor's source (T-240). The cta_click on the button
    // says which box it was. A full load, as the GET form makes with
    // JavaScript off, so /home-value starts the same way on either path.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/home-value");
  };

  return (
    <form
      action="/home-value"
      method="get"
      onSubmit={onSubmit}
      onFocus={onStart}
      onInput={onStart}
      className="flex w-full max-w-xl flex-col gap-3 sm:flex-row"
    >
      <label htmlFor={`hv-address-${slug}`} className="sr-only">
        {label}
      </label>
      <input
        id={`hv-address-${slug}`}
        name="address"
        required
        onInvalid={() => leadFormError(FORM_ID, "validation", "address")}
        autoComplete="street-address"
        placeholder={placeholder}
        className={`min-w-0 flex-1 border border-ink/30 bg-white px-4 py-4 text-[15px] text-ink outline-none ${FIELD_TONES.light.placeholder} focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-ink/60`}
      />
      <button
        type="submit"
        {...ctaProps("niche.sell_submit")}
        className="group inline-flex items-center justify-center gap-3 whitespace-nowrap border border-ink bg-ink px-8 py-4 text-[12px] uppercase tracking-[0.32em] text-white transition-all hover:bg-transparent hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
      >
        {submit}
        <span aria-hidden className="transition-transform group-hover:translate-x-1">
          →
        </span>
      </button>
    </form>
  );
}
