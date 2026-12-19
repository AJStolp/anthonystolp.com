import { after, NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";
import { generateDraft, type LeadDraftInput } from "@/lib/ai-draft";
import { runLeadDefenses } from "@/lib/bot-defense";
import { recordRejection, rejectionRow, type Rejection } from "@/lib/lead-rejections";
import {
  alertWindowAllows,
  raiseLeadAlert,
  type AlertMail,
  type LeadAlert,
  type LeadFailure,
} from "@/lib/lead-alerts";
import { isTestSubmission } from "@/lib/test-lead";
import { resolveFirstTouch, type ResolvedFirstTouch } from "@/lib/first-touch";
import { isRegisteredFormId, UNKNOWN_ID } from "@/lib/form-ids";
import { isRegisteredCta } from "@/lib/cta";
import { attributionOf, cameFrom, lastTouch } from "@/lib/lead-attribution";
import { landingPath, normalizeUtmValue } from "@/lib/landing-path";
import { getSupabase } from "@/lib/supabase-server";
import { resolveToken, type LinkTokenContext } from "@/lib/link-tokens";
import { saveFormLead, type LeadDetails } from "@/lib/leads";
import { FORM_SOURCE, type FormLead } from "@/lib/form-lead";
import { contactFormLead, isContactLeadSource } from "@/lib/contact-leads";
import { northwoodsCc } from "@/lib/northwoods";
import { alertSubject, homeValueFormLead } from "@/lib/hot-lead";
import {
  BEDS_VALUES,
  bedsLabel,
  isListingLeadSource,
  listingFormLead,
  PRICE_RANGE_VALUES,
  priceRangeLabel,
} from "@/lib/listing-leads";
import { PropertyStatus } from "@/lib/properties";
import { escapeHtml } from "@/lib/utils";
import { NEWSLETTER_SOURCE } from "@/lib/newsletter";
import { sendNewsletterConfirm } from "@/lib/newsletter-mail";

// ── Validation ─────────────────────────────────────────────────────────────
//
// The schema is intentionally permissive: each funnel enforces its own UX
// requirements client-side. The server only insists on what's needed to
// produce a useful row + email. Backward-compatible with the original
// LeadForm payload (name/email/intent/termsConsent).

// Every UTM value is trimmed, lowercased and cut at 100 characters (T-240), so
// "Facebook " and "facebook" are one source.
const utmValue = z.string().transform(normalizeUtmValue).optional();
const utmSchema = z
  .object({
    source: utmValue,
    medium: utmValue,
    campaign: utmValue,
    term: utmValue,
    content: utmValue,
  })
  .optional();

// The visitor's first page load as their browser kept it (T-240). A malformed
// one is dropped, never a reason to turn the lead away; /api/lead then finds
// the first touch from the visitor's earliest event alone.
const firstTouchSchema = z
  .object({
    referrerHost: z.string().trim().toLowerCase().max(253).optional(),
    landingPath: z.string().max(2048).transform((v, ctx) => {
      const path = landingPath(v);
      if (path === null) {
        ctx.addIssue({ code: "custom", message: "unreadable landing path" });
        return z.NEVER;
      }
      return path;
    }),
    utm: utmSchema,
    at: z.string().datetime(),
  })
  .optional()
  .catch(undefined);

// Paid-click identifiers stamped on the landing URL by the ad platform. Google
// sends wbraid/gbraid instead of gclid on iOS-privacy traffic, so all three are
// carried separately. clickAt is when the click was first seen: Google drops an
// offline conversion uploaded more than 90 days after the click.
// A form's id (src/lib/form-ids.ts) and the last CTA clicked before it
// (src/lib/cta.ts), both kept on the CRM lead's attribution (T-242). One that
// is not registered, too long or not text is kept as "unknown", never a
// reason to turn the lead away.
const MAX_ID_LENGTH = 128;
const registeredId = (isRegistered: (id: string) => boolean) =>
  z
    .unknown()
    .transform((value): string | undefined => {
      if (value === undefined || value === null || value === "") return undefined;
      if (typeof value !== "string") return UNKNOWN_ID;
      const id = value.trim();
      return id.length <= MAX_ID_LENGTH && isRegistered(id) ? id : UNKNOWN_ID;
    })
    .optional();

const clickSchema = z
  .object({
    gclid: z.string().max(256).optional(),
    wbraid: z.string().max(256).optional(),
    gbraid: z.string().max(256).optional(),
    msclkid: z.string().max(256).optional(),
    fbclid: z.string().max(256).optional(),
    clickAt: z.string().datetime().optional(),
  })
  .optional();

const schema = z.object({
  // Pass leadId to update an existing row (used by /home-value step 2).
  leadId: z.string().uuid().optional(),

  // Funnel attribution
  source: z.string().default("contact-form"),
  funnelStep: z.enum(["address-only", "completed"]).default("completed"),

  // Address (optional — only funnels that ask for one populate these)
  address: z.string().max(200).optional(),
  addressLine1: z.string().max(200).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  postalCode: z.string().max(100).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  mapboxId: z.string().max(128).optional(),

  // Contact (optional for partial captures)
  name: z.string().max(120).optional(),
  // Forms that ask for the two separately (the listing sign ups, T-082).
  // `name` is filled from them when a form sends
  // no `name` of its own.
  firstName: z.string().trim().max(60).optional(),
  lastName: z.string().trim().max(60).optional(),
  email: z.string().email("Valid email required").optional(),
  phone: z.string().max(32).optional(),

  // Intent signals
  intent: z.enum(["buy", "sell", "both", "exploring"]).optional(),
  timeframe: z
    .enum(["1-3mo", "3-6mo", "6-12mo", "curious", "refinancing"])
    .optional(),
  message: z.string().max(4000).optional(),

  // Open-house sign-in context (source: "open-house")
  propertySlug: z.string().max(80).optional(),
  hasAgent: z.enum(["no", "yes", "agent"]).optional(),

  // Listing sign ups (sources listing-alert, save-home, similar-homes).
  // propertySlug and address above name the home for the last two.
  town: z.string().max(100).optional(),
  priceRange: z.enum(PRICE_RANGE_VALUES).optional(),
  beds: z.enum(BEDS_VALUES).optional(),
  propertyStatus: PropertyStatus.optional(),

  // Cross-domain visitor + persisted estimate (from bndryiq iframe).
  visitorId: z.string().max(128).optional(),
  bndryiqEstimate: z
    .object({
      low: z.number().optional(),
      high: z.number().optional(),
      point: z.number().optional(),
      compsUsed: z.number().optional(),
      propertyClass: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),

  // Consent
  smsConsent: z.boolean().optional(),
  termsConsent: z.boolean().optional(),
  // The "Also send me The River Report" box on a lead form (T-138). Only
  // true signs anyone up, and then only through the double opt in.
  riverReport: z.boolean().optional(),

  // Attribution / context
  utm: utmSchema,
  click: clickSchema,
  referrer: z.string().max(2048).optional(),
  // Kept as its path with only UTM tags and click ids (T-240): a query can
  // hold what a visitor typed, as ?address= once did.
  landingPage: z
    .string()
    .max(2048)
    .transform((v) => landingPath(v) ?? undefined)
    .optional(),
  firstTouch: firstTouchSchema,
  formId: registeredId(isRegisteredFormId),
  entryCtaId: registeredId((id) => isRegisteredCta(id)),
  // The page the form was sent from, kept as landingPage is.
  pagePath: z
    .string()
    .max(2048)
    .transform((v) => landingPath(v) ?? undefined)
    .optional()
    .catch(undefined),
  // Which signup on the page sent it, e.g. "home" or "footer" (T-113).
  placement: z.string().max(64).optional(),
});

type LeadInput = z.infer<typeof schema>;

// ── Config ─────────────────────────────────────────────────────────────────

const FROM_EMAIL = process.env.LEAD_FROM_EMAIL ?? "hello@anthonystolp.com";
const TO_EMAIL = process.env.LEAD_TO_EMAIL ?? "anthony@exsellexperts.com";

const intentLabel: Record<string, string> = {
  buy: "Buy a home",
  sell: "Sell my home",
  both: "Buy and sell",
  exploring: "Just exploring",
};

const timeframeLabel: Record<string, string> = {
  "1-3mo": "1-3 months",
  "3-6mo": "3-6 months",
  "6-12mo": "6-12 months",
  curious: "Just curious",
  refinancing: "Refinancing",
};

const sourceLabel: Record<string, string> = {
  "contact-form": "Contact form",
  "home-value": "Home value request",
  "search-redirect": "Search redirect (active listings)",
  "market-report-subscribe": "River Report signup",
  "open-house": "Open house sign-in",
  northwoods: "Northwoods contact form",
  "northwoods-search": "Northwoods search (active listings)",
  "listing-alert": "Listing alert sign up",
  "save-home": "Saved home",
  "similar-homes": "Homes like a sold listing",
};

const hasAgentLabel: Record<string, string> = {
  no: "Not working with an agent",
  yes: "Already working with an agent",
  agent: "Is an agent",
};

// ── Handler ────────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  // Every submission turned away is recorded after the response (T-217).
  const reject = (body: unknown, rejection: Rejection) => {
    const row = rejectionRow(req, body, rejection);
    after(() => recordRejection(getSupabase, row));
  };

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    reject(null, { reason: "validation" });
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const fields = body && typeof body === "object" ? (body as Record<string, unknown>) : {};

  // Bot defense: origin check, honeypot, per-IP rate limit. Honeypot trips
  // return a silent 200 so attackers don't learn the trap exists, and are
  // recorded like the rest.
  const defense = await runLeadDefenses(req, fields);
  if (defense) {
    reject(fields, defense);
    return NextResponse.json(defense.body, { status: defense.status });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    reject(fields, { reason: "validation" });
    return NextResponse.json(
      { error: "Invalid form data", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const lead: LeadInput = {
    ...parsed.data,
    name:
      parsed.data.name ??
      ([parsed.data.firstName, parsed.data.lastName].filter(Boolean).join(" ") ||
        undefined),
  };

  // ── 1. Persist to Supabase (insert new row or update existing one) ──
  //
  // Insert/update failures are logged but do NOT block the email send.
  // We treat email delivery as the durable backup channel.

  const userAgent = req.headers.get("user-agent") ?? undefined;
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    undefined;

  // Resolve offline-touchpoint attribution (postcard QR, ad, business card, …)
  // from the anthonystolp_token cookie minted by /n/[token].
  let linkToken: PersistedLinkToken | undefined;
  const tokenCookie = readCookie(req, "anthonystolp_token");
  if (tokenCookie) {
    const row = await resolveToken(tokenCookie);
    if (row) {
      linkToken = { token: tokenCookie, context: row.context };
    }
  }

  // A test submission is saved and alerted like any other, marked is_test,
  // and gets no AI draft (src/lib/test-lead.ts).
  const isTest = isTestSubmission({ email: lead.email, utmCampaign: lead.utm?.campaign });

  // A part of the lead that is lost alerts Anthony after the response
  // (src/lib/lead-alerts.ts, T-218). The answer to the form never changes.
  const alert = (failure: LeadFailure, error: unknown, about: LeadInput, savedId: string | null) => {
    const known = Object.hasOwn(sourceLabel, about.source);
    const details: LeadAlert = {
      failure,
      source: known ? about.source : "other",
      sourceLabel: known ? sourceLabel[about.source]! : `Unknown form (${about.source.slice(0, 64)})`,
      error,
      isTest,
      leadId: savedId,
      visitorId: about.visitorId,
      name: about.name,
      email: about.email,
      phone: about.phone,
    };
    after(() => raiseLeadAlert(details, ALERT_DEPS));
  };

  const saved = await persistLead(lead, { userAgent, ip, linkToken, isTest });
  if (saved.failure !== undefined) alert("save", saved.failure, lead, null);
  const leadId = saved.id;

  // Backfill: link prior anonymous tracking_events to this lead so the inbox
  // can show the visitor's full activity history. Best-effort, non-blocking.
  if (leadId && lead.visitorId) {
    backfillTrackingEvents(leadId, lead.visitorId).catch((err) => {
      console.error("[lead] tracking backfill failed:", err);
    });
  }

  // Close the farm outreach loop: if this lead arrived via a farm-postcard
  // token, mark the originating outreach + target as responded.
  if (leadId && linkToken?.context?.kind === "farm") {
    const targetId = linkToken.context.farm_target_id;
    if (typeof targetId === "string" && targetId) {
      closeFarmOutreachLoop(leadId, targetId).catch((err) => {
        console.error("[lead] farm loop close failed:", err);
      });
    }
  }

  // ── 2. Send email notification (only on completed funnel step) ──

  let notificationId: string | null = null;
  if (lead.funnelStep === "completed") {
    // The same "Came from" line the admin shows, from what the row was saved
    // with, or the browser's first touch when the save failed (T-242).
    const firstTouch = saved.firstTouch ?? lead.firstTouch;
    const attribution = attributionOf({ ...lead, firstTouch }, leadId);
    const notification = await sendNotificationEmail(lead, {
      cameFrom: cameFrom(attribution),
      lastTouch: lastTouch(attribution),
    });
    if (!notification.sent) {
      alert("email", notification.error, lead, leadId);
      return NextResponse.json(
        { error: "Failed to send email" },
        { status: 502 },
      );
    }
    notificationId = notification.id;

    // Auto-reply to the lead for funnels where it makes sense.
    if (lead.source === "home-value" && lead.email) {
      await sendHomeValueAutoReply(lead).catch((err) => {
        console.error("[lead] auto-reply failed (non-blocking):", err);
      });
    }

    // The person is saved after the response, and can never fail the form.
    const person = personFrom(lead);
    if (person) {
      after(async () => {
        const result = await saveFormLead(getSupabase, { ...person, isTest }, leadId);
        if (!result.saved) alert("person", result.error, lead, leadId);
      });
    }

    // A River Report signup is not on the list until its confirm link is
    // clicked. The confirm email goes out after the response, so a Resend
    // failure never fails the signup (T-113). The person is
    // saved only when the confirm link is clicked (T-137).
    if (lead.source === NEWSLETTER_SOURCE && leadId && lead.email) {
      const signup = {
        leadId,
        email: lead.email,
        firstName: lead.firstName ?? lead.name?.split(" ")[0],
      };
      after(async () => {
        try {
          await sendNewsletterConfirm(getSupabase(), signup);
        } catch (err) {
          console.error("[lead] newsletter confirm email failed:", err);
        }
      });
    }

    // A lead form with its River Report box checked (T-138) starts the same
    // double opt in as the signup card: a market-report-subscribe row of its
    // own, then the confirm email carrying that row's id. The lead above is
    // untouched, and a failure here is logged, never returned.
    const email = lead.email;
    if (lead.riverReport === true && lead.source !== NEWSLETTER_SOURCE && email) {
      const signup: LeadInput = {
        source: NEWSLETTER_SOURCE,
        funnelStep: "completed",
        intent: "exploring",
        email,
        name: lead.name,
        firstName: lead.firstName,
        lastName: lead.lastName,
        postalCode: lead.postalCode,
        termsConsent: lead.termsConsent,
        visitorId: lead.visitorId,
        utm: lead.utm,
        click: lead.click,
        referrer: lead.referrer,
        landingPage: lead.landingPage,
        firstTouch: lead.firstTouch,
        entryCtaId: lead.entryCtaId,
        pagePath: lead.pagePath,
        // Its form id is the lead form's `_checkbox` id, read from this
        // placement (src/lib/form-ids.ts).
        placement: lead.source,
      };
      after(async () => {
        try {
          const signupSaved = await persistLead(signup, { userAgent, ip, isTest });
          if (signupSaved.failure !== undefined) alert("save", signupSaved.failure, signup, null);
          const signupId = signupSaved.id;
          if (!signupId) return;
          await sendNewsletterConfirm(getSupabase(), {
            leadId: signupId,
            email,
            firstName: lead.firstName ?? lead.name?.split(" ")[0],
          });
        } catch (err) {
          console.error("[lead] River Report box signup failed:", err);
        }
      });
    }

    // AI draft generation runs after the response returns so the user doesn't
    // wait on Claude. Failures here must never block the lead-save path. A
    // test submission gets none.
    if (leadId && !isTest) {
      after(async () => {
        try {
          await generateAndStoreDraft(leadId, lead);
        } catch (err) {
          console.error("[lead] ai-draft generation failed:", err);
        }
      });
    }
  }

  // `accepted` separates a genuine submission from the honeypot's silent 200,
  // which returns a bare { ok: true }. Clients gate their conversion event on
  // it so a bot tripping the trap never counts as a conversion. Deliberately
  // not keyed off leadId: a lead whose Supabase write failed still reached the
  // inbox by email and is still a real conversion.
  //
  // A test submission also gets the Resend id of the "new lead" email, which
  // is how the live lead check (tests/live) proves the email went out. A
  // real visitor's answer is unchanged.
  return NextResponse.json({
    ok: true,
    leadId,
    accepted: true,
    ...(isTest && notificationId ? { notificationId } : {}),
  });
}

// ── Alerts ─────────────────────────────────────────────────────────────────

// Sent with the same key and from the same address as the "new lead" email,
// so a Resend outage loses both; the lead_alert row and the log are the
// record then.
async function sendAlertEmail(mail: AlertMail): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("RESEND_API_KEY is not set");
  const res = await new Resend(apiKey).emails.send({
    from: `Anthony Stolp Site <${FROM_EMAIL}>`,
    to: TO_EMAIL,
    subject: mail.subject,
    text: mail.text,
  });
  if (res.error) throw new Error(`Resend: ${res.error.message}`);
}

const ALERT_DEPS = {
  getDb: getSupabase,
  send: sendAlertEmail,
  allow: alertWindowAllows,
};

// ── Persistence ────────────────────────────────────────────────────────────

type PersistedLinkToken = { token: string; context: LinkTokenContext | null };

// The row's id, or null with `failure` set when the save failed. A refused
// update (no visitorId, or no row for that id and visitor) is not a failure:
// nothing was lost, the request named a row it does not own.
// `firstTouch` is the one resolved for the row, kept for the email's "Came
// from" line.
type Persisted = { id: string | null; failure?: unknown; firstTouch?: ResolvedFirstTouch | null };

// PostgREST's answer when .single() matched no row.
const NO_ROW = "PGRST116";

async function persistLead(
  lead: LeadInput,
  ctx: { userAgent?: string; ip?: string; linkToken?: PersistedLinkToken; isTest: boolean },
): Promise<Persisted> {
  let supabase;
  try {
    supabase = getSupabase();
  } catch (err) {
    // Supabase not configured: log and continue. The email channel still works.
    console.error("[lead] Supabase not configured, skipping persistence:", err);
    return { id: null, failure: err };
  }

  // The earlier of the visitor's first event on record and the first touch
  // their browser kept, which Safari may have cut short (T-240).
  const firstTouch = await resolveFirstTouch(supabase, lead.visitorId, lead.firstTouch);

  const row = {
    agent_id: process.env.DEFAULT_AGENT_ID ?? null,
    source: lead.source,
    funnel_step: lead.funnelStep,
    address: lead.address ?? null,
    address_line1: lead.addressLine1 ?? null,
    city: lead.city ?? null,
    state: lead.state ?? null,
    postal_code: lead.postalCode ?? null,
    lat: lead.lat ?? null,
    lng: lead.lng ?? null,
    mapbox_id: lead.mapboxId ?? null,
    name: lead.name ?? null,
    email: lead.email ?? null,
    phone: lead.phone ?? null,
    intent: lead.intent ?? null,
    timeframe: lead.timeframe ?? null,
    message: lead.message ?? null,
    property_slug: lead.propertySlug ?? null,
    has_agent: lead.hasAgent ?? null,
    sms_consent: lead.smsConsent ?? false,
    terms_consent: lead.termsConsent ?? false,
    utm_source: lead.utm?.source ?? null,
    utm_medium: lead.utm?.medium ?? null,
    utm_campaign: lead.utm?.campaign ?? null,
    utm_term: lead.utm?.term ?? null,
    utm_content: lead.utm?.content ?? null,
    gclid: lead.click?.gclid ?? null,
    wbraid: lead.click?.wbraid ?? null,
    gbraid: lead.click?.gbraid ?? null,
    msclkid: lead.click?.msclkid ?? null,
    fbclid: lead.click?.fbclid ?? null,
    click_at: lead.click?.clickAt ?? null,
    referrer: lead.referrer ?? null,
    landing_page: lead.landingPage ?? null,
    user_agent: ctx.userAgent ?? null,
    ip: ctx.ip ?? null,
    visitor_id: lead.visitorId ?? null,
    bndryiq_estimate: lead.bndryiqEstimate ?? null,
    is_test: ctx.isTest,
    raw: {
      ...(lead as unknown as Record<string, unknown>),
      firstTouch,
      ...(ctx.linkToken ? { link_token: ctx.linkToken } : {}),
    },
  };

  if (lead.leadId) {
    // Bind the update to the visitor that owns the row. Without a visitorId we
    // can't prove ownership, so refuse rather than allow an unbounded update by
    // a guessable UUID. Legit two-step funnels (home-value) always carry it.
    if (!lead.visitorId) {
      console.warn(
        "[lead] update requested without visitorId; refusing unbounded update by id",
      );
      return { id: null };
    }
    const { data, error } = await supabase
      .from("funnel_leads")
      .update(row)
      .eq("id", lead.leadId)
      .eq("visitor_id", lead.visitorId)
      .select("id")
      .single();
    if (error) {
      console.error("[lead] Supabase update failed:", error);
      return error.code === NO_ROW ? { id: null, firstTouch } : { id: null, failure: error, firstTouch };
    }
    return { id: data?.id ?? null, firstTouch };
  }

  const { data, error } = await supabase
    .from("funnel_leads")
    .insert(row)
    .select("id")
    .single();
  if (error) {
    console.error("[lead] Supabase insert failed:", error);
    return { id: null, failure: error, firstTouch };
  }
  return { id: data?.id ?? null, firstTouch };
}

// ── Email: notification to AJ ──────────────────────────────────────────────

type Notification = { sent: true; id: string | null } | { sent: false; error: unknown };

async function sendNotificationEmail(
  lead: LeadInput,
  touch: { cameFrom: string; lastTouch: string | null },
): Promise<Notification> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("[lead] RESEND_API_KEY is not set");
    return { sent: false, error: new Error("RESEND_API_KEY is not set") };
  }

  const resend = new Resend(apiKey);
  const srcLabel = sourceLabel[lead.source] ?? lead.source;
  const subject = alertSubject(
    lead,
    `New ${srcLabel.toLowerCase()}: ${lead.name ?? lead.email ?? "anonymous"}`,
  );

  const rows: Array<[string, string]> = [
    ["Source", srcLabel],
    ["Name", lead.name ?? "—"],
    ["Email", lead.email ?? "—"],
    ["Phone", lead.phone ?? "—"],
  ];
  if (lead.address) rows.push(["Address", lead.address]);
  if (lead.propertySlug) rows.push(["Property", lead.propertySlug]);
  if (lead.propertyStatus) rows.push(["Listing status", lead.propertyStatus]);
  if (lead.town) rows.push(["Town", lead.town]);
  if (lead.priceRange) rows.push(["Price range", priceRangeLabel(lead.priceRange)]);
  if (lead.beds) rows.push(["Beds", bedsLabel(lead.beds)]);
  if (lead.hasAgent)
    rows.push(["Working w/ agent", hasAgentLabel[lead.hasAgent] ?? lead.hasAgent]);
  if (lead.intent) rows.push(["Intent", intentLabel[lead.intent] ?? lead.intent]);
  if (lead.timeframe)
    rows.push(["Timeframe", timeframeLabel[lead.timeframe] ?? lead.timeframe]);
  rows.push(["SMS opt-in", lead.smsConsent ? "Yes" : "No"]);
  rows.push(["Came from", touch.cameFrom]);
  if (touch.lastTouch) rows.push(["Last touch", touch.lastTouch]);
  // Name the platform alongside the id — a bare click id says nothing about
  // which network sent it.
  const click = Object.entries(lead.click ?? {}).find(([k, v]) => k !== "clickAt" && v);
  if (click) rows.push(["Paid click", `${click[0]}=${click[1]}`]);
  if (lead.referrer) rows.push(["Referrer", lead.referrer]);

  const text = [
    `New ${srcLabel.toLowerCase()} from anthonystolp.com`,
    "",
    ...rows.map(([k, v]) => `${k.padEnd(14)}: ${v}`),
    "",
    "Message:",
    lead.message?.trim() || "(none)",
  ].join("\n");

  const html = `
    <div style="font-family:-apple-system,system-ui,sans-serif;max-width:560px;color:#1a1c1c;">
      <h2 style="font-weight:600;margin:0 0 16px;">New ${escapeHtml(srcLabel.toLowerCase())} from anthonystolp.com</h2>
      <table style="border-collapse:collapse;font-size:14px;">
        <tbody>
          ${rows
            .map(
              ([k, v]) =>
                `<tr><td style="padding:6px 16px 6px 0;color:#666;">${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`,
            )
            .join("")}
        </tbody>
      </table>
      ${
        lead.message?.trim()
          ? `<p style="margin-top:20px;color:#666;font-size:13px;">Message</p><p style="white-space:pre-wrap;border-left:2px solid #ddd;padding:0 12px;margin:6px 0;">${escapeHtml(lead.message.trim())}</p>`
          : ""
      }
    </div>
  `;

  let res: Awaited<ReturnType<typeof resend.emails.send>>;
  try {
    res = await resend.emails.send({
      from: `Anthony Stolp Site <${FROM_EMAIL}>`,
      to: TO_EMAIL,
      // Jay works the Northwoods page with Anthony and gets its leads too.
      cc: northwoodsCc(lead.source),
      replyTo: lead.email ?? undefined,
      subject,
      text,
      html,
    });
  } catch (err) {
    // A send that throws, as on a network failure, is a failed email too.
    console.error("[lead] Resend send threw:", err);
    return { sent: false, error: err };
  }

  if (res.error) {
    console.error("[lead] Resend error:", res.error);
    return { sent: false, error: res.error };
  }
  return { sent: true, id: res.data?.id ?? null };
}

// ── Email: auto-reply for home-value funnel ────────────────────────────────

async function sendHomeValueAutoReply(lead: LeadInput): Promise<void> {
  if (!lead.email) return;
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;

  const resend = new Resend(apiKey);
  const firstName = lead.name?.split(" ")[0] ?? "there";

  const text = [
    `Hi ${firstName},`,
    "",
    "Thanks for requesting a home value for:",
    `  ${lead.address ?? "your home"}`,
    "",
    "I will personally email you a clear, honest range within 24 hours. No automated Zestimate, no marketing fluff. Just real numbers based on your home, your neighborhood, and what is actually selling right now.",
    "",
    "If you have a moment, hit reply and let me know:",
    "  1. Any upgrades or improvements you have made",
    "  2. The timeframe you are considering",
    "",
    "Talk soon,",
    "Anthony Stolp",
    "ExSell Experts | Epique Realty",
    "anthony@exsellexperts.com",
    "(262) 885-3310",
  ].join("\n");

  const html = `
    <div style="font-family:-apple-system,system-ui,sans-serif;max-width:520px;color:#1a1c1c;line-height:1.6;font-size:15px;">
      <p>Hi ${escapeHtml(firstName)},</p>
      <p>Thanks for requesting a home value for:<br><strong>${escapeHtml(lead.address ?? "your home")}</strong></p>
      <p>I will personally email you a clear, honest range within 24 hours. No automated Zestimate, no marketing fluff. Just real numbers based on your home, your neighborhood, and what is actually selling right now.</p>
      <p>If you have a moment, hit reply and let me know:</p>
      <ol style="padding-left:20px;">
        <li>Any upgrades or improvements you have made</li>
        <li>The timeframe you are considering</li>
      </ol>
      <p style="margin-top:32px;">Talk soon,<br>
        <strong>Anthony Stolp</strong><br>
        ExSell Experts | Epique Realty<br>
        <a href="mailto:anthony@exsellexperts.com" style="color:#1a1c1c;">anthony@exsellexperts.com</a><br>
        (262) 885-3310
      </p>
    </div>
  `;

  await resend.emails.send({
    from: `Anthony Stolp <${FROM_EMAIL}>`,
    to: lead.email,
    replyTo: TO_EMAIL,
    subject: "Your home value request is in",
    text,
    html,
  });
}

// ── Tracking backfill ──────────────────────────────────────────────────────

async function backfillTrackingEvents(
  leadId: string,
  visitorId: string,
): Promise<void> {
  let supabase;
  try {
    supabase = getSupabase();
  } catch {
    return;
  }
  const { error } = await supabase
    .from("tracking_events")
    .update({ lead_id: leadId })
    .eq("visitor_id", visitorId)
    .is("lead_id", null);
  if (error) {
    console.error("[lead] tracking backfill error:", error);
  }
}

// ── AI draft (Claude) ──────────────────────────────────────────────────────

async function generateAndStoreDraft(
  leadId: string,
  lead: LeadInput,
): Promise<void> {
  let supabase;
  try {
    supabase = getSupabase();
  } catch {
    return;
  }

  let recentEvents: LeadDraftInput["recentEvents"] = undefined;
  if (lead.visitorId) {
    const { data: events } = await supabase
      .from("tracking_events")
      .select("event, properties, created_at")
      .eq("visitor_id", lead.visitorId)
      .order("created_at", { ascending: true })
      .limit(20);
    if (events && events.length > 0) {
      recentEvents = events.map((e) => ({
        event: e.event as string,
        properties: (e.properties as Record<string, unknown> | null) ?? null,
        created_at: new Date(e.created_at as string).toISOString(),
      }));
    }
  }

  const draft = await generateDraft({
    source: lead.source,
    name: lead.name ?? null,
    email: lead.email ?? null,
    phone: lead.phone ?? null,
    address: lead.address ?? null,
    intent: lead.intent ?? null,
    timeframe: lead.timeframe ?? null,
    message: lead.message ?? null,
    bndryiqEstimate: lead.bndryiqEstimate ?? null,
    recentEvents,
  });

  if (!draft) return;

  const combined = `Subject: ${draft.subject}\n\n${draft.body}`;

  const { error } = await supabase
    .from("funnel_leads")
    .update({
      ai_draft: combined,
      ai_draft_model: draft.model,
      ai_draft_generated_at: new Date().toISOString(),
    })
    .eq("id", leadId);
  if (error) {
    console.error("[ai-draft] update failed:", error);
  }
}

// ── Farm outreach loop closer ──────────────────────────────────────────────

async function closeFarmOutreachLoop(
  leadId: string,
  targetId: string,
): Promise<void> {
  let supabase;
  try {
    supabase = getSupabase();
  } catch {
    return;
  }

  const { data: outreach } = await supabase
    .from("farm_outreach")
    .select("id")
    .eq("farm_target_id", targetId)
    .is("response_lead_id", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (outreach?.id) {
    await supabase
      .from("farm_outreach")
      .update({ response_lead_id: leadId })
      .eq("id", outreach.id);
  }

  await supabase
    .from("farm_targets")
    .update({ status: "responded" })
    .eq("id", targetId);
}

// ── The person behind a form ───────────────────────────────────────────────

// The person a form names, or null for a form that saves nobody: an active
// listing search, a River Report signup (saved when it is confirmed), or a form
// with no name.
function personFrom(lead: LeadInput): (LeadDetails & { note?: string | null }) | null {
  const formLead = formLeadFrom(lead);
  if (!formLead) return null;
  const details = { ...formLead, tags: [...(formLead.tags ?? []), formLead.source] };
  // Only a home value request asks for the person's own address. Elsewhere the
  // address is a property they like.
  if (lead.source !== "home-value") return details;
  return {
    ...details,
    address: lead.addressLine1 ?? lead.address,
    city: lead.city,
    state: lead.state,
    postalCode: lead.postalCode,
  };
}

function formLeadFrom(lead: LeadInput): FormLead | null {
  // Tagged Seller, Home Value, the town and the timeframe, plus Hot for 1 to 3
  // months (AJ, 2026-11-20, T-073).
  if (lead.source === "home-value") return homeValueFormLead(lead);
  // Tagged with the town or the home, so Anthony can set up the saved search
  // (T-078).
  if (isListingLeadSource(lead.source)) return listingFormLead(lead);
  // The contact forms on the home page and the Northwoods page (T-080).
  if (isContactLeadSource(lead.source)) return contactFormLead(lead);
  if (lead.source === "open-house") return openHouseFormLead(lead);
  return null;
}

function openHouseFormLead(lead: LeadInput): FormLead | null {
  const [firstName, ...rest] = (lead.name ?? "").trim().split(/\s+/);
  if (!firstName) return null;

  const agentNote = lead.hasAgent
    ? (hasAgentLabel[lead.hasAgent] ?? lead.hasAgent)
    : "Unknown";
  const tags = ["Open House"];
  if (lead.propertySlug) tags.push(lead.propertySlug);
  if (lead.hasAgent === "no") tags.push("Unrepresented");

  return {
    firstName,
    lastName: rest.join(" ") || undefined,
    email: lead.email ?? null,
    phone: lead.phone ?? null,
    source: FORM_SOURCE.openHouse,
    tags,
    note: `Signed in at ${lead.propertySlug ?? "open house"} open house. Working with an agent: ${agentNote}.`,
    smsConsent: lead.smsConsent,
  };
}

// ── Util ───────────────────────────────────────────────────────────────────

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get("cookie") ?? "";
  const escaped = name.replace(/[$()*+./?[\\\]^{|}-]/g, "\\$&");
  const match = header.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`));
  return match ? decodeURIComponent(match[1]!) : undefined;
}
