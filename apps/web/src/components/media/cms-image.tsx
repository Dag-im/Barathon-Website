import type { MediaDto } from "@/lib/api/types";
import { ImagePlaceholder } from "./image-placeholder";
import { cn } from "@/lib/utils";

/**
 * Renders a CMS media object, or the placeholder when it is absent.
 *
 * The image is not passed to next/image. The API generates responsive AVIF and WebP variants (w320 to w1920) and returns
 * their public URLs in `srcset`, so the browser chooses the size from `sizes` and the URLs it already has. Every media
 * request therefore goes straight to /media (the Caddy route in Docker and on the VPS, or the web /media route in dev),
 * and never to /_next/image. The optimiser runs inside the web container and cannot reach the public URL from there.
 * SVG files and media without variants use the original file. `sizes` is required so the browser picks a correct source.
 */
export function CmsImage({
  media, sizes, alt, priority = false, fill = true, className, fit = "cover", caption, variant = "product", tone = "light", width, height,
}: {
  media: MediaDto | null | undefined;
  sizes: string;
  alt?: string;
  priority?: boolean;
  fill?: boolean;
  className?: string;
  fit?: "cover" | "contain";
  caption?: string;
  variant?: "product" | "logo" | "generic";
  tone?: "light" | "navy";
  width?: number;
  height?: number;
}) {
  if (!media) return <div className={cn("relative size-full", className)}><ImagePlaceholder variant={variant} caption={caption} tone={tone} /></div>;
  const isSvg = media.mimeType === "image/svg+xml" || media.url.endsWith(".svg");
  const style = media.focal ? { objectPosition: `${media.focal.x * 100}% ${media.focal.y * 100}%` } : undefined;
  const sources = isSvg
    ? []
    : [
        media.srcset?.avif ? { type: "image/avif", srcSet: media.srcset.avif } : null,
        media.srcset?.webp ? { type: "image/webp", srcSet: media.srcset.webp } : null,
      ].filter((s): s is { type: string; srcSet: string } => s !== null);
  const intrinsicWidth = width ?? media.width ?? 1200;
  const intrinsicHeight = height ?? media.height ?? 900;
  const img = (
    <img
      src={media.url}
      alt={alt ?? media.alt ?? ""}
      width={fill ? media.width ?? undefined : intrinsicWidth}
      height={fill ? media.height ?? undefined : intrinsicHeight}
      sizes={sources.length ? sizes : undefined}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      className={cn(
        fill ? "absolute inset-0 size-full" : "h-auto max-w-full",
        fit === "contain" ? "object-contain" : "object-cover",
        className,
      )}
      style={style}
    />
  );
  if (!sources.length) return img;
  return (
    <picture className={fill ? undefined : "block"}>
      {sources.map((s) => <source key={s.type} type={s.type} srcSet={s.srcSet} sizes={sizes} />)}
      {img}
    </picture>
  );
}
