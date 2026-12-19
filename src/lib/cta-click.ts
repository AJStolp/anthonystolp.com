// What a click on a CTA sends (T-239). CtaClickTracking hands every click here;
// this decides whether it is a cta_click and with what, so the rule is tested
// without a browser.

import { ctaIntent } from "./cta";

export const CTA_TEXT_MAX = 60;

export type CtaClick = {
  cta_id: string;
  cta_text: string;
  placement: string;
  cta_type: "link" | "button" | "submit";
  destination?: string;
  intent: ReturnType<typeof ctaIntent>;
};

// Links with events of their own. Phone, text and mail taps are
// ContactClickTracking's and the tap ticket's (T-244); a listings link sends
// search_outbound with its cta_id. Neither also sends cta_click.
const OWN_EVENT_HREF = /^(tel|sms|mailto):/i;

// `page` is the address of the page clicked on, so "#alerts" resolves to that
// page's own #alerts.
export function ctaClickFor(target: EventTarget | null, page: string): CtaClick | null {
  const el = (target as Element | null)?.closest?.("[data-cta-id]");
  if (!el) return null;
  const ctaId = el.getAttribute("data-cta-id");
  if (!ctaId) return null;
  if (el.hasAttribute("data-listing-search")) return null;

  const tag = el.tagName.toLowerCase();
  const href = tag === "a" ? (el.getAttribute("href") ?? "") : "";
  if (OWN_EVENT_HREF.test(href)) return null;

  const type = (el.getAttribute("type") ?? "").toLowerCase();
  // A button in a form submits it unless it says otherwise.
  const submits = type === "submit" || (tag === "button" && type === "" && !!el.closest("form"));
  const ctaType: CtaClick["cta_type"] = tag === "a" ? "link" : submits ? "submit" : "button";

  const destination =
    tag === "a" ? destinationOf(href, page) : ctaType === "submit" ? formDestination(el, page) : undefined;

  return {
    cta_id: ctaId,
    cta_text: ctaText(el),
    placement: el.getAttribute("data-placement") ?? "inline",
    cta_type: ctaType,
    ...(destination ? { destination } : {}),
    intent: ctaIntent(ctaId, destination),
  };
}

// A path on this site, with its #hash when it has one, or only the host of
// another site. Never a query string: one can carry what a visitor typed.
export function destinationOf(href: string, page: string): string | undefined {
  if (!href) return undefined;
  let url: URL;
  try {
    url = new URL(href, page);
  } catch {
    return undefined;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
  if (url.origin !== new URL(page).origin) return url.hostname;
  return url.pathname + url.hash;
}

function formDestination(el: Element, page: string): string | undefined {
  const form = el.closest("form");
  if (!form) return undefined;
  return destinationOf(form.getAttribute("action") ?? "", page);
}

// The words a visitor sees on the CTA. A card marks its own label with
// data-cta-label, so the whole card's text is not read; anything aria-hidden,
// such as an arrow, is left out. An icon only button falls back to its
// aria-label.
export function ctaText(el: Element): string {
  const labelled = el.querySelector("[data-cta-label]") ?? el;
  const text = visibleText(labelled).replace(/\s+/g, " ").trim();
  const label = text || (el.getAttribute("aria-label") ?? "").trim();
  return label.slice(0, CTA_TEXT_MAX).trim();
}

function visibleText(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? "";
  if (node.nodeType !== 1) return "";
  const el = node as Element;
  if (el.getAttribute("aria-hidden") === "true" || el.hasAttribute("hidden")) return "";
  const tag = el.tagName.toLowerCase();
  if (tag === "script" || tag === "style" || tag === "img" || tag === "svg") return "";
  let out = "";
  for (const child of Array.from(el.childNodes)) out += visibleText(child);
  return out;
}
