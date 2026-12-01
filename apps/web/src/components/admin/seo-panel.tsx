"use client";

import { Controller, type Control, type UseFormRegister, type UseFormWatch } from "react-hook-form";
import { MediaField, type MediaValue } from "@/components/admin/media-picker";
import { CheckInput, FieldShell, TextAreaInput, TextInput, inputClass } from "@/components/admin/forms/form-kit";
import { Input } from "@/components/ui/input";
import { absoluteSiteUrl } from "@/lib/admin-site";
import { nn } from "@/components/admin/forms/form-kit";

/**
 * SEO panel per entity (defect gap). Field names match the API SeoInput: metaTitle, metaDescription, ogTitle,
 * ogDescription, ogImageId, canonicalUrl, noindex, nofollow. The SERP preview shows what search engines will show.
 */
export type SeoValues = {
  metaTitle: string; metaDescription: string; ogTitle: string; ogDescription: string;
  ogImageId: string | null; canonicalUrl: string; noindex: boolean; nofollow: boolean; focusKeyword: string;
};

export function SeoPanel({
  entity, basePath, slug, fallbackTitle, fallbackDescription, register, watch, control, prefix = "seo", ogImage,
}: {
  entity: string; basePath: string; slug?: string | null; fallbackTitle?: string | null; fallbackDescription?: string | null;
  register: UseFormRegister<any>; watch: UseFormWatch<any>; control: Control<any>; prefix?: string; ogImage?: MediaValue | null;
}) {
  const f = (name: string) => `${prefix}.${name}`;
  const title = (watch(f("metaTitle")) as string) || fallbackTitle || "";
  const description = (watch(f("metaDescription")) as string) || fallbackDescription || "";
  const url = `${absoluteSiteUrl(basePath)}${slug ? `/${slug}` : ""}`;
  return (
    <fieldset className="grid gap-4 border-t border-[#E5E7EB] pt-6">
      <legend className="mb-2 text-sm font-semibold text-[#111827]">Search and social ({entity})</legend>
      <div className="border border-[#E5E7EB] bg-white p-4" aria-label="Search result preview">
        <p className="text-xs text-[#6B7280]">Search preview</p>
        <p className="truncate text-[18px] leading-6 text-[#1A0DAB]">{title ? `${title.slice(0, 60)}` : "Add a title"}</p>
        <p className="truncate text-sm text-[#006621]">{url}</p>
        <p className="line-clamp-2 text-sm text-[#4D5156]">{description ? description.slice(0, 160) : "Add a description so search results explain this page."}</p>
        <p className="mt-2 text-xs text-[#6B7280]">Title {title.length}/60 characters · Description {description.length}/160 characters</p>
      </div>
      <TextInput id={f("focusKeyword")} label="Focus keyword" {...register(f("focusKeyword"))} help="The phrase this page should rank for. The checks below show where it appears." />
      <ul aria-label="Focus keyword checks" className="grid gap-1 text-sm">
        {keywordChecks(watch(f("focusKeyword")) as string, [
          { label: "in the meta title", text: title },
          { label: "in the meta description", text: description },
          { label: "in the page address", text: slug ?? "" },
        ]).map((c) => (
          <li key={c.label} className={c.ok ? "text-[#166534]" : "text-[#6B7280]"}>{c.ok ? "Yes" : "Not yet"}: keyword {c.label}</li>
        ))}
      </ul>
      <TextInput id={f("metaTitle")} label="Meta title" {...register(f("metaTitle"))} help="Leave empty to use the page title." />
      <TextAreaInput id={f("metaDescription")} label="Meta description" rows={2} {...register(f("metaDescription"))} help="120 to 160 characters. Leave empty to use the short description." />
      <TextInput id={f("ogTitle")} label="Social title" {...register(f("ogTitle"))} />
      <TextAreaInput id={f("ogDescription")} label="Social description" rows={2} {...register(f("ogDescription"))} />
      <Controller control={control} name={f("ogImageId")} render={({ field }) => (
        <MediaField label="Social image" value={ogImage ?? null} onChange={(m) => field.onChange(m?.id ?? null)} kind="IMAGE" help="1200 by 630 pixels works best. Without one, the site default image is used." />
      )} />
      <FieldShell id={f("canonicalUrl")} label="Canonical URL" help="Only set this when the same content lives at another address.">
        <Input id={f("canonicalUrl")} className={inputClass} {...register(f("canonicalUrl"))} />
      </FieldShell>
      <Controller control={control} name={f("noindex")} render={({ field }) => <CheckInput id={f("noindex")} label="Hide from search engines (noindex)" checked={Boolean(field.value)} onChange={field.onChange} />} />
      <Controller control={control} name={f("nofollow")} render={({ field }) => <CheckInput id={f("nofollow")} label="Do not follow links (nofollow)" checked={Boolean(field.value)} onChange={field.onChange} />} />
    </fieldset>
  );
}

/** Live focus keyword checks: a keyword is found when every word of it appears (case and accent insensitive). */
export function keywordChecks(keyword: string | undefined, targets: { label: string; text: string }[]) {
  const norm = (t: string) => t.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const words = norm(keyword ?? "").split(/\s+/).filter(Boolean);
  return targets.map((t) => ({ label: t.label, ok: words.length > 0 && words.every((w) => norm(t.text).includes(w)) }));
}

/** Maps the SEO form values to the API SeoInput (empty strings become null). */
export function seoBody(s: SeoValues | undefined) {
  if (!s) return undefined;
  return {
    metaTitle: nn(s.metaTitle), metaDescription: nn(s.metaDescription), ogTitle: nn(s.ogTitle), ogDescription: nn(s.ogDescription),
    ogImageId: s.ogImageId ?? null, canonicalUrl: nn(s.canonicalUrl), noindex: Boolean(s.noindex), nofollow: Boolean(s.nofollow),
    focusKeyword: nn(s.focusKeyword),
  };
}

/** Reads an API seoMeta row into form values. */
export function seoDefaults(row: Record<string, unknown> | null | undefined): SeoValues {
  const r = (row ?? {}) as Record<string, unknown>;
  return {
    metaTitle: (r.metaTitle as string) ?? "", metaDescription: (r.metaDescription as string) ?? "", ogTitle: (r.ogTitle as string) ?? "", ogDescription: (r.ogDescription as string) ?? "",
    ogImageId: (r.ogImageId as string) ?? null, canonicalUrl: (r.canonicalUrl as string) ?? "", noindex: Boolean(r.noindex), nofollow: Boolean(r.nofollow),
    focusKeyword: (r.focusKeyword as string) ?? "",
  };
}
