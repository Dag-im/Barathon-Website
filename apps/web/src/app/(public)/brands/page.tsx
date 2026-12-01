import type { Metadata } from "next";
import { getSite } from "@/lib/api/public";
import { siteDisplayName } from "@/lib/site-contact";
import { listMetadata } from "@/lib/seo/list";
import { BrandsListing } from "@/components/hubs/brands-listing";

/** All brands (static, cacheable). A country filter is served by /filtered/brands through the middleware rewrite. */
export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite().catch(() => null);
  return listMetadata({ title: "Brands We Work With", description: "The principal brands and partners we represent in Ethiopia, including the official agent of Furukawa and Airman.", path: "/brands", siteName: siteDisplayName(site) });
}

export default function BrandsPage() {
  return <BrandsListing />;
}
