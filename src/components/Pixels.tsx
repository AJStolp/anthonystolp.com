"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { INTERNAL_COOKIE } from "@/lib/internal-device";
import { isAutomatedBrowser, isUntrackedPath } from "@/lib/track";

// Renders measurement + ad-platform tags. All env-gated: absence of env var →
// no script. GA4 (NEXT_PUBLIC_GA4_ID, "G-…") and Google Ads (NEXT_PUBLIC_GADS_ID,
// "AW-…") share one gtag.js load — gtag can config multiple destinations, so
// the funnel events mirrored to window.gtag in src/lib/track.ts reach both.
// Configure conversions / audiences in the platform UIs against those event names.
//
// No tag loads on /admin or /api, nor in a browser driven by automation
// (T-241). That is decided in the browser, so this is a client component, and
// the server renders no tag at all. A device carrying the as_internal mark
// configures GA4 with traffic_type "internal", read when the snippet runs.

/** Whether any tag may load on this page in this browser. */
export function pixelsAllowed(pathname: string, automated: boolean): boolean {
  return !automated && !isUntrackedPath(pathname);
}

/** The inline gtag snippet: its config for each Google tag that is set. */
export function gtagInitScript({ ga4Id, gadsId }: { ga4Id?: string; gadsId?: string }): string {
  const lines = [
    "window.dataLayer = window.dataLayer || [];",
    "function gtag(){dataLayer.push(arguments);}",
    "window.gtag = gtag;",
    "gtag('js', new Date());",
  ];
  if (ga4Id) {
    lines.push(
      `var internal = document.cookie.split('; ').indexOf('${INTERNAL_COOKIE}=1') !== -1;`,
      `gtag('config', '${ga4Id}', internal ? { traffic_type: 'internal' } : {});`,
    );
  }
  if (gadsId) lines.push(`gtag('config', '${gadsId}');`);
  return lines.join("\n");
}

const noSubscription = () => () => {};
// The server cannot know, so it renders no tag; the client decides at hydration.
const assumeAutomated = () => true;

export function Pixels() {
  const ga4Id = process.env.NEXT_PUBLIC_GA4_ID;
  const gadsId = process.env.NEXT_PUBLIC_GADS_ID;
  const metaPixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  const ahrefsKey = process.env.NEXT_PUBLIC_AHREFS_KEY;
  // Load the shared gtag.js once if either Google tag is configured.
  const gtagLoaderId = ga4Id || gadsId;

  const pathname = usePathname() ?? "/";
  const automated = useSyncExternalStore(noSubscription, isAutomatedBrowser, assumeAutomated);
  const allowed = pixelsAllowed(pathname, automated);

  // gtag.js stays in the page once loaded, and GA4 counts a client side move
  // as a page view. Google's own opt out switch keeps a move to /admin
  // uncounted, and is turned back off on the way out.
  useEffect(() => {
    for (const id of [ga4Id, gadsId]) {
      if (id) Reflect.set(window, `ga-disable-${id}`, !allowed);
    }
  }, [allowed, ga4Id, gadsId]);

  if (!allowed) return null;

  return (
    <>
      {gtagLoaderId ? (
        <>
          <Script
            id="gtag-loader"
            src={`https://www.googletagmanager.com/gtag/js?id=${gtagLoaderId}`}
            strategy="afterInteractive"
          />
          <Script id="gtag-init" strategy="afterInteractive">
            {gtagInitScript({ ga4Id, gadsId })}
          </Script>
        </>
      ) : null}
      {metaPixelId ? (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`
            !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
            fbq('init','${metaPixelId}');
            fbq('track','PageView');
          `}
        </Script>
      ) : null}
      {ahrefsKey ? (
        <Script
          id="ahrefs-analytics"
          src="https://analytics.ahrefs.com/analytics.js"
          data-key={ahrefsKey}
          strategy="afterInteractive"
        />
      ) : null}
    </>
  );
}
