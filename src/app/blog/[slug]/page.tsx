import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Runs } from "@/content/runs";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { getAgentProfile } from "@/lib/agent-profile";
import {
  BLOG_POSTS,
  blogPostPath,
  findBlogPost,
  getBlogPostBody,
} from "@/lib/blog-posts";
import { AGENT_ID, SITE_URL } from "@/lib/json-ld";
import { OG_IMAGES } from "@/lib/og";
import { PublicShell } from "@/components/PublicShell";

// One page for every post (T-209). A post is its entry in
// content/blog/posts.ts, which gives its title, description and dates, and its
// own file, content/blog/<slug>.ts, which gives its words. Adding a post is
// adding those two, with no code. Every post is built ahead of time, and a
// slug that is not in the list is a 404.
type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return BLOG_POSTS.map((p) => ({ slug: p.slug }));
}

async function postFor(params: Props["params"]) {
  const post = findBlogPost((await params).slug);
  if (!post) notFound();
  return { post, body: await getBlogPostBody(post.slug) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { post } = await postFor(params);
  const path = blogPostPath(post.slug);
  // A shorter title for search results and link previews, when the post has
  // one (T-278). The H1 and the Article headline below keep the full title.
  const title = post.seoTitle ?? post.title;
  return {
    title,
    description: post.description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description: post.description,
      type: "article",
      url: path,
      publishedTime: post.datePublished,
      modifiedTime: post.dateModified,
      images: OG_IMAGES,
    },
  };
}

const h2 =
  "mt-12 font-display text-2xl font-semibold tracking-[-0.01em] text-ink";
const link = "text-ink underline underline-offset-4";

export default async function BlogPostPage({ params }: Props) {
  const { post, body } = await postFor(params);
  const pageUrl = `${SITE_URL}${blogPostPath(post.slug)}`;
  const cell = getAgentProfile().mobilePhone;

  // The author is a reference to the one agent entity the other pages define
  // in full (src/lib/json-ld.ts), not a second copy of it.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${pageUrl}#article`,
        headline: post.title,
        description: post.description,
        datePublished: post.datePublished,
        dateModified: post.dateModified,
        author: { "@type": "RealEstateAgent", "@id": AGENT_ID },
        ...(body.about.length > 0 && {
          about: body.about.map((place) => ({ "@type": place.type, name: place.name })),
        }),
        mainEntityOfPage: pageUrl,
      },
    ],
  };

  return (
    <PublicShell className="min-h-dvh bg-white text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <article className="mx-auto max-w-2xl px-6 pt-32 pb-24 md:pt-44">
        <h1 className="font-display text-[clamp(2.25rem,5.5vw,4rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-ink">
          {post.title}
        </h1>

        <div className="mt-10 space-y-5 text-[15px] leading-[1.75] text-ink-soft md:text-[16px]">
          {body.body.map((block, i) =>
            "heading" in block ? (
              <h2 key={i} className={h2}>
                {block.heading}
              </h2>
            ) : (
              <p key={i}>
                <Runs runs={block.paragraph} linkClassName={link} placement="blog_post" />
              </p>
            ),
          )}
        </div>

        <div className="mt-16">
          <NewsletterSignup variant="card" placement="blog_post" cell={cell} streetCta />
        </div>
      </article>
    </PublicShell>
  );
}
