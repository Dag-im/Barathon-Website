import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listMetadata } from "@/lib/seo/list";
import { ProductsListing, listQuery } from "@/components/hubs/products-listing";
import { firstParam, type SearchParams } from "@/lib/query-params";

/**
 * Filtered and paged catalogue. The middleware rewrites /products?query to this route, so the URL is unchanged while the
 * base page stays static. The route itself is not a public URL: without a query it is a 404.
 */
type Props = { searchParams: Promise<SearchParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = await searchParams;
  const { page, q, country, category, brand } = listQuery(sp);
  const filtered = Boolean(q || country || category || brand || firstParam(sp.sort));
  return listMetadata({
    title: "Products",
    description: "Rock drills, air compressors, crushers and concrete mixing equipment from the principal brands we represent in Ethiopia.",
    path: "/products",
    page,
    filtered,
  });
}

export default async function FilteredProductsPage({ searchParams }: Props) {
  const sp = await searchParams;
  if (Object.keys(sp).length === 0) notFound();
  return <ProductsListing sp={sp} />;
}
