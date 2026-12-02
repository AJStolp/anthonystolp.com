import Link from "next/link";
import { reviewDate, type Review } from "@/lib/reviews";

// A client's own words, cut to the review's excerpt, with who said it and a
// link to the whole review on /reviews. Used on the homepage, /about, /sell and
// the property page the review is about.
export function ReviewQuote({ review }: { review: Review }) {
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
        className="mt-5 inline-block text-[14px] text-ink underline underline-offset-4"
      >
        Read the full review
      </Link>
    </div>
  );
}
