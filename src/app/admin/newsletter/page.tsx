import type { Metadata } from "next";
import { AdminNavLinks } from "@/components/admin/AdminNavLinks";
import { NewsletterSendPanel } from "@/components/admin/NewsletterSendPanel";
import { ZipSectionForm } from "@/components/admin/ZipSectionForm";
import { getAgentProfile } from "@/lib/agent-profile";
import { NEWSLETTER_ZIPS } from "@/lib/newsletter";
import { renderIssueEmail, zipSectionPreview, type IssueEmail } from "@/lib/newsletter-email";
import { NEWSLETTER_ISSUES } from "@/lib/newsletter-issues";
import { NOBODY_LEAD_ID, issueZipSections, sendAllPhrase } from "@/lib/newsletter-send";
import {
  YEAR_MONTH,
  renderZipSection,
  savedZipSections,
  type ZipSectionRow,
} from "@/lib/newsletter-zip-sections";
import { getSupabase } from "@/lib/supabase-server";
import { zipLabel } from "@/lib/zip-labels";

export const metadata: Metadata = {
  title: "Newsletter",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const label = "block text-[11px] uppercase tracking-[0.28em] text-ink-soft";
const select =
  "mt-2 w-full border border-ink/40 bg-white px-3 py-2 text-[14px] text-ink outline-none focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-ink";

export default async function AdminNewsletterPage({
  searchParams,
}: {
  searchParams: Promise<{ issue?: string; zip?: string }>;
}) {
  const params = await searchParams;
  const agent = getAgentProfile();
  // Any month can be picked: numbers are entered before an issue is written.
  const slug =
    params.issue && YEAR_MONTH.test(params.issue) ? params.issue : NEWSLETTER_ISSUES[0].slug;
  const issue = NEWSLETTER_ISSUES.find((i) => i.slug === slug);
  const zip = NEWSLETTER_ZIPS.find((z) => z.value === params.zip)?.value;

  let email: IssueEmail | null = null;
  let hasSection = false;
  let error: string | null = null;
  if (issue) {
    try {
      const sections = zip ? await issueZipSections(getSupabase(), issue) : null;
      const zipSection = (zip && sections?.get(zip)) || null;
      hasSection = Boolean(zipSection);
      email = renderIssueEmail({ issue, agent, leadId: NOBODY_LEAD_ID, zipSection });
    } catch (err) {
      error = err instanceof Error ? err.message : "unknown error";
    }
  }

  let rows: ZipSectionRow[] = [];
  let rowsError: string | null = null;
  try {
    rows = await savedZipSections(getSupabase(), slug);
  } catch (err) {
    rowsError = err instanceof Error ? err.message : "unknown error";
  }

  return (
    <main className="min-h-dvh bg-white pb-32">
      <header className="border-b border-ink/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 pt-4 pb-3">
          <AdminNavLinks current="newsletter" />
          <form action="/api/admin/logout" method="POST">
            <button
              type="submit"
              className="text-[11px] uppercase tracking-[0.28em] text-ink-soft/70 underline-offset-4 hover:underline"
            >
              Sign out
            </button>
          </form>
        </div>
        <div className="mx-auto max-w-5xl px-6 pb-6 md:pb-8">
          <p className="text-[11px] uppercase tracking-[0.32em] text-ink-soft/70">Admin</p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-[-0.02em] text-ink md:text-3xl">
            Newsletter
          </h1>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-10 px-6 py-10">
        <form method="GET" className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <div>
            <label htmlFor="issue" className={label}>
              Issue (YYYY-MM)
            </label>
            <input
              key={slug}
              id="issue"
              name="issue"
              type="month"
              required
              defaultValue={slug}
              className={select}
            />
          </div>
          <div>
            <label htmlFor="zip" className={label}>
              Preview as a subscriber in
            </label>
            <select key={zip ?? "none"} id="zip" name="zip" defaultValue={zip ?? ""} className={select}>
              <option value="">No zip</option>
              {NEWSLETTER_ZIPS.map((z) => (
                <option key={z.value} value={z.value}>
                  {z.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="border border-ink/40 px-5 py-2.5 text-[11px] uppercase tracking-[0.28em] text-ink hover:bg-ink hover:text-white"
          >
            Show preview
          </button>
        </form>

        {issue && email ? (
          <section aria-labelledby="preview-heading">
            <h2 id="preview-heading" className="font-display text-xl font-semibold text-ink">
              Preview
            </h2>
            <dl className="mt-4 space-y-2 text-[14px] text-ink">
              <div>
                <dt className={label}>Subject</dt>
                <dd>{email.subject}</dd>
              </div>
              <div>
                <dt className={label}>Preview line</dt>
                <dd>{issue.preheader}</dd>
              </div>
            </dl>
            {zip && !hasSection ? (
              <p className="mt-4 text-[14px] text-ink-soft">
                {zipLabel(zip)} has no approved section for {issue.slug}, so that part is left out.
              </p>
            ) : null}
            {/* sandbox: nothing in the email can run or submit in here. */}
            <iframe
              title={`Email preview, ${zip ? zipLabel(zip) : "no zip"}`}
              sandbox=""
              srcDoc={email.html}
              className="mt-4 h-[48rem] w-full border border-ink/15 bg-white"
            />
          </section>
        ) : issue ? (
          <p role="alert" className="text-accent">
            The preview could not be built: {error}
          </p>
        ) : (
          <p className="text-[14px] text-ink">
            The {slug} issue has no email yet, so there is nothing to preview or send. Its zip numbers
            can be entered below.
          </p>
        )}

        <section aria-labelledby="zip-numbers-heading" className="space-y-8 border-t border-ink/15 pt-8">
          <h2 id="zip-numbers-heading" className="font-display text-xl font-semibold text-ink">
            Zip numbers for {slug}
          </h2>
          {rowsError ? (
            <p role="alert" className="text-accent">
              The zip numbers could not be loaded: {rowsError}
            </p>
          ) : (
            NEWSLETTER_ZIPS.map((z) => {
              const row = rows.find((r) => r.zip === z.value) ?? null;
              return (
                <ZipSectionForm
                  key={`${slug}-${z.value}`}
                  slug={slug}
                  zip={z.value}
                  name={z.label}
                  row={row}
                  preview={row ? zipSectionPreview(renderZipSection(row)) : null}
                />
              );
            })
          )}
        </section>

        {issue ? (
          <NewsletterSendPanel
            key={slug}
            slug={slug}
            zip={zip}
            testTo={agent.replyToEmail}
            phrase={sendAllPhrase(slug)}
          />
        ) : null}
      </div>
    </main>
  );
}
