"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { track } from "@/lib/track";
import {
  captureAttribution,
  type Attribution,
} from "@/lib/attribution";
import { Field, FIELD_TONES, Select } from "@/components/Field";
import { Honeypot } from "@/components/Honeypot";
import { leadErrorType, postLead, type LeadReply } from "@/lib/lead-submit";
import { LEAD_FORMS, newsletterCheckboxId, sourceFormId } from "@/lib/form-ids";
import {
  formContext,
  leadFormError,
  leadFormInvalid,
  leadFormSubmit,
  onLeadFormStart,
} from "@/lib/lead-form-events";
import { telHref } from "@/lib/phone";
import raw from "@content/site/forms";
import { load } from "@/content/load";
import { schema as formsSchema } from "@/content/schema/site-forms";

// The form's words are in content/site/forms.ts (T-212), read here rather than
// passed in, because /northwoods renders it with only its own heading and
// intro. What a field says when it is filled in wrong, and the consent
// wording, stay below.
const copy = load(formsSchema, raw, "site/forms.ts").contact;

const INTENTS = ["buy", "sell", "both", "exploring"] as const;
type Intent = (typeof INTENTS)[number];

const schema = z.object({
  name: z.string().min(1, "Required"),
  email: z.string().email("Valid email required"),
  // Phone is OPTIONAL — required by 10DLC compliance for SMS opt-in flow.
  phone: z.string().optional(),
  intent: z.enum(INTENTS),
  message: z.string().optional(),
  // SMS consent is optional (unchecked default per 10DLC).
  smsConsent: z.boolean().optional(),
  // Terms + Privacy is required to submit.
  termsConsent: z
    .boolean()
    .refine((v) => v === true, { message: "You must agree to continue" }),
  // The River Report, optional and unchecked by default (T-138).
  riverReport: z.boolean().optional(),
});

type FormValues = z.infer<typeof schema>;

// An address forwarded as ?address= fills the message: the form opened with
// something the visitor typed elsewhere, for lead_form_start (T-243).
const hasAddressPrefill = () =>
  Boolean(new URLSearchParams(window.location.search).get("address")?.trim());

type Props = {
  // Lead source sent to /api/lead: the homepage's, or /northwoods'. It names
  // the form's id too, contact_home or contact_northwoods (T-243).
  source?: "contact-form" | "northwoods";
  heading?: React.ReactNode;
  // Defaults to the homepage's: call or text the cell, or send a note.
  intro?: React.ReactNode;
  // Anthony's cell, offered as the fallback when a message fails and as the
  // fast route after one goes through. A string rather than the profile,
  // because this is a client component and its props ship to the browser.
  cell: string;
  messagePlaceholder?: string;
};

/**
 * The #contact entrance, for visitors who have not asked for less motion
 * (T-153); under reduce the form renders where it sits. It only slides: it
 * never touches opacity, so a visitor who jumps straight to #contact (Nav,
 * Footer, a fresh /#contact, a fast scroll) sees the copy and the fields even
 * if the trigger has not fired yet, rather than a blank ink band (T-168).
 * "top bottom" plays it as soon as any of the section is in view. Returns the
 * cleanup.
 */
export function animateLeadEntrance(section: HTMLElement): () => void {
  gsap.registerPlugin(ScrollTrigger);
  const mm = gsap.matchMedia(section);
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    gsap.fromTo(
      ".lead-fade",
      { y: 40 },
      {
        y: 0,
        duration: 1.2,
        ease: "expo.out",
        stagger: 0.08,
        scrollTrigger: {
          trigger: section,
          start: "top bottom",
        },
      },
    );
  });
  return () => mm.revert();
}

export function LeadForm({
  source = "contact-form",
  heading = copy.heading.map((line, i) => (
    <Fragment key={i}>
      {i > 0 ? (
        <>
          {" "}
          <br />
        </>
      ) : null}
      {line}
    </Fragment>
  )),
  intro,
  cell,
  messagePlaceholder = copy.messagePlaceholder,
}: Props) {
  const failed = copy.failed;
  const formId = sourceFormId(source);
  const placement = LEAD_FORMS[formId].placements[0];
  const onStart = onLeadFormStart(formId, placement, hasAddressPrefill);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const attributionRef = useRef<Attribution | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
    reset,
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { intent: "buy", smsConsent: false, termsConsent: false, riverReport: false },
  });

  // Capture attribution + prefill intent and address from URL on mount.
  // /home-value forwards ?address= here while its funnel is off, and the
  // message is how that address reaches the lead.
  useEffect(() => {
    attributionRef.current = captureAttribution();
    const params = new URLSearchParams(window.location.search);
    const intent = params.get("intent");
    if (intent && (INTENTS as readonly string[]).includes(intent)) {
      setValue("intent", intent as Intent);
    }
    const address = params.get("address")?.trim();
    if (address) {
      setValue("message", `Home value request for: ${address}`);
    }
  }, [setValue]);

  useEffect(() => {
    if (!sectionRef.current) return;
    return animateLeadEntrance(sectionRef.current);
  }, []);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const intentId = useId();
  const messageId = useId();
  const smsId = useId();
  const termsId = useId();
  const termsErrorId = useId();
  const riverReportId = useId();
  const formErrorId = useId();

  const onSubmit = async (values: FormValues) => {
    setSubmitError(null);
    leadFormSubmit(formId, placement);
    // The River Report box makes a signup of its own (T-243).
    if (values.riverReport) leadFormSubmit(newsletterCheckboxId(formId), placement);
    let reply: LeadReply | null = null;
    try {
      reply = await postLead(
        { ...values, source, formId, ...(attributionRef.current ?? {}) },
        honeypot,
      );
    } catch {
      // The request never reached the server: the same error.
    }
    // Success only when the lead was accepted: the honeypot answers 200 too,
    // and a form that says "Got it." when nothing was saved loses the
    // person (T-217).
    if (!reply?.accepted) {
      leadFormError(formId, leadErrorType(reply));
      setSubmitError(failed);
      return;
    }
    track({
      event: "contact_form_lead",
      properties: { ...formContext(formId, placement), intent: values.intent },
    });
    setSubmitted(true);
    reset();
  };

  return (
    <section
      id="contact"
      ref={sectionRef}
      className="relative w-full bg-ink py-24 text-white md:py-32"
    >
      <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-16 px-6 md:grid-cols-12 md:px-12">
        <div className="md:order-2 md:col-span-6">
          <p className="lead-fade text-[11px] font-medium uppercase tracking-[0.38em] text-white/60">
            {copy.eyebrow}
          </p>
          <h2 className="lead-fade mt-6 font-display text-[clamp(2.5rem,5vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.025em]">
            {heading}
          </h2>
          <p className="lead-fade mt-8 max-w-md text-[15px] leading-[1.7] text-white/70">
            {intro ?? (
              <>
                {copy.intro.lead}{" "}
                <a
                  href={telHref(cell)}
                  data-placement="contact_form"
                  className="text-white underline underline-offset-4"
                >
                  {cell}
                </a>
                {copy.intro.tail}
              </>
            )}
          </p>

          <div className="lead-fade mt-12">
            <a
              href={`mailto:${copy.email}`}
              className="text-[13px] lowercase tracking-[0.12em] text-white/70 transition-colors hover:text-white"
            >
              {copy.email}
            </a>
          </div>
        </div>

        <div className="md:order-1 md:col-span-6">
          {submitted ? (
            <div
              role="status"
              aria-live="polite"
              className="lead-fade flex h-full min-h-[400px] flex-col items-start justify-center border border-white/15 p-10"
            >
              <p className="text-[11px] font-medium uppercase tracking-[0.38em] text-accent-soft">
                {copy.sent.eyebrow}
              </p>
              <h3 className="mt-4 font-display text-4xl font-semibold tracking-[-0.02em]">
                {copy.sent.heading}
              </h3>
              <p className="mt-3 max-w-sm text-[15px] leading-[1.6] text-white/75">
                {copy.sent.lead}{" "}
                <a
                  href={telHref(cell)}
                  data-placement="contact_form"
                  className="text-white underline underline-offset-4"
                >
                  {cell}
                </a>
                {copy.sent.tail}
              </p>
              <button
                onClick={() => setSubmitted(false)}
                className="mt-8 text-[11px] uppercase tracking-[0.32em] text-white/60 underline-offset-4 hover:underline"
              >
                {copy.sent.again}
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit(onSubmit, (invalid) => leadFormInvalid(formId, invalid))}
              onFocus={onStart}
              onInput={onStart}
              className="lead-fade space-y-8"
              noValidate
            >
              <Honeypot value={honeypot} onChange={setHoneypot} />
              <Field
                tone="dark"
                label={copy.name}
                autoComplete="name"
                required
                error={errors.name?.message}
                {...register("name")}
              />
              <Field
                tone="dark"
                label={copy.emailLabel}
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                error={errors.email?.message}
                {...register("email")}
              />
              <Field
                tone="dark"
                label={copy.phone}
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                hint={copy.phoneHint}
                error={errors.phone?.message}
                {...register("phone")}
              />

              <div>
                <label
                  htmlFor={intentId}
                  className="mb-3 block text-[11px] uppercase tracking-[0.32em] text-white/60"
                >
                  {copy.intent}
                </label>
                <Select
                  tone="dark"
                  id={intentId}
                  {...register("intent")}
                  className="border-0 border-b border-white/20 bg-transparent py-3 text-lg text-white outline-none focus-visible:border-accent-soft focus-visible:ring-2 focus-visible:ring-accent-soft/50 focus-visible:ring-offset-0"
                >
                  {INTENTS.map((intent) => (
                    <option key={intent} value={intent} className="bg-ink">
                      {copy.intents[intent]}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label
                  htmlFor={messageId}
                  className="block text-[11px] uppercase tracking-[0.32em] text-white/60"
                >
                  {copy.message}
                </label>
                <textarea
                  id={messageId}
                  {...register("message")}
                  rows={3}
                  className={`mt-3 w-full resize-none border-0 border-b border-white/20 bg-transparent py-3 text-lg text-white outline-none ${FIELD_TONES.dark.placeholder} focus-visible:border-accent-soft focus-visible:ring-2 focus-visible:ring-accent-soft/50`}
                  placeholder={messagePlaceholder}
                />
              </div>

              {/* 10DLC consent: the Sole Proprietor checkbox wording. It names
                  Anthony Stolp only, the one sender the texting number is
                  registered for (AJ, 2026-11-20). Every form, /privacy and
                  /terms name the same sender. */}
              <div className="space-y-4 pt-2">
                <label
                  htmlFor={smsId}
                  className="flex items-start gap-3 text-[12px] leading-[1.55] text-white/65"
                >
                  <input
                    id={smsId}
                    type="checkbox"
                    {...register("smsConsent")}
                    className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-white"
                  />
                  <span>
                    By checking this box, I agree to receive text messages from
                    Anthony Stolp regarding real estate services, property
                    inquiries, scheduling, and related communications. Message
                    frequency varies. Message and data rates may apply. Reply
                    HELP for help or STOP to opt out.
                  </span>
                </label>
                <label
                  htmlFor={termsId}
                  className="flex items-start gap-3 text-[12px] leading-[1.55] text-white/65"
                >
                  <input
                    id={termsId}
                    type="checkbox"
                    {...register("termsConsent")}
                    aria-required="true"
                    aria-invalid={errors.termsConsent ? "true" : undefined}
                    aria-describedby={
                      errors.termsConsent ? termsErrorId : undefined
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-white"
                  />
                  <span>
                    By checking this box, I agree to the{" "}
                    <a
                      href="/terms"
                      className="underline underline-offset-2 hover:text-white"
                    >
                      Terms of Service
                    </a>{" "}
                    and{" "}
                    <a
                      href="/privacy"
                      className="underline underline-offset-2 hover:text-white"
                    >
                      Privacy Policy
                    </a>{" "}
                    of this website.
                  </span>
                </label>
                {errors.termsConsent && (
                  <p
                    id={termsErrorId}
                    className="text-[11px] tracking-[0.12em] text-accent-soft"
                  >
                    {errors.termsConsent.message}
                  </p>
                )}
                <label
                  htmlFor={riverReportId}
                  className="flex items-start gap-3 text-[12px] leading-[1.55] text-white/65"
                >
                  <input
                    id={riverReportId}
                    type="checkbox"
                    {...register("riverReport")}
                    className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-white"
                  />
                  <span>{copy.riverReport}</span>
                </label>
              </div>

              <div className="mt-6 flex flex-col gap-3">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  aria-describedby={submitError ? formErrorId : undefined}
                  className="group inline-flex items-center gap-3 self-start border border-white/40 px-7 py-4 text-[11px] uppercase tracking-[0.32em] text-white transition-all hover:border-white hover:bg-white hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:opacity-50"
                >
                  {isSubmitting ? copy.sending : copy.send}
                  <span
                    aria-hidden
                    className="transition-transform group-hover:translate-x-1"
                  >
                    →
                  </span>
                </button>
                {submitError && (
                  <p
                    id={formErrorId}
                    role="alert"
                    className="text-[11px] tracking-[0.12em] text-accent-soft"
                  >
                    {submitError}
                  </p>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
