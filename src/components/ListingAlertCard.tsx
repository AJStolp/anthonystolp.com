"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { captureAttribution } from "@/lib/attribution";
import { BEDS, PRICE_RANGES } from "@/lib/listing-leads";
import { track } from "@/lib/track";
import { FIELD_TONES, Select } from "@/components/Field";
import { Honeypot } from "@/components/Honeypot";
import { leadErrorType, postLead, type LeadReply } from "@/lib/lead-submit";
import { newsletterCheckboxId, type FormPlacement } from "@/lib/form-ids";
import {
  formContext,
  leadFormError,
  leadFormInvalid,
  leadFormSubmit,
  onLeadFormStart,
} from "@/lib/lead-form-events";
import raw from "@content/site/forms";
import { load } from "@/content/load";
import { schema as formsSchema } from "@/content/schema/site-forms";
import { fillSlots } from "@/content/slots";

// The card's words are in content/site/forms.ts (T-212), read here rather than
// passed in, because /buy and the town pages render the card with only a town.
// What a field says when it is filled in wrong stays below.
const copy = load(formsSchema, raw, "site/forms.ts").listingAlert;

const schema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(60),
  lastName: z.string().trim().min(1, "Last name is required").max(60),
  email: z.string().email("Valid email required"),
  // A town page fills this with its own town. The homepage leaves it empty
  // until the visitor picks one from the dropdown.
  town: z.string().min(1, "Choose a town"),
  priceRange: z.string(),
  beds: z.string(),
  termsConsent: z
    .boolean()
    .refine((v) => v === true, { message: "You must agree to continue" }),
  // Unchecked unless the visitor ticks it, and separate from Terms (T-138).
  riverReport: z.boolean(),
});
type FormValues = z.infer<typeof schema>;

// A town page shows the card twice. Its view is counted once a page.
const viewedPaths = new Set<string>();

// The look the text inputs and the dropdowns share. A dropdown takes its space
// from the label above it, since Select keeps a top margin off the select.
const fieldLook = `border-0 border-b border-ink/25 bg-transparent py-3 text-[16px] text-ink outline-none ${FIELD_TONES.light.placeholder} focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-ink/30`;
const fieldClass = `mt-2 w-full ${fieldLook}`;
const labelClass = "block text-[11px] uppercase tracking-[0.28em] text-ink-soft/80";

// "Get new [Town] listings first": an inline sign up on each buy town page,
// never a modal (T-078). Anthony sets up each alert by hand in the MLS, and the
// copy promises only that.
//
// With `towns`, as on the homepage (T-095), the visitor picks the town from a
// labelled dropdown, and the lead, listing_alert_lead and the "You're set"
// line carry that choice. The heading, the intro, the button and the view
// event keep `town`, which there is "Ozaukee County".
//
// `placement` says which card it is on its form events and its lead (T-243):
// the homepage's, /buy's, or a town page's first or last.
const FORM_ID = "listing_alert";

export function ListingAlertCard({
  town,
  towns,
  placement = "town_page",
}: {
  town: string;
  towns?: readonly string[];
  placement?: FormPlacement<typeof FORM_ID>;
}) {
  const onStart = onLeadFormStart(FORM_ID, placement);
  const rootRef = useRef<HTMLElement | null>(null);
  const [done, setDone] = useState(false);
  const [signedUpTown, setSignedUpTown] = useState(town);
  const [honeypot, setHoneypot] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const id = useId();
  const headingId = `${id}-heading`;
  const townId = `${id}-town`;
  const townErrorId = `${id}-town-error`;
  const firstId = `${id}-first`;
  const firstErrorId = `${id}-first-error`;
  const lastId = `${id}-last`;
  const lastErrorId = `${id}-last-error`;
  const emailId = `${id}-email`;
  const emailErrorId = `${id}-email-error`;
  const priceId = `${id}-price`;
  const bedsId = `${id}-beds`;
  const termsId = `${id}-terms`;
  const termsErrorId = `${id}-terms-error`;
  const riverReportId = `${id}-river-report`;
  const formErrorId = `${id}-form-error`;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      firstName: "",
      lastName: "",
      town: towns ? "" : town,
      priceRange: "",
      beds: "",
      termsConsent: false,
      riverReport: false,
    },
  });

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      const path = window.location.pathname;
      if (viewedPaths.has(path)) return;
      viewedPaths.add(path);
      track({ event: "listing_alert_view", properties: { town, page_path: path } });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [town]);

  const onSubmit = async (values: FormValues) => {
    setSubmitError(null);
    const chosenTown = towns ? values.town : town;
    leadFormSubmit(FORM_ID, placement);
    // The River Report box makes a signup of its own.
    if (values.riverReport) leadFormSubmit(newsletterCheckboxId(FORM_ID), placement);
    let reply: LeadReply | null = null;
    try {
      reply = await postLead(
        {
          source: "listing-alert",
          formId: FORM_ID,
          funnelStep: "completed",
          intent: "buy",
          firstName: values.firstName,
          lastName: values.lastName,
          email: values.email,
          town: chosenTown,
          ...(values.priceRange ? { priceRange: values.priceRange } : {}),
          ...(values.beds ? { beds: values.beds } : {}),
          termsConsent: values.termsConsent,
          riverReport: values.riverReport,
          ...captureAttribution(),
        },
        honeypot,
      );
    } catch {
      // The request never reached the server: the same error.
    }
    // Only an accepted sign up is a success, or a conversion: the honeypot
    // answers 200 too (T-217).
    if (!reply?.accepted) {
      leadFormError(FORM_ID, leadErrorType(reply));
      setSubmitError(copy.failed);
      return;
    }
    track({
      event: "listing_alert_lead",
      properties: {
        ...formContext(FORM_ID, placement),
        town: chosenTown,
        ...(values.priceRange ? { price_range: values.priceRange } : {}),
        ...(values.beds ? { beds: values.beds } : {}),
        page_path: window.location.pathname,
      },
    });
    setSignedUpTown(chosenTown);
    setDone(true);
  };

  return (
    <section
      ref={rootRef}
      aria-labelledby={headingId}
      className="mt-16 w-full border border-ink/15 p-6 md:p-8"
    >
      <h2
        id={headingId}
        className="font-display text-2xl font-semibold tracking-[-0.01em] text-ink"
      >
        {fillSlots(copy.heading, { town })}
      </h2>
      <div role="status" aria-live="polite">
        {done ? (
          <p className="mt-4 max-w-xl text-[15px] leading-[1.7] text-ink-soft">
            {fillSlots(copy.done, { town: signedUpTown })}
          </p>
        ) : null}
      </div>
      {done ? null : (
        <>
          <p className="mt-4 max-w-xl text-[15px] leading-[1.7] text-ink-soft/80">
            {fillSlots(copy.intro, { town })}
          </p>
          <form
            onSubmit={handleSubmit(onSubmit, (invalid) => leadFormInvalid(FORM_ID, invalid))}
            onFocus={onStart}
            onInput={onStart}
            noValidate
            className="mt-6 space-y-6"
          >
            <Honeypot value={honeypot} onChange={setHoneypot} />
            {towns ? (
              <div>
                <label htmlFor={townId} className={`${labelClass} mb-2`}>
                  {copy.town}
                </label>
                <Select
                  tone="light"
                  id={townId}
                  aria-required="true"
                  aria-invalid={errors.town ? "true" : undefined}
                  aria-describedby={errors.town ? townErrorId : undefined}
                  {...register("town")}
                  className={fieldLook}
                >
                  <option value="">{copy.chooseTown}</option>
                  {towns.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
                {errors.town ? (
                  <p id={townErrorId} role="alert" className="mt-2 text-[12px] text-accent">
                    {errors.town.message}
                  </p>
                ) : null}
              </div>
            ) : null}
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <label htmlFor={firstId} className={labelClass}>
                  {copy.firstName}
                </label>
                <input
                  id={firstId}
                  type="text"
                  autoComplete="given-name"
                  aria-required="true"
                  aria-invalid={errors.firstName ? "true" : undefined}
                  aria-describedby={errors.firstName ? firstErrorId : undefined}
                  {...register("firstName")}
                  className={fieldClass}
                />
                {errors.firstName ? (
                  <p id={firstErrorId} role="alert" className="mt-2 text-[12px] text-accent">
                    {errors.firstName.message}
                  </p>
                ) : null}
              </div>
              <div>
                <label htmlFor={lastId} className={labelClass}>
                  {copy.lastName}
                </label>
                <input
                  id={lastId}
                  type="text"
                  autoComplete="family-name"
                  aria-required="true"
                  aria-invalid={errors.lastName ? "true" : undefined}
                  aria-describedby={errors.lastName ? lastErrorId : undefined}
                  {...register("lastName")}
                  className={fieldClass}
                />
                {errors.lastName ? (
                  <p id={lastErrorId} role="alert" className="mt-2 text-[12px] text-accent">
                    {errors.lastName.message}
                  </p>
                ) : null}
              </div>
            </div>
            <div>
              <label htmlFor={emailId} className={labelClass}>
                {copy.email}
              </label>
              <input
                id={emailId}
                type="email"
                autoComplete="email"
                inputMode="email"
                aria-required="true"
                aria-invalid={errors.email ? "true" : undefined}
                aria-describedby={errors.email ? emailErrorId : undefined}
                {...register("email")}
                className={fieldClass}
              />
              {errors.email ? (
                <p id={emailErrorId} role="alert" className="mt-2 text-[12px] text-accent">
                  {errors.email.message}
                </p>
              ) : null}
            </div>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <label htmlFor={priceId} className={`${labelClass} mb-2`}>
                  {copy.price}
                </label>
                <Select
                  tone="light"
                  id={priceId}
                  {...register("priceRange")}
                  className={fieldLook}
                >
                  <option value="">{copy.anyPrice}</option>
                  {PRICE_RANGES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label htmlFor={bedsId} className={`${labelClass} mb-2`}>
                  {copy.beds}
                </label>
                <Select tone="light" id={bedsId} {...register("beds")} className={fieldLook}>
                  <option value="">{copy.anyBeds}</option>
                  {BEDS.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <label
                htmlFor={termsId}
                className="flex items-start gap-3 text-[13px] leading-[1.55] text-ink-soft"
              >
                <input
                  id={termsId}
                  type="checkbox"
                  aria-required="true"
                  aria-invalid={errors.termsConsent ? "true" : undefined}
                  aria-describedby={errors.termsConsent ? termsErrorId : undefined}
                  {...register("termsConsent")}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-ink"
                />
                <span>
                  I agree to the{" "}
                  <a href="/terms" className="underline underline-offset-2">
                    Terms
                  </a>{" "}
                  and{" "}
                  <a href="/privacy" className="underline underline-offset-2">
                    Privacy Policy
                  </a>
                  .
                </span>
              </label>
              {errors.termsConsent ? (
                <p id={termsErrorId} role="alert" className="mt-2 text-[12px] text-accent">
                  {errors.termsConsent.message}
                </p>
              ) : null}
            </div>
            <div>
              <label
                htmlFor={riverReportId}
                className="flex items-start gap-3 text-[13px] leading-[1.55] text-ink-soft"
              >
                <input
                  id={riverReportId}
                  type="checkbox"
                  {...register("riverReport")}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-ink"
                />
                <span>{copy.riverReport}</span>
              </label>
            </div>
            <div>
              <button
                type="submit"
                disabled={isSubmitting}
                aria-describedby={submitError ? formErrorId : undefined}
                className="inline-flex min-h-11 items-center justify-center border border-ink bg-ink px-8 py-4 text-[12px] uppercase tracking-[0.28em] text-white transition-all hover:bg-transparent hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:opacity-50"
              >
                {isSubmitting ? copy.sending : fillSlots(copy.submit, { town })}
              </button>
              {submitError ? (
                <p id={formErrorId} role="alert" className="mt-3 text-[12px] text-accent">
                  {submitError}
                </p>
              ) : null}
            </div>
          </form>
        </>
      )}
    </section>
  );
}
