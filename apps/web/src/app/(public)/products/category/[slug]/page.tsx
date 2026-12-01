import type { Metadata } from "next";
import { getSlugs } from "@/lib/api/public";
import { toMetadata } from "@/lib/seo/metadata";
import { firstSentence } from "@/lib/seo/text";
import { absoluteUrl } from "@/lib/seo/urls";
import { getCategory } from "@/lib/api/public";
import { CategoryListing } from "@/components/hubs/category-listing";

/**
 * Known categories are prerendered when the API is reachable at build time. Otherwise the slugs render on their first
 * request and stay cached for `revalidate` seconds. The page never reads searchParams: a filtered or paged URL is served
 * by /filtered/products/category/[slug] through the middleware rewrite, so this route stays cacheable (defect F8).
 */
export const dynamicParams = true;
export const revalidate = 600;

export async function generateStaticParams() {
  const list = await getSlugs("categories").catch(() => null);
  return (list?.data ?? []).map((x) => ({ slug: x.slug }));
}

type Props = { params: Promise<{ slug: string }> };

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

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  return <CategoryListing slug={slug} sp={{}} />;
}
