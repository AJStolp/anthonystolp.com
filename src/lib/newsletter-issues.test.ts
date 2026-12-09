import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import rawIssues from "@content/newsletter/issues";
import { ISSUE_FILES, NEWSLETTER_ISSUES, getNewsletterIssue, getNewsletterIssueBody } from "./newsletter-issues";

// T-132: the /newsletter archive, the sitemap and the confirm page list issues
// from NEWSLETTER_ISSUES, and /newsletter/[slug] builds a page for each (T-210),
// so an issue body with no entry would never be published. An issue's body is
// content/newsletter/<year>-<month>.ts, which keeps the other files there out
// of the comparison.
const CONTENT_DIR = join(import.meta.dir, "..", "..", "content", "newsletter");

function issueFiles(): string[] {
  return readdirSync(CONTENT_DIR)
    .filter((f) => /^\d{4}-\d{2}\.ts$/.test(f))
    .map((f) => f.slice(0, -".ts".length))
    .sort();
}

describe("NEWSLETTER_ISSUES", () => {
  test("every issue file has an entry and is imported, and every entry has a file", () => {
    expect(NEWSLETTER_ISSUES.map((i) => i.slug).sort()).toEqual(issueFiles());
    expect(Object.keys(ISSUE_FILES).sort()).toEqual(issueFiles());
    for (const slug of issueFiles()) expect(getNewsletterIssueBody(slug), slug).toBeDefined();
  });

  test("is newest first, by month and by publish date", () => {
    const slugs = NEWSLETTER_ISSUES.map((i) => i.slug);
    expect(slugs).toEqual([...slugs].sort().reverse());
    const dates = NEWSLETTER_ISSUES.map((i) => i.datePublished);
    for (const d of dates) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  test("each description fits a search snippet and has no en or em dash", () => {
    for (const i of NEWSLETTER_ISSUES) {
      expect(i.description.length, i.slug).toBeLessThanOrEqual(160);
      expect(`${i.title} ${i.description} ${i.subject} ${i.preheader}`).not.toMatch(/[–—]/);
    }
  });

  test("getNewsletterIssue finds an entry by slug and throws for one that is not listed", () => {
    expect(getNewsletterIssue("2026-12").title).toBe(rawIssues.issues.find((i) => i.slug === "2026-12")!.title);
    expect(() => getNewsletterIssue("1999-01")).toThrow("No entry in content/newsletter/issues.ts");
    expect(getNewsletterIssueBody("1999-01")).toBeUndefined();
  });
});
