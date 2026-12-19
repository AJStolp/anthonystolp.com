// Identity and marketing attribution for lead-capture forms. Returns a payload
// that mirrors the shape /api/lead expects, so the caller can spread it
// directly into a fetch body.
//
// visitorId rides along deliberately. /api/lead only backfills a lead's earlier
// tracking_events when the payload carries one, and three funnels used to
// forget it (see #54). Returning it here means any surface that spreads
// attribution is stitched, and a new funnel cannot silently omit it.
//
// Attribution is persisted to a cookie when the visitor arrives rather than
// read from the live URL at form time. A visitor who lands on /?gclid=… and
// then navigates before converting has no query string left by the time the
// form mounts, so reading window.location there loses the click entirely.
//
// Two touches are kept (T-240). The last touch (anthonystolp_attr) is the most
// recent arrival from another site that carried UTM tags or a click id, as
// before. The first touch (anthonystolp_first) is written on the visitor's
// first page load, with or without tags, and never again: where they came from
// and the page they landed on. Only an arrival counts. A page loaded from a
// link on this site keeps neither its UTM tags nor its click ids, so a link of
// ours can never stand in for the source that brought the visitor.

import type { FirstTouch } from "./first-touch";
import { landingPath, normalizeUtmValue, siteHost } from "./landing-path";
import { getOrCreateVisitorId } from "./visitor";

const COOKIE_NAME = "anthonystolp_attr";
const FIRST_COOKIE_NAME = "anthonystolp_first";
// Google drops an offline conversion uploaded more than 90 days after the
// click, so persisting a click id past that window buys nothing. Note that
// Safari's ITP caps script-written cookies at ~7 days regardless, which is why
// /api/lead also finds the first touch from the visitor's earliest event.
const MAX_AGE_SECONDS = 60 * 60 * 24 * 90;

export type Utm = {
  source?: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
};

// wbraid/gbraid are Google's iOS-privacy click ids and arrive instead of gclid,
// never alongside it. msclkid is Microsoft Ads, fbclid is Meta.
export type ClickIds = {
  gclid?: string;
  wbraid?: string;
  gbraid?: string;
  msclkid?: string;
  fbclid?: string;
  clickAt?: string;
};

// The visitor's first page load (T-240), the shape /api/lead reads.
// `referrerHost` is set only for another site ("google.com"), `landingPath` is
// the path with only its UTM tags and click ids, and `at` is when it was seen.
export type { FirstTouch };

// utm, click, referrer and landingPage are the last touch; firstTouch is the
// first. /api/lead stores the last touch in funnel_leads' own columns.
export type Attribution = {
  utm?: Utm;
  click?: ClickIds;
  referrer?: string;
  landingPage?: string;
  visitorId?: string;
  // The last CTA clicked in this tab before the form (T-239), stored on the
  // CRM lead's attribution as entry_cta_id (T-242).
  entryCtaId?: string;
  // The page the form is on, without its query (T-242).
  pagePath?: string;
  firstTouch?: FirstTouch;
};

// Called once per page load from TrackingInit. Writes the first touch when
// there is none yet, and the last touch only when this page was reached from
// another site with UTM tags or a click id, so an ad click survives later
// navigation and an ordinary page view never overwrites it.
//
// Last touch, not first touch: a fresh click id replaces the stored one, which
// is what Google credits when a visitor clicks two ads before converting.
export function persistAttribution(): void {
  if (typeof document === "undefined") return;
  const arrival = readArrival();
  if (!readFirst()) {
    writeCookie(FIRST_COOKIE_NAME, JSON.stringify(firstTouchOf(arrival)), MAX_AGE_SECONDS);
  }
  if (!arrival.click && !arrival.utm?.source) return;
  writeCookie(COOKIE_NAME, JSON.stringify(arrival), MAX_AGE_SECONDS);
}

export function captureAttribution(): Attribution {
  if (typeof window === "undefined") return {};
  const arrival = readArrival();
  const stored = readStored();

  // utm and click are taken as whole groups, never merged: pairing a gclid from
  // this URL with a campaign from an earlier click would misreport both. This
  // page's own arrival comes first, as a form can mount before TrackingInit
  // has banked it.
  return {
    utm: arrival.utm ?? stored?.utm,
    click: arrival.click ?? stored?.click,
    referrer: stored?.referrer ?? arrival.referrer,
    landingPage: stored?.landingPage ?? arrival.landingPage,
    // Minting rather than reading: TrackingInit has already run by form time,
    // so this is virtually always a read, but it must never come back empty.
    visitorId: getOrCreateVisitorId(),
    entryCtaId: lastCta()?.cta_id,
    pagePath: window.location.pathname,
    // With cookies refused, this page is the best first touch there is.
    firstTouch: readFirst() ?? firstTouchOf(arrival),
  };
}

// The UTMs an event's standard context carries (T-239): this page's arrival,
// else the stored ones, taken whole as captureAttribution takes them.
export function currentUtm(): Utm | undefined {
  if (typeof window === "undefined") return undefined;
  return readArrival().utm ?? readStored()?.utm;
}

// The last cta_click in this tab, kept so a lead can say which button brought
// it (T-239). sessionStorage, so it ends with the tab and never follows the
// visitor to another session.
const LAST_CTA_KEY = "as_last_cta";

export type LastCta = { cta_id: string; ts: number };

export function rememberCta(ctaId: string, now: number = Date.now()): void {
  try {
    window.sessionStorage.setItem(LAST_CTA_KEY, JSON.stringify({ cta_id: ctaId, ts: now }));
  } catch {
    // Storage refused (private mode, quota): the lead goes without it.
  }
}

export function lastCta(): LastCta | null {
  try {
    const raw = window.sessionStorage.getItem(LAST_CTA_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as LastCta).cta_id === "string" &&
      typeof (parsed as LastCta).ts === "number"
    ) {
      return parsed as LastCta;
    }
    return null;
  } catch {
    return null;
  }
}

// Whether an address is a page of this site, www or not.
function isOwnSite(address: string): boolean {
  return siteHost(address) === siteHost(window.location.href);
}

// The address this document was loaded at. A client side navigation changes
// window.location but loads nothing, so the arrival is the navigation entry's
// address when the browser has one. A link of ours to a tagged URL that Next
// follows without a load is therefore never an arrival either.
function loadedAt(): string {
  const [entry] = performance.getEntriesByType?.("navigation") ?? [];
  return entry?.name || window.location.href;
}

// How this page was reached: its UTM tags and click ids, unless it was reached
// from a page of this site, and the referrer, unless that is a page of ours.
function readArrival(): Attribution {
  const loaded = loadedAt();
  const fromHere = document.referrer !== "" && isOwnSite(document.referrer);
  const landing = landingPath(loaded) ?? window.location.pathname;
  if (fromHere) return { landingPage: landing };

  const params = new URL(loaded).searchParams;
  const tag = (key: string) => normalizeUtmValue(params.get(key) ?? "");
  const utm = stripEmpty({
    source: tag("utm_source"),
    medium: tag("utm_medium"),
    campaign: tag("utm_campaign"),
    term: tag("utm_term"),
    content: tag("utm_content"),
  });

  const click = stripEmpty({
    gclid: params.get("gclid") ?? undefined,
    wbraid: params.get("wbraid") ?? undefined,
    gbraid: params.get("gbraid") ?? undefined,
    msclkid: params.get("msclkid") ?? undefined,
    fbclid: params.get("fbclid") ?? undefined,
  });

  return {
    utm: Object.keys(utm).length ? utm : undefined,
    click: Object.keys(click).length
      ? { ...click, clickAt: new Date().toISOString() }
      : undefined,
    referrer: document.referrer || undefined,
    landingPage: landing,
  };
}

function firstTouchOf(arrival: Attribution): FirstTouch {
  const referrerHost = arrival.referrer ? siteHost(arrival.referrer) : null;
  return {
    ...(referrerHost ? { referrerHost } : {}),
    landingPath: arrival.landingPage ?? window.location.pathname,
    ...(arrival.utm ? { utm: arrival.utm } : {}),
    at: new Date().toISOString(),
  };
}

function readFirst(): FirstTouch | null {
  const parsed = readJsonCookie(FIRST_COOKIE_NAME);
  if (!parsed || typeof (parsed as FirstTouch).landingPath !== "string") return null;
  return parsed as FirstTouch;
}

function readStored(): Attribution | null {
  return readJsonCookie(COOKIE_NAME) as Attribution | null;
}

function readJsonCookie(name: string): object | null {
  const raw = readCookie(name);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

function stripEmpty<T extends Record<string, string | undefined>>(o: T): T {
  return Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== ""),
  ) as T;
}

function readCookie(name: string): string | null {
  const match = document.cookie.match(
    new RegExp("(?:^|; )" + name.replace(/[$()*+./?[\\\]^{|}-]/g, "\\$&") + "=([^;]*)"),
  );
  return match ? decodeURIComponent(match[1]) : null;
}

function writeCookie(name: string, value: string, maxAgeSeconds: number) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAgeSeconds}; Path=/; SameSite=Lax${secure}`;
}
