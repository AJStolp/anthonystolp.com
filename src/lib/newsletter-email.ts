// Turns a River Report issue into its email (T-115). The words come from the
// issue's content.ts, the same file its archive page reads. Tables and inline
// styles only, since inboxes drop stylesheets.

import { ISSUE_BODY as ISSUE_2026_12 } from "@/app/newsletter/2026-12/content";
import type { AgentProfile } from "./agent-profile";
import { applyComplianceFooter } from "./email-compliance";
import { SITE_URL } from "./json-ld";
import { NEWSLETTER_NAME } from "./newsletter";
import { issueLinkHref, type Inline, type IssueBlock, type IssueBody } from "./newsletter-content";
import type { NewsletterIssue } from "./newsletter-issues";
import { preheader } from "./newsletter-mail";
import type { ZipSection } from "./newsletter-zip-sections";
import { escapeHtml } from "./utils";
import { zipLabel } from "./zip-labels";

const ISSUE_BODIES: Record<string, IssueBody> = { "2026-12": ISSUE_2026_12 };

export type IssueEmail = {
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
};

/**
 * One subscriber's copy of an issue. leadId is the row their unsubscribe link
 * acts on. With no zip section, that part is left out.
 */
export function renderIssueEmail(args: {
  issue: NewsletterIssue;
  agent: AgentProfile;
  leadId: string;
  zipSection?: ZipSection | null;
}): IssueEmail {
  const { issue, agent, leadId, zipSection = null } = args;
  const body = ISSUE_BODIES[issue.slug];
  if (!body) throw new Error(`No email body for issue ${issue.slug} in src/lib/newsletter-email.ts`);
  const blocks = body.blocks(agent.mobilePhone);
  const issueLine = `, Issue ${body.number}`;

  const html = `${preheader(issue.preheader)}
<div lang="en" style="${BODY}">
<p style="margin:0 0 8px;font-size:13px;color:#555555;"><a href="${SITE_URL}/newsletter" style="color:#555555;">${escapeHtml(NEWSLETTER_NAME)}</a>${issueLine}</p>
<h1 style="margin:0 0 24px;font-size:28px;line-height:1.2;">${escapeHtml(issue.title)}</h1>
${blocks.map((b) => blockHtml(b, zipSection)).join("\n")}
</div>`;

  const text = [
    `${NEWSLETTER_NAME}${issueLine}`,
    issue.title,
    ...blocks.map((b) => blockText(b, zipSection)).filter((t) => t !== ""),
  ].join("\n\n");

  return { subject: issue.subject, ...applyComplianceFooter({ html, text, agent, leadId }) };
}

const BODY = "font-family:-apple-system,system-ui,sans-serif;max-width:640px;color:#1a1c1c;line-height:1.6;font-size:16px;";
const P = "margin:0 0 16px;";
const H2 = "margin:36px 0 12px;font-size:21px;line-height:1.3;";
const CELL = "padding:8px 8px 8px 0;border-bottom:1px solid #e5e5e5;vertical-align:top;font-size:13px;line-height:1.4;";

function blockHtml(block: IssueBlock, zipSection: ZipSection | null): string {
  switch (block.kind) {
    case "figure":
      return `<p style="margin:0 0 16px;font-size:34px;font-weight:600;line-height:1.1;">${escapeHtml(block.text)}</p>`;
    case "p":
      return `<p style="${P}">${block.content.map(inlineHtml).join("")}</p>`;
    case "h2":
      return `<h2 style="${H2}">${escapeHtml(block.text)}</h2>`;
    case "table":
      return tableHtml(block);
    case "zip":
      return zipSection ? zipSectionHtml(zipSection) : "";
    case "about":
      return `<p style="margin:24px 0 16px;padding-top:20px;border-top:1px solid #e5e5e5;font-size:14px;font-style:italic;">${escapeHtml(block.text)}</p>`;
    case "sources":
      return `<ul style="margin:0 0 16px;padding-left:20px;font-size:14px;">${block.items
        .map((s) => `<li style="margin:0 0 8px;">${anchor({ text: s.label, href: s.href })}</li>`)
        .join("")}</ul>`;
  }
}

function tableHtml(block: Extract<IssueBlock, { kind: "table" }>): string {
  const head = block.columns
    .map((c) => `<th scope="col" align="left" style="${CELL}color:#555555;">${escapeHtml(c)}</th>`)
    .join("");
  const rows = block.rows
    .map(([label, ...cells]) => {
      const first = `<th scope="row" align="left" style="${CELL}font-weight:400;">${escapeHtml(label)}</th>`;
      const rest = cells.map((c) => `<td style="${CELL}">${escapeHtml(c)}</td>`).join("");
      return `<tr>${first}${rest}</tr>`;
    })
    .join("");
  return `<p style="margin:0 0 8px;font-weight:600;">${escapeHtml(block.caption)}</p>
<table cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;margin:0 0 16px;"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function inlineHtml(inline: Inline): string {
  if (typeof inline === "string") return escapeHtml(inline);
  if ("strong" in inline) return `<strong>${escapeHtml(inline.strong)}</strong>`;
  if ("br" in inline) return "<br>";
  return anchor(inline);
}

function anchor(link: Extract<Inline, { href: string }>): string {
  return `<a href="${escapeHtml(issueLinkHref(link, "email"))}" style="color:#1a1c1c;">${escapeHtml(link.text)}</a>`;
}

const zipHeading = (section: ZipSection) => `Your zip: ${zipLabel(section.zip)}`;

const zipSectionHtml = (section: ZipSection) =>
  `<h2 style="${H2}">${escapeHtml(zipHeading(section))}</h2>\n<div>${section.bodyHtml}</div>`;

const zipSectionText = (section: ZipSection) => `${zipHeading(section)}\n\n${section.bodyText}`;

/** A zip's section on its own, as the email prints it, to check before approving. */
export function zipSectionPreview(section: ZipSection): { html: string; text: string } {
  return {
    html: `<div lang="en" style="${BODY}">${zipSectionHtml(section)}</div>`,
    text: zipSectionText(section),
  };
}

// ── The plain text half ────────────────────────────────────────────────────

function blockText(block: IssueBlock, zipSection: ZipSection | null): string {
  switch (block.kind) {
    case "figure":
    case "h2":
    case "about":
      return block.text;
    case "p":
      return block.content.map(inlineText).join("");
    case "table":
      return [block.caption, block.columns.join(" | "), ...block.rows.map((r) => r.join(" | "))].join("\n");
    case "zip":
      return zipSection ? zipSectionText(zipSection) : "";
    case "sources":
      return block.items
        .map((s) => `- ${s.label}: ${issueLinkHref({ text: s.label, href: s.href }, "email")}`)
        .join("\n");
  }
}

function inlineText(inline: Inline): string {
  if (typeof inline === "string") return inline;
  if ("strong" in inline) return inline.strong;
  if ("br" in inline) return "\n";
  // A phone number needs no address after it.
  const href = issueLinkHref(inline, "email");
  return href.startsWith("https:") ? `${inline.text} (${href})` : inline.text;
}
