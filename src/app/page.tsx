import { Hero } from "@/components/Hero";
import { HomesForSale } from "@/components/HomesForSale";
import { TrustStrip } from "@/components/TrustStrip";
import { Reviews } from "@/components/Reviews";
import { RecentResults } from "@/components/RecentResults";
import { Approach } from "@/components/Approach";
import { Communities } from "@/components/Communities";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { LeadForm } from "@/components/LeadForm";
import { PublicShell } from "@/components/PublicShell";
import { getRecentResults } from "@/lib/properties";
import { getAgentProfile } from "@/lib/agent-profile";
import { agentJsonLd, brokerageJsonLd } from "@/lib/json-ld";
import { seasonalLine } from "@/lib/seasonal";
import raw from "@content/pages/home";
import { load } from "@/content/load";
import { schema } from "@/content/schema/home";

// The hero card reads properties from Supabase, so the home page is ISR rather
// than fully static: a status flip in /admin shows up within the window.
export const revalidate = 300;

const SITE_URL = "https://anthonystolp.com";

// Every word on this page is in content/pages/home.ts (T-212), and the
// sections read theirs from it through their props. The newsletter card is
// the newsletter's and the contact form is content/site/forms.ts.
const copy = load(schema, raw, "pages/home.ts");

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    agentJsonLd,
    brokerageJsonLd,
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: copy.website.name,
      description: copy.website.description,
      publisher: { "@id": `${SITE_URL}/#agent` },
      inLanguage: "en-US",
    },
  ],
};

export default async function Home() {
  // One query feeds both surfaces: the hero features the newest result and the
  // band shows the rest, so the same listing never appears twice.
  const [featured, ...rest] = await getRecentResults(4);

  return (
    <PublicShell className="relative w-full overflow-x-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <Hero
        featured={featured ?? null}
        cell={getAgentProfile().mobilePhone}
        seasonal={seasonalLine()}
        copy={copy.hero}
      />
      <HomesForSale copy={copy.homes} />
      <TrustStrip copy={copy.trust} />
      <Reviews copy={copy.reviews} />
      <RecentResults results={rest} copy={copy.recent} />
      <Approach copy={copy.approach} />
      <Communities copy={copy.communities} />
      <div className="w-full bg-white py-24 md:py-32">
        <div className="mx-auto max-w-3xl px-6 md:px-12">
          <NewsletterSignup
            variant="card"
            placement="home"
            id="market-report"
            cell={getAgentProfile().mobilePhone}
          />
        </div>
      </div>
      <LeadForm cell={getAgentProfile().mobilePhone} />
    </PublicShell>
  );
}
