"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { CmsImage } from "@/components/media/cms-image";
import { ImagePlaceholder } from "@/components/media/image-placeholder";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { MediaDto } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export type GalleryItem = { id: string; media: MediaDto; caption: string | null };

/**
 * Product gallery (defect gap: cover-only before). Shows the hero plus gallery images with thumbnails,
 * keyboard arrows and a lightbox. Renders the plate placeholder when there are no images.
 */
export function ProductGallery({ items, title }: { items: GalleryItem[]; title: string }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const count = items.length;
  if (!count || !items[0]) {
    // No image yet: the ring placeholder in the same 4:3 frame the gallery uses (defect N16).
    return (
      <div className="relative aspect-[4/3] overflow-hidden border border-[#E5E7EB] bg-white">
        <ImagePlaceholder variant="product" caption={title} />
      </div>
    );
  }
  const current = items[Math.min(index, count - 1)] ?? items[0]!;
  const go = (n: number) => setIndex((n + count) % count);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") go(index + 1);
    if (e.key === "ArrowLeft") go(index - 1);
  };

  return (
    <div className="space-y-4">
      <div className="relative aspect-[4/3] overflow-hidden border border-[#E5E7EB] bg-white" onKeyDown={onKey} role="group" aria-roledescription="carousel" aria-label={`${title} images`}>
        <CmsImage media={current.media} alt={current.media.alt ?? title} sizes="(min-width:1024px) 58vw, 100vw" priority={index === 0} fit="contain" className="p-8" caption={title} />
        {count > 1 ? (
          <>
            <button type="button" onClick={() => go(index - 1)} aria-label="Previous image" className="absolute start-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center bg-white/90 text-[#111827] shadow hover:bg-white">
              <ChevronLeft aria-hidden className="size-5" />
            </button>
            <button type="button" onClick={() => go(index + 1)} aria-label="Next image" className="absolute end-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center bg-white/90 text-[#111827] shadow hover:bg-white">
              <ChevronRight aria-hidden className="size-5" />
            </button>
          </>
        ) : null}
        <button type="button" onClick={() => setOpen(true)} aria-label="Enlarge image" className="absolute end-2 top-2 grid size-9 place-items-center bg-white/90 text-[#111827] shadow hover:bg-white">
          <Maximize2 aria-hidden className="size-4" />
        </button>
        <span className="absolute bottom-2 start-2 bg-white/90 px-2 py-0.5 text-xs text-[#374151]" aria-live="polite">{index + 1} / {count}</span>
      </div>
      {count > 1 ? (
        <ul className="grid grid-cols-5 gap-2 sm:grid-cols-6" aria-label="Thumbnails">
          {items.map((it, i) => (
            <li key={it.id}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show image ${i + 1}`}
                aria-current={i === index ? "true" : undefined}
                className={cn("relative aspect-square w-full overflow-hidden border bg-white", i === index ? "border-[#2F447D] ring-1 ring-[#2F447D]" : "border-[#E5E7EB] hover:border-[#9CA3AF]")}
              >
                <CmsImage media={it.media} sizes="120px" fit="contain" className="p-1" caption={title} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[min(95vw,1000px)] bg-white p-4">
          <DialogTitle className="sr-only">{title} image {index + 1}</DialogTitle>
          <div className="relative aspect-[4/3] w-full">
            <CmsImage media={current.media} alt={current.media.alt ?? title} sizes="95vw" fit="contain" className="p-4" caption={title} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
