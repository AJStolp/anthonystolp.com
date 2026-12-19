"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import gsap from "gsap";
import { takeHandedAddress } from "@/lib/address-handoff";
import { captureAttribution, type Attribution } from "@/lib/attribution";
import { getOrCreateVisitorId } from "@/lib/visitor";
import { track } from "@/lib/track";
import { Field, FIELD_TONES } from "@/components/Field";
import { Honeypot } from "@/components/Honeypot";
import { leadErrorType, postLead, type LeadReply } from "@/lib/lead-submit";
import { BNDRYIQ_LIVE } from "@/lib/home-value";
import { newsletterCheckboxId } from "@/lib/form-ids";
import {
  formContext,
  leadFormError,
  leadFormInvalid,
  leadFormStep,
  leadFormSubmit,
  onLeadFormStart,
} from "@/lib/lead-form-events";
import type { HomeValueForm } from "@/content/schema/home-value";

// ── Bndryiq embed contract ─────────────────────────────────────────────────

// bndryiq.vercel.app now 308s to www.bndryiq.com, so the frame loads from
// there. Messages are still accepted from the old host in case an old page
// posts from it. Whether the frame shows at all is BNDRYIQ_LIVE.

const BNDRYIQ_ORIGIN = "https://www.bndryiq.com";
const BNDRYIQ_ORIGINS = new Set([BNDRYIQ_ORIGIN, "https://bndryiq.vercel.app"]);
const BNDRYIQ_EMBED_PATH = "/embed/valuation";

// What the form says when a request was not saved, whatever the reason.
const SUBMIT_FAILED = "Something went wrong. Try again?";

// The form's id and where it sits, on its events and its lead (T-243).
const FORM_ID = "home_value";
const PLACEMENT = "home_value";

// Its steps, in order (T-243): bndryiq's estimate, while bndryiq is shown,
// then the contact form. With bndryiq hidden the contact form, which asks for
// the address too, is the only step.
const STEPS = BNDRYIQ_LIVE ? (["estimate", "contact"] as const) : (["contact"] as const);
const stepIndex = (step: (typeof STEPS)[number]) => (STEPS as readonly string[]).indexOf(step) + 1;

type BndryiqEstimate = {
  low: number;
  high: number;
  point: number;
  compsUsed: number;
  propertyClass: string | null;
};

// lat and lng are absent when the address was typed into a plain field (a
// city page's address box) rather than picked from bndryiq's autocomplete.
type BndryiqAddress = {
  address: string;
  lat?: number;
  lng?: number;
};

// ── Form ───────────────────────────────────────────────────────────────────

const TIMEFRAMES = [
  { value: "1-3mo", label: "1 to 3 months" },
  { value: "3-6mo", label: "3 to 6 months" },
  { value: "6-12mo", label: "6 to 12 months" },
  { value: "curious", label: "Just curious" },
  { value: "refinancing", label: "Refinancing" },
] as const;
type TimeframeValue = (typeof TIMEFRAMES)[number]["value"];

const contactSchema = z.object({
  name: z.string().min(1, "Required"),
  email: z.string().email("Valid email required"),
  phone: z.string().optional(),
  timeframe: z.enum(
    TIMEFRAMES.map((t) => t.value) as [TimeframeValue, ...TimeframeValue[]],
    { error: "Pick a timeframe so I know how soon to reach out." },
  ),
  message: z.string().optional(),
  // Asked for only while bndryiq is hidden; otherwise bndryiq supplies it.
  homeAddress: z.string().optional(),
  smsConsent: z.boolean().optional(),
  termsConsent: z
    .boolean()
    .refine((v) => v === true, { message: "You must agree to continue" }),
  // The River Report, optional and unchecked by default (T-138).
  riverReport: z.boolean().optional(),
});
type ContactValues = z.infer<typeof contactSchema>;

const addressSchema = contactSchema.extend({
  homeAddress: z.string().trim().min(5, "Add the address so I can pull the right sales."),
});

// ── Component ──────────────────────────────────────────────────────────────

// `cell` is Anthony's cell, shown in the bndryiq frame as the number to call.
// `copy` is the form's words, from content/pages/home-value.ts (T-211); the
// page passes them in, so the content file is read on the server only.
export function HomeValueFunnel({ cell, copy }: { cell: string; copy: HomeValueForm }) {
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const attributionRef = useRef<Attribution | null>(null);
  // An address typed elsewhere (a town page's address box) is handed over
  // through sessionStorage, or arrives as ?address= from an old link, with lat
  // and lng only when something geocoded it. It is read once, on the first
  // effect, which also cuts it from the address bar (T-250), and kept so the
  // seller never types it twice. The ref holds it through React's second
  // effect run in development, which would otherwise find it already taken.
  const presetRef = useRef<BndryiqAddress | null | undefined>(undefined);
  const [presetAddress, setPresetAddress] = useState<BndryiqAddress | null>(null);

  const [iframeSrc, setIframeSrc] = useState<string>("");
  // Initial height fits just the address input + powered-by row. Bndryiq is
  // expected to push a taller value via the `bndryiq:height` postMessage
  // when the estimate result renders (see message handler below).
  const [iframeHeight, setIframeHeight] = useState<number>(340);
  const [address, setAddress] = useState<BndryiqAddress | null>(null);
  const [estimate, setEstimate] = useState<BndryiqEstimate | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  // The estimate step is reported once, however many estimates bndryiq sends.
  const estimateStepSent = useRef(false);

  // Take the handed over address, mint the visitor id and build the iframe
  // URL, on first mount.
  useEffect(() => {
    if (presetRef.current === undefined) presetRef.current = takeHandedAddress();
    const preset = presetRef.current;
    setPresetAddress(preset);
    if (preset) setAddress((current) => current ?? preset);
    attributionRef.current = captureAttribution();
    const visitorId = getOrCreateVisitorId();
    track({ event: "home_value_view" });
    const params = new URLSearchParams({
      theme: "light",
      brand: "Anthony Stolp",
      company: "ExSell Experts | Epique Realty",
      phone: cell,
      website: "anthonystolp.com",
      visitor_id: visitorId,
      return_url: typeof window !== "undefined" ? window.location.href : "",
    });
    // bndryiq reads ?address= (and lat, lng when known) on load and opens its
    // property questions for it. That is the frame's own URL, sent to bndryiq
    // alone: the page's URL, which the analytics scripts record, never has it.
    if (preset) {
      params.set("address", preset.address);
      if (preset.lat !== undefined && preset.lng !== undefined) {
        params.set("lat", preset.lat.toString());
        params.set("lng", preset.lng.toString());
      }
    }
    if (BNDRYIQ_LIVE) {
      setIframeSrc(`${BNDRYIQ_ORIGIN}${BNDRYIQ_EMBED_PATH}?${params.toString()}`);
    }
  }, []);

  // Messages from the bndryiq frame. Its contract (bndryiq's
  // valuation-embed-client.tsx) is flat, with no wrapper object:
  //   { type: "bndryiq:height", height }
  //   { type: "bndryiq:estimate", address, lat, lng, estimate, visitorId }
  // An estimate arrives only after the seller answers bndryiq's property
  // questions or skips them.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!BNDRYIQ_ORIGINS.has(e.origin)) return;
      const data = e.data as
        | ({ type?: string; height?: number; estimate?: BndryiqEstimate } & Partial<BndryiqAddress>)
        | null;
      if (!data || typeof data.type !== "string") return;

      switch (data.type) {
        case "bndryiq:estimate": {
          if (typeof data.address !== "string" || !data.estimate) return;
          setAddress({ address: data.address, lat: data.lat, lng: data.lng });
          setEstimate(data.estimate);
          if (!estimateStepSent.current) {
            estimateStepSent.current = true;
            leadFormStep(FORM_ID, "estimate", stepIndex("estimate"));
          }
          track({
            event: "estimate_seen",
            properties: {
              address: data.address,
              lat: data.lat,
              lng: data.lng,
              low: data.estimate.low,
              high: data.estimate.high,
              point: data.estimate.point,
              compsUsed: data.estimate.compsUsed,
            },
          });
          break;
        }
        case "bndryiq:height": {
          const h = data.height;
          if (typeof h === "number" && h > 100 && h < 4000) {
            setIframeHeight(Math.ceil(h));
          }
          break;
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Entry fade, only for visitors who have not asked for less motion (T-153).
  useEffect(() => {
    if (!sectionRef.current) return;
    const mm = gsap.matchMedia(sectionRef);
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(
        ".hv-fade",
        { y: 24, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 1.0,
          ease: "expo.out",
          stagger: 0.06,
        },
      );
    });
    return () => mm.revert();
  }, [submitted]);

  const handleSubmit = useCallback(
    async (values: ContactValues) => {
      leadFormSubmit(FORM_ID, PLACEMENT, "contact");
      // The River Report box makes a signup of its own.
      if (values.riverReport) leadFormSubmit(newsletterCheckboxId(FORM_ID), PLACEMENT);
      let reply: LeadReply | null = null;
      try {
        reply = await postLead(
        {
          source: "home-value",
          formId: FORM_ID,
          funnelStep: "completed",
          intent: "sell",
          ...values,
          address: values.homeAddress?.trim() || address?.address,
          lat: values.homeAddress ? undefined : address?.lat,
          lng: values.homeAddress ? undefined : address?.lng,
          homeAddress: undefined,
          ...(attributionRef.current ?? {}),
          // Extra fields persisted via the raw payload; /api/lead also reads
          // visitorId and bndryiqEstimate at the top level (handled by the
          // permissive zod passthrough plus explicit columns in DB).
          visitorId: getOrCreateVisitorId(),
          bndryiqEstimate: estimate,
        },
        honeypot,
        );
      } catch {
        // The request never reached the server: the same error.
      }
      // Only an accepted request is a success, or a conversion: the honeypot
      // answers 200 too (T-217). The form below shows the error.
      if (!reply?.accepted) {
        leadFormError(FORM_ID, leadErrorType(reply));
        throw new Error(SUBMIT_FAILED);
      }
      leadFormStep(FORM_ID, "contact", stepIndex("contact"));
      track({
        event: "home_value_lead",
        properties: {
          ...formContext(FORM_ID, PLACEMENT),
          hasEstimate: !!estimate,
          timeframe: values.timeframe,
        },
      });
      if (values.homeAddress) setAddress({ address: values.homeAddress.trim() });
      setSubmitted(true);
    },
    [address, estimate, honeypot],
  );

  return (
    <div ref={sectionRef}>
        {!submitted ? (
          <>
            <Honeypot value={honeypot} onChange={setHoneypot} />
            {BNDRYIQ_LIVE ? (
              <>
                <div className="hv-fade mt-12 overflow-hidden bg-white">
                  {iframeSrc && (
                    <iframe
                      src={iframeSrc}
                      width="100%"
                      height={iframeHeight}
                      style={{ border: "none", display: "block" }}
                      loading="lazy"
                      title={copy.frameTitle}
                    />
                  )}
                </div>
                <PoweredBy copy={copy} />
                <PersonalAnalysisBlock
                  copy={copy}
                  address={address}
                  hasPrefill={presetAddress !== null}
                  onSubmit={handleSubmit}
                />
              </>
            ) : (
              <ContactFormInline
                // Mounted again once the handed over address is read, so the
                // field starts with it.
                key={presetAddress?.address ?? ""}
                copy={copy}
                address={null}
                askAddress={presetAddress?.address ?? ""}
                hasPrefill={presetAddress !== null}
                onSubmit={handleSubmit}
              />
            )}
          </>
        ) : (
          <DoneStep copy={copy} address={address} estimate={estimate} />
        )}
    </div>
  );
}

// ── Personal analysis ask (gated step) ─────────────────────────────────────

function PoweredBy({ copy }: { copy: HomeValueForm }) {
  return (
    <p className="hv-fade mt-3 text-right text-[10px] uppercase tracking-[0.28em] text-ink-soft/70">
      {copy.poweredBy}
    </p>
  );
}

function PersonalAnalysisBlock({
  copy,
  address,
  hasPrefill,
  onSubmit,
}: {
  copy: HomeValueForm;
  address: BndryiqAddress | null;
  hasPrefill: boolean;
  onSubmit: (v: ContactValues) => Promise<void>;
}) {
  const a = copy.analysis;

  return (
    <div className="hv-fade mt-20 border-t border-ink/10 pt-16">
      <p className="text-[11px] font-medium uppercase tracking-[0.38em] text-accent">
        {a.eyebrow}
      </p>
      <h2 className="mt-4 font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.05] tracking-[-0.02em] text-ink">
        {a.heading}
        <br />
        {a.lead} {address ? address.address.split(",")[0] : a.yourHome}
        {a.tail}
      </h2>
      <p className="mt-6 max-w-md text-[15px] leading-[1.7] text-ink-soft/80">
        {a.body}
      </p>

      <ContactFormInline
        copy={copy}
        address={address}
        hasPrefill={hasPrefill}
        onSubmit={onSubmit}
      />
    </div>
  );
}

// `askAddress` is set (to the prefill, often "") when the form must ask for
// the address itself, because bndryiq is hidden. `hasPrefill` says the page
// opened with an address typed elsewhere, for lead_form_start (T-243).
function ContactFormInline({
  copy,
  address,
  askAddress,
  hasPrefill,
  onSubmit,
}: {
  copy: HomeValueForm;
  address: BndryiqAddress | null;
  askAddress?: string;
  hasPrefill: boolean;
  onSubmit: (v: ContactValues) => Promise<void>;
}) {
  const asking = askAddress !== undefined;
  const f = copy.fields;
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ContactValues>({
    resolver: zodResolver(asking ? addressSchema : contactSchema),
    defaultValues: {
      // Starts on "Pick one", so a seller who never opens the list is asked
      // rather than filed as "Just curious" (v4 handoff, 2026-11-20).
      timeframe: "" as TimeframeValue,
      smsConsent: false,
      termsConsent: false,
      riverReport: false,
      ...(asking ? { homeAddress: askAddress } : {}),
    },
  });
  const [submitError, setSubmitError] = useState<string | null>(null);
  // The first focus or input sends lead_form_start, once (T-243). It replaced
  // form_started, which never fired in production.
  const onStart = onLeadFormStart(FORM_ID, PLACEMENT, hasPrefill);
  const timeframeId = useId();
  const messageId = useId();
  const smsId = useId();
  const termsId = useId();
  const termsErrorId = useId();
  const riverReportId = useId();

  const internalSubmit = async (v: ContactValues) => {
    setSubmitError(null);
    try {
      await onSubmit(v);
    } catch {
      setSubmitError(SUBMIT_FAILED);
    }
  };

  return (
    <form
      onSubmit={handleSubmit(internalSubmit, (invalid) => leadFormInvalid(FORM_ID, invalid))}
      onFocus={onStart}
      onInput={onStart}
      noValidate
      className="mt-10 space-y-8"
    >
      {address && (
        <div className="border border-ink/10 bg-cream-deep/40 px-4 py-3 text-[12px] text-ink-soft">
          <span className="uppercase tracking-[0.24em] text-ink-soft/70">
            {copy.about}
          </span>{" "}
          <span className="font-medium text-ink">{address.address}</span>
        </div>
      )}

      {asking && (
        <Field
          tone="light"
          label={f.address}
          autoComplete="street-address"
          required
          placeholder={f.addressPlaceholder}
          error={errors.homeAddress?.message}
          {...register("homeAddress")}
        />
      )}
      <Field
        tone="light"
        label={f.name}
        autoComplete="name"
        required
        error={errors.name?.message}
        {...register("name")}
      />
      <Field
        tone="light"
        label={f.email}
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        error={errors.email?.message}
        {...register("email")}
      />
      <Field
        tone="light"
        label={f.phone}
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        hint={f.phoneHint}
        error={errors.phone?.message}
        {...register("phone")}
      />

      <div>
        <label
          htmlFor={timeframeId}
          className="block text-[11px] uppercase tracking-[0.32em] text-ink-soft/70"
        >
          {f.timeframe}
        </label>
        <select
          id={timeframeId}
          required
          aria-invalid={errors.timeframe ? "true" : undefined}
          aria-describedby={errors.timeframe ? `${timeframeId}-error` : undefined}
          {...register("timeframe")}
          className="mt-3 w-full appearance-none border-0 border-b border-ink/20 bg-transparent py-3 text-lg text-ink outline-none focus-visible:border-ink"
        >
          <option value="" disabled className="bg-white">
            {f.timeframePrompt}
          </option>
          {TIMEFRAMES.map((t) => (
            <option key={t.value} value={t.value} className="bg-white">
              {t.label}
            </option>
          ))}
        </select>
        {errors.timeframe && (
          <p id={`${timeframeId}-error`} className="mt-2 text-[11px] tracking-[0.12em] text-accent">
            {errors.timeframe.message}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor={messageId}
          className="block text-[11px] uppercase tracking-[0.32em] text-ink-soft/70"
        >
          {f.notes}
        </label>
        <textarea
          id={messageId}
          {...register("message")}
          rows={3}
          placeholder={f.notesPlaceholder}
          className={`mt-3 w-full resize-none border-0 border-b border-ink/20 bg-transparent py-3 text-lg text-ink outline-none ${FIELD_TONES.light.placeholder} focus-visible:border-ink`}
        />
      </div>

      <div className="space-y-4 pt-2">
        <label
          htmlFor={smsId}
          className="flex items-start gap-3 text-[12px] leading-[1.55] text-ink-soft/70"
        >
          <input
            id={smsId}
            type="checkbox"
            {...register("smsConsent")}
            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-ink"
          />
          <span>
            By checking this box, I agree to receive text messages from
            Anthony Stolp regarding real estate services, property inquiries,
            scheduling, and related communications. Message
            frequency varies. Message and data rates may apply. Reply HELP
            for help or STOP to opt out.
          </span>
        </label>
        <label
          htmlFor={termsId}
          className="flex items-start gap-3 text-[12px] leading-[1.55] text-ink-soft/70"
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
            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-ink"
          />
          <span>
            By checking this box, I agree to the{" "}
            <a href="/terms" className="underline underline-offset-2">
              Terms of Service
            </a>{" "}
            and{" "}
            <a href="/privacy" className="underline underline-offset-2">
              Privacy Policy
            </a>{" "}
            of this website.
          </span>
        </label>
        {errors.termsConsent && (
          <p
            id={termsErrorId}
            className="text-[11px] tracking-[0.12em] text-accent"
          >
            {errors.termsConsent.message}
          </p>
        )}
        <label
          htmlFor={riverReportId}
          className="flex items-start gap-3 text-[12px] leading-[1.55] text-ink-soft/70"
        >
          <input
            id={riverReportId}
            type="checkbox"
            {...register("riverReport")}
            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-ink"
          />
          <span>{f.riverReport}</span>
        </label>
      </div>

      <div className="mt-6 flex flex-col gap-3">
        <button
          type="submit"
          disabled={isSubmitting}
          className="group inline-flex items-center gap-3 self-start border border-ink/40 px-7 py-4 text-[11px] uppercase tracking-[0.32em] text-ink transition-all hover:border-ink hover:bg-ink hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:opacity-50"
        >
          {isSubmitting
            ? copy.buttons.sending
            : asking
              ? copy.buttons.ask
              : copy.buttons.talk}
          <span
            aria-hidden
            className="transition-transform group-hover:translate-x-1"
          >
            →
          </span>
        </button>
        {submitError && (
          <p role="alert" className="text-[11px] tracking-[0.12em] text-accent">
            {submitError}
          </p>
        )}
      </div>
    </form>
  );
}

// ── Done state ─────────────────────────────────────────────────────────────

function DoneStep({
  copy,
  address,
  estimate,
}: {
  copy: HomeValueForm;
  address: BndryiqAddress | null;
  estimate: BndryiqEstimate | null;
}) {
  const d = copy.done;
  return (
    <div role="status" aria-live="polite">
      <p className="hv-fade text-[11px] font-medium uppercase tracking-[0.38em] text-accent">
        {d.eyebrow}
      </p>
      <h2 className="hv-fade mt-6 font-display text-[clamp(2.5rem,5.5vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.025em] text-ink">
        {d.heading.map((line, i) => (
          <Fragment key={i}>
            {i > 0 ? <br /> : null}
            {line}
          </Fragment>
        ))}
      </h2>
      <p className="hv-fade mt-8 max-w-md text-[15px] leading-[1.7] text-ink-soft/80">
        {estimate ? d.withEstimate : d.withoutEstimate}
        {address ? (
          <>
            {" "}{d.forAddress}{" "}
            <strong className="font-semibold text-ink">{address.address}</strong>
          </>
        ) : null}{" "}
        {d.tail}
      </p>

      {estimate && (
        <div className="hv-fade mt-10 border border-ink/10 bg-cream-deep/40 p-6">
          <p className="text-[10px] uppercase tracking-[0.32em] text-ink-soft/70">
            {d.range}
          </p>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">
            {formatPrice(estimate.low)} {d.rangeJoin} {formatPrice(estimate.high)}
          </p>
          <p className="mt-2 text-[11px] uppercase tracking-[0.24em] text-ink-soft/70">
            {estimate.compsUsed} {d.comps}
          </p>
        </div>
      )}
    </div>
  );
}

function formatPrice(n: number): string {
  if (typeof n !== "number" || !isFinite(n)) return "—";
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}
