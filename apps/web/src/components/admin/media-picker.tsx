"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Search, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { uploadMedia, mediaSearchPath, type MediaKindFilter, type MediaPage, type MediaRowDto } from "@/lib/api/media";
import { CmsImage } from "@/components/media/cms-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * Media picker used by every image or document field in the admin. Shows the current choice, opens the library in a
 * dialog (search, kind filter, upload with progress and alt text) and returns the media id plus the media object.
 */
export interface MediaValue { id: string; url: string; alt: string | null; kind: string; mimeType?: string; width?: number | null; height?: number | null; sizeBytes?: number }

export function MediaField({
  label, value, onChange, kind, help, required, error,
}: {
  label: string;
  value: MediaValue | null | undefined;
  onChange: (v: MediaValue | null) => void;
  kind?: MediaKindFilter;
  help?: string;
  required?: boolean;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium leading-none">{label}{required ? <span className="text-[#B91C1C]" aria-hidden> *</span> : null}</span>
      <div className="flex items-start gap-3">
        <div className="relative size-24 shrink-0 overflow-hidden border border-[#D1D5DB] bg-[#F8F9FA]">
          {value ? <CmsImage media={value as unknown as Parameters<typeof CmsImage>[0]["media"]} sizes="96px" fit="contain" className="p-1" caption={label} /> : <span className="grid size-full place-items-center text-xs text-[#6B7280]">No file</span>}
        </div>
        <div className="flex flex-col gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}><ImagePlus aria-hidden className="size-4" />{value ? "Change" : "Choose"}</Button>
          {value ? <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}><X aria-hidden className="size-4" />Remove</Button> : null}
          {value && !value.alt && kind !== "DOCUMENT" ? <span className="text-xs text-[#92400E]">Add alt text in the media library</span> : null}
        </div>
      </div>
      {help ? <p className="text-xs text-[#6B7280]">{help}</p> : null}
      {error ? <p role="alert" className="text-xs text-[#B91C1C]">{error}</p> : null}
      <MediaPickerDialog open={open} onOpenChange={setOpen} kind={kind} onPick={(m) => { onChange(m); setOpen(false); }} />
    </div>
  );
}

export function MediaPickerDialog({ open, onOpenChange, onPick, kind }: { open: boolean; onOpenChange: (o: boolean) => void; onPick: (m: MediaValue) => void; kind?: MediaKindFilter }) {
  const [q, setQ] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [alt, setAlt] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["admin", "media-picker", q, kind ?? "ALL"],
    queryFn: () => apiRequest<MediaPage>(mediaSearchPath({ q, kind, pageSize: 48 })),
    enabled: open,
  });
  const upload = useMutation({
    mutationFn: (files: File[]) => uploadMedia(files, { alt: alt || undefined, onProgress: setProgress, intent: kind === "DOCUMENT" ? "DOCUMENT" : kind === "VIDEO" ? "VIDEO" : kind === "ICON" ? "ICON" : "IMAGE" }),
    onSuccess: (results) => {
      setProgress(null);
      const failed = results.filter((r) => !r.ok);
      if (failed.length) toast.error(failed[0]?.error?.message ?? "Some files were rejected");
      const ok = results.find((r) => r.ok && r.media);
      if (ok?.media) { toast.success("Uploaded"); onPick(toValue(ok.media)); }
      qc.invalidateQueries({ queryKey: ["admin", "media"] });
    },
    onError: (e) => { setProgress(null); toast.error(e instanceof ApiError ? e.message : "Upload failed"); },
  });
  const items = list.data?.data ?? [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[860px]">
        <DialogHeader>
          <DialogTitle>Choose from the media library</DialogTitle>
          <DialogDescription>Pick an existing file or upload a new one. Images need alt text.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="media-q">Search</Label>
            <div className="relative"><Search aria-hidden className="pointer-events-none absolute start-2 top-2.5 size-4 text-[#6B7280]" /><Input id="media-q" className="h-9 w-56 ps-8" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="media-alt">Alt text for new uploads</Label>
            <Input id="media-alt" className="h-9 w-64" value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Describe the image" />
          </div>
          <input ref={fileRef} type="file" className="sr-only" aria-label="Upload file" accept={kind === "DOCUMENT" ? "application/pdf" : kind === "VIDEO" ? "video/mp4,video/webm" : "image/*"} onChange={(e) => { const f = Array.from(e.target.files ?? []); if (f.length) upload.mutate(f); e.target.value = ""; }} />
          <Button type="button" variant="accent" size="sm" onClick={() => fileRef.current?.click()} disabled={upload.isPending} className="h-9"><Upload aria-hidden className="size-4" />Upload</Button>
        </div>
        {progress !== null ? (
          <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Upload progress" className="h-2 w-full bg-[#E5E7EB]"><div className="h-2 bg-[#2F447D]" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
        ) : null}
        {list.isPending ? <div className="h-32 animate-pulse bg-[#E5E7EB]" aria-busy="true" /> : items.length === 0 ? <p className="py-10 text-center text-[#4B5563]">No files yet. Upload one to get started.</p> : (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {items.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => onPick(toValue(m))} className={cn("group block w-full border border-[#E5E7EB] bg-white text-left hover:border-[#2F447D]")} aria-label={`Use ${m.alt || m.originalName || m.id}`}>
                  <span className="relative block aspect-[4/3] bg-[#F1F3F5]"><CmsImage media={m} sizes="200px" fit="contain" className="p-1" /></span>
                  <span className="block truncate px-2 py-1.5 text-xs text-[#374151]">{m.alt || m.originalName || "Untitled"}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function toValue(m: MediaRowDto): MediaValue {
  return { id: m.id, url: m.url, alt: m.alt, kind: m.kind, mimeType: m.mimeType, width: m.width, height: m.height, sizeBytes: m.sizeBytes };
}
