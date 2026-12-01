"use client";

import { env } from "@/lib/env";
import { CSRF_COOKIES } from "@/lib/constants";
import { ApiError } from "./errors";
import type { MediaDto, Paginated } from "./types";

/**
 * Media library calls. Uploads use XMLHttpRequest so the browser reports progress (the admin needs it for large
 * videos). Requests go to the same-origin /api/v1 rewrite and send the CSRF header.
 */

export type MediaKindFilter = "IMAGE" | "SVG" | "ICON" | "DOCUMENT" | "VIDEO";
export type MediaRowDto = MediaDto & { originalName?: string; usageCount?: number; usage?: { entityType: string; entityId: string; field: string }[]; folderId?: string | null; visibility?: string; title?: string | null };

export interface UploadOptions {
  alt?: string;
  title?: string;
  caption?: string;
  intent?: "IMAGE" | "ICON" | "DOCUMENT" | "VIDEO";
  visibility?: "PUBLIC" | "PRIVATE";
  onProgress?: (fraction: number) => void;
}

export interface UploadResultItem { ok: boolean; file: string; media?: MediaRowDto; error?: { message: string; code: string }; duplicates?: string[] }

function csrf(): string {
  if (typeof document === "undefined") return "";
  for (const name of CSRF_COOKIES) {
    const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
    if (hit) return decodeURIComponent(hit.slice(name.length + 1));
  }
  return "";
}

export function uploadMedia(files: File[], opts: UploadOptions = {}): Promise<UploadResultItem[]> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    for (const f of files) form.append("file", f, f.name);
    if (opts.alt) form.append("alt", opts.alt);
    if (opts.title) form.append("title", opts.title);
    if (opts.caption) form.append("caption", opts.caption);
    if (opts.intent) form.append("intent", opts.intent);
    if (opts.visibility) form.append("visibility", opts.visibility);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${env.apiBasePath}/admin/media`);
    xhr.withCredentials = true;
    xhr.setRequestHeader("X-CSRF-Token", csrf());
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) opts.onProgress?.(e.loaded / e.total); };
    xhr.onload = () => {
      let body: unknown = null;
      try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(((body as { data?: UploadResultItem[] })?.data ?? []));
      } else {
        const b = (body ?? {}) as { code?: string; message?: string; details?: ApiError["details"] };
        reject(new ApiError(xhr.status, b.code ?? "UPLOAD_FAILED", b.message ?? "Upload failed", b.details ?? []));
      }
    };
    xhr.onerror = () => reject(new ApiError(0, "NETWORK", "The upload did not reach the server"));
    xhr.send(form);
  });
}

export async function deleteMedia(id: string, force = false): Promise<void> {
  const res = await fetch(`${env.apiBasePath}/admin/media/${id}${force ? "?force=true" : ""}`, {
    method: "DELETE",
    credentials: "include",
    headers: { "X-CSRF-Token": csrf() },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
    throw new ApiError(res.status, body.code ?? "DELETE_FAILED", body.message ?? "Delete failed");
  }
}

export const mediaSearchPath = (q: { page?: number; pageSize?: number; q?: string; kind?: MediaKindFilter; unused?: boolean }) => {
  const p = new URLSearchParams();
  p.set("page", String(q.page ?? 1));
  p.set("pageSize", String(q.pageSize ?? 24));
  if (q.q) p.set("q", q.q);
  if (q.kind) p.set("kind", q.kind);
  if (q.unused) p.set("unused", "true");
  return `/admin/media?${p.toString()}`;
};

export type MediaPage = Paginated<MediaRowDto>;

/** Multipart POST with upload progress (used for video uploads). Resolves with the parsed JSON body. */
export function postForm<T>(path: string, form: FormData, onProgress?: (fraction: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${env.apiBasePath}${path}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader("X-CSRF-Token", csrf());
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => {
      let body: unknown = null;
      try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T);
      else {
        const b = (body ?? {}) as { code?: string; message?: string; details?: ApiError["details"] };
        reject(new ApiError(xhr.status, b.code ?? "UPLOAD_FAILED", b.message ?? "Upload failed", b.details ?? []));
      }
    };
    xhr.onerror = () => reject(new ApiError(0, "NETWORK", "The upload did not reach the server"));
    xhr.send(form);
  });
}
