"use client";

import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { captureAttribution } from "@/lib/attribution";
import type { schema as copySchema } from "@/content/schema/newsletter-signup";
import { NEWSLETTER_SOURCE, NEWSLETTER_ZIPS, STREET_SMS_BODY } from "@/lib/newsletter";
import { smsHref, telHref } from "@/lib/phone";
import { track } from "@/lib/track";
import { getOrCreateVisitorId } from "@/lib/visitor";
import { FIELD_TONES, Select } from "@/components/Field";
import { Honeypot } from "@/components/Honeypot";
import { leadErrorType, postLead, type LeadReply } from "@/lib/lead-submit";
import { newsletterFormId, type NewsletterPlacement } from "@/lib/form-ids";
import {
  formContext,
  leadFormError,
  leadFormInvalid,
  leadFormSubmit,
  onLeadFormStart,
} from "@/lib/lead-form-events";

// The River Report signup (T-113), replacing the homepage's monthly zip code
// report form. "card" is the full signup for pages, "compact" the one line
// email row in the site footer. Both post to /api/lead as
// market-report-subscribe, and the server sends a confirm email: nobody is on
// the list until they click it. Pages use NewsletterSignup, which reads the
// words from content/newsletter/signup.ts on the server and hands them to this
// form (T-210).

// The words, as NewsletterSignup reads them from content/newsletter/signup.ts:
// the ones both variants share, and only the drawn variant's own. The footer's
// row is on every page, so the card's words never ride in its props (T-220).
type Words = z.output<typeof copySchema>;
export type NewsletterSignupCopy = Pick<Words, "errors" | "sending"> &
  ({ variant: "card"; card: Words["card"] } | { variant: "compact"; compact: Words["compact"] });

const zipValues = NEWSLETTER_ZIPS.map((z) => z.value) as [string, ...string[]];

const formSchema = (errors: NewsletterSignupCopy["errors"]) =>
  z.object({
    email: z.string().trim().email(errors.email),
    firstName: z.string().trim().max(60),
    zip: z.union([z.literal(""), z.enum(zipValues)]),
    termsConsent: z.boolean().refine((v) => v === true, { message: errors.consent }),
  });
type FormValues = z.infer<ReturnType<typeof formSchema>>;

// Pages with a card and the footer row count one view, whichever is seen
// first.
const viewedPaths = new Set<string>();

// The compact row's label is sr-only, so its placeholder is the one visible
// cue and takes the lead forms' passing placeholder color (T-152).
const fieldLook = `border-0 border-b border-ink/25 bg-transparent py-3 text-[16px] text-ink outline-none ${FIELD_TONES.light.placeholder} focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-ink/30`;
const fieldClass = `mt-2 w-full ${fieldLook}`;
const labelClass = "block text-[11px] uppercase tracking-[0.28em] text-ink-soft/80";
const linkClass = "underline underline-offset-2 hover:text-ink";
const buttonClass =
  "inline-flex min-h-11 items-center justify-center border border-ink bg-ink px-8 py-4 text-[12px] uppercase tracking-[0.28em] text-white transition-all hover:bg-transparent hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:opacity-50";

export type NewsletterSignupProps = {
  variant: "card" | "compact";
  // Anthony's cell, agent.mobilePhone, passed in from the server.
  cell: string;
  // Where it sits, sent with the lead and the events: "home", "footer", ...
  // Its form id is newsletter_<placement> (T-243).
  placement: NewsletterPlacement;
  // The homepage keeps id="market-report" so old links still land on it.
  id?: string;
  // The "Curious what your neighbors sold for?" block under the card.
  streetCta?: boolean;
};

export function NewsletterSignupForm({
  placement,
  cell,
  id,
  streetCta = false,
  copy,
}: Omit<NewsletterSignupProps, "variant"> & { copy: NewsletterSignupCopy }) {
  const formId = newsletterFormId(placement);
  const onStart = onLeadFormStart(formId, placement);
  const rootRef = useRef<HTMLElement | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [honeypot, setHoneypot] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const uid = useId();
  const ids = {
    heading: `${uid}-heading`,
    email: `${uid}-email`,
    emailError: `${uid}-email-error`,
    firstName: `${uid}-first`,
    zip: `${uid}-zip`,
    terms: `${uid}-terms`,
    termsError: `${uid}-terms-error`,
    formError: `${uid}-form-error`,
  };

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(useMemo(() => formSchema(copy.errors), [copy.errors])),
    defaultValues: { email: "", firstName: "", zip: "", termsConsent: false },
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
      track({ event: "newsletter_view", properties: { placement, page_path: path } });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [placement]);

  const onSubmit = async (values: FormValues) => {
    setSubmitError(null);
    leadFormSubmit(formId, placement);
    let reply: LeadReply | null = null;
    try {
      reply = await postLead(
        {
          source: NEWSLETTER_SOURCE,
          formId,
          funnelStep: "completed",
          intent: "exploring",
          email: values.email,
          ...(values.firstName ? { firstName: values.firstName } : {}),
          ...(values.zip ? { postalCode: values.zip } : {}),
          termsConsent: values.termsConsent,
          visitorId: getOrCreateVisitorId(),
          placement,
          ...captureAttribution(),
        },
        honeypot,
      );
    } catch {
      // The request never reached the server: the same error.
    }
    // Only an accepted signup is a success, or a conversion: the honeypot
    // answers 200 too (T-217).
    if (!reply?.accepted) {
      leadFormError(formId, leadErrorType(reply));
      setSubmitError(copy.errors.server);
      return;
    }
    track({
      event: "market_report_lead",
      properties: { ...formContext(formId, placement), ...(values.zip ? { zip: values.zip } : {}) },
    });
    setSentTo(values.email);
  };
  const onInvalid = (invalid: Record<string, unknown>) => leadFormInvalid(formId, invalid);

  const emailInput = (
    <input
      id={ids.email}
      type="email"
      autoComplete="email"
      inputMode="email"
      placeholder={copy.variant === "compact" ? copy.compact.placeholder : undefined}
      aria-required="true"
      aria-invalid={errors.email ? "true" : undefined}
      aria-describedby={errors.email ? ids.emailError : undefined}
      {...register("email")}
      className={fieldClass}
    />
  );
  const emailError = errors.email ? (
    <p id={ids.emailError} role="alert" className="mt-2 text-[12px] text-accent">
      {errors.email.message}
    </p>
  ) : null;
  const consent = (text: ReactNode) => (
    <div>
      <label
        htmlFor={ids.terms}
        className="flex items-start gap-3 text-[13px] leading-[1.55] text-ink-soft"
      >
        <input
          id={ids.terms}
          type="checkbox"
          aria-required="true"
          aria-invalid={errors.termsConsent ? "true" : undefined}
          aria-describedby={errors.termsConsent ? ids.termsError : undefined}
          {...register("termsConsent")}
          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-ink"
        />
        <span>{text}</span>
      </label>
      {errors.termsConsent ? (
        <p id={ids.termsError} role="alert" className="mt-2 text-[12px] text-accent">
          {errors.termsConsent.message}
        </p>
      ) : null}
    </div>
  );
  const formError = submitError ? (
    <p id={ids.formError} role="alert" className="mt-3 text-[12px] text-accent">
      {submitError}
    </p>
  ) : null;

  if (copy.variant === "compact") {
    return (
      <section ref={rootRef} aria-labelledby={ids.heading} className="relative w-full">
        <p id={ids.heading} className="text-sm leading-[1.6] text-ink/75">
          {copy.compact.heading}
        </p>
        <div role="status" aria-live="polite">
          {sentTo ? (
            <p className="mt-3 text-sm text-ink">{copy.compact.sent}</p>
          ) : null}
        </div>
        {sentTo ? null : (
          <form
            onSubmit={handleSubmit(onSubmit, onInvalid)}
            onFocus={onStart}
            onInput={onStart}
            noValidate
            className="mt-3 space-y-3"
          >
            <Honeypot value={honeypot} onChange={setHoneypot} />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="w-full sm:max-w-sm">
                <label htmlFor={ids.email} className="sr-only">
                  {copy.compact.email}
                </label>
                {emailInput}
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                aria-describedby={submitError ? ids.formError : undefined}
                className={buttonClass}
              >
                {isSubmitting ? copy.sending : copy.compact.button}
              </button>
            </div>
            {emailError}
            {consent(<Line parts={copy.compact.consent} />)}
            {formError}
          </form>
        )}
      </section>
    );
  }

  return (
    <section
      ref={rootRef}
      id={id}
      aria-labelledby={ids.heading}
      className="relative w-full border border-ink/15 bg-white p-6 text-ink md:p-10"
    >
      <p className="text-[11px] font-medium uppercase tracking-[0.38em] text-ink-soft/80">
        {copy.card.eyebrow}
      </p>
      <h2
        id={ids.heading}
        className="mt-4 font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.05] tracking-[-0.02em]"
      >
        {copy.card.heading}
      </h2>
      <p className="mt-5 max-w-xl text-[15px] leading-[1.7] text-ink-soft">
        {copy.card.intro}
      </p>

      <div role="status" aria-live="polite">
        {sentTo ? (
          <div className="mt-8">
            <h3 className="font-display text-2xl font-semibold tracking-[-0.01em]">
              {copy.card.sentHeading}
            </h3>
            <p className="mt-3 max-w-xl text-[15px] leading-[1.7] text-ink-soft">
              {`${copy.card.sentBefore}${sentTo}${copy.card.sentAfter}`}
            </p>
            <p className="mt-3 max-w-xl text-[15px] leading-[1.7] text-ink-soft">
              {copy.card.sentHelp}
            </p>
          </div>
        ) : null}
      </div>

      {sentTo ? null : (
        <form
          onSubmit={handleSubmit(onSubmit, onInvalid)}
          onFocus={onStart}
          onInput={onStart}
          noValidate
          className="mt-8 space-y-6"
        >
          <Honeypot value={honeypot} onChange={setHoneypot} />
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor={ids.email} className={labelClass}>
                {copy.card.email}
              </label>
              {emailInput}
              {emailError}
            </div>
            <div>
              <label htmlFor={ids.firstName} className={labelClass}>
                {copy.card.firstName}
              </label>
              <input
                id={ids.firstName}
                type="text"
                autoComplete="given-name"
                {...register("firstName")}
                className={fieldClass}
              />
            </div>
          </div>
          <div>
            <label htmlFor={ids.zip} className={`${labelClass} mb-2`}>
              {copy.card.zip}
            </label>
            <Select tone="light" id={ids.zip} {...register("zip")} className={fieldLook}>
              <option value="">{copy.card.zipPlaceholder}</option>
              {NEWSLETTER_ZIPS.map((z) => (
                <option key={z.value} value={z.value}>
                  {z.label}
                </option>
              ))}
            </Select>
          </div>
          {consent(<Line parts={copy.card.consent} />)}
          <div>
            <button
              type="submit"
              disabled={isSubmitting}
              aria-describedby={submitError ? ids.formError : undefined}
              className={buttonClass}
            >
              {isSubmitting ? copy.sending : copy.card.button}
            </button>
            {formError}
          </div>
        </form>
      )}

      {streetCta ? (
        <div className="mt-12 border-t border-ink/10 pt-10">
          <h3 className="font-display text-2xl font-semibold tracking-[-0.01em]">
            {copy.card.street.heading}
          </h3>
          <p className="mt-3 max-w-xl text-[15px] leading-[1.7] text-ink-soft">
            {copy.card.street.body}
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <a
              href={smsHref(cell, STREET_SMS_BODY)}
              data-placement="newsletter_street_sms"
              className={buttonClass}
            >
              {copy.card.street.text}
            </a>
            <a
              href={telHref(cell)}
              data-placement="newsletter_street_call"
              className="inline-flex min-h-11 items-center justify-center border border-ink px-8 py-4 text-[12px] uppercase tracking-[0.28em] text-ink transition-all hover:bg-ink hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
            >
              {copy.card.street.call}
            </a>
          </div>
          <p className="mt-4 text-[13px] leading-[1.6] text-ink-soft">
            <Line parts={copy.card.street.homeValue} />
          </p>
        </div>
      ) : null}
    </section>
  );
}

// A sentence from the copy with its links drawn as plain links, as the consent
// line and the home value line always were.
function Line({ parts }: { parts: Words["card"]["consent"] }) {
  return parts.map((part, i) =>
    typeof part === "string" ? (
      <Fragment key={i}>{part}</Fragment>
    ) : (
      <a key={i} href={part.href} className={linkClass}>
        {part.text}
      </a>
    ),
  );
}
