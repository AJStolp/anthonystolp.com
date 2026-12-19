import type { Metadata } from "next";
import { nichePageMetadata, renderNichePage } from "@/components/NichePage";
import { getActiveSlugs } from "@/lib/niche-pages";
import { isMoved } from "@/lib/niche-paths";

// Every town and guide page but the five T-219 moved, whose /search/ URLs
// 301 to their new ones (next.config.ts) before this route is reached.
export const revalidate = 3600; // ISR: refresh published pages hourly

type RouteParams = Promise<{ slug: string }>;

export async function generateStaticParams() {
  const slugs = await getActiveSlugs();
  return slugs.filter((slug) => !isMoved(slug)).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: RouteParams;
}): Promise<Metadata> {
  const { slug } = await params;
  return nichePageMetadata(slug);
}

export default async function NichePage({ params }: { params: RouteParams }) {
  const { slug } = await params;
  return renderNichePage(slug);
}
