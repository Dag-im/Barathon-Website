import { getVideos } from "@/lib/api/public";
import { absoluteUrl } from "@/lib/seo/urls";
import { env } from "@/lib/env";
import { youtubeThumb } from "@/lib/utils/youtube";
import type { VideoDto } from "@/lib/api/types";

export const dynamic = "force-dynamic";

const NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"';
/** Characters XML 1.0 does not allow are removed, the rest is escaped. */
const esc = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** W3C datetime of the publication date (publishedAt, createdAt, then the VideoObject uploadDate). Undefined when none. */
function publicationDate(v: Pick<VideoDto, "publishedAt" | "createdAt" | "jsonLd">): string | undefined {
  // The API's own VideoObject carries the same publish date as uploadDate, used when the list has no explicit field.
  const uploadDate = typeof v.jsonLd?.uploadDate === "string" ? v.jsonLd.uploadDate : null;
  for (const raw of [v.publishedAt, v.createdAt, uploadDate]) {
    if (!raw) continue;
    const t = Date.parse(raw);
    if (!Number.isNaN(t)) return new Date(t).toISOString();
  }
  return undefined;
}

async function allPublishedVideos(): Promise<VideoDto[]> {
  const first = await getVideos({ pageSize: 48 });
  const out = [...first.data];
  const pages = Math.min(first.meta.totalPages, 10);
  for (let page = 2; page <= pages; page++) {
    const next = await getVideos({ pageSize: 48, page });
    out.push(...next.data);
  }
  return out;
}

/**
 * Video sitemap (amendment A6, defect F2). Each entry has the required video children (thumbnail, title, description and
 * a player or content location). The publication date is omitted when the API gives none. If the API cannot be read the
 * response is a 503, never an empty sitemap.
 */
export async function GET() {
  let videos: VideoDto[];
  try {
    videos = await allPublishedVideos();
  } catch {
    return new Response("Video sitemap is temporarily unavailable.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "60" },
    });
  }
  const entries: string[] = [];
  if (env.enableIndexing) {
    for (const v of videos) {
      const isYoutube = v.sourceType === "YOUTUBE";
      if (isYoutube ? !v.youtubeId : !v.mediaUrl) continue;
      const thumb = v.posterUrl ?? v.thumbnailUrl ?? (isYoutube && v.youtubeId ? youtubeThumb(v.youtubeId) : null);
      if (!thumb) continue;
      const title = clip(v.title.trim() || "Video", 100);
      const description = clip((v.description ?? "").trim() || title, 2048);
      const page = v.brand ? absoluteUrl(`/brands/${v.brand.slug}`) : v.product ? absoluteUrl(`/products/${v.product.slug}`) : absoluteUrl("/");
      const location = isYoutube
        ? `<video:player_loc>${esc(`https://www.youtube-nocookie.com/embed/${v.youtubeId}`)}</video:player_loc>`
        : `<video:content_loc>${esc(absoluteUrl(v.mediaUrl as string))}</video:content_loc>`;
      const published = publicationDate(v);
      entries.push(
        `<url><loc>${esc(page)}</loc><video:video>` +
          `<video:thumbnail_loc>${esc(thumb.startsWith("/") ? absoluteUrl(thumb) : thumb)}</video:thumbnail_loc>` +
          `<video:title>${esc(title)}</video:title>` +
          `<video:description>${esc(description)}</video:description>` +
          `${location}` +
          `${published ? `<video:publication_date>${published}</video:publication_date>` : ""}` +
          `</video:video></url>`,
      );
    }
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset ${NS}>${entries.join("")}</urlset>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=300, stale-while-revalidate=300" } });
}
