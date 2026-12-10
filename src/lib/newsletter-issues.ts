// Every issue of The River Report on the site, newest first (T-132). The words are in
// content/newsletter/ (T-210): the list, with each issue's title, description, publish date,
// subject and preheader, in issues.ts, and each issue's body in <slug>.ts. The /newsletter
// archive, the sitemap, the confirm page, each issue's page and its email read them through here.
// src/lib/newsletter-issues.test.ts fails when an issue file and the list disagree.

import raw2026_12 from "@content/newsletter/2026-12";
import rawIssues from "@content/newsletter/issues";
import { load } from "@/content/load";
import { schema as issueSchema } from "@/content/schema/newsletter-issue";
import { schema as issuesSchema } from "@/content/schema/newsletter-issues";
import type { Inline, IssueBlock } from "./newsletter-content";

// Each issue's body, by slug. One line per issue: the bundler needs each file imported by name.
export const ISSUE_FILES: Record<string, unknown> = { "2026-12": raw2026_12 };

const list = load(issuesSchema, rawIssues, "newsletter/issues.ts");

/** The line above an issue's title, on its page and in its email: "The River Report", "Issue". */
export const NEWSLETTER_MASTHEAD = list.masthead;

export type NewsletterIssue = {
  // The issue's year and month, the last part of its URL, and its body's file name.
  slug: string;
  title: string;
  description: string;
  datePublished: string;
  // Its body's `updated`.
  dateModified: string;
  subject: string;
  preheader: string;
};

export type NewsletterIssueBody = {
  number: number;
  breadcrumb: string;
  about: string[];
  blocks: IssueBlock[];
};

const bodies = new Map(
  Object.entries(ISSUE_FILES).map(([slug, raw]) => [slug, load(issueSchema, raw, `newsletter/${slug}.ts`)]),
);

export const NEWSLETTER_ISSUES: NewsletterIssue[] = list.issues.map((i) => {
  const body = bodies.get(i.slug);
  if (!body) throw new Error(`content/newsletter/issues.ts lists ${i.slug}, which has no body in ISSUE_FILES`);
  const { slug, title, description, datePublished, subject, preheader } = i;
  return { slug, title, description, datePublished, dateModified: body.updated, subject, preheader };
});

export const newsletterIssuePath = (slug: string) => `/newsletter/${slug}`;

export function getNewsletterIssue(slug: string): NewsletterIssue {
  const issue = NEWSLETTER_ISSUES.find((i) => i.slug === slug);
  if (!issue) throw new Error(`No entry in content/newsletter/issues.ts for /newsletter/${slug}`);
  return issue;
}

/** An issue's body with its call and text links tagged for click tracking, or undefined for a slug with none. */
export function getNewsletterIssueBody(slug: string): NewsletterIssueBody | undefined {
  const file = bodies.get(slug);
  if (!file) return undefined;
  const { number, breadcrumb, about, blocks } = file;
  return {
    number,
    breadcrumb,
    about,
    blocks: blocks.map((b) => (b.kind === "p" ? { ...b, content: b.content.map(inline) } : b)),
  };
}

// A call or text link in an issue, with the placement click tracking reads. `load()` has already
// written its number out.
function inline(run: Inline): Inline {
  if (typeof run === "string" || !("href" in run)) return run;
  if (run.href.startsWith("tel:")) return { ...run, placement: "newsletter_street_call" };
  if (run.href.startsWith("sms:")) return { ...run, placement: "newsletter_street_sms" };
  return run;
}
