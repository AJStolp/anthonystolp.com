// Client-side event emitter. Fire-and-forget POST to /api/track + pixel-side mirror.
// Always include the visitor id so anonymous activity can be joined to a
// lead later when the same visitor identifies via a form.

import { currentUtm, rememberCta } from "./attribution";
import type { CtaIntent } from "./cta";
import type { AnyFormPlacement, FormId } from "./form-ids";
import type { ListingPlacement } from "./listing-search";
import { pageGroup } from "./page-group";
import { getOrCreateVisitorId } from "./visitor";

type BaseFields = {
  path?: string;
  referrer?: string;
};

// What every lead success event carries besides its own fields (T-243): the
// form, where it sits, and the last call to action clicked in this tab before
// it, so the home page's contact form and the Northwoods one are told apart.
export type FormContext = {
  form_id: FormId;
  placement: AnyFormPlacement;
  cta_id?: string;
};

// A step of a form that takes more than one. T-216's short form is address,
// contact and details; the home value funnel is bndryiq's estimate, then the
// contact form.
export type FormStepName = "address" | "estimate" | "contact" | "details";

// Why a submit did not go through: the form's own check, the server's answer,
// or the server's limit on how often one visitor may send.
export type FormErrorType = "validation" | "server" | "rate_limit";

export type TrackEvent =
  | (BaseFields & { event: "page_view" })
  | (BaseFields & {
      event: "estimate_seen";
      properties: {
        address: string;
        lat?: number;
        lng?: number;
        low?: number;
        high?: number;
        point?: number;
        compsUsed?: number;
      };
    })
  | (BaseFields & {
      // The visitor's first focus or input in a lead form, once per form on a
      // page view (T-243). `has_prefill` says the form opened with something
      // the visitor typed elsewhere, such as the town page's address.
      event: "lead_form_start";
      properties: { form_id: FormId; placement: AnyFormPlacement; has_prefill: boolean };
    })
  | (BaseFields & {
      // A step of a form that takes more than one, done (T-243).
      event: "lead_form_step";
      properties: { form_id: FormId; step_name: FormStepName; step_index: number };
    })
  | (BaseFields & {
      // A submit that passed the form's own checks and is on its way (T-243).
      event: "lead_form_submit";
      properties: { form_id: FormId; placement: AnyFormPlacement; step_name?: FormStepName };
    })
  | (BaseFields & {
      // A submit that did not go through (T-243). `field` names the first
      // field the form's check refused, never what was typed in it.
      event: "lead_form_error";
      properties: { form_id: FormId; error_type: FormErrorType; field?: string };
    })
  | (BaseFields & { event: "home_value_view" })
  | (BaseFields & {
      event: "contact_form_lead";
      properties: FormContext & { intent?: string };
    })
  | (BaseFields & {
      event: "open_house_lead";
      properties: FormContext & { propertySlug: string; hasAgent?: string };
    })
  | (BaseFields & {
      event: "home_value_lead";
      properties: FormContext & { hasEstimate: boolean; timeframe?: string };
    })
  | (BaseFields & {
      event: "search_gate_view";
      properties?: {
        campaign_id?: string;
        target_id?: string;
        qr_token?: string;
        niche_slug?: string;
      };
    })
  | (BaseFields & {
      event: "search_gate_skip";
      properties: {
        campaign_id?: string;
        target_id?: string;
        qr_token?: string;
        niche_slug?: string;
        // The listing search the skip leads to, e.g. "cedarburg".
        town: string;
        destination: "town_search";
      };
    })
  | (BaseFields & {
      // Any click out to an AgentFire listing search. Every listings link goes
      // straight there since T-088 removed the email gate, so `source` is
      // always "direct"; older rows also carry "gate_skip" and "gate_submit".
      // `placement` is the link's utm_term.
      event: "search_outbound";
      properties: {
        town: string;
        source: "direct";
        placement: ListingPlacement;
        // The link's own id, `listings.<search>` (T-239). A listings link
        // sends this event and never cta_click.
        cta_id?: string;
      };
    })
  | (BaseFields & {
      // A click on any element carrying data-cta-id (T-239), sent by
      // CtaClickTracking. Phone, text and mail links and listings links have
      // events of their own and never send this. `cta_text` is the visible
      // label, at most 60 characters; `destination` is a path, or a host for
      // another site, never a query string.
      event: "cta_click";
      properties: {
        cta_id: string;
        cta_text: string;
        placement: string;
        cta_type: "link" | "button" | "submit";
        destination?: string;
        intent: CtaIntent;
      };
    })
  | (BaseFields & {
      event: "search_gate_lead";
      properties: {
        timeframe?: string;
        campaign_id?: string;
        target_id?: string;
        qr_token?: string;
        niche_slug?: string;
      };
    })
  | (BaseFields & {
      event: "market_report_view";
      properties: { zip: string; month?: string };
    })
  | (BaseFields & {
      // A River Report signup the server accepted (T-113). The name predates
      // the newsletter and is kept so the GA4 conversion keeps counting.
      // `zip` is set only when one was picked.
      event: "market_report_lead";
      properties: FormContext & { zip?: string };
    })
  | (BaseFields & {
      // A River Report signup scrolled into view, once a page view.
      event: "newsletter_view";
      properties: { placement: string; page_path: string };
    })
  | (BaseFields & {
      // A tap on any tel: or sms: link. `placement` names where the link sits
      // (sticky_bar, hero, footer, city_top, ...); ContactClickTracking
      // reads it from the link's data-placement.
      event: "call_click" | "text_click";
      // property_slug is set on a property page's own call or text line.
      properties: { page: string; placement: string; property_slug?: string };
    })
  | (BaseFields & {
      // The listing alert card on a town page scrolled into view, once a page.
      event: "listing_alert_view";
      properties: { town: string; page_path: string };
    })
  | (BaseFields & {
      // The homepage's "Homes for sale now" town tiles scrolled into view,
      // once a page view (T-089).
      event: "home_tiles_view";
      properties: { page_path: string };
    })
  | (BaseFields & {
      event: "listing_alert_lead";
      properties: FormContext & {
        town: string;
        price_range?: string;
        beds?: string;
        page_path: string;
      };
    })
  | (BaseFields & {
      event: "save_home_click";
      properties: { property_slug: string; status: string; page_path: string };
    })
  | (BaseFields & {
      event: "save_home_lead";
      properties: FormContext & { property_slug: string; status: string; page_path: string };
    })
  | (BaseFields & {
      event: "similar_homes_lead";
      properties: FormContext & { property_slug: string; page_path: string };
    })
  | (BaseFields & {
      event: "farm_visit";
      properties: {
        qr_token: string;
        kind?: string;
        farm_target_id?: string;
      };
    });

type EventName = TrackEvent["event"];

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

// The only parameters any pixel is sent (T-239). Everything else an event
// carries stays in our own tracking_events: estimate_seen's address and
// coordinates, a town, a zip, a slug. GA4 and Meta record what they are given,
// so a new parameter reaches them only by being added here on purpose.
export const PIXEL_PARAMS = [
  "cta_id",
  "cta_text",
  "placement",
  "page_group",
  "destination",
  "form_id",
  "intent",
  "step_name",
  "error_type",
  "number_label",
  "cta_type",
  "signup_source",
] as const;

const PIXEL_PARAM_SET: ReadonlySet<string> = new Set(PIXEL_PARAMS);

export function pixelParams(properties: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties ?? {})) {
    if (PIXEL_PARAM_SET.has(key) && value !== undefined) out[key] = value;
  }
  return out;
}

// Mirror our internal events to ad-platform pixels. Ad accounts are configured
// to listen for these specific event names — do not rename without updating
// the Google Ads / Meta conversion configs.
export function firePixels(name: EventName, properties: Record<string, unknown> | undefined): void {
  if (typeof window === "undefined") return;
  const props = pixelParams(properties);
  switch (name) {
    case "home_value_lead":
    case "search_gate_lead":
    case "market_report_lead":
    case "contact_form_lead":
    case "open_house_lead":
    case "listing_alert_lead":
    case "save_home_lead":
      window.gtag?.("event", name, props);
      window.fbq?.("trackCustom", name, props);
      window.fbq?.("track", "Lead", props);
      break;
    case "call_click":
    case "text_click":
    case "home_value_view":
    case "search_gate_view":
    case "search_gate_skip":
    case "listing_alert_view":
    case "newsletter_view":
    case "home_tiles_view":
    case "save_home_click":
    case "similar_homes_lead":
    case "market_report_view":
    case "farm_visit":
    case "search_outbound":
      window.gtag?.("event", name, props);
      window.fbq?.("trackCustom", name, props);
      break;
    // GA4 only: Meta has no use for every click on the site, or for a form
    // begun or a submit that failed (T-243). A form event's `field` and
    // `has_prefill` are not on the allow-list, so they stay in tracking_events.
    case "cta_click":
    case "lead_form_start":
    case "lead_form_error":
      window.gtag?.("event", name, props);
      break;
    case "estimate_seen":
      window.gtag?.("event", name, props);
      window.fbq?.("trackCustom", name, props);
      window.fbq?.("track", "ViewContent", { content_category: "home_value" });
      break;
    // page_view, lead_form_step and lead_form_submit stay in tracking_events,
    // with no pixel mirror.
    default:
      break;
  }
}

// Paths no event is sent from: the admin and the API are never a visitor's
// page. T-241 owns the full rule for internal and bot traffic.
export function isUntrackedPath(pathname: string): boolean {
  return /^\/(admin|api)(\/|$)/.test(pathname);
}

// The standard context every event but page_view carries (T-239): the page,
// its group, and the visitor's UTMs as stored, so a report on any one event
// can be cut by page and by source without a join.
export function standardContext(): Record<string, string> {
  const pagePath = window.location.pathname;
  const utm = currentUtm();
  const context: Record<string, string> = {
    page_path: pagePath,
    page_group: pageGroup(pagePath),
  };
  if (utm?.source) context.utm_source = utm.source;
  if (utm?.medium) context.utm_medium = utm.medium;
  if (utm?.campaign) context.utm_campaign = utm.campaign;
  if (utm?.content) context.utm_content = utm.content;
  return context;
}

export function track(e: TrackEvent): void {
  if (typeof window === "undefined") return;
  if (isUntrackedPath(window.location.pathname)) return;
  const visitorId = getOrCreateVisitorId();
  if (!visitorId) return;

  const own = "properties" in e ? (e.properties as Record<string, unknown> | undefined) : undefined;
  // The event's own values win over the context, so an event that already
  // carried page_path keeps the one it sent.
  const properties = e.event === "page_view" ? own : { ...standardContext(), ...own };

  if (e.event === "cta_click") rememberCta(e.properties.cta_id);

  firePixels(e.event, properties);

  const payload = JSON.stringify({
    visitorId,
    event: e.event,
    properties,
    path: e.path ?? window.location.pathname + window.location.search,
    referrer: e.referrer ?? (document.referrer || undefined),
  });

  // Prefer sendBeacon for unload-safety; fall back to fetch.
  const url = "/api/track";
  if (navigator.sendBeacon) {
    const blob = new Blob([payload], { type: "application/json" });
    navigator.sendBeacon(url, blob);
    return;
  }
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}
