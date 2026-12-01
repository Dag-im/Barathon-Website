import type { MediaValue } from "@/components/admin/media-picker";

/** Converts an API MediaDto (or null) into the picker value used by admin forms. */
export function toMediaValue(m: unknown): MediaValue | null {
  const x = m as { id?: string; url?: string; alt?: string | null; kind?: string; mimeType?: string; width?: number | null; height?: number | null; sizeBytes?: number } | null | undefined;
  if (!x?.id || !x.url) return null;
  return { id: x.id, url: x.url, alt: x.alt ?? null, kind: x.kind ?? "IMAGE", mimeType: x.mimeType, width: x.width, height: x.height, sizeBytes: x.sizeBytes };
}
