"use client";

import { useEffect, useId, useRef, useState } from "react";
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
import { Honeypot } from "@/components/Honeypot";
import { telHref } from "@/lib/phone";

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

type Props = {
  // Lead source sent to /api/lead. Pages with their own funnel label pass one.
  source?: string;
  heading?: React.ReactNode;
  // Defaults to the homepage's: call or text the cell, or send a note.
  intro?: React.ReactNode;
  // Anthony's cell, offered as the fallback when a message fails and as the
  // fast route after one goes through. A string rather than the profile,
  // because this is a client component and its props ship to the browser.
  cell: string;
  messagePlaceholder?: string;
};

export function LeadForm({
  source = "contact-form",
  heading = (
    <>
      Tell me what{" "}
      <br />
      you&apos;re planning.
    </>
  ),
  intro,
  cell,
  messagePlaceholder = "Neighborhoods, timing, anything on your mind.",
}: Props) {
  const failed = `That didn't go through on my end. Try again, or call or text me at ${cell}.`;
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
    gsap.registerPlugin(ScrollTrigger);

    // Only for visitors who have not asked for less motion (T-153); under
    // reduce the form renders where it sits, fully opaque. fromTo rather
    // than from, so the end state is stated and never read back from an
    // element a tween left at opacity 0.
    const mm = gsap.matchMedia(sectionRef);
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(
        ".lead-fade",
        { y: 40, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 1.2,
          ease: "expo.out",
          stagger: 0.08,
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 70%",
          },
        },
      );
    });

    return () => mm.revert();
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
    try {
      const res = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          source,
          hp_company: honeypot,
          ...(attributionRef.current ?? {}),
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? failed);
      }
      const data = (await res.json().catch(() => ({}))) as { accepted?: boolean };
      // Gate on `accepted`: the honeypot also answers 200, and a bot counting
      // as a conversion is worse than a missed one.
      if (data.accepted) {
        track({
          event: "contact_form_lead",
          properties: { intent: values.intent },
        });
      }
      setSubmitted(true);
      reset();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : failed,
      );
    }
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
            Let&apos;s talk
          </p>
          <h2 className="lead-fade mt-6 font-display text-[clamp(2.5rem,5vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.025em]">
            {heading}
          </h2>
          <p className="lead-fade mt-8 max-w-md text-[15px] leading-[1.7] text-white/70">
            {intro ?? (
              <>
                Call or text me at{" "}
                <a
                  href={telHref(cell)}
                  data-placement="contact_form"
                  className="text-white underline underline-offset-4"
                >
                  {cell}
                </a>
                . You&apos;ll get me, not a call center. Or send a quick note
                below. No pressure, no scripts, and I reply within the day.
              </>
            )}
          </p>

          <div className="lead-fade mt-12">
            <a
              href="mailto:anthony@exsellexperts.com"
              className="text-[13px] lowercase tracking-[0.12em] text-white/70 transition-colors hover:text-white"
            >
              anthony@exsellexperts.com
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
                Sent
              </p>
              <h3 className="mt-4 font-display text-4xl font-semibold tracking-[-0.02em]">
                Got it.
              </h3>
              <p className="mt-3 max-w-sm text-[15px] leading-[1.6] text-white/75">
                I&apos;ll reply within the day, usually sooner. If it&apos;s
                urgent, call or text me at{" "}
                <a
                  href={telHref(cell)}
                  data-placement="contact_form"
                  className="text-white underline underline-offset-4"
                >
                  {cell}
                </a>
                .
              </p>
              <button
                onClick={() => setSubmitted(false)}
                className="mt-8 text-[11px] uppercase tracking-[0.32em] text-white/60 underline-offset-4 hover:underline"
              >
                Send another →
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit(onSubmit)}
              className="lead-fade space-y-8"
              noValidate
            >
              <Honeypot value={honeypot} onChange={setHoneypot} />
              <Field
                label="Name"
                autoComplete="name"
                required
                error={errors.name?.message}
                {...register("name")}
              />
              <Field
                label="Email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                error={errors.email?.message}
                {...register("email")}
              />
              <Field
                label="Phone (optional)"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                placeholder="Only if you'd like a text follow-up"
                error={errors.phone?.message}
                {...register("phone")}
              />

              <div>
                <label
                  htmlFor={intentId}
                  className="block text-[11px] uppercase tracking-[0.32em] text-white/60"
                >
                  I&apos;m looking to
                </label>
                <select
                  id={intentId}
                  {...register("intent")}
                  className="mt-3 w-full appearance-none border-0 border-b border-white/20 bg-transparent py-3 text-lg text-white outline-none focus-visible:border-accent-soft focus-visible:ring-2 focus-visible:ring-accent-soft/50 focus-visible:ring-offset-0"
                >
                  <option value="buy" className="bg-ink">
                    Buy a home
                  </option>
                  <option value="sell" className="bg-ink">
                    Sell my home
                  </option>
                  <option value="both" className="bg-ink">
                    Buy and sell
                  </option>
                  <option value="exploring" className="bg-ink">
                    Just exploring
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor={messageId}
                  className="block text-[11px] uppercase tracking-[0.32em] text-white/60"
                >
                  Anything else?
                </label>
                <textarea
                  id={messageId}
                  {...register("message")}
                  rows={3}
                  className="mt-3 w-full resize-none border-0 border-b border-white/20 bg-transparent py-3 text-lg text-white outline-none placeholder:text-white/30 focus-visible:border-accent-soft focus-visible:ring-2 focus-visible:ring-accent-soft/50"
                  placeholder={messagePlaceholder}
                />
              </div>

              {/* 10DLC consent: Lofty's Sole Proprietor checkbox wording. It names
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
                  <span>Also send me The River Report, Anthony&apos;s monthly market email.</span>
                </label>
              </div>

              <div className="mt-6 flex flex-col gap-3">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  aria-describedby={submitError ? formErrorId : undefined}
                  className="group inline-flex items-center gap-3 self-start border border-white/40 px-7 py-4 text-[11px] uppercase tracking-[0.32em] text-white transition-all hover:border-white hover:bg-white hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:opacity-50"
                >
                  {isSubmitting ? "Sending…" : "Send"}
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

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
};

const Field = function Field({ label, error, id, ...props }: FieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const errorId = `${fieldId}-error`;
  return (
    <div>
      <label
        htmlFor={fieldId}
        className="block text-[11px] uppercase tracking-[0.32em] text-white/60"
      >
        {label}
      </label>
      <input
        id={fieldId}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? errorId : undefined}
        {...props}
        className="mt-3 w-full border-0 border-b border-white/20 bg-transparent py-3 text-lg text-white outline-none placeholder:text-white/30 focus-visible:border-accent-soft focus-visible:ring-2 focus-visible:ring-accent-soft/40"
      />
      {error && (
        <p
          id={errorId}
          className="mt-2 text-[11px] tracking-[0.12em] text-accent-soft"
        >
          {error}
        </p>
      )}
    </div>
  );
};
