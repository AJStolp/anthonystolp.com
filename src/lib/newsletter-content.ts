// The shape of a River Report issue's words (T-115). Each issue's content.ts
// is the only copy of its body: the archive page (NewsletterIssueBody) and the
// email (newsletter-email.ts) both draw from it, so they cannot drift apart.

import { SITE_URL } from "./json-ld";

export type IssueLink = {
  text: string;
  // A path on this site, or a full tel:, sms: or https: address.
  href: string;
  // Set on a tagged River Report link. The page and the email add the same
  // tags except utm_medium, which is "web" on the page and "email" in the email.
  utm?: { campaign: string; content: string };
  // The page's data-placement, read by click tracking. Not in the email.
  placement?: string;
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

// An issue's body, given the agent's cell number.
export type IssueBody = { number: number; blocks: (cell: string) => IssueBlock[] };

export function issueLinkHref(link: IssueLink, medium: "web" | "email"): string {
  let href = link.href;
  if (link.utm) {
    href += `?utm_source=river-report&utm_medium=${medium}&utm_campaign=${link.utm.campaign}&utm_content=${link.utm.content}`;
  }
  return medium === "email" && href.startsWith("/") ? `${SITE_URL}${href}` : href;
}
