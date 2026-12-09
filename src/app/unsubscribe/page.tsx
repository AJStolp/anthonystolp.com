import type { Metadata } from "next";
import raw from "@content/newsletter/unsubscribe";
import { load } from "@/content/load";
import { schema } from "@/content/schema/unsubscribe";
import { PublicShell } from "@/components/PublicShell";

// Every word on this page is in content/newsletter/unsubscribe.ts (T-210).
const copy = load(schema, raw, "newsletter/unsubscribe.ts");

export const metadata: Metadata = {
  title: copy.seo.title,
  description: copy.seo.description,
  robots: { index: false, follow: false },
};

// Confirmation page for the unsubscribe link in River Report emails. We never
// opt out on page load — only when the visitor presses the button, which POSTs
// to /api/unsubscribe. This keeps link-prefetchers and inbox security scanners
// from unsubscribing people without their intent.
export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ lid?: string; t?: string }>;
}) {
  const { lid, t } = await searchParams;
  const hasLink = Boolean(lid && t);
  const action = `/api/unsubscribe?lid=${encodeURIComponent(lid ?? "")}&t=${encodeURIComponent(t ?? "")}`;

  return (
    <PublicShell className="relative w-full overflow-x-hidden bg-white text-ink">
      <article className="mx-auto max-w-xl px-6 pb-24 pt-40 md:pb-32 md:pt-48">
        <h1 className="font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.05] tracking-[-0.025em]">
          {copy.h1}
        </h1>
        {hasLink ? (
          <>
            <p className="mt-6 text-[15px] leading-[1.75] text-ink/80">
              {copy.ready}
            </p>
            <form action={action} method="POST" className="mt-8">
              <button
                type="submit"
                className="rounded-full bg-ink px-7 py-3 text-sm font-medium text-white transition-colors hover:bg-ink/85"
              >
                {copy.button}
              </button>
            </form>
          </>
        ) : (
          <p className="mt-6 text-[15px] leading-[1.75] text-ink/80">
            {copy.missing}
          </p>
        )}
      </article>
    </PublicShell>
  );
}
