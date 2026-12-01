import type { Metadata } from "next";
import { getBrand, getProduct, getService, getSite } from "@/lib/api/public";
import { PageHeader } from "@/components/layout/page-header";
import { ContactForm } from "@/components/forms/contact-form";
import { MapEmbed } from "@/components/forms/map-embed";
import { Section } from "@/components/sections/section";
import { JsonLd } from "@/components/seo-jsonld";
import { localBusiness } from "@/lib/seo/jsonld";
import { Phone, Mail, MapPin, Clock } from "lucide-react";
import { SocialIcon } from "@/components/icons/social";
import { absoluteUrl } from "@/lib/seo/urls";
import { privacyHrefOf } from "@/lib/site-legal";

export const CONTACT_DESCRIPTION = "Contact us by phone, email or the form. Send a quote or service request and our team will reply.";
export const contactMetadata: Metadata = {
  title: "Contact Us",
  description: CONTACT_DESCRIPTION,
  alternates: { canonical: absoluteUrl("/contact") },
  robots: { index: true, follow: true },
  openGraph: { title: "Contact Us", description: CONTACT_DESCRIPTION, url: absoluteUrl("/contact"), type: "website", images: [{ url: absoluteUrl("/opengraph-image"), width: 1200, height: 630, alt: "Contact Baraton Group Co." }] },
  twitter: { card: "summary_large_image", title: "Contact Us", description: CONTACT_DESCRIPTION, images: [absoluteUrl("/opengraph-image")] },
};

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
/** Product, service and brand slugs are used only when they are plain slugs (defect N18). */
const SLUG = /^[a-z0-9][a-z0-9-]{0,95}$/;
const safeSlug = (v: string) => (SLUG.test(v.trim().toLowerCase()) ? v.trim().toLowerCase() : "");

export async function ContactBody({ sp }: { sp: SP }) {
  const site = await getSite();
  const offices = site.offices.filter((o) => o.lines.length);
  const phones = site.channels.filter((c) => c.type === "PHONE" && c.showOnContactPage);
  const email = site.channels.find((c) => c.type === "EMAIL" && c.showOnContactPage);
  const socials = site.social.filter((s) => s.showOnContactPage);
  const subject = one(sp.subject);
  const product = one(sp.product);
  const service = one(sp.service);
  const brand = one(sp.brand);
  // Only slugs that exist on the site are passed on: an unknown product never shows as an "Inquiry about" chip.
  const [productDto, serviceDto, brandDto] = await Promise.all([
    safeSlug(product) ? getProduct(safeSlug(product)).catch(() => null) : null,
    safeSlug(service) ? getService(safeSlug(service)).catch(() => null) : null,
    safeSlug(brand) ? getBrand(safeSlug(brand)).catch(() => null) : null,
  ]);
  const prefill = {
    subject: subject === "quote" ? "Product quote" : subject === "service" ? "Service request" : subject === "partnership" ? "Partnership" : "",
    productSlug: productDto ? productDto.slug : "",
    productName: productDto ? productDto.title : "",
    serviceSlug: serviceDto ? serviceDto.slug : "",
    brandSlug: brandDto ? brandDto.slug : "",
  };
  return (
    <>
      <PageHeader eyebrow="Contact" title="Contact Us" intro="Fill out the form or contact us through these channels." crumbs={[{ label: "Contact Us" }]} />
      <section className="section-md bg-[#F8F9FA]">
        <div className="mx-4 grid max-w-[1280px] overflow-hidden sm:mx-8 lg:mx-auto border border-[#E5E7EB] bg-white shadow-sm md:grid-cols-12">
          <aside className="section-navy order-2 bg-[#111827] p-8 text-white md:order-1 md:col-span-5 lg:p-12" aria-labelledby="info-h">
            <h2 id="info-h" className="t-h3 text-white">Contact Information</h2>
            <p className="mt-2 text-[#D1D5DB]">We reply within one business day.</p>
            <ul className="mt-8 space-y-7">
              {phones.length ? (
                <li className="flex gap-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/8"><Phone aria-hidden className="size-4" /></span>
                  <div>
                    <p className="font-display text-lg font-semibold">Phone</p>
                    <ul className="mt-1 space-y-1 text-[#D1D5DB]">{phones.map((p) => <li key={p.id}><a href={p.href} className="inline-flex min-h-11 items-center whitespace-nowrap hover:text-white">{p.displayValue}</a></li>)}</ul>
                  </div>
                </li>
              ) : null}
              {email ? (
                <li className="flex gap-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/8"><Mail aria-hidden className="size-4" /></span>
                  <div><p className="font-display text-lg font-semibold">Email</p><a href={email.href} className="inline-block break-all py-3.5 -my-3.5 text-[#D1D5DB] hover:text-white">{email.displayValue}</a></div>
                </li>
              ) : null}
              {offices.map((o) => (
                <li key={o.id} className="flex gap-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/8"><MapPin aria-hidden className="size-4" /></span>
                  <address className="not-italic">
                    <p className="font-display text-lg font-semibold">{o.name}</p>
                    {o.lines.map((l) => <span key={l} className="block text-[#D1D5DB]">{l}</span>)}
                    {o.openingHours?.length ? <span className="mt-2 flex items-center gap-2 text-[#D1D5DB]"><Clock aria-hidden className="size-4" />{o.openingHours.map((h) => `${h.days} ${h.open}-${h.close}`).join(", ")}</span> : null}
                  </address>
                </li>
              ))}
            </ul>
            {socials.length ? (
              <div className="mt-10 border-t border-white/12 pt-8">
                <p className="font-display text-lg font-semibold">Follow Us</p>
                <ul className="mt-4 flex gap-2">
                  {socials.map((s) => {
                    const Icon = SocialIcon[s.platform as keyof typeof SocialIcon];
                    return <li key={s.id}><a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label ?? s.platform.toLowerCase()} className="grid size-9 place-items-center rounded-full bg-white/8 hover:bg-[#60A5FA] hover:text-[#0B1220]">{Icon ? <Icon /> : null}</a></li>;
                  })}
                </ul>
              </div>
            ) : null}
          </aside>
          <div className="order-1 p-8 md:order-2 md:col-span-7 lg:p-12">
            <h2 className="t-h3 text-foreground">Send us a message</h2>
            <div className="mt-8">
              <ContactForm prefill={prefill} captchaProvider={site.contactForm?.captchaProvider} privacyHref={privacyHrefOf(site)} />
            </div>
          </div>
        </div>
      </section>
      {offices.length ? (
        <Section id="find-us" title="Find us" tone="white" size="md">
          <MapEmbed offices={offices} />
        </Section>
      ) : null}
      <JsonLd data={[
        { "@type": "ContactPage", name: "Contact Us", url: absoluteUrl("/contact") },
        ...offices.map((o) => localBusiness(o, site)),
      ]} />
    </>
  );
}
