import type { z } from "zod";
import { Runs } from "@/content/runs";
import type { schema } from "@/content/schema/legal";

type Section = z.output<typeof schema>["sections"][number];

const H2 = "font-display text-2xl font-semibold tracking-[-0.01em] text-ink";
const LINK = "underline underline-offset-2 hover:text-ink/65";

/**
 * The body of /privacy and /terms (T-214): each section of the page's locked file, in order, with
 * its paragraphs, lists and bold lines in the markup the two pages have always had.
 */
export function LegalSections({ sections }: { sections: Section[] }) {
  return (
    <div className="mt-12 space-y-10 text-[15px] leading-[1.75] text-ink/80">
      {sections.map((section) => (
        <section key={section.heading}>
          <h2 className={H2}>{section.heading}</h2>
          {section.body.map((block, i) =>
            "p" in block ? (
              <p key={i} className="mt-3">
                <Runs runs={block.p} linkClassName={LINK} placement="legal" />
              </p>
            ) : "list" in block ? (
              <ul key={i} className="mt-3 list-disc space-y-1 pl-6">
                {block.list.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p key={i} className="mt-3 font-medium text-ink">
                {block.bold}
              </p>
            ),
          )}
        </section>
      ))}
    </div>
  );
}

/**
 * The file's `updated` written out, "November 20, 2026": the same date the sitemap gives as
 * lastmod, so the two cannot disagree.
 */
export function lastUpdated(updated: string): string {
  return new Date(`${updated}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
