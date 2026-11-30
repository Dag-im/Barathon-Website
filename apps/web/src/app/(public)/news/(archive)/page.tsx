import type { Metadata } from "next";
import { getSite } from "@/lib/api/public";
import { siteDisplayName } from "@/lib/site-contact";
import { getPosts } from "@/lib/api/public";
import { listMetadata } from "@/lib/seo/list";
import { PageHeader } from "@/components/layout/page-header";
import { PostCard } from "@/components/news/post-card";
import { Pagination } from "@/components/content/pagination";
import { StatusEmpty } from "@/components/content/status-empty";
import { PAGE_SIZES } from "@/lib/constants";
import { JsonLd } from "@/components/seo-jsonld";
import { ApiError } from "@/lib/api/errors";
import { pageParam, type SearchParams } from "@/lib/query-params";
import { breadcrumbList } from "@/lib/seo/jsonld";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite().catch(() => null);
  return listMetadata({ title: "News", description: "Company news, product launches and field updates from Baraton Group Co.", path: "/news" , siteName: siteDisplayName(site) });
}

export default async function NewsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const page = pageParam(sp.page);
  const data = await getPosts({ page, pageSize: PAGE_SIZES.news }).catch((e: unknown) => {
    if (e instanceof ApiError && e.status >= 400 && e.status < 500) return { data: [], meta: { page: 1, pageSize: PAGE_SIZES.news, total: 0, totalPages: 1 } };
    throw e;
  });
  return (
    <>
      <PageHeader eyebrow="Newsroom" title="News" crumbs={[{ label: "News" }]} />
      <section className="section-md bg-white">
        <div className="container-site">
          {data.data.length ? (
            <ul className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">{data.data.map((p) => <li key={p.id}><PostCard post={p} /></li>)}</ul>
          ) : (
            <StatusEmpty title="No news yet." description="Company news will appear here once it is published." />
          )}
          <Pagination page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} pageSize={data.meta.pageSize} basePath="/news" params={{}} />
        </div>
      </section>
    </>
  );
}
