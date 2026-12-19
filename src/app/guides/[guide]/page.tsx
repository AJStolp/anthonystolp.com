import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { nichePageMetadata, renderNichePage } from "@/components/NichePage";
import { getActiveSlugs } from "@/lib/niche-pages";
import { movedSlug, movedUnder } from "@/lib/niche-paths";

// Seller guides moved here from /search/ (T-219). Each is its
// niche_pages row, drawn by the same template as /search/[slug]. Any other
// path here is a 404.
export const revalidate = 3600; // ISR: refresh published pages hourly

type RouteParams = Promise<{ guide: string }>;

export async function generateStaticParams() {
  const active = new Set(await getActiveSlugs());
  return movedUnder("guides")
    .filter((m) => active.has(m.slug))
    .map((m) => ({ guide: m.segment }));
}

export async function generateMetadata({
  params,
}: {
  params: RouteParams;
}): Promise<Metadata> {
  const { guide } = await params;
  const slug = movedSlug("guides", guide);
  return slug ? nichePageMetadata(slug) : {};
}

export default async function Page({ params }: { params: RouteParams }) {
  const { guide } = await params;
  const slug = movedSlug("guides", guide);
  if (!slug) notFound();
  return renderNichePage(slug);
}
