"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, type UseFormRegister } from "react-hook-form";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { MediaField, type MediaValue } from "@/components/admin/media-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { MediaDto } from "@/lib/api/types";

/**
 * Site settings (defect D3). The API returns grouped settings and accepts one PATCH per group with a flat body and
 * the current version. Each card below saves its own group. The developer credit is fixed in code (amendment A4).
 */
type Grouped = {
  version: number;
  branding: {
    siteName: string; legalName: string | null; tagline: string | null; brandColors: { primary: string; accent: string; themeColor: string };
    logoLight: MediaDto | null; logoDark: MediaDto | null; favicon: MediaDto | null; appleTouchIcon: MediaDto | null; defaultOgImage: MediaDto | null;
  };
  header: { headerCta: { enabled: boolean; label: string; hrefType: string; href: string; icon: string }; search: { enabled: boolean; placeholder: string } };
  footer: { footerBlurb: string | null; copyrightText: string; footerCredit: { enabled: boolean; prefix: string; name: string; url: string | null } };
  seo: { seoDefaults: { titleTemplate: string; defaultTitle: string; defaultDescription: string | null; twitterHandle: string | null; siteNoindex: boolean } };
  analytics: { ga4Id: string | null; gtmId: string | null; searchConsoleVerification: string | null };
  maintenance: { enabled: boolean; message: string | null };
  announcement: { enabled: boolean; text: string; linkLabel: string | null; href: string | null; variant: "INFO" | "WARNING" | "PROMO"; startsAt: string | null; endsAt: string | null };
  "contact-form": { consentRequired: boolean; consentText: string | null; successMessage: string; captchaProvider: "NONE" | "TURNSTILE" | "HCAPTCHA" };
};

const mediaRef = (m: MediaDto | null | undefined): MediaValue | null => (m ? { id: m.id, url: m.url, alt: m.alt, kind: m.kind, mimeType: m.mimeType, width: m.width, height: m.height } : null);

export default function SettingsPage() {
  const q = useQuery({ queryKey: ["admin", "settings"], queryFn: () => apiRequest<Grouped>("/admin/settings") });
  if (q.isError) return <p role="alert" className="border border-[#FCA5A5] bg-[#FEE2E2] p-4 text-[#991B1B]">Could not load site settings.</p>;
  if (q.isPending || !q.data) return <div className="h-40 animate-pulse bg-[#E5E7EB]" aria-busy="true" />;
  const s = q.data;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold leading-8">Site settings</h1>
        <p className="text-[13px] text-[#4B5563]">Each section saves on its own. Changes reach the public site after the cache refreshes.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <BrandingCard data={s} />
        <HeaderCard data={s} />
        <FooterCard data={s} />
        <SeoCard data={s} />
        <AnnouncementCard data={s} />
        <MaintenanceCard data={s} />
        <ContactFormCard data={s} />
        <AnalyticsCard data={s} />
      </div>
    </div>
  );
}

/** PATCH one settings group with the current version. 409 means someone else saved first. */
function useSaveGroup(group: string, version: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => apiRequest<Grouped>(`/admin/settings/${group}`, { method: "PATCH", body: { ...body, expectedVersion: version } }),
    onSuccess: () => { toast.success("Saved"); qc.invalidateQueries({ queryKey: ["admin", "settings"] }); },
    onError: (e) => toast.error(e instanceof ApiError && e.status === 409 ? "These settings changed elsewhere. Reload and try again." : e instanceof ApiError ? e.message : "Could not save"),
  });
}

function Card2({ title, description, children, onSubmit, pending, wide }: { title: string; description?: string; children: React.ReactNode; onSubmit: (e: React.FormEvent) => void; pending: boolean; wide?: boolean }) {
  return (
    <Card className={`rounded-none shadow-none ${wide ? "lg:col-span-2" : ""}`}>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle>{description ? <CardDescription>{description}</CardDescription> : null}</CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4">
          {children}
          <div><Button type="submit" loading={pending} disabled={pending}>Save {title.toLowerCase()}</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}

function Field({ id, label, register, help, type = "text", placeholder, error }: { id: string; label: string; register: UseFormRegister<any>; help?: string; type?: string; placeholder?: string; error?: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type={type} placeholder={placeholder} className="h-9" aria-invalid={error ? true : undefined} {...register(id)} />
      {help ? <p className="text-xs text-[#6B7280]">{help}</p> : null}
      {error ? <p role="alert" className="text-xs text-[#B91C1C]">{error}</p> : null}
    </div>
  );
}

function BrandingCard({ data }: { data: Grouped }) {
  const b = data.branding;
  const save = useSaveGroup("branding", data.version);
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    defaultValues: { siteName: b.siteName, legalName: b.legalName ?? "", tagline: b.tagline ?? "", primary: b.brandColors.primary, accent: b.brandColors.accent, themeColor: b.brandColors.themeColor },
  });
  const [logos, setLogos] = useState({ logoLight: mediaRef(b.logoLight), logoDark: mediaRef(b.logoDark), favicon: mediaRef(b.favicon), appleTouchIcon: mediaRef(b.appleTouchIcon), defaultOgImage: mediaRef(b.defaultOgImage) });
  return (
    <Card2 title="Branding" description="Name, tagline, colours and logos. The site name is used in titles, the header and the footer." pending={save.isPending} wide onSubmit={handleSubmit((v) => save.mutate({
      siteName: v.siteName, legalName: v.legalName || null, tagline: v.tagline || null,
      brandColors: { primary: v.primary, accent: v.accent, themeColor: v.themeColor },
      logoLightMediaId: logos.logoLight?.id ?? null, logoDarkMediaId: logos.logoDark?.id ?? null, faviconMediaId: logos.favicon?.id ?? null,
      appleTouchIconMediaId: logos.appleTouchIcon?.id ?? null, defaultOgImageMediaId: logos.defaultOgImage?.id ?? null,
    }))}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="siteName" label="Site name" register={register} help="Shown in titles and the header. Keep it the same as the legal name unless you need a shorter brand." />
        <Field id="legalName" label="Legal name" register={register} />
        <Field id="tagline" label="Tagline" register={register} />
        <div className="grid grid-cols-3 gap-3">
          <Field id="primary" label="Primary" register={register} placeholder="#2F3E7E" error={errors.primary?.message as string | undefined} />
          <Field id="accent" label="Accent" register={register} placeholder="#8B3A47" error={errors.accent?.message as string | undefined} />
          <Field id="themeColor" label="Theme" register={register} placeholder="#ffffff" error={errors.themeColor?.message as string | undefined} />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <MediaField label="Logo (light background)" value={logos.logoLight} kind="IMAGE" onChange={(v) => setLogos((s) => ({ ...s, logoLight: v }))} />
        <MediaField label="Logo (dark background)" value={logos.logoDark} kind="IMAGE" onChange={(v) => setLogos((s) => ({ ...s, logoDark: v }))} />
        <MediaField label="Favicon" value={logos.favicon} kind="IMAGE" onChange={(v) => setLogos((s) => ({ ...s, favicon: v }))} />
        <MediaField label="Apple touch icon" value={logos.appleTouchIcon} kind="IMAGE" onChange={(v) => setLogos((s) => ({ ...s, appleTouchIcon: v }))} />
        <MediaField label="Default social image" value={logos.defaultOgImage} kind="IMAGE" onChange={(v) => setLogos((s) => ({ ...s, defaultOgImage: v }))} help="1200 by 630 pixels is best for sharing." />
      </div>
    </Card2>
  );
}

function HeaderCard({ data }: { data: Grouped }) {
  const h = data.header;
  const save = useSaveGroup("header", data.version);
  const { register, handleSubmit } = useForm({
    defaultValues: { ctaEnabled: h.headerCta.enabled, ctaLabel: h.headerCta.label, hrefType: h.headerCta.hrefType, ctaHref: h.headerCta.href, icon: h.headerCta.icon, searchEnabled: h.search.enabled, searchPlaceholder: h.search.placeholder },
  });
  return (
    <Card2 title="Header" description="Call-to-action button and search box in the header." pending={save.isPending} onSubmit={handleSubmit((v) => save.mutate({
      headerCta: { enabled: Boolean(v.ctaEnabled), label: v.ctaLabel, hrefType: v.hrefType, href: v.ctaHref, icon: v.icon },
      search: { enabled: Boolean(v.searchEnabled), placeholder: v.searchPlaceholder },
    }))}>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#2F447D]" {...register("ctaEnabled")} />Show the header button</label>
      <Field id="ctaLabel" label="Button label" register={register} />
      <div className="grid gap-1.5">
        <Label htmlFor="hrefType">Link type</Label>
        <select id="hrefType" className="h-9 border border-[#878F9D] bg-white px-2" {...register("hrefType")}><option value="PATH">Page path</option><option value="TEL">Phone</option><option value="MAILTO">Email</option><option value="URL">Full URL</option></select>
      </div>
      <Field id="ctaHref" label="Link target" register={register} help="For example /contact, +251911514558 or name@example.com" />
      <div className="grid gap-1.5">
        <Label htmlFor="icon">Icon</Label>
        <select id="icon" className="h-9 border border-[#878F9D] bg-white px-2" {...register("icon")}><option value="phone">Phone</option><option value="arrow">Arrow</option><option value="none">None</option></select>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#2F447D]" {...register("searchEnabled")} />Show search</label>
      <Field id="searchPlaceholder" label="Search placeholder" register={register} />
    </Card2>
  );
}

function FooterCard({ data }: { data: Grouped }) {
  const f = data.footer;
  const save = useSaveGroup("footer", data.version);
  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: { footerBlurb: f.footerBlurb ?? "", copyrightText: f.copyrightText, creditEnabled: f.footerCredit.enabled, creditPrefix: f.footerCredit.prefix, creditName: f.footerCredit.name, creditUrl: f.footerCredit.url ?? "" },
  });
  return (
    <Card2 title="Footer" description="Use {year} in the copyright text to insert the current year. The developer credit is fixed by the agreement." pending={save.isPending} wide onSubmit={handleSubmit((v) => save.mutate({
      footerBlurb: v.footerBlurb || null,
      copyrightText: v.copyrightText,
      footerCredit: { enabled: Boolean(v.creditEnabled), prefix: v.creditPrefix, name: v.creditName, url: v.creditUrl || null },
    }))}>
      <div className="grid gap-1.5"><Label htmlFor="footerBlurb">Footer description</Label><Textarea id="footerBlurb" rows={3} {...register("footerBlurb")} /></div>
      <Field id="copyrightText" label="Copyright text" register={register} error={errors.copyrightText?.message as string | undefined} />
      <div className="grid gap-4 md:grid-cols-3">
        <label className="flex items-center gap-2 text-sm md:col-span-3"><input type="checkbox" className="size-4 accent-[#2F447D]" {...register("creditEnabled")} />Show the developer credit</label>
        <Field id="creditPrefix" label="Credit prefix" register={register} />
        <Field id="creditName" label="Credit name" register={register} />
        <Field id="creditUrl" label="Credit link (https)" register={register} type="url" />
      </div>
    </Card2>
  );
}

function SeoCard({ data }: { data: Grouped }) {
  const d = data.seo.seoDefaults;
  const save = useSaveGroup("seo", data.version);
  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: { titleTemplate: d.titleTemplate, defaultTitle: d.defaultTitle, defaultDescription: d.defaultDescription ?? "", twitterHandle: d.twitterHandle ?? "", siteNoindex: d.siteNoindex },
  });
  return (
    <Card2 title="Default SEO" description="Fallbacks for pages without their own SEO fields. The title template must contain %s." pending={save.isPending} onSubmit={handleSubmit((v) => save.mutate({
      seoDefaults: { titleTemplate: v.titleTemplate, defaultTitle: v.defaultTitle, defaultDescription: v.defaultDescription || null, twitterHandle: v.twitterHandle || null, siteNoindex: Boolean(v.siteNoindex) },
    }))}>
      <Field id="titleTemplate" label="Title template" register={register} help="For example %s | Baraton Group Co." error={errors.titleTemplate?.message as string | undefined} />
      <Field id="defaultTitle" label="Home page title" register={register} />
      <div className="grid gap-1.5"><Label htmlFor="defaultDescription">Default description (120 to 160 characters)</Label><Textarea id="defaultDescription" rows={2} {...register("defaultDescription")} /></div>
      <Field id="twitterHandle" label="X / Twitter handle" register={register} placeholder="@example" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#2F447D]" {...register("siteNoindex")} />Hide the whole site from search engines (staging only)</label>
    </Card2>
  );
}

function AnnouncementCard({ data }: { data: Grouped }) {
  const a = data.announcement;
  const save = useSaveGroup("announcement", data.version);
  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: { enabled: a.enabled, text: a.text ?? "", linkLabel: a.linkLabel ?? "", href: a.href ?? "", variant: a.variant, startsAt: a.startsAt ? a.startsAt.slice(0, 16) : "", endsAt: a.endsAt ? a.endsAt.slice(0, 16) : "" },
  });
  return (
    <Card2 title="Announcement bar" description="A banner above the header, optionally scheduled." pending={save.isPending} onSubmit={handleSubmit((v) => save.mutate({
      enabled: Boolean(v.enabled), text: v.text, linkLabel: v.linkLabel || null, href: v.href || null, variant: v.variant,
      startsAt: v.startsAt ? new Date(v.startsAt).toISOString() : null, endsAt: v.endsAt ? new Date(v.endsAt).toISOString() : null,
    }))}>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#2F447D]" {...register("enabled")} />Show the announcement</label>
      <Field id="text" label="Text" register={register} error={errors.text?.message as string | undefined} />
      <div className="grid gap-4 md:grid-cols-2"><Field id="linkLabel" label="Link label" register={register} /><Field id="href" label="Link target" register={register} /></div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="grid gap-1.5"><Label htmlFor="variant">Style</Label><select id="variant" className="h-9 border border-[#878F9D] bg-white px-2" {...register("variant")}><option value="INFO">Info</option><option value="WARNING">Warning</option><option value="PROMO">Promotion</option></select></div>
        <div className="grid gap-1.5"><Label htmlFor="startsAt">Starts</Label><input id="startsAt" type="datetime-local" className="h-9 border border-[#878F9D] bg-white px-2" {...register("startsAt")} /></div>
        <div className="grid gap-1.5"><Label htmlFor="endsAt">Ends</Label><input id="endsAt" type="datetime-local" className="h-9 border border-[#878F9D] bg-white px-2" {...register("endsAt")} /></div>
      </div>
    </Card2>
  );
}

function MaintenanceCard({ data }: { data: Grouped }) {
  const m = data.maintenance;
  const save = useSaveGroup("maintenance", data.version);
  const { register, handleSubmit } = useForm({ defaultValues: { enabled: m.enabled, message: m.message ?? "" } });
  return (
    <Card2 title="Maintenance mode" description="Shows a holding page to visitors. Admins keep access." pending={save.isPending} onSubmit={handleSubmit((v) => save.mutate({ enabled: Boolean(v.enabled), message: v.message || null }))}>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#2F447D]" {...register("enabled")} />Enable maintenance mode</label>
      <Field id="message" label="Message" register={register} />
    </Card2>
  );
}

function ContactFormCard({ data }: { data: Grouped }) {
  const c = data["contact-form"];
  const save = useSaveGroup("contact-form", data.version);
  const { register, handleSubmit } = useForm({ defaultValues: { consentRequired: c.consentRequired, consentText: c.consentText ?? "", successMessage: c.successMessage, captchaProvider: c.captchaProvider } });
  return (
    <Card2 title="Contact form" description="Consent and captcha for the public contact form. A captcha only shows when its site key is set in the web environment." pending={save.isPending} onSubmit={handleSubmit((v) => save.mutate({ consentRequired: Boolean(v.consentRequired), consentText: v.consentText || null, successMessage: v.successMessage, captchaProvider: v.captchaProvider }))}>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#2F447D]" {...register("consentRequired")} />Require consent before sending</label>
      <div className="grid gap-1.5"><Label htmlFor="consentText">Consent text</Label><Textarea id="consentText" rows={2} {...register("consentText")} /></div>
      <Field id="successMessage" label="Success message" register={register} />
      <div className="grid gap-1.5"><Label htmlFor="captchaProvider">Captcha provider</Label><select id="captchaProvider" className="h-9 border border-[#878F9D] bg-white px-2" {...register("captchaProvider")}><option value="NONE">None</option><option value="TURNSTILE">Cloudflare Turnstile</option><option value="HCAPTCHA">hCaptcha</option></select></div>
    </Card2>
  );
}

function AnalyticsCard({ data }: { data: Grouped }) {
  const a = data.analytics;
  const save = useSaveGroup("analytics", data.version);
  const { register, handleSubmit } = useForm({ defaultValues: { ga4Id: a.ga4Id ?? "", gtmId: a.gtmId ?? "", searchConsoleVerification: a.searchConsoleVerification ?? "" } });
  return (
    <Card2 title="Analytics and verification" pending={save.isPending} onSubmit={handleSubmit((v) => save.mutate({ ga4Id: v.ga4Id || null, gtmId: v.gtmId || null, searchConsoleVerification: v.searchConsoleVerification || null }))}>
      <Field id="ga4Id" label="GA4 measurement ID" register={register} placeholder="G-XXXXXXX" />
      <Field id="gtmId" label="Tag Manager container ID" register={register} placeholder="GTM-XXXXXXX" />
      <Field id="searchConsoleVerification" label="Search Console verification code" register={register} />
    </Card2>
  );
}
