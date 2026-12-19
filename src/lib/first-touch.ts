// A lead's first touch, decided on the server (T-240): where the visitor first
// came from and the page they landed on, within the last 90 days.
//
// The browser keeps its own in the anthonystolp_first cookie, but Safari ends
// a cookie a script wrote after about 7 days, and the next page load then
// writes a newer one. tracking_events keeps every page_view and
// campaign_landing for the visitor, so the earliest of those is the first
// touch too. Of the two, the earlier wins.

import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_URL } from "./json-ld";
import { landingPath, normalizeUtmValue, siteHost } from "./landing-path";

export type TouchUtm = {
  source?: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
};

export type FirstTouch = {
  referrerHost?: string;
  landingPath: string;
  utm?: TouchUtm;
  at: string;
};

// `from` says which record it was read from: the visitor's earliest event, or
// the cookie the form sent.
export type ResolvedFirstTouch = FirstTouch & { from: "event" | "cookie" };

// The events that are a page load: every page view, and a short link scan.
export const FIRST_TOUCH_EVENTS = ["page_view", "campaign_landing"] as const;

const WINDOW_DAYS = 90;
const OWN_HOST = siteHost(SITE_URL);

const UTM_FIELDS = ["source", "medium", "campaign", "term", "content"] as const;

type EventRow = {
  path: string | null;
  referrer: string | null;
  properties: Record<string, unknown> | null;
  created_at: string;
};

/** The first touch an event row records, or null when its path cannot be read. */
export function touchFromEvent(row: EventRow): FirstTouch | null {
  const path = landingPath(row.path ?? "/");
  if (!path) return null;
  const host = row.referrer ? siteHost(row.referrer) : null;
  const fromHere = host !== null && host === OWN_HOST;

  // A scan's tags are in its properties; a page view's are on its path. A page
  // loaded from a link of ours keeps neither, as in the browser.
  const query = new URL(path, "https://site.invalid").searchParams;
  const utm: TouchUtm = {};
  if (!fromHere) {
    for (const field of UTM_FIELDS) {
      const raw = row.properties?.[`utm_${field}`] ?? query.get(`utm_${field}`);
      const value = typeof raw === "string" ? normalizeUtmValue(raw) : undefined;
      if (value) utm[field] = value;
    }
  }

  return {
    ...(host && !fromHere ? { referrerHost: host } : {}),
    landingPath: path,
    ...(Object.keys(utm).length ? { utm } : {}),
    at: new Date(row.created_at).toISOString(),
  };
}

/**
 * The earlier of the visitor's first page load on record and the first touch
 * their browser sent, or null when there is neither. A failed lookup falls
 * back to the browser's: the lead is never held up for it.
 */
export async function resolveFirstTouch(
  db: SupabaseClient,
  visitorId: string | undefined,
  fromCookie: FirstTouch | undefined,
  now: Date = new Date(),
): Promise<ResolvedFirstTouch | null> {
  const cookie: ResolvedFirstTouch | null = fromCookie ? { ...fromCookie, from: "cookie" } : null;
  if (!visitorId) return cookie;

  let fromEvent: ResolvedFirstTouch | null = null;
  try {
    const since = new Date(now.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await db
      .from("tracking_events")
      .select("path, referrer, properties, created_at")
      .eq("visitor_id", visitorId)
      .in("event", [...FIRST_TOUCH_EVENTS])
      .gt("created_at", since)
      .order("created_at", { ascending: true })
      .limit(1);
    if (error) throw error;
    const row = (data as EventRow[] | null)?.[0];
    const touch = row ? touchFromEvent(row) : null;
    if (touch) fromEvent = { ...touch, from: "event" };
  } catch (err) {
    console.error("[first-touch] lookup failed:", err);
  }

  if (!fromEvent) return cookie;
  if (!cookie) return fromEvent;
  return Date.parse(cookie.at) < Date.parse(fromEvent.at) ? cookie : fromEvent;
}
