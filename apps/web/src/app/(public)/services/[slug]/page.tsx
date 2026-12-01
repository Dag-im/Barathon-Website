import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getService, getSlugs } from "@/lib/api/public";
import { ApiError } from "@/lib/api/errors";
import { toMetadata } from "@/lib/seo/metadata";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { CmsImage } from "@/components/media/cms-image";
import { RichHtml } from "@/components/content/rich-html";
import { ProductCard } from "@/components/products/product-card";
import { BrandCard } from "@/components/brands/brand-card";
import { Section } from "@/components/sections/section";
import { Button } from "@/components/ui/button";
import { JsonLd } from "@/components/seo-jsonld";
import { faqPage, seoJsonLd } from "@/lib/seo/jsonld";
import { firstSentence, htmlToText } from "@/lib/seo/text";
import { ChevronDown } from "lucide-react";

/**
 * Known slugs are prerendered when the API is reachable at build time. When it is not (the Docker image build),
 * generateStaticParams returns [] and every slug renders on its first request, then stays cached for `revalidate` seconds.
 * A failed regeneration keeps serving the last good page (see lib/api/client.ts).
 */
export const dynamicParams = true;
export const revalidate = 3600;

export async function generateStaticParams() {
  const list = await getSlugs("services").catch(() => null);
  return (list?.data ?? []).map((x) => ({ slug: x.slug }));
}


type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const s = await getService(slug).catch(() => null);
  return s ? toMetadata(s.seo, { fallbackDescription: firstSentence(s.shortDescription) ?? firstSentence(htmlToText(s.bodyHtml)) }) : { title: "Service not found" };
}

export default async function ServicePage({ params }: Props) {
  const { slug } = await params;
  const s = await getService(slug).catch((e: unknown) => {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  });
  if (!s) notFound();

  const features = s.features ?? [];
  const process = s.process ?? [];
  const faqs = s.faqs ?? [];
  const relatedBrands = s.relatedBrands ?? [];
  const relatedProducts = s.relatedProducts ?? [];
  const faqNodes = faqs.length
    ? [faqPage(faqs.map((f) => ({ question: f.question, answer: f.answerHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() })))]
    : [];

  return (
    <>
      <section className="section-navy bg-[#111827] text-white">
        <Breadcrumbs items={[{ label: "Services", href: "/services" }, { label: s.title }]} />
        <div className="container-site grid gap-12 py-16 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <p className="eyebrow text-white"><span>Service</span></p>
            <h1 className="t-h1 mt-4 text-white">{s.title}</h1>
            <p className="t-lead mt-5 text-[#D1D5DB]">{s.shortDescription}</p>
            {s.ctaHref ? <Button asChild variant="primary" size="lg" className="mt-8 bg-white text-[#111827] hover:bg-[#EEF1F8]"><Link href={s.ctaHref}>{s.ctaLabel ?? "Request this service"}</Link></Button> : null}
          </div>
          <div className="relative aspect-[16/10] lg:col-span-5">
            <div className="plate absolute inset-0 bg-[#1F2937]" />
            <div className="relative size-full overflow-hidden"><CmsImage media={s.image} sizes="(min-width:1024px) 40vw, 100vw" caption={s.title} /></div>
          </div>
        </div>
      </section>

      {features.length ? (
        <Section id="included" title="What is included" tone="white">
          <ol className="grid gap-x-12 md:grid-cols-2">
            {features.map((f, i) => (
              <li key={`${f.title}-${i}`} className="grid grid-cols-[56px_1fr] gap-4 border-b border-[#E5E7EB] py-6">
                <span className="font-display text-2xl font-semibold text-[#2F447D]">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="text-xl font-semibold">{f.title}</h3>
                  {f.description ? <p className="mt-1 text-[#374151]">{f.description}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}

      {process.length ? (
        <Section id="process" title="How it works" tone="light" size="md">
          <ol className="grid gap-6 md:grid-cols-3">
            {process.map((step, i) => (
              <li key={`${step.step}-${i}`} className="border border-[#E5E7EB] bg-white p-6">
                <span className="font-display text-sm font-semibold text-[#843C40]">Step {step.step ?? i + 1}</span>
                <h3 className="mt-2 text-xl font-semibold">{step.title}</h3>
                <p className="mt-2 text-[#374151]">{step.text}</p>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}

      {s.bodyHtml ? <Section id="service-body" tone="white" size="md"><div className="container-prose px-0"><RichHtml html={s.bodyHtml} /></div></Section> : null}

      {faqs.length ? (
        <Section id="faq" title="Questions about this service" tone="light" size="md">
          <div className="max-w-[80ch] divide-y divide-[#E5E7EB] border-y border-[#E5E7EB] bg-white">
            {faqs.map((f) => (
              <details key={f.id} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-lg font-semibold">
                  {f.question}
                  <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <RichHtml html={f.answerHtml} className="mt-3 text-[#374151]" />
              </details>
            ))}
          </div>
        </Section>
      ) : null}

      {relatedBrands.length ? (
        <Section id="related-brands" title="Brands" tone="white" size="md">
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{relatedBrands.map((b) => <li key={b.id}><BrandCard brand={b} /></li>)}</ul>
        </Section>
      ) : null}
      {relatedProducts.length ? (
        <Section id="related-products" title="Related products" tone="light" size="md">
          <ul className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{relatedProducts.map((p) => <li key={p.id}><ProductCard product={p} /></li>)}</ul>
        </Section>
      ) : null}
      <Section id="service-cta" tone="navy" size="md">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <p className="t-h3 text-white">Talk to our service team about {s.title.toLowerCase()}.</p>
          <Button asChild variant="primary" className="bg-white text-[#111827] hover:bg-[#EEF1F8]"><Link href={`/contact?service=${s.slug}&subject=service`}>Request this service</Link></Button>
        </div>
      </Section>
      <JsonLd data={[...seoJsonLd(s.seo.jsonLd), ...faqNodes]} />
    </>
  );
}
