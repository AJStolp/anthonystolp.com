import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { nichePageMetadata, renderNichePage } from "@/components/NichePage";
import { getActiveSlugs } from "@/lib/niche-pages";
import { movedSlug, movedUnder } from "@/lib/niche-paths";

// Town homes for sale pages moved here from /search/ (T-219). Each is its
// niche_pages row, drawn by the same template as /search/[slug]. Any other
// path here is a 404.
export const revalidate = 3600; // ISR: refresh published pages hourly

type RouteParams = Promise<{ place: string }>;

export async function generateStaticParams() {
  const active = new Set(await getActiveSlugs());
  return movedUnder("homes-for-sale")
    .filter((m) => active.has(m.slug))
    .map((m) => ({ place: m.segment }));
}

export async function generateMetadata({
  params,
}: {
  params: RouteParams;
}): Promise<Metadata> {
  const { place } = await params;
  const slug = movedSlug("homes-for-sale", place);
  return slug ? nichePageMetadata(slug) : {};
}

export default async function Page({ params }: { params: RouteParams }) {
  const { place } = await params;
  const slug = movedSlug("homes-for-sale", place);
  if (!slug) notFound();
  return renderNichePage(slug);
}
