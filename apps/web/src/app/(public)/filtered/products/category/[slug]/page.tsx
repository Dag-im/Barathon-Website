import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCategory } from "@/lib/api/public";
import { toMetadata } from "@/lib/seo/metadata";
import { firstSentence } from "@/lib/seo/text";
import { absoluteUrl } from "@/lib/seo/urls";
import { CategoryListing } from "@/components/hubs/category-listing";
import type { SearchParams } from "@/lib/query-params";

/** Paged category view (see the base category page). Reached through the middleware rewrite only. */
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const cat = await getCategory(slug).catch(() => null);
  if (!cat) return { title: "Category not found" };
  const fallbackDescription = firstSentence(cat.description ?? null);
  if (cat.seo) return toMetadata(cat.seo, { fallbackDescription });
  const title = `${cat.name} | Products | Baraton Group Co.`;
  const image = absoluteUrl("/opengraph-image");
  return {
    title: { absolute: title },
    description: cat.description ?? undefined,
    alternates: { canonical: `/products/category/${slug}` },
    openGraph: { title, description: cat.description ?? undefined, type: "website", images: [{ url: image, width: 1200, height: 630, alt: cat.name }] },
    twitter: { card: "summary_large_image", title, description: cat.description ?? undefined, images: [image] },
  };
}

export default async function FilteredCategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  if (Object.keys(sp).length === 0) notFound();
  return <CategoryListing slug={slug} sp={sp} />;
}
