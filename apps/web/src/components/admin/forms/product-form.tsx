"use client";

import { useState } from "react";
import { saveProblems } from "@/lib/admin/form-errors";
import { DiscardPrompt } from "@/components/admin/resource-screen";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { AdminRow } from "@/lib/api/admin";
import type { Paginated } from "@/lib/api/types";
import { MediaField, MediaPickerDialog, type MediaValue } from "@/components/admin/media-picker";
import { RichTextField } from "@/components/admin/rich-text-field";
import { SeoPanel, seoBody, seoDefaults, type SeoValues } from "@/components/admin/seo-panel";
import { CheckInput, SelectInput, TextAreaInput, TextInput, apiFieldMessages, nn } from "@/components/admin/forms/form-kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

/**
 * Product editor (defect D4). Sends exactly the fields the API accepts (brandId, categoryId, countryCode, countryName ...)
 * and relations as ids. Gallery, specs, documents and related products are saved in the same request.
 */
type Option = { id: string; name: string };
type FormValues = {
  title: string; slug: string; shortDescription: string; tagline: string; brandId: string; categoryId: string;
  countryCode: string; countryName: string; originCity: string; partNumber: string; isFeatured: boolean; inquiryEnabled: boolean; sortOrder: number;
  contentHtml: string; features: string; specs: { groupName: string; label: string; value: string; unit: string }[];
  documents: { title: string; language: "EN" | "AM"; media: MediaValue | null }[];
  seo: SeoValues;
};
type GalleryItem = { key: string; media: MediaValue; caption: string };

/** Form field names, used to map API field paths (defect N6). */
const PRODUCT_FIELDS = ["title", "slug", "shortDescription", "tagline", "brandId", "categoryId", "countryCode", "countryName", "originCity", "partNumber", "isFeatured", "inquiryEnabled", "sortOrder", "contentHtml", "features", "specs", "documents", "seo"];

export function ProductForm({ row, onClose, onSaved }: { row: AdminRow | null; onClose: () => void; onSaved: () => void }) {
  const brands = useQuery({ queryKey: ["admin", "brands", "options"], queryFn: () => apiRequest<Paginated<Option>>("/admin/brands", { query: { pageSize: 100 } }) });
  const categories = useQuery({ queryKey: ["admin", "product-categories", "options"], queryFn: () => apiRequest<Paginated<Option>>("/admin/product-categories", { query: { pageSize: 100 } }) });
  const allProducts = useQuery({ queryKey: ["admin", "products", "options"], queryFn: () => apiRequest<Paginated<Option>>("/admin/products", { query: { pageSize: 100 } }) });

  const r = row as unknown as Record<string, any> | null;
  const toMedia = (m: any): MediaValue | null => (m && m.id ? { id: m.id, url: m.url, alt: m.alt ?? null, kind: m.kind, mimeType: m.mimeType, width: m.width, height: m.height } : null);
  const [hero, setHero] = useState<MediaValue | null>(toMedia(r?.heroImage));
  const [gallery, setGallery] = useState<GalleryItem[]>(() => ((r?.images as any[]) ?? []).filter((i) => i.media).map((i, n) => ({ key: `g${n}-${i.mediaId}`, media: toMedia(i.media) as MediaValue, caption: i.caption ?? "" })));
  const [related, setRelated] = useState<string[]>((r?.relatedIds as string[]) ?? []);
  const seoOg = null as MediaValue | null;

  const [issues, setIssues] = useState<string[]>([]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const { register, handleSubmit, control, setError, clearErrors, watch, formState: { errors, isDirty } } = useForm<FormValues>({
    defaultValues: {
      title: r?.title ?? "", slug: r?.slug ?? "", shortDescription: r?.shortDescription ?? "", tagline: r?.tagline ?? "",
      brandId: r?.brandId ?? "", categoryId: r?.categoryId ?? "", countryCode: r?.countryCode ?? "", countryName: r?.countryName ?? "",
      originCity: r?.originCity ?? "", partNumber: r?.partNumber ?? "", isFeatured: Boolean(r?.isFeatured), inquiryEnabled: r ? Boolean(r.inquiryEnabled) : true,
      sortOrder: r?.sortOrder ?? 0, contentHtml: r?.contentHtml ?? "",
      features: ((r?.features as string[] | undefined) ?? []).join("\n"),
      specs: ((r?.specs as any[]) ?? []).map((s) => ({ groupName: s.groupName ?? "", label: s.label, value: s.value, unit: s.unit ?? "" })),
      documents: ((r?.documents as any[]) ?? []).map((d) => ({ title: d.title, language: d.language ?? "EN", media: toMedia(d.media) })),
      seo: seoDefaults(r?.seo),
    },
  });
  const specs = useFieldArray({ control, name: "specs" });
  const docs = useFieldArray({ control, name: "documents" });

  const requestClose = () => (isDirty && !save.isPending ? setConfirmDiscard(true) : onClose());
  const save = useMutation({
    mutationFn: (v: FormValues) => {
      const body: Record<string, unknown> = {
        title: v.title.trim(),
        shortDescription: v.shortDescription.trim(),
        tagline: nn(v.tagline),
        brandId: nn(v.brandId),
        categoryId: nn(v.categoryId),
        countryCode: nn(v.countryCode)?.toUpperCase() ?? null,
        countryName: nn(v.countryName),
        originCity: nn(v.originCity),
        partNumber: nn(v.partNumber),
        isFeatured: v.isFeatured,
        inquiryEnabled: v.inquiryEnabled,
        sortOrder: Number(v.sortOrder) || 0,
        contentHtml: v.contentHtml,
        features: v.features.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 10).map((x) => x.slice(0, 140)),
        heroImageMediaId: hero?.id ?? null,
        images: gallery.map((g) => ({ mediaId: g.media.id, caption: nn(g.caption), altOverride: null })),
        specs: v.specs.filter((s) => s.label.trim() && s.value.trim()).map((s) => ({ groupName: nn(s.groupName), label: s.label.trim(), value: s.value.trim(), unit: nn(s.unit) })),
        documents: v.documents.filter((d) => d.media).map((d) => ({ title: d.title.trim() || d.media?.id || "Document", mediaId: (d.media as MediaValue).id, language: d.language })),
        relatedIds: related,
        seo: seoBody(v.seo),
      };
      if (nn(v.slug)) body.slug = nn(v.slug)?.toLowerCase();
      if (row) body.expectedVersion = row.version;
      return row ? apiRequest(`/admin/products/${row.id}`, { method: "PATCH", body }) : apiRequest("/admin/products", { method: "POST", body });
    },
    onSuccess: () => { toast.success("Product saved"); onSaved(); },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 422) {
        // Field problems are shown on their fields; any other problem is listed in full above the form (defect N6).
        const { mapped, problems } = saveProblems(e, PRODUCT_FIELDS);
        for (const [k, m] of Object.entries(mapped)) setError(k as keyof FormValues, { message: m });
        setIssues(problems);
        toast.error(Object.keys(mapped).length ? "Check the highlighted fields" : problems[0] ?? "Please correct the form");
      } else if (e instanceof ApiError && e.status === 409) {
        setIssues(["This product changed elsewhere. Close the form, reload and try again."]);
        toast.error("This product changed elsewhere. Reload and try again.");
      } else {
        const message = e instanceof ApiError ? e.message : "Could not save the product. Check your connection and try again.";
        setIssues([message]);
        toast.error(message);
      }
    },
  });

  const brandOpts = (brands.data?.data ?? []).map((b) => ({ value: b.id, label: b.name }));
  const catOpts = (categories.data?.data ?? []).map((c) => ({ value: c.id, label: c.name }));
  const relatedOpts = (allProducts.data?.data ?? []).filter((p) => p.id !== row?.id);
  const move = <T,>(arr: T[], i: number, d: -1 | 1): T[] => { const j = i + d; if (j < 0 || j >= arr.length) return arr; const c = [...arr]; [c[i], c[j]] = [c[j] as T, c[i] as T]; return c; };

  return (
    <Dialog open onOpenChange={(o) => !o && requestClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[880px]">
        <DialogHeader>
          <DialogTitle>{row ? "Edit product" : "New product"}</DialogTitle>
          <DialogDescription>Saved as a draft until you publish. Images need alt text in the media library.</DialogDescription>
        </DialogHeader>
        {issues.length ? (
          <div role="alert" className="border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-sm text-[#991B1B]">
            <p className="font-medium">The product was not saved:</p>
            <ul className="mt-1 list-disc ps-5">{issues.map((m) => <li key={m}>{m}</li>)}</ul>
          </div>
        ) : null}
        <form id="product-form" noValidate className="grid gap-8" onSubmit={handleSubmit((v) => {
          clearErrors();
          setIssues([]);
          if (!v.title.trim()) { setError("title", { message: "Title is required" }); setIssues(["Title is required"]); return; }
          if (!v.shortDescription.trim()) { setError("shortDescription", { message: "Short description is required" }); setIssues(["Short description is required"]); return; }
          save.mutate(v);
        })}>
          <fieldset className="grid gap-4 md:grid-cols-2">
            <legend className="mb-2 text-sm font-semibold text-[#111827]">Details</legend>
            <TextInput id="title" label="Title" required {...register("title")} error={errors.title} />
            <TextInput id="slug" label="Slug" {...register("slug")} error={errors.slug} help="Lowercase letters, numbers and hyphens. Changing a published slug creates a redirect." />
            <div className="md:col-span-2"><TextAreaInput id="shortDescription" label="Short description" required rows={2} {...register("shortDescription")} error={errors.shortDescription} /></div>
            <TextInput id="tagline" label="Tagline" {...register("tagline")} error={errors.tagline} />
            <TextInput id="partNumber" label="Part number" {...register("partNumber")} error={errors.partNumber} />
            <Controller control={control} name="brandId" render={({ field }) => <SelectInput id="brandId" label="Brand" value={field.value} onChange={field.onChange} options={brandOpts} help={brands.isError ? "Could not load brands" : undefined} />} />
            <Controller control={control} name="categoryId" render={({ field }) => <SelectInput id="categoryId" label="Category" value={field.value} onChange={field.onChange} options={catOpts} />} />
            <TextInput id="countryCode" label="Country code" maxLength={2} {...register("countryCode")} error={errors.countryCode} help="Two letters, for example JP" />
            <TextInput id="countryName" label="Country of origin" {...register("countryName")} error={errors.countryName} />
            <TextInput id="originCity" label="Origin city" {...register("originCity")} error={errors.originCity} />
            <TextInput id="sortOrder" label="Sort order" type="number" {...register("sortOrder", { valueAsNumber: true })} error={errors.sortOrder} />
            <div className="grid gap-3 md:col-span-2 md:grid-cols-2">
              <Controller control={control} name="isFeatured" render={({ field }) => <CheckInput id="isFeatured" label="Featured on the home page" checked={field.value} onChange={field.onChange} />} />
              <Controller control={control} name="inquiryEnabled" render={({ field }) => <CheckInput id="inquiryEnabled" label="Accept quote requests" checked={field.value} onChange={field.onChange} />} />
            </div>
          </fieldset>

          <fieldset className="grid gap-3">
            <legend className="mb-2 text-sm font-semibold text-[#111827]">Hero image and gallery</legend>
            <MediaField label="Hero image" value={hero} onChange={setHero} kind="IMAGE" help="Shown in listings and as the first picture. Products without one show a placeholder." />
            <div className="grid gap-3">
              <span className="text-sm font-medium">Gallery</span>
              {gallery.length === 0 ? <p className="text-sm text-[#6B7280]">No gallery images. Add more angles or details for the product page.</p> : null}
              <ul className="grid gap-3">
                {gallery.map((g, i) => (
                  <li key={g.key} className="flex flex-wrap items-start gap-3 border border-[#E5E7EB] bg-white p-3">
                    <div className="relative size-20 shrink-0 overflow-hidden bg-[#F1F3F5]"><img src={g.media.url} alt={g.media.alt ?? ""} className="size-full object-contain" /></div>
                    <div className="grid min-w-[200px] flex-1 gap-1">
                      <Label htmlFor={`gc-${g.key}`}>Caption</Label>
                      <Input id={`gc-${g.key}`} className="h-9" value={g.caption} onChange={(e) => setGallery((s) => s.map((x) => (x.key === g.key ? { ...x, caption: e.target.value } : x)))} maxLength={300} />
                      {!g.media.alt ? <p className="text-xs text-[#92400E]">No alt text. Add it in the media library.</p> : null}
                    </div>
                    <div className="flex gap-1">
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move image ${i + 1} up`} disabled={i === 0} onClick={() => setGallery((s) => move(s, i, -1))}><ArrowUp aria-hidden className="size-4" /></Button>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move image ${i + 1} down`} disabled={i === gallery.length - 1} onClick={() => setGallery((s) => move(s, i, 1))}><ArrowDown aria-hidden className="size-4" /></Button>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove image ${i + 1}`} onClick={() => setGallery((s) => s.filter((x) => x.key !== g.key))}><Trash2 aria-hidden className="size-4 text-[#B91C1C]" /></Button>
                    </div>
                  </li>
                ))}
              </ul>
              <GalleryAdder onAdd={(m) => setGallery((s) => [...s, { key: `n${Date.now()}-${m.id}`, media: m, caption: "" }])} />
            </div>
          </fieldset>

          <fieldset className="grid gap-3">
            <legend className="mb-2 text-sm font-semibold text-[#111827]">Overview</legend>
            <TextAreaInput id="features" label="Key features (one per line, up to 10)" rows={4} {...register("features")} help="Shown as a bullet list on the product page. Each line up to 140 characters." />
            <Controller control={control} name="contentHtml" render={({ field }) => <RichTextField label="Overview" value={field.value} onChange={field.onChange} help="Use the toolbar to format. Embed videos from the Videos module with the [video:ID] shortcode." />} />
          </fieldset>

          <fieldset className="grid gap-3">
            <legend className="mb-2 text-sm font-semibold text-[#111827]">Specifications</legend>
            <div className="grid gap-2">
              {specs.fields.map((f, i) => (
                <div key={f.id} className="grid gap-2 md:grid-cols-[1fr_1.2fr_1.2fr_0.6fr_auto]">
                  <Input aria-label={`Spec ${i + 1} group`} placeholder="Group" className="h-9" {...register(`specs.${i}.groupName`)} />
                  <Input aria-label={`Spec ${i + 1} label`} placeholder="Label" className="h-9" {...register(`specs.${i}.label`)} />
                  <Input aria-label={`Spec ${i + 1} value`} placeholder="Value" className="h-9" {...register(`specs.${i}.value`)} />
                  <Input aria-label={`Spec ${i + 1} unit`} placeholder="Unit" className="h-9" {...register(`specs.${i}.unit`)} />
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove spec ${i + 1}`} onClick={() => specs.remove(i)}><Trash2 aria-hidden className="size-4 text-[#B91C1C]" /></Button>
                </div>
              ))}
              <div><Button type="button" variant="outline" size="sm" onClick={() => specs.append({ groupName: "", label: "", value: "", unit: "" })}><Plus aria-hidden className="size-4" />Add specification</Button></div>
            </div>
          </fieldset>

          <fieldset className="grid gap-3">
            <legend className="mb-2 text-sm font-semibold text-[#111827]">Downloads (PDF brochures)</legend>
            <div className="grid gap-3">
              {docs.fields.map((f, i) => (
                <Controller key={f.id} control={control} name={`documents.${i}.media`} render={({ field: mf }) => (
                  <div className="grid gap-3 border border-[#E5E7EB] bg-white p-3 md:grid-cols-[1fr_1fr_120px_auto]">
                    <TextInput id={`doc-title-${i}`} label="Document title" {...register(`documents.${i}.title`)} />
                    <MediaField label="PDF file" value={mf.value} onChange={mf.onChange} kind="DOCUMENT" />
                    <Controller control={control} name={`documents.${i}.language`} render={({ field: lf }) => (
                      <SelectInput id={`doc-lang-${i}`} label="Language" value={lf.value} onChange={lf.onChange} options={[{ value: "EN", label: "English" }, { value: "AM", label: "Amharic" }]} placeholder="English" />
                    )} />
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove document ${i + 1}`} onClick={() => docs.remove(i)} className="self-end"><Trash2 aria-hidden className="size-4 text-[#B91C1C]" /></Button>
                  </div>
                )} />
              ))}
              <div><Button type="button" variant="outline" size="sm" onClick={() => docs.append({ title: "", language: "EN", media: null })}><Plus aria-hidden className="size-4" />Add document</Button></div>
            </div>
          </fieldset>

          <fieldset className="grid gap-3">
            <legend className="mb-2 text-sm font-semibold text-[#111827]">Related products</legend>
            <div className="grid max-h-48 gap-1 overflow-y-auto border border-[#E5E7EB] bg-white p-2 md:grid-cols-2">
              {relatedOpts.length === 0 ? <p className="p-2 text-sm text-[#6B7280]">No other products yet.</p> : relatedOpts.map((p) => (
                <label key={p.id} className="flex items-center gap-2 px-1 py-1 text-sm">
                  <input type="checkbox" className="size-4 accent-[#2F447D]" checked={related.includes(p.id)} disabled={!related.includes(p.id) && related.length >= 8} onChange={(e) => setRelated((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))} />
                  {p.name}
                </label>
              ))}
            </div>
            <p className="text-xs text-[#6B7280]">Up to 8 related products. {related.length} selected.</p>
          </fieldset>

          <SeoPanel entity="Product" basePath="/products" slug={row?.slug as string | undefined} fallbackTitle={watch("title")} fallbackDescription={watch("shortDescription")} register={register} watch={watch} control={control} ogImage={seoOg} />
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={requestClose}>Cancel</Button>
          <Button type="submit" form="product-form" loading={save.isPending} disabled={save.isPending}>Save product</Button>
        </DialogFooter>
        <DiscardPrompt open={confirmDiscard} onCancel={() => setConfirmDiscard(false)} onDiscard={onClose} />
      </DialogContent>
    </Dialog>
  );
}

function GalleryAdder({ onAdd }: { onAdd: (m: MediaValue) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}><Plus aria-hidden className="size-4" />Add image</Button>
      <MediaPickerDialog open={open} onOpenChange={setOpen} kind="IMAGE" onPick={(m) => { onAdd(m); setOpen(false); }} />
    </div>
  );
}

