import type { Metadata } from "next";
import { getSite } from "@/lib/api/public";
import { siteDisplayName } from "@/lib/site-contact";
import { listMetadata } from "@/lib/seo/list";
import { NewsListing } from "@/components/hubs/news-listing";

/** News archive, first page (static, cacheable). Paged URLs are served by /filtered/news through the middleware rewrite. */
export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite().catch(() => null);
  return listMetadata({ title: "News", description: "Company news, product launches and field updates from Baraton Group Co.", path: "/news", siteName: siteDisplayName(site) });
}

export default function NewsPage() {
  return <NewsListing sp={{}} />;
}
