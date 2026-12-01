import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSite } from "@/lib/api/public";
import { siteDisplayName } from "@/lib/site-contact";
import { listMetadata } from "@/lib/seo/list";
import { BrandsListing } from "@/components/hubs/brands-listing";
import type { SearchParams } from "@/lib/query-params";
import { countryParam } from "@/lib/query-params";

type Props = { searchParams: Promise<SearchParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [sp, site] = await Promise.all([searchParams, getSite().catch(() => null)]);
  return listMetadata({
    title: "Brands We Work With",
    description: "The principal brands and partners we represent in Ethiopia, including the official agent of Furukawa and Airman.",
    path: "/brands",
    filtered: Boolean(countryParam(sp.country)),
    siteName: siteDisplayName(site),
  });
}

export default async function FilteredBrandsPage({ searchParams }: Props) {
  const sp = await searchParams;
  if (Object.keys(sp).length === 0) notFound();
  const country = countryParam(sp.country) || undefined;
  return <BrandsListing country={country} />;
}
