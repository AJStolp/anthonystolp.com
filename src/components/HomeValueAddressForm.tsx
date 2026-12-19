"use client";

import type { FormEvent } from "react";
import { FIELD_TONES } from "@/components/Field";
import { handOffAddress } from "@/lib/address-handoff";
import { ctaProps } from "@/lib/cta";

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
export function HomeValueAddressForm({ slug, label, placeholder, submit }: Props) {
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    const data = new FormData(e.currentTarget);
    const address = String(data.get("address") ?? "").trim();
    // Storage refused: the form submits the old way rather than lose it.
    if (!address || !handOffAddress(address)) return;
    e.preventDefault();
    data.delete("address");
    const query = new URLSearchParams();
    for (const [key, value] of data) {
      if (typeof value === "string") query.append(key, value);
    }
    const qs = query.toString();
    // A full load, as the GET form was, so the landing page records its UTMs
    // the same way it always has.
    window.location.assign(qs ? `/home-value?${qs}` : "/home-value");
  };

  return (
    <form
      action="/home-value"
      method="get"
      onSubmit={onSubmit}
      className="flex w-full max-w-xl flex-col gap-3 sm:flex-row"
    >
      <label htmlFor={`hv-address-${slug}`} className="sr-only">
        {label}
      </label>
      <input
        id={`hv-address-${slug}`}
        name="address"
        required
        autoComplete="street-address"
        placeholder={placeholder}
        className={`min-w-0 flex-1 border border-ink/30 bg-white px-4 py-4 text-[15px] text-ink outline-none ${FIELD_TONES.light.placeholder} focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-ink/60`}
      />
      <input type="hidden" name="utm_source" value="niche" />
      <input type="hidden" name="utm_campaign" value={slug} />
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
