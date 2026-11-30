import type { Metadata } from "next";
import Link from "next/link";
import { getProducts } from "@/lib/api/public";
import { listMetadata } from "@/lib/seo/list";
import { PageHeader } from "@/components/layout/page-header";
import { ProductCard } from "@/components/products/product-card";
import { ProductFilterForm } from "@/components/products/product-filter-form";
import { Pagination } from "@/components/content/pagination";
import { StatusEmpty } from "@/components/content/status-empty";
import { Button } from "@/components/ui/button";
import { PAGE_SIZES } from "@/lib/constants";
import { ApiError } from "@/lib/api/errors";
import type { ProductListResponse } from "@/lib/api/types";
import { countryParam, firstParam, oneOfParam, pageParam, slugParam, textParam, type SearchParams } from "@/lib/query-params";

type SP = Promise<SearchParams>;
const SORTS = ["order", "title", "-title", "-publishedAt"] as const;

/** Every query value is validated first (defect N10). Invalid values are ignored, never sent to the API. */
function listQuery(sp: SearchParams) {
  return {
    page: pageParam(sp.page),
    q: textParam(sp.q),
    country: countryParam(sp.country),
    category: slugParam(sp.category),
    brand: slugParam(sp.brand),
    sort: oneOfParam(sp.sort, SORTS, "order"),
  };
}

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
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

export default async function ProductsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const query = listQuery(sp);
  const { page, q, country, category, brand, sort } = query;
  const pageSize = PAGE_SIZES.products;
  const fetched = await getProducts({ q, country, category, brand, sort, page, pageSize }).then(
    (d): ProductListResponse | null => d,
    (e: unknown) => {
      // A 4xx from the API means a filter combination it refuses: show the empty state, not the error boundary.
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) return null;
      throw e;
    },
  );
  // Facets come from the unfiltered list when the filtered request was refused.
  const facetSource = fetched ?? (await getProducts({ pageSize: 1 }));
  const data: ProductListResponse["data"] = fetched?.data ?? [];
  const meta = fetched?.meta ?? { page: 1, pageSize, total: 0, totalPages: 1 };
  const { facets } = facetSource;
  const hasFilter = Boolean(q || country || category || brand);

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Products"
        intro="Genuine machines and equipment from the principals we represent. Request a quote for any line; we confirm availability and lead time."
        crumbs={[{ label: "Products" }]}
        actions={<p className="font-display text-[44px] leading-none font-bold text-[#2F447D]" aria-hidden>{meta.total}<span className="ms-2 text-base font-semibold text-[#4B5563]">product lines</span></p>}
      />
      <section aria-label="Product results" className="section-md bg-[#F8F9FA]">
        <div className="container-site">
          <ProductFilterForm facets={facets} values={{ q, country, category, brand, sort }} total={meta.total} />
          {data.length ? (
            <ul className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {data.map((p, i) => <li key={p.id}><ProductCard product={p} headingLevel={2} priority={i === 0 && page === 1} /></li>)}
            </ul>
          ) : (
            <StatusEmpty title="No products match these filters" description="Try another country or category, or send us the make and part number." action={<div className="flex flex-wrap justify-center gap-3"><Button asChild variant="outline"><Link href="/products">Clear filters</Link></Button><Button asChild><Link href="/contact?subject=quote">Request a quote</Link></Button></div>} />
          )}
          <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} pageSize={meta.pageSize} basePath="/products" params={{ q, country, category, brand, sort: sort === "order" ? "" : sort }} />
          {hasFilter ? null : (
            <div className="mt-16 flex flex-col gap-4 border border-[#BCC8E2] bg-[#EEF1F8] p-8 md:flex-row md:items-center md:justify-between">
              <p className="max-w-[56ch] text-[#25376A]">Can&rsquo;t find the model or part you need? Send us the make and part number.</p>
              <Button asChild><Link href="/contact?subject=quote">Request a quote</Link></Button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
