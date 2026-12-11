// A seller's typed street address, carried from a town page's address box to
// /home-value without ever being in a page URL (T-250). GA4 and the Ahrefs
// script record every page URL, and they had recorded 60 addresses from
// ?address= before this.
//
// The box writes the address here and opens plain /home-value; the funnel
// takes it back out. ?address= is still read, for old links and for the box
// with JavaScript off, and is cut from the address bar as soon as it is read.

const KEY = "anthonystolp_hv_address";

// The query keys that name a place. None of them may stay in a URL the site
// shows.
export const ADDRESS_KEYS = ["address", "lat", "lng"] as const;

export type HandedAddress = {
  address: string;
  lat?: number;
  lng?: number;
};

// False when the browser refuses storage (some private modes), so the caller
// can let the form submit the old way rather than lose the address.
export function handOffAddress(address: string): boolean {
  try {
    window.sessionStorage.setItem(KEY, address);
    return true;
  } catch {
    return false;
  }
}

// The address handed over, or else the one in the URL. Either way it is read
// once: the stored copy is removed, and the URL loses its address keys.
export function takeHandedAddress(): HandedAddress | null {
  let stored: string | null = null;
  try {
    stored = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
  } catch {
    // No storage: the URL is the only place an address can be.
  }

  const url = new URL(window.location.href);
  const fromUrl = url.searchParams.get("address")?.trim();
  const lat = parseFloat(url.searchParams.get("lat") ?? "");
  const lng = parseFloat(url.searchParams.get("lng") ?? "");
  if (ADDRESS_KEYS.some((k) => url.searchParams.has(k))) {
    for (const k of ADDRESS_KEYS) url.searchParams.delete(k);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }

  const address = stored?.trim() || fromUrl;
  if (!address) return null;
  if (stored?.trim() || Number.isNaN(lat) || Number.isNaN(lng)) return { address };
  return { address, lat, lng };
}
