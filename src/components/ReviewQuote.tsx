import Link from "next/link";
import { reviewDate, type Review } from "@/lib/reviews";
import { ctaProps, type CtaPlacement } from "@/lib/cta";
import raw from "@content/site/sections";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-sections";

// The quote is the client's, word for word; the link under it is in
// content/site/sections.ts (T-212).
const copy = load(schema, raw, "site/sections.ts").reviewQuote;

// A client's own words, cut to the review's excerpt, with who said it and a
// link to the whole review on /reviews. Used on the homepage, /about, /sell and
// the property page the review is about.
export function ReviewQuote({
  review,
  placement,
}: {
  review: Review;
  placement: CtaPlacement<"reviews.quote">;
}) {
  return (
    <div>
      <figure>
        <blockquote className="font-display text-[clamp(1.25rem,2.2vw,1.625rem)] leading-[1.45] tracking-[-0.01em] text-ink">
          <p>&ldquo;{review.excerpt}&rdquo;</p>
        </blockquote>
        <figcaption className="mt-5 text-[12px] uppercase tracking-[0.24em] text-ink-soft/80">
          {review.name}, {review.role} · {review.property} ·{" "}
          <time dateTime={review.date}>{reviewDate(review.date)}</time>
        </figcaption>
      </figure>
      <Link
        href={`/reviews#${review.id}`}
        {...ctaProps("reviews.quote", placement)}
        className="mt-5 inline-block text-[14px] text-ink underline underline-offset-4"
      >
        {copy.fullReview}
      </Link>
    </div>
  );
}
