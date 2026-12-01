"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Pencil, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { deleteMedia, mediaSearchPath, uploadMedia, type MediaKindFilter, type MediaPage, type MediaRowDto } from "@/lib/api/media";
import { CmsImage } from "@/components/media/cms-image";
import { StatusEmpty } from "@/components/content/status-empty";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

const KINDS: { value: "" | MediaKindFilter; label: string }[] = [
  { value: "", label: "All files" },
  { value: "IMAGE", label: "Images" },
  { value: "SVG", label: "SVG" },
  { value: "ICON", label: "Icons" },
  { value: "DOCUMENT", label: "Documents" },
  { value: "VIDEO", label: "Video posters and files" },
];

/**
 * Media library (plan 8.12, defect item 4): real multipart upload with progress and alt text, metadata editing,
 * and delete that warns when the file is still used by content (usage comes from the API).
 */
export default function MediaPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<"" | MediaKindFilter>("");
  const [unused, setUnused] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [uploadAlt, setUploadAlt] = useState("");
  const [editing, setEditing] = useState<MediaRowDto | null>(null);
  const [deleting, setDeleting] = useState<MediaRowDto | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const list = useQuery({
    queryKey: ["admin", "media", q, kind, unused],
    queryFn: () => apiRequest<MediaPage>(mediaSearchPath({ q, kind: kind || undefined, unused, pageSize: 60 })),
  });
  const items = list.data?.data ?? [];
  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin", "media"] });

  const upload = useMutation({
    mutationFn: (files: File[]) => uploadMedia(files, { alt: uploadAlt || undefined, onProgress: setProgress }),
    onSuccess: (results) => {
      setProgress(null);
      const failed = results.filter((r) => !r.ok);
      const okCount = results.length - failed.length;
      if (okCount) toast.success(`${okCount} file${okCount > 1 ? "s" : ""} uploaded`);
      for (const f of failed) toast.error(`${f.file}: ${f.error?.message ?? "rejected"}`);
      invalidate();
    },
    onError: (e) => { setProgress(null); toast.error(e instanceof ApiError ? e.message : "Upload failed"); },
  });

  const remove = useMutation({
    mutationFn: ({ id, force }: { id: string; force: boolean }) => deleteMedia(id, force),
    onSuccess: () => { toast.success("Deleted"); setDeleting(null); invalidate(); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Delete failed"),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold leading-8">Media library</h1>
          <p className="text-[13px] text-[#4B5563]">{list.data ? `${list.data.meta.total} files` : " "}. Images need alt text unless they are decorative.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="upload-alt">Alt text for uploads</Label>
            <Input id="upload-alt" className="h-9 w-64" value={uploadAlt} onChange={(e) => setUploadAlt(e.target.value)} placeholder="Describe the image" />
          </div>
          <input ref={fileRef} type="file" multiple className="sr-only" aria-label="Choose files to upload" accept="image/*,application/pdf,video/mp4,video/webm" onChange={(e) => { const f = Array.from(e.target.files ?? []); if (f.length) upload.mutate(f); e.target.value = ""; }} />
          <Button variant="accent" onClick={() => fileRef.current?.click()} disabled={upload.isPending}><Upload aria-hidden className="size-4" />Upload files</Button>
        </div>
      </div>
      {progress !== null ? (
        <div className="space-y-1">
          <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Upload progress" className="h-2 w-full bg-[#E5E7EB]"><div className="h-2 bg-[#2F447D] transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
          <p className="text-xs text-[#4B5563]">Uploading {Math.round(progress * 100)}%</p>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3 border-b border-[#E5E7EB] pb-3">
        <Input placeholder="Search by alt text or file name" value={q} onChange={(e) => setQ(e.target.value)} className="h-9 w-72" aria-label="Search media" />
        <select value={kind} onChange={(e) => setKind(e.target.value as "" | MediaKindFilter)} className="h-9 border border-[#878F9D] bg-white px-2" aria-label="File type">
          {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#2F447D]" checked={unused} onChange={(e) => setUnused(e.target.checked)} />Unused for 7+ days</label>
      </div>
      {list.isError ? <p role="alert" className="border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-[#991B1B]">Could not load the media library.</p> : null}
      {!list.isPending && items.length === 0 ? <StatusEmpty title="No media found" description="Upload images, PDFs or videos to use them across the site." /> : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6">
          {items.map((m) => {
            const needsAlt = (m.kind === "IMAGE" || m.kind === "SVG") && !m.alt;
            const used = m.usageCount ?? 0;
            return (
              <li key={m.id} className="flex flex-col border border-[#E5E7EB] bg-white">
                <div className="relative aspect-[4/3] bg-[#F1F3F5]">
                  {m.kind === "DOCUMENT" ? <span className="grid size-full place-items-center text-sm font-medium text-[#843C40]">PDF</span> : <CmsImage media={m} sizes="200px" fit="contain" className="p-1" />}
                </div>
                <div className="flex flex-1 flex-col gap-1 p-2 text-xs">
                  <p className="truncate font-medium" title={m.originalName}>{m.alt || m.originalName || "Untitled"}</p>
                  <p className="text-[#6B7280]">{m.kind.toLowerCase()} · used {used}×</p>
                  {needsAlt ? <p className="inline-flex items-center gap-1 text-[#92400E]"><AlertTriangle aria-hidden className="size-3" />Needs alt text</p> : null}
                  <div className="mt-auto flex gap-1 pt-2">
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${m.originalName ?? m.id}`} onClick={() => setEditing(m)}><Pencil aria-hidden className="size-4" /></Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Delete ${m.originalName ?? m.id}`} onClick={() => setDeleting(m)}><Trash2 aria-hidden className="size-4 text-[#B91C1C]" /></Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing ? <MediaEditDialog media={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); invalidate(); }} /> : null}
      <AlertDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this file?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting && (deleting.usageCount ?? 0) > 0
                ? `This file is used in ${deleting.usageCount} place${(deleting.usageCount ?? 0) > 1 ? "s" : ""}${deleting.usage?.length ? ` (${deleting.usage.slice(0, 3).map((u) => `${u.entityType} ${u.field}`).join(", ")})` : ""}. Deleting it removes the image from those pages and products.`
                : "The file is not used anywhere. This cannot be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-[#B91C1C] text-white hover:bg-[#991B1B]" onClick={() => deleting && remove.mutate({ id: deleting.id, force: (deleting.usageCount ?? 0) > 0 })}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function MediaEditDialog({ media, onClose, onSaved }: { media: MediaRowDto; onClose: () => void; onSaved: () => void }) {
  const [alt, setAlt] = useState(media.alt ?? "");
  const [caption, setCaption] = useState(media.caption ?? "");
  const [title, setTitle] = useState(media.title ?? "");
  const save = useMutation({
    mutationFn: () => apiRequest(`/admin/media/${media.id}`, { method: "PATCH", body: { alt: alt.trim() || null, caption: caption.trim() || null, title: title.trim() || null } }),
    onSuccess: () => { toast.success("Saved"); onSaved(); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not save"),
  });
  const isImage = media.kind === "IMAGE" || media.kind === "SVG";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>Edit file</DialogTitle>
          <DialogDescription>{media.originalName ?? media.id} · {media.mimeType} · {Math.round((media.sizeBytes ?? 0) / 1024)} KB</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4 md:grid-cols-[200px_1fr]" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="relative aspect-[4/3] bg-[#F1F3F5]"><CmsImage media={media} sizes="200px" fit="contain" className="p-2" /></div>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="m-alt">Alt text{isImage ? "" : " (not needed for documents)"}</Label>
              <Textarea id="m-alt" rows={2} value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={300} />
              <p className="text-xs text-[#6B7280]">Describe what the image shows for screen readers. Leave empty only for decorative images.</p>
            </div>
            <div className="grid gap-1.5"><Label htmlFor="m-cap">Caption</Label><Input id="m-cap" className="h-9" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={500} /></div>
            <div className="grid gap-1.5"><Label htmlFor="m-title">Title (internal)</Label><Input id="m-title" className="h-9" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></div>
          </div>
          <DialogFooter className="md:col-span-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={save.isPending} disabled={save.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
