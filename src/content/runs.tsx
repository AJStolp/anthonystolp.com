import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { contactKind, contactPropsFor, linkCtaProps, type CtaFamilyName } from "@/lib/cta";
import type { Inline } from "./schema/shared";

// The pages whose paragraphs draw content's runs. Each is a cta family, so a
// link in one gets `<placement>.<href slug>` as its cta_id with no work from a
// content editor (T-239).
export type RunsPlacement = Extract<
  CtaFamilyName,
  "sell" | "about" | "home_value" | "blog" | "blog_post" | "legal" | "fair_housing"
>;

/**
 * A paragraph's runs drawn inside the page's own element, with its links in the page's own link
 * style (T-207). The page keeps its markup and classes; only the words come from content/.
 * `placement` says where a call, text or mail link's tap came from, as every one on the site does
 * (T-221, T-244), and gives every other link its cta_id from where it goes, never from its words (T-239).
 */
export function Runs({ runs, linkClassName, placement }: { runs: Inline[]; linkClassName?: string; placement: RunsPlacement }) {
  return runs.map((run, i) => <Fragment key={i}>{inline(run, linkClassName, placement)}</Fragment>);
}

function inline(run: Inline, linkClassName: string | undefined, placement: RunsPlacement): ReactNode {
  if (typeof run === "string") return run;
  let node: ReactNode = run.text;
  if (run.em) node = <em>{node}</em>;
  if (run.strong) node = <strong>{node}</strong>;
  if (!run.href) return node;
  // A phone, text or mail link gets `<placement>.<call|text|email>` and the
  // placement its tap reports (T-244); every other link gets its cta_id from
  // where it goes. Either way a content editor never writes an attribute.
  const cta = contactKind(run.href) ? contactPropsFor(run.href, placement) : linkCtaProps(placement, run.href);
  return run.href.startsWith("/") ? (
    <Link href={run.href} {...cta} className={linkClassName}>
      {node}
    </Link>
  ) : (
    <a href={run.href} {...cta} className={linkClassName}>
      {node}
    </a>
  );
}
