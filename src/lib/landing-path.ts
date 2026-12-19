// What may be kept of a page address we store (T-240): the path, and from the
// query only the UTM tags and the ad click ids. Anything else a query carries
// can be a visitor's own words: the town page's address box once put a typed
// street address in ?address=, with lat and lng beside it (T-250). The
// attribution cookie, funnel_leads.landing_page and tracking_events.path all
// keep only this.
//
// Shared by the browser (src/lib/attribution.ts) and the server (/api/lead,
// /api/track), so both read a page address the same way.

export const UTM_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;

// wbraid and gbraid are Google's iOS privacy click ids, msclkid is Microsoft
// Ads, fbclid is Meta.
export const CLICK_ID_PARAMS = ["gclid", "wbraid", "gbraid", "msclkid", "fbclid"] as const;

// The longest a UTM value is kept, on the server and in the cookie.
export const MAX_UTM_LENGTH = 100;
// A click id is the ad platform's own token and is never changed but cut at
// the length /api/lead accepts.
const MAX_CLICK_ID_LENGTH = 256;
// Keep the stored path small: the cookie rides along on every request.
export const MAX_PATH_LENGTH = 512;

const UTM_SET: ReadonlySet<string> = new Set(UTM_PARAMS);
const CLICK_SET: ReadonlySet<string> = new Set(CLICK_ID_PARAMS);

/**
 * A UTM value as it is stored: trimmed, lowercase and at most 100
 * characters, so "Facebook " and "facebook" are one source. Empty is none.
 */
export function normalizeUtmValue(value: string): string | undefined {
  const out = value.trim().toLowerCase().slice(0, MAX_UTM_LENGTH);
  return out === "" ? undefined : out;
}

/**
 * The path of a page address, with only its UTM tags (normalized) and click
 * ids left in the query, or null when it cannot be read as an address. A full
 * URL loses its origin: "https://anthonystolp.com/home-value?address=1+Main&
 * utm_source=niche" is "/home-value?utm_source=niche".
 */
export function landingPath(address: string): string | null {
  let url: URL;
  try {
    url = new URL(address, "https://site.invalid");
  } catch {
    return null;
  }
  const kept = new URLSearchParams();
  for (const [key, value] of url.searchParams) {
    if (UTM_SET.has(key)) {
      const v = normalizeUtmValue(value);
      if (v) kept.append(key, v);
    } else if (CLICK_SET.has(key) && value !== "") {
      kept.append(key, value.slice(0, MAX_CLICK_ID_LENGTH));
    }
  }
  const query = kept.toString();
  return (query ? `${url.pathname}?${query}` : url.pathname).slice(0, MAX_PATH_LENGTH);
}

/**
 * The host of a page address, lowercase and without a leading "www.", so
 * "https://www.google.com/" is "google.com". Null for anything that is not an
 * http or https address.
 */
export function siteHost(address: string): string | null {
  try {
    const url = new URL(address);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}
