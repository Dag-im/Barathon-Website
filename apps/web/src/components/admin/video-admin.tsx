"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Plus, Pencil, Trash2, Eye, EyeOff, Upload, Youtube } from "lucide-react";
import { toast } from "sonner";
import { adminApi, type AdminRow } from "@/lib/api/admin";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { postForm } from "@/lib/api/media";
import { parseYoutube } from "@/lib/utils/youtube";
import { VideoPlayer } from "@/components/media/video-player";
import { MediaField, type MediaValue } from "@/components/admin/media-picker";
import { CheckInput, SelectInput, TextAreaInput, TextInput, apiFieldMessages, nn } from "@/components/admin/forms/form-kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { StatusEmpty } from "@/components/content/status-empty";
import { toMediaValue } from "@/lib/admin/media-values";
import type { Paginated } from "@/lib/api/types";
import { cn } from "@/lib/utils";

type Option = { id: string; name: string };
type Source = "YOUTUBE" | "UPLOAD";
type FormValues = {
  title: string; description: string; url: string; brandId: string; productId: string; isFeatured: boolean; sortOrder: number;
};

/**
 * Admin Videos module (amendment A6). Source toggle: a YouTube link (validated, plays in the page through the privacy
 * facade) or an uploaded mp4/webm (multipart upload with progress and an optional poster). Editing keeps the source.
 */
export function VideoAdminScreen() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<AdminRow | "new" | null>(null);
  const [confirm, setConfirm] = useState<AdminRow | null>(null);
  const list = useQuery({ queryKey: ["admin", "videos"], queryFn: () => adminApi.list("videos", { pageSize: 100 }) });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin", "videos"] });
  const toggle = useMutation({
    mutationFn: (r: AdminRow) => adminApi.transition("videos", r.id, r.status === "PUBLISHED" ? "unpublish" : "publish"),
    onSuccess: () => { toast.success("Updated"); invalidate(); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not change the published state"),
  });
  const remove = useMutation({
    mutationFn: (id: string) => adminApi.remove("videos", id),
    onSuccess: () => { toast.success("Moved to trash"); setConfirm(null); invalidate(); },
    onError: () => toast.error("Delete failed"),
  });
  const rows = list.data?.data ?? [];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold leading-8">Videos</h1>
          <p className="text-[13px] text-[#4B5563]">{list.data ? `${list.data.meta.total} videos` : " "}. Videos play on the site, never as a link to YouTube.</p>
        </div>
        <Button onClick={() => setEditing("new")}><Plus aria-hidden className="size-4" />New video</Button>
      </div>
      {list.isError ? <p role="alert" className="border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-[#991B1B]">Could not load videos.</p> : null}
      {!list.isPending && rows.length === 0 ? <StatusEmpty title="No videos yet" action={<Button size="sm" onClick={() => setEditing("new")}>Add a video</Button>} /> : (
        <div className="overflow-x-auto border border-[#E5E7EB] bg-white">
          <table className="w-full text-left text-[14px]">
            <caption className="sr-only">Videos</caption>
            <thead className="bg-[#F1F3F5] text-[12px] uppercase tracking-[0.06em] text-[#4B5563]">
              <tr><th scope="col" className="h-10 px-3">Preview</th><th scope="col" className="px-3">Title</th><th scope="col" className="px-3">Source</th><th scope="col" className="px-3">Linked to</th><th scope="col" className="px-3">Status</th><th scope="col" className="px-3 text-right">Actions</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const v = r as unknown as Record<string, any>;
                const linked = v.brand?.name ?? v.product?.name ?? "—";
                const published = r.status === "PUBLISHED";
                return (
                  <tr key={r.id} className="border-t border-[#E5E7EB] align-top">
                    <td className="px-3 py-2.5"><div className="relative aspect-video w-28 overflow-hidden bg-[#111827]">{v.thumbnailUrl || v.posterUrl ? <img src={v.thumbnailUrl ?? v.posterUrl} alt="" className="size-full object-cover" /> : null}</div></td>
                    <td className="px-3 py-2.5 font-medium">{String(r.title)}</td>
                    <td className="px-3 py-2.5">{v.sourceType === "YOUTUBE" ? "YouTube" : "Uploaded file"}</td>
                    <td className="px-3 py-2.5">{linked}</td>
                    <td className="px-3 py-2.5"><span className={cn("inline-flex h-6 items-center px-2 text-xs font-medium", published ? "bg-[#DCFCE7] text-[#166534]" : "bg-[#F1F3F5] text-[#374151]")}>{published ? "published" : "draft"}</span>
                      {r.warnings?.length ? <ul className="mt-1 space-y-0.5">{r.warnings.map((w) => <li key={w.code} className="text-xs text-[#92400E]">{w.message}</li>)}</ul> : null}</td>
                    <td className="px-3 py-2.5"><div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon-sm" aria-label={published ? `Unpublish ${r.title}` : `Publish ${r.title}`} onClick={() => toggle.mutate(r)}>{published ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}</Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${r.title}`} onClick={() => setEditing(r)}><Pencil aria-hidden className="size-4" /></Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Delete ${r.title}`} onClick={() => setConfirm(r)}><Trash2 aria-hidden className="size-4 text-[#B91C1C]" /></Button>
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing ? <VideoForm row={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); invalidate(); }} /> : null}
      <Dialog open={Boolean(confirm)} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader><DialogTitle>Delete this video?</DialogTitle><DialogDescription>It disappears from the site after the cache refreshes. You can restore it from the trash.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button><Button className="bg-[#B91C1C] text-white hover:bg-[#991B1B]" onClick={() => confirm && remove.mutate(confirm.id)}>Delete</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function VideoForm({ row, onClose, onSaved }: { row: AdminRow | null; onClose: () => void; onSaved: () => void }) {
  const v = row as unknown as Record<string, any> | null;
  const isNew = !row;
  const [source, setSource] = useState<Source>((v?.sourceType as Source) ?? "YOUTUBE");
  const [poster, setPoster] = useState<MediaValue | null>(toMediaValue(v?.poster));
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const brands = useQuery({ queryKey: ["admin", "brands", "options"], queryFn: () => apiRequest<Paginated<Option>>("/admin/brands", { query: { pageSize: 100 } }) });
  const products = useQuery({ queryKey: ["admin", "products", "options"], queryFn: () => apiRequest<Paginated<Option>>("/admin/products", { query: { pageSize: 100 } }) });
  const qc = useQueryClient();
  const { register, handleSubmit, control, setError, formState: { errors } } = useForm<FormValues>({
    defaultValues: {
      title: v?.title ?? "", description: v?.description ?? "", url: v?.sourceUrl ?? (v?.youtubeId ? `https://youtu.be/${v.youtubeId}` : ""),
      brandId: v?.brandId ?? "", productId: v?.productId ?? "", isFeatured: Boolean(v?.isFeatured), sortOrder: v?.sortOrder ?? 0,
    },
  });
  const url = useWatch({ control, name: "url" });
  const parsed = parseYoutube(url);
  const titleValue = useWatch({ control, name: "title" });

  const save = useMutation({
    mutationFn: async (values: FormValues) => {
      const common = {
        title: values.title.trim(),
        description: nn(values.description),
        brandId: nn(values.brandId),
        productId: nn(values.productId),
        isFeatured: values.isFeatured,
        sortOrder: Number(values.sortOrder) || 0,
        posterMediaId: poster?.id ?? null,
      };
      if (isNew && source === "UPLOAD") {
        if (!file) throw new ApiError(422, "VALIDATION", "Choose a video file to upload");
        const form = new FormData();
        form.append("file", file, file.name);
        form.append("title", common.title);
        if (common.description) form.append("description", common.description);
        if (common.brandId) form.append("brandId", common.brandId);
        if (common.productId) form.append("productId", common.productId);
        form.append("isFeatured", String(common.isFeatured));
        form.append("sortOrder", String(common.sortOrder));
        return postForm("/admin/videos/upload", form, setProgress);
      }
      if (isNew) {
        return apiRequest("/admin/videos", { method: "POST", body: { ...common, sourceType: "YOUTUBE", url: values.url.trim() } });
      }
      const body: Record<string, unknown> = { ...common, expectedVersion: row!.version };
      if (v?.sourceType === "YOUTUBE") body.url = values.url.trim();
      return apiRequest(`/admin/videos/${row!.id}`, { method: "PATCH", body });
    },
    onSuccess: () => { toast.success("Video saved"); qc.invalidateQueries({ queryKey: ["admin", "videos"] }); onSaved(); },
    onError: (e) => {
      setProgress(null);
      if (e instanceof ApiError && e.status === 422) {
        for (const d of e.details) if (d.field && d.field !== "body") setError(d.field as keyof FormValues, { message: d.message });
        toast.error(apiFieldMessages(e.details).slice(0, 2).join(" · ") || e.message);
      } else toast.error(e instanceof ApiError ? e.message : "Could not save the video");
    },
  });

  const previewVideo = source === "YOUTUBE" && parsed
    ? { title: titleValue || "Preview", sourceType: "YOUTUBE" as const, youtubeId: parsed.youtubeId, startSeconds: parsed.startSeconds, mediaUrl: null, posterUrl: poster?.url ?? null, thumbnailUrl: null }
    : null;
  const brandOpts = (brands.data?.data ?? []).map((b) => ({ value: b.id, label: b.name }));
  const productOpts = (products.data?.data ?? []).map((p) => ({ value: p.id, label: p.name }));
  const sourceLocked = !isNew;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[820px]">
        <DialogHeader>
          <DialogTitle>{isNew ? "New video" : "Edit video"}</DialogTitle>
          <DialogDescription>{sourceLocked ? `Source: ${source === "YOUTUBE" ? "YouTube link" : "uploaded file"}. The source cannot be changed after saving.` : "Choose where the video comes from."}</DialogDescription>
        </DialogHeader>
        <form id="video-form" noValidate className="grid gap-5" onSubmit={handleSubmit((values) => {
          if (!values.title.trim()) { setError("title", { message: "Title is required" }); return; }
          if (source === "YOUTUBE" && !parsed) { setError("url", { message: "Paste a YouTube link, for example https://youtu.be/AJSPVh_fCoY" }); return; }
          save.mutate(values);
        })}>
          {isNew ? (
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">Source</legend>
              <div role="radiogroup" aria-label="Video source" className="grid gap-2 sm:grid-cols-2">
                {([["YOUTUBE", "YouTube link", Youtube], ["UPLOAD", "Upload a file", Upload]] as const).map(([value, label, Icon]) => (
                  <label key={value} className={cn("flex cursor-pointer items-center gap-3 border p-3", source === value ? "border-[#2F447D] bg-[#EEF1F8]" : "border-[#D1D5DB] bg-white")}>
                    <input type="radio" name="source" value={value} checked={source === value} onChange={() => setSource(value)} className="size-4 accent-[#2F447D]" />
                    <Icon aria-hidden className="size-5" />{label}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            <TextInput id="title" label="Title" required {...register("title")} error={errors.title} />
            <TextInput id="sortOrder" label="Sort order" type="number" {...register("sortOrder", { valueAsNumber: true })} error={errors.sortOrder} />
            <div className="md:col-span-2"><TextAreaInput id="description" label="Description" rows={2} {...register("description")} error={errors.description} /></div>
            <Controller control={control} name="brandId" render={({ field }) => <SelectInput id="brandId" label="Linked brand" value={field.value} onChange={field.onChange} options={brandOpts} />} />
            <Controller control={control} name="productId" render={({ field }) => <SelectInput id="productId" label="Linked product" value={field.value} onChange={field.onChange} options={productOpts} />} />
          </div>

          {source === "YOUTUBE" ? (
            <div className="grid gap-4 md:grid-cols-2">
              <TextInput id="url" label="YouTube link" required {...register("url")} error={errors.url} help={parsed ? `Video ID ${parsed.youtubeId}${parsed.startSeconds ? `, starts at ${parsed.startSeconds}s` : ""}` : "Watch, youtu.be, shorts and embed links all work."} />
              <div className="grid gap-1.5">
                <span className="text-sm font-medium">Preview</span>
                {previewVideo ? <VideoPlayer video={previewVideo} /> : <div className="grid aspect-video place-items-center bg-[#F1F3F5] text-sm text-[#6B7280]">Paste a link to preview</div>}
              </div>
            </div>
          ) : (
            <div className="grid gap-2">
              <Label htmlFor="video-file">Video file (mp4 or webm, up to 200 MB)</Label>
              {isNew ? (
                <input id="video-file" type="file" accept="video/mp4,video/webm" className="text-sm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              ) : <p className="text-sm text-[#374151]">Uploaded file. Replace it by creating a new video.</p>}
              {progress !== null ? (
                <div className="space-y-1">
                  <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Upload progress" className="h-2 w-full bg-[#E5E7EB]"><div className="h-2 bg-[#2F447D]" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
                  <p className="text-xs text-[#4B5563]">Uploading {Math.round(progress * 100)}%</p>
                </div>
              ) : null}
              {!file && isNew ? <p className="text-xs text-[#6B7280]">No file chosen yet.</p> : null}
            </div>
          )}

          <MediaField label="Poster image" value={poster} onChange={setPoster} kind="IMAGE" help={source === "YOUTUBE" ? "Optional. Without one, the YouTube thumbnail is used." : "Recommended. Without one, the first frame is used when possible."} />
          <Controller control={control} name="isFeatured" render={({ field }) => <CheckInput id="isFeatured" label="Show in the featured videos" checked={Boolean(field.value)} onChange={field.onChange} />} />
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="video-form" loading={save.isPending} disabled={save.isPending}>{isNew && source === "UPLOAD" ? "Upload and save" : "Save video"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
