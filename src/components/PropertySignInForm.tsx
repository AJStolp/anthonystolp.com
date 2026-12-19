"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { captureAttribution, type Attribution } from "@/lib/attribution";
import { track } from "@/lib/track";
import { Field } from "@/components/Field";
import { Honeypot } from "@/components/Honeypot";
import { leadErrorType, postLead, type LeadReply } from "@/lib/lead-submit";
import {
  formContext,
  leadFormError,
  leadFormInvalid,
  leadFormSubmit,
  onLeadFormStart,
} from "@/lib/lead-form-events";
import raw from "@content/templates/property";
import { load } from "@/content/load";
import { schema as templateSchema } from "@/content/schema/template-property";

// The form's words are in content/templates/property.ts, the listing
// template's own copy, since only that template draws it (T-220). What a field
// says when it is filled in wrong, and the text and terms consent wording,
// stay below.
const copy = load(templateSchema, raw, "templates/property.ts").signIn;

const HAS_AGENT = ["no", "yes", "agent"] as const;

const schema = z.object({
  name: z.string().min(1, "Required"),
  email: z.string().email("Valid email required"),
  // Phone optional, but it is how the text follow-up reaches them.
  phone: z.string().optional(),
  hasAgent: z.enum(HAS_AGENT),
  smsConsent: z.boolean().optional(),
  termsConsent: z
    .boolean()
    .refine((v) => v === true, { message: "You must agree to continue" }),
});
type FormValues = z.infer<typeof schema>;

// The form's id and where it sits, on its events and its lead (T-243).
const FORM_ID = "open_house_signin";
const PLACEMENT = "property";

export function PropertySignInForm({ propertySlug }: { propertySlug: string }) {
  const onStart = onLeadFormStart(FORM_ID, PLACEMENT);
  const [submitted, setSubmitted] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const attributionRef = useRef<Attribution | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { hasAgent: "no", smsConsent: false, termsConsent: false },
  });

  useEffect(() => {
    attributionRef.current = captureAttribution();
  }, []);

  const agentId = useId();
  const smsId = useId();
  const termsId = useId();
  const termsErrorId = useId();
  const formErrorId = useId();

  const onSubmit = async (values: FormValues) => {
    setSubmitError(null);
    leadFormSubmit(FORM_ID, PLACEMENT);
    let reply: LeadReply | null = null;
    try {
      reply = await postLead(
        {
          ...values,
          source: "open-house",
          formId: FORM_ID,
          propertySlug,
          landingPage:
            typeof window !== "undefined" ? window.location.href : undefined,
          ...(attributionRef.current ?? {}),
        },
        honeypot,
      );
    } catch {
      // The request never reached the server: the same error.
    }
    // Only an accepted sign in is a success, or a conversion: the honeypot
    // answers 200 too (T-217).
    if (!reply?.accepted) {
      leadFormError(FORM_ID, leadErrorType(reply));
      setSubmitError(copy.failed);
      return;
    }
    track({
      event: "open_house_lead",
      properties: { ...formContext(FORM_ID, PLACEMENT), propertySlug, hasAgent: values.hasAgent },
    });
    setSubmitted(true);
    reset();
  };

  if (submitted) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[420px] flex-col items-start justify-center border border-white/15 bg-ink p-10 text-white"
      >
        <p className="text-[11px] font-medium uppercase tracking-[0.38em] text-accent-soft">
          {copy.done.eyebrow}
        </p>
        <h3 className="mt-4 font-display text-3xl font-semibold tracking-[-0.02em]">
          {copy.done.heading}
        </h3>
        <p className="mt-4 max-w-sm text-[15px] leading-[1.7] text-white/70">
          {copy.done.body}
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit, (invalid) => leadFormInvalid(FORM_ID, invalid))}
      onFocus={onStart}
      onInput={onStart}
      className="space-y-7 border border-white/15 bg-ink p-8 text-white md:p-10"
      noValidate
    >
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.38em] text-white/60">
          {copy.eyebrow}
        </p>
        <h3 className="mt-3 font-display text-3xl font-semibold tracking-[-0.02em]">
          {copy.heading}
        </h3>
        <p className="mt-3 text-[14px] leading-[1.6] text-white/60">
          {copy.intro}
        </p>
      </div>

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
        label={copy.email}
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
          htmlFor={agentId}
          className="block text-[11px] uppercase tracking-[0.32em] text-white/60"
        >
          {copy.hasAgent}
        </label>
        <div className="relative mt-3">
          <select
            id={agentId}
            {...register("hasAgent")}
            className="w-full appearance-none border-0 border-b border-white/20 bg-transparent py-3 pr-8 text-lg text-white outline-none focus-visible:border-accent-soft focus-visible:ring-2 focus-visible:ring-accent-soft/50"
          >
            {HAS_AGENT.map((value) => (
              <option key={value} value={value} className="bg-ink">
                {copy.hasAgentOptions[value]}
              </option>
            ))}
          </select>
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="pointer-events-none absolute right-1 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50"
          >
            <path d="M6 8l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>

      <div className="space-y-4 pt-1">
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
            By checking this box, I agree to receive text messages from Anthony
            Stolp regarding this
            and similar properties, scheduling, and related communications.
            Message frequency varies. Message and data rates may apply. Reply HELP for help or STOP to opt out.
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
            aria-describedby={errors.termsConsent ? termsErrorId : undefined}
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
      </div>

      <div className="flex flex-col gap-3">
        <button
          type="submit"
          disabled={isSubmitting}
          aria-describedby={submitError ? formErrorId : undefined}
          className="group inline-flex items-center justify-center gap-3 border border-white/40 px-7 py-4 text-[11px] uppercase tracking-[0.32em] text-white transition-all hover:border-white hover:bg-white hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:opacity-50"
        >
          {isSubmitting ? copy.sending : copy.submit}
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
  );
}
