// The shape of a River Report issue's words (T-115). Each issue's file in
// content/newsletter/ is the only copy of its body (T-210): the archive page
// (NewsletterIssueBody) and the email (newsletter-email.ts) both draw from it,
// through getNewsletterIssueBody, so they cannot drift apart.

import type { ContactPlacement } from "./cta";
import { SITE_URL } from "./json-ld";

export type IssueLink = {
  text: string;
  // A path on this site, or a full tel:, sms: or https: address.
  href: string;
  // Set on a tagged River Report link. Only the email adds the tags, with
  // utm_medium "email": the archive page is a page of this site, and a link of
  // ours never names the visitor's source (T-240).
  utm?: { campaign: string; content: string };
  // The page's data-placement, read by click tracking. Not in the email.
  placement?: ContactPlacement;
};

export type Inline = string | { strong: string } | { br: true } | IssueLink;

export type IssueBlock =
  // The big opening number.
  | { kind: "figure"; text: string }
  | { kind: "p"; content: Inline[] }
  | { kind: "h2"; text: string }
  | { kind: "table"; id: string; caption: string; columns: string[]; rows: string[][] }
  // Where the email puts a subscriber's "Your zip" section. Nothing on the page.
  | { kind: "zip" }
  // The closing line about who writes the issue.
  | { kind: "about"; text: string }
  | { kind: "sources"; items: { label: string; href: string }[] };

export function issueLinkHref(link: IssueLink, medium: "web" | "email"): string {
  if (medium === "web") return link.href;
  let href = link.href;
  if (link.utm) {
    href += `?utm_source=river-report&utm_medium=email&utm_campaign=${link.utm.campaign}&utm_content=${link.utm.content}`;
  }
  return href.startsWith("/") ? `${SITE_URL}${href}` : href;
}
