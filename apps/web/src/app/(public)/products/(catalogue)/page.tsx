import type { Metadata } from "next";
import { listMetadata } from "@/lib/seo/list";
import { ProductsListing } from "@/components/hubs/products-listing";

/**
 * Unfiltered catalogue (static, cacheable). Any query string is served by /filtered/products through the middleware
 * rewrite, so this page never reads searchParams (defect F8).
 */
export const revalidate = 600;

export const metadata: Metadata = listMetadata({
  title: "Products",
  description: "Rock drills, air compressors, crushers and concrete mixing equipment from the principal brands we represent in Ethiopia.",
  path: "/products",
});

export default function ProductsPage() {
  return <ProductsListing sp={{}} />;
}
