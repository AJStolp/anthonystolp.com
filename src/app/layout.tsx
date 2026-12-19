import type { Metadata, Viewport } from "next";
import { Geist, Inter } from "next/font/google";
import "./globals.css";
import { LenisProvider } from "@/components/LenisProvider";
import { Pixels } from "@/components/Pixels";
import { TrackingInit } from "@/components/TrackingInit";
import { ContactClickTracking } from "@/components/ContactClickTracking";
import { CtaClickTracking } from "@/components/CtaClickTracking";
import { MobileContactBar } from "@/components/MobileContactBar";
import { getAgentProfile } from "@/lib/agent-profile";
import { numberLabels } from "@/lib/number-labels";
import { OG_IMAGES } from "@/lib/og";
import seoRaw from "@content/site/seo";
import chromeRaw from "@content/site/chrome";
import { load } from "@/content/load";
import { schema as seoSchema } from "@/content/schema/site-seo";
import { schema as chromeSchema } from "@/content/schema/site-chrome";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const SITE_URL = "https://anthonystolp.com";
// The site's own words for search engines and link previews are in
// content/site/seo.ts (T-212). A DR 0 domain cannot win "Greater Milwaukee
// realtor"; "Cedarburg realtor" and "Ozaukee County realtor" are winnable and
// are where Anthony works. The search title leads with the place, the social
// title with the name.
const seo = load(seoSchema, seoRaw, "site/seo.ts");
const chrome = load(chromeSchema, chromeRaw, "site/chrome.ts");
const SOCIAL_TITLE = `${seo.siteName} · ${seo.tagline}`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${seo.tagline} · ${seo.siteName}`,
    template: `%s · ${seo.siteName}`,
  },
  description: seo.description,
  applicationName: seo.siteName,
  authors: [{ name: seo.siteName, url: SITE_URL }],
  creator: seo.siteName,
  publisher: seo.publisher,
  keywords: seo.keywords,
  category: seo.category,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: seo.siteName,
    title: SOCIAL_TITLE,
    description: seo.socialDescription,
    images: OG_IMAGES,
  },
  twitter: {
    card: "summary_large_image",
    title: SOCIAL_TITLE,
    description: seo.socialDescription,
    images: OG_IMAGES,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  // Google Search Console domain/URL-prefix verification. Set
  // GOOGLE_SITE_VERIFICATION to the token GSC gives you; renders the
  // <meta name="google-site-verification"> tag. Undefined → nothing rendered.
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1a1c1c" },
  ],
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${inter.variable} antialiased`}
    >
      <body className="min-h-dvh bg-white text-ink">
        <Pixels />
        <TrackingInit />
        <ContactClickTracking numbers={numberLabels(getAgentProfile())} />
        <CtaClickTracking />
        <LenisProvider>{children}</LenisProvider>
        <MobileContactBar cell={getAgentProfile().mobilePhone} copy={chrome.contactBar} />
      </body>
    </html>
  );
}
