import type { Metadata } from "next";
import Link from "next/link";
import raw from "@content/pages/blog-index";
import { load } from "@/content/load";
import { Runs } from "@/content/runs";
import { schema } from "@/content/schema/blog-index";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { getAgentProfile } from "@/lib/agent-profile";
import { BLOG_POSTS, blogPostPath, formatPostDate, withPhoneLinks } from "@/lib/blog-posts";
import { AGENT_ID, SITE_URL } from "@/lib/json-ld";
import { OG_IMAGES } from "@/lib/og";
import { PublicShell } from "@/components/PublicShell";

// The words around the list are in content/pages/blog-index.ts, and each
// post's card in content/blog/posts.ts (T-209).
const copy = load(schema, raw, "pages/blog-index.ts");

const PATH = "/blog";
const PAGE_URL = `${SITE_URL}${PATH}`;

export const metadata: Metadata = {
  // The layout appends " · Anthony Stolp".
  title: copy.seo.title,
  description: copy.seo.description,
  alternates: { canonical: PATH },
  openGraph: {
    title: copy.seo.title,
    description: copy.seo.description,
    type: "website",
    url: PATH,
    images: OG_IMAGES,
  },
};

// The author and publisher are references to the one agent entity the other
// pages define in full (src/lib/json-ld.ts), not a second copy of it.
const agentRef = { "@type": "RealEstateAgent", "@id": AGENT_ID };
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Blog",
      "@id": `${PAGE_URL}#blog`,
      url: PAGE_URL,
      name: copy.h1,
      description: copy.seo.description,
      author: agentRef,
      publisher: agentRef,
      blogPost: BLOG_POSTS.map((p) => ({
        "@type": "BlogPosting",
        headline: p.title,
        url: `${SITE_URL}${blogPostPath(p.slug)}`,
        datePublished: p.datePublished,
        description: p.description,
      })),
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${PAGE_URL}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: copy.breadcrumb, item: PAGE_URL },
      ],
    },
  ],
};

const h2 =
  "mt-16 font-display text-2xl font-semibold tracking-[-0.01em] text-ink";
const link = "text-ink underline underline-offset-4";

export default function BlogIndexPage() {
  const cell = getAgentProfile().mobilePhone;
  return (
    <PublicShell className="min-h-dvh bg-white text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <div className="mx-auto max-w-2xl px-6 pt-32 pb-24 md:pt-44">
        <h1 className="font-display text-[clamp(2.25rem,5.5vw,4rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-ink">
          {copy.h1}
        </h1>

        <div className="mt-10 space-y-5 text-[15px] leading-[1.75] text-ink-soft md:text-[16px]">
          {copy.intro.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>

        <h2 className={h2}>{copy.latest}</h2>
        <ul className="mt-6 space-y-6">
          {BLOG_POSTS.map((p) => (
            <li key={p.slug}>
              <article className="rounded-2xl border border-ink/10 p-6">
                <h3 className="font-display text-xl font-semibold tracking-[-0.01em] text-ink">
                  <Link href={blogPostPath(p.slug)} className="hover:underline underline-offset-4">
                    {p.title}
                  </Link>
                </h3>
                <p className="mt-2 text-[11px] uppercase tracking-[0.28em] text-ink/65">
                  <time dateTime={p.datePublished}>{formatPostDate(p.datePublished)}</time>
                </p>
                <p className="mt-3 text-[15px] leading-[1.75] text-ink-soft">
                  {p.description}
                </p>
              </article>
            </li>
          ))}
        </ul>

        <div className="mt-16">
          <NewsletterSignup variant="card" placement="blog" cell={cell} streetCta />
        </div>

        <h2 className={h2}>{copy.question.heading}</h2>
        <p className="mt-5 text-[15px] leading-[1.75] text-ink-soft md:text-[16px]">
          <Runs runs={withPhoneLinks(copy.question.body)} linkClassName={link} />
        </p>
      </div>
    </PublicShell>
  );
}
