import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPage, getSlugs } from "@/lib/api/public";
import { ApiError } from "@/lib/api/errors";
import { toMetadata } from "@/lib/seo/metadata";
import { PageHeader } from "@/components/layout/page-header";
import { SectionRenderer } from "@/components/sections/section-renderer";
import { RichHtml } from "@/components/content/rich-html";
import { JsonLd } from "@/components/seo-jsonld";
import { RESERVED_SLUGS } from "@/lib/constants";
import { seoJsonLd } from "@/lib/seo/jsonld";
import { contentText, firstSentence } from "@/lib/seo/text";

/**
 * Known slugs are prerendered when the API is reachable at build time. When it is not (the Docker image build),
 * generateStaticParams returns [] and every slug renders on its first request, then stays cached for `revalidate` seconds.
 * A failed regeneration keeps serving the last good page (see lib/api/client.ts).
 */
export const dynamicParams = true;
export const revalidate = 86400;

export async function generateStaticParams() {
  const list = await getSlugs("pages").catch(() => null);
  return (list?.data ?? []).map((x) => ({ slug: x.slug }));
}


type Props = { params: Promise<{ slug: string }> };

/** Generic CMS page (plan 6.11). Reserved slugs never reach this route. */
async function load(slug: string) {
  if ((RESERVED_SLUGS as readonly string[]).includes(slug)) return null;
  return getPage(slug).catch((e) => {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await load(slug);
  return page ? toMetadata(page.seo, { fallbackDescription: firstSentence(page.heroSubtitle) ?? firstSentence(contentText(page.blocks)) }) : { title: "Page not found" };
}

export default async function GenericPage({ params }: Props) {
  const { slug } = await params;
  const page = await load(slug);
  if (!page) notFound();
  const legal = page.template === "LEGAL";
  return (
    <>
      <PageHeader title={page.title} intro={page.heroSubtitle} crumbs={[{ label: page.title }]} />
      {page.blocks.length ? (
        <SectionRenderer blocks={page.blocks} />
      ) : (
        <section className="section-md">
          <div className={legal ? "container-prose px-4" : "container-prose px-4"}>
            <RichHtml html={(page as unknown as { bodyHtml?: string }).bodyHtml ?? ""} />
          </div>
        </section>
      )}
      <JsonLd data={seoJsonLd(page.seo.jsonLd)} />
    </>
  );
}
