import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCategory, getProducts, getSlugs } from "@/lib/api/public";
import { ApiError } from "@/lib/api/errors";
import { PageHeader } from "@/components/layout/page-header";
import { ProductCard } from "@/components/products/product-card";
import { Pagination } from "@/components/content/pagination";
import { StatusEmpty } from "@/components/content/status-empty";
import { PAGE_SIZES } from "@/lib/constants";
import { toMetadata } from "@/lib/seo/metadata";
import { firstSentence } from "@/lib/seo/text";
import { absoluteUrl } from "@/lib/seo/urls";
import { JsonLd } from "@/components/seo-jsonld";
import { seoJsonLd } from "@/lib/seo/jsonld";
import { pageParam, type SearchParams } from "@/lib/query-params";

/** Prerender the known slugs at build time; unknown slugs render on demand and are cached (ISR). */
export async function generateStaticParams() {
  const list = await getSlugs("categories").catch(() => null);
  return (list?.data ?? []).map((x) => ({ slug: x.slug }));
}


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

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const page = pageParam(sp.page);
  const cat = await getCategory(slug).catch((e) => {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  });
  if (!cat) notFound();
  const data = await getProducts({ category: slug, page, pageSize: PAGE_SIZES.products });
  return (
    <>
      <PageHeader eyebrow="Product category" title={cat.name} intro={cat.description} crumbs={[{ label: "Products", href: "/products" }, { label: cat.name }]} />
      <section className="section-md bg-[#F8F9FA]">
        <div className="container-site">
          {data.data.length ? (
            <ul className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {data.data.map((p) => <li key={p.id}><ProductCard product={p} headingLevel={2} /></li>)}
            </ul>
          ) : (
            <StatusEmpty title="No products in this category yet" action={<Link href="/products" className="underline">All products</Link>} />
          )}
          <Pagination page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} pageSize={data.meta.pageSize} basePath={`/products/category/${slug}`} params={{}} />
        </div>
      </section>
      {cat.seo ? <JsonLd data={seoJsonLd(cat.seo.jsonLd)} /> : null}
    </>
  );
}
