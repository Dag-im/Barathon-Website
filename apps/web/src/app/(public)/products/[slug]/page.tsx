import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProduct, getSite, getSlugs } from "@/lib/api/public";
import { ApiError } from "@/lib/api/errors";
import { toMetadata } from "@/lib/seo/metadata";
import { firstSentence, htmlToText } from "@/lib/seo/text";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { RichHtml } from "@/components/content/rich-html";
import { SpecTable } from "@/components/content/spec-table";
import { ShareButton } from "@/components/content/share-button";
import { ProductCard } from "@/components/products/product-card";
import { ProductGallery } from "@/components/products/product-gallery";
import { ProductTocNav } from "@/components/products/product-toc";
import { VideoPlayer } from "@/components/media/video-player";
import { Section } from "@/components/sections/section";
import { Button } from "@/components/ui/button";
import { JsonLd } from "@/components/seo-jsonld";
import { seoJsonLd, videoObject } from "@/lib/seo/jsonld";
import { absoluteUrl } from "@/lib/seo/urls";
import { primaryEmail, primaryPhone } from "@/lib/site-contact";
import { formatBytes } from "@/lib/utils/format";
import { Download, Phone, MessageCircle, FileText } from "lucide-react";

/**
 * Known slugs are prerendered when the API is reachable at build time. When it is not (the Docker image build),
 * generateStaticParams returns [] and every slug renders on its first request, then stays cached for `revalidate` seconds.
 * A failed regeneration keeps serving the last good page (see lib/api/client.ts).
 */
export const dynamicParams = true;
export const revalidate = 3600;

export async function generateStaticParams() {
  const list = await getSlugs("products").catch(() => null);
  return (list?.data ?? []).map((x) => ({ slug: x.slug }));
}


type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug).catch(() => null);
  return p ? toMetadata(p.seo, { fallbackImagePath: null, fallbackDescription: firstSentence(p.shortDescription) ?? firstSentence(htmlToText(p.contentHtml)) }) : { title: "Product not found" };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [p, site] = await Promise.all([
    getProduct(slug).catch((e: unknown) => {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }),
    getSite().catch(() => null),
  ]);
  if (!p) notFound();

  const phone = primaryPhone(site);
  const email = primaryEmail(site);
  const crumbs = [
    { label: "Products", href: "/products" },
    ...(p.category ? [{ label: p.category.name, href: `/products/category/${p.category.slug}` }] : []),
    { label: p.title },
  ];
  const hero = p.image;
  const gallery = [
    ...(hero ? [{ id: "hero", media: hero, caption: null }] : []),
    ...p.gallery.filter((g) => g.media && g.media.id !== hero?.id).map((g) => ({ id: g.id, media: g.media as NonNullable<typeof g.media>, caption: g.caption })),
  ];
  const features = p.features ?? [];
  const videos = p.videos ?? [];
  const related = p.related ?? [];
  const documents = p.documents ?? [];
  const pageUrl = absoluteUrl(`/products/${p.slug}`);
  const videoNodes = videos.map((v) => videoObject(v, pageUrl)).filter((n): n is Record<string, unknown> => Boolean(n));

  const toc = [
    { id: "overview", label: "Overview" },
    ...(p.specs.length ? [{ id: "specifications", label: "Specifications" }] : []),
    ...(documents.length ? [{ id: "downloads", label: "Downloads" }] : []),
    ...(videos.length ? [{ id: "video", label: "Video" }] : []),
  ];

  return (
    <>
      <Breadcrumbs items={crumbs} />
      <section className="section-md pb-0">
        <div className="container-site grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="relative m-3">
              <div className="plate absolute inset-0" />
              <div className="relative">
                <ProductGallery items={gallery} title={p.title} />
              </div>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="flex flex-wrap gap-2">
              {p.country?.name ? <span className="inline-flex items-center gap-2 border border-[#D1D5DB] bg-white px-2 py-0.5 text-xs font-medium uppercase tracking-[0.06em] text-[#374151]"><span aria-hidden className="h-3 w-[3px] bg-[#843C40]" />{p.country.name}</span> : null}
              {p.isFeatured ? <span className="inline-flex items-center bg-[#2F447D] px-2 py-0.5 text-xs font-medium uppercase tracking-[0.06em] text-white">Featured</span> : null}
            </div>
            <h1 className="t-h1 mt-5 text-foreground">{p.title}</h1>
            {p.tagline ? <p className="mt-2 text-[#4B5563]">{p.tagline}</p> : null}
            {p.brand ? (
              <p className="mt-3 text-[#374151]">by <Link href={`/brands/${p.brand.slug}`} className="py-3.5 -my-3.5 font-semibold text-[#2F447D] underline underline-offset-[3px]">{p.brand.name}</Link></p>
            ) : null}
            <p className="t-lead mt-5 text-[#374151]">{p.shortDescription}</p>
            {features.length ? (
              <ul className="mt-6 space-y-2">
                {features.slice(0, 8).map((f) => <li key={f} className="ring-bullet">{f}</li>)}
              </ul>
            ) : null}
            <div className="mt-8 flex flex-col gap-3">
              {p.inquiryEnabled ? (
                <Button asChild variant="accent" size="lg" className="w-full">
                  <Link href={`/contact?product=${p.slug}&subject=quote`}>Request a quote</Link>
                </Button>
              ) : null}
              <div className="flex flex-wrap gap-3">
                <ShareButton url={pageUrl} title={p.title} variant="outline" />
                {p.inquiryEnabled ? <Button asChild variant="outline"><Link href="/contact"><MessageCircle aria-hidden className="size-5" />Ask a question</Link></Button> : null}
              </div>
              {phone || email ? (
                <p className="flex flex-wrap items-center gap-2 text-sm text-[#4B5563]">
                  <Phone aria-hidden className="size-4" /><span>Questions?</span>
                  {phone ? <><span>Call</span> <a href={phone.href} className="py-3.5 -my-3.5 font-medium text-[#0D5380]">{phone.displayValue}</a></> : null}
                  {phone && email ? <span>or</span> : null}
                  {email ? <a href={email.href} className="py-3.5 -my-3.5 font-medium text-[#0D5380]">{email.displayValue}</a> : null}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="section-md">
        <div className="container-site grid gap-12 lg:grid-cols-12">
          <nav aria-label="On this page" className="lg:col-span-3">
            <ProductTocNav items={toc} />
          </nav>
          <div className="space-y-20 lg:col-span-8 lg:col-start-5">
            <div id="overview" className="scroll-mt-40">
              <h2 className="t-h2 text-foreground">Overview</h2>
              {p.contentHtml ? <RichHtml html={p.contentHtml} className="mt-6" /> : <p className="mt-6 text-[#4B5563]">{p.shortDescription}</p>}
              <dl className="mt-10 grid grid-cols-2 gap-4 border-t-2 border-[#111827] pt-6 text-[15px] sm:grid-cols-4">
                {p.brand ? <div><dt className="eyebrow !text-[11px] !text-[#4B5563]">Brand</dt><dd className="mt-1 font-semibold">{p.brand.name}</dd></div> : null}
                {p.country?.name ? <div><dt className="eyebrow !text-[11px] !text-[#4B5563]">Origin</dt><dd className="mt-1 font-semibold">{p.country.name}</dd></div> : null}
                {p.category ? <div><dt className="eyebrow !text-[11px] !text-[#4B5563]">Category</dt><dd className="mt-1 font-semibold">{p.category.name}</dd></div> : null}
                {p.partNumber ? <div><dt className="eyebrow !text-[11px] !text-[#4B5563]">Part number</dt><dd className="mt-1 font-semibold">{p.partNumber}</dd></div> : null}
              </dl>
            </div>
            {p.specs.length ? (
              <div id="specifications" className="scroll-mt-40">
                <h2 className="t-h2 text-foreground">Specifications</h2>
                <div className="mt-6"><SpecTable specs={p.specs} /></div>
              </div>
            ) : null}
            {documents.length ? (
              <div id="downloads" className="scroll-mt-40">
                <h2 className="t-h2 text-foreground">Downloads</h2>
                <ul className="mt-6 divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-white">
                  {documents.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <span className="flex items-center gap-3 font-medium"><FileText aria-hidden className="size-5 text-[#843C40]" />{d.title}{d.sizeBytes ? <span className="text-sm font-normal text-[#4B5563]">{formatBytes(d.sizeBytes)}</span> : null}</span>
                      <a href={d.downloadUrl} className="inline-flex items-center gap-2 text-[#0D5380] hover:underline" download>
                        <Download aria-hidden className="size-4" />Download PDF<span className="sr-only"> {d.title}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {videos.length ? (
              <div id="video" className="scroll-mt-40">
                <h2 className="t-h2 text-foreground">Video</h2>
                <div className="mt-6 space-y-6">{videos.map((v) => <VideoPlayer key={v.id} video={v} />)}</div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section aria-labelledby="inquiry-h" className="section-navy section-sm bg-[#111827] text-white">
        <div className="container-site flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 id="inquiry-h" className="t-h3 text-white">Interested in {p.title}?</h2>
            <p className="mt-2 text-[#D1D5DB]">Send us the details of your site and we will confirm availability.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {phone ? <a href={phone.href} className="inline-block py-1.5 -my-1.5 font-display text-2xl font-semibold text-white hover:underline">{phone.displayValue}</a> : null}
            {p.inquiryEnabled ? <Button asChild variant="primary" className="bg-white text-[#111827] hover:bg-[#EEF1F8]"><Link href={`/contact?product=${p.slug}&subject=quote`}>Request a quote</Link></Button> : null}
          </div>
        </div>
      </section>

      {related.length ? (
        <Section id="related" title="Related products" tone="light">
          <ul className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((r) => <li key={r.id}><ProductCard product={r} /></li>)}
          </ul>
        </Section>
      ) : null}
      <JsonLd data={[...seoJsonLd(p.seo.jsonLd), ...videoNodes]} />
    </>
  );
}
