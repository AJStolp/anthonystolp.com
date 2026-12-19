// What a click on a phone, text, mail, vCard or outbound link sends (T-244).
// ContactClickTracking hands every click here; this decides which events it
// is and with what, so the rule is tested without a browser.
//
// Nothing a visitor could be found by rides along: a call or text sends which
// of the agent's numbers it was (number_label), never the number; an email
// sends no address; an outbound link sends only the other site's host.

import { contactKind } from "./cta";
import { destinationOf } from "./cta-click";
import { numberLabelFor, type NumberLabel, type NumberLabels } from "./number-labels";

// The vCard the /card page offers. A click on it is a saved contact.
export const VCARD_PATH = "/card/vcard";

export type ClickEvent =
  | {
      event: "call_click" | "text_click";
      properties: {
        page: string;
        placement: string;
        cta_id?: string;
        number_label: NumberLabel;
        property_slug?: string;
      };
    }
  | { event: "email_click"; properties: { page: string; placement: string; cta_id?: string } }
  | { event: "contact_card_save"; properties: { placement: string; cta_id?: string } }
  | { event: "external_click"; properties: { placement: string; destination: string; cta_id?: string } };

// `page` is the address of the page clicked on.
export function clickEventFor(
  target: EventTarget | null,
  page: string,
  labels: NumberLabels,
): ClickEvent | null {
  const link = (target as Element | null)?.closest?.("a[href]");
  if (!link) return null;
  const href = link.getAttribute("href") ?? "";
  const placement = link.getAttribute("data-placement") ?? "inline";
  const ctaId = link.getAttribute("data-cta-id");
  const id = ctaId ? { cta_id: ctaId } : {};
  const path = new URL(page).pathname;

  const kind = contactKind(href);
  if (kind === "email") {
    return { event: "email_click", properties: { page: path, placement, ...id } };
  }
  if (kind) {
    const slug = link.getAttribute("data-property-slug");
    return {
      event: kind === "call" ? "call_click" : "text_click",
      properties: {
        page: path,
        placement,
        ...id,
        number_label: numberLabelFor(href, labels),
        ...(slug ? { property_slug: slug } : {}),
      },
    };
  }

  // A listings search sends search_outbound of its own (ListingSearchLink).
  if (link.hasAttribute("data-listing-search")) return null;
  const destination = destinationOf(href, page);
  if (!destination) return null;
  if (destination.startsWith("/")) {
    return destination.split("#")[0] === VCARD_PATH
      ? { event: "contact_card_save", properties: { placement, ...id } }
      : null;
  }
  return { event: "external_click", properties: { placement, destination, ...id } };
}
