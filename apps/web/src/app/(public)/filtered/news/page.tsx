import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSite } from "@/lib/api/public";
import { siteDisplayName } from "@/lib/site-contact";
import { listMetadata } from "@/lib/seo/list";
import { NewsListing } from "@/components/hubs/news-listing";
import { pageParam, type SearchParams } from "@/lib/query-params";

type Props = { searchParams: Promise<SearchParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [sp, site] = await Promise.all([searchParams, getSite().catch(() => null)]);
  return listMetadata({ title: "News", description: "Company news, product launches and field updates from Baraton Group Co.", path: "/news", page: pageParam(sp.page), siteName: siteDisplayName(site) });
}

export default async function FilteredNewsPage({ searchParams }: Props) {
  const sp = await searchParams;
  if (Object.keys(sp).length === 0) notFound();
  return <NewsListing sp={sp} />;
}
