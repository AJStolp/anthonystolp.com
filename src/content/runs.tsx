import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { Inline } from "./schema/shared";

/**
 * A paragraph's runs drawn inside the page's own element, with its links in the page's own link
 * style (T-207). The page keeps its markup and classes; only the words come from content/.
 * `placement` says where a call or text link's tap came from, as every one on the site does (T-221).
 */
export function Runs({ runs, linkClassName, placement }: { runs: Inline[]; linkClassName?: string; placement?: string }) {
  return runs.map((run, i) => <Fragment key={i}>{inline(run, linkClassName, placement)}</Fragment>);
}

function inline(run: Inline, linkClassName?: string, placement?: string): ReactNode {
  if (typeof run === "string") return run;
  let node: ReactNode = run.text;
  if (run.em) node = <em>{node}</em>;
  if (run.strong) node = <strong>{node}</strong>;
  if (!run.href) return node;
  return run.href.startsWith("/") ? (
    <Link href={run.href} className={linkClassName}>
      {node}
    </Link>
  ) : (
    <a href={run.href} data-placement={/^(tel|sms):/.test(run.href) ? placement : undefined} className={linkClassName}>
      {node}
    </a>
  );
}
