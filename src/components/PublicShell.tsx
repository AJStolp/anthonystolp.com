import type { ReactNode } from "react";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import raw from "@content/site/chrome";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-chrome";

// The skip link's and the header's words are in content/site/chrome.ts (T-212).
const chrome = load(schema, raw, "site/chrome.ts");

type Props = {
  children: ReactNode;
  /** The site footer. Pass a configured `<Footer />` to change its props. */
  footer?: ReactNode;
  /** Classes for `<main>`, which each page still styles for itself. */
  className?: string;
};

/**
 * The frame every public page renders in: a skip link, the header, the page's
 * own content in `<main id="main">`, then the footer (WCAG 2.4.1, Bypass
 * Blocks).
 *
 * The header and footer sit outside `<main>` on purpose. When they were inside
 * it, "Skip to content" landed at the top of the nav and skipped nothing.
 * `tabIndex={-1}` lets the link move focus into `<main>` and not just scroll
 * to it, so the next Tab starts from the content.
 *
 * Admin pages do not use this.
 */
export function PublicShell({
  children,
  footer = <Footer />,
  className,
}: Props) {
  return (
    <>
      <a href="#main" className="skip-link">
        {chrome.skipLink}
      </a>
      <Nav copy={chrome.nav} />
      <main
        id="main"
        tabIndex={-1}
        className={className ? `${className} focus:outline-none` : "focus:outline-none"}
      >
        {children}
      </main>
      {footer}
    </>
  );
}
