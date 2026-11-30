"use client";

import { ResourceScreen, type ColumnDef, type FieldDef } from "@/components/admin/resource-screen";
import { toMediaValue } from "@/lib/admin/media-values";

const columns: ColumnDef[] = [
  { key: "title", label: "Title" },
  { key: "category", label: "Category", render: (r) => String((r.category as { name?: string } | null)?.name ?? "—") },
  { key: "publishedAt", label: "Published", render: (r) => (r.publishedAt ? new Date(String(r.publishedAt)).toLocaleDateString() : "—") },
];

const fields: FieldDef[] = [
  { key: "title", label: "Title", type: "text", required: true },
  { key: "slug", label: "Slug", type: "slug", nullable: true },
  { key: "excerpt", label: "Summary", type: "textarea", required: true, rows: 2 },
  { key: "coverMediaId", label: "Cover image", type: "media", mediaKind: "IMAGE" },
  { key: "categoryId", label: "Category", type: "relation", relation: { resource: "post-categories", labelKey: "name" } },
  { key: "authorName", label: "Author", type: "text", nullable: true },
  { key: "tags", label: "Tags (comma separated)", type: "tags" },
  { key: "bodyHtml", label: "Article", type: "html", required: true },
];

/** News posts. Title, excerpt, body and cover are required by the API for publishing. */
export default function NewsPage() {
  return (
    <ResourceScreen
      title="News" resource="posts" singular="article" columns={columns} fields={fields} emptyTitle="No news yet"
      searchPlaceholder="Search news" seo={{ basePath: "/news", entity: "Article" }}
      toForm={(r) => ({
        ...r,
        coverMediaId: toMediaValue(r.cover),
        categoryId: (r.category as { id?: string } | null)?.id ?? null,
        authorName: r.authorName ?? "",
        tags: ((r.tags as { name?: string }[] | undefined) ?? []).map((t) => t.name ?? ""),
        bodyHtml: r.bodyHtml ?? "",
      })}
      fromForm={(v) => ({
        title: v.title, ...(v.slug ? { slug: String(v.slug).trim().toLowerCase() } : {}), excerpt: v.excerpt, bodyHtml: v.bodyHtml,
        coverMediaId: (v.coverMediaId as { id?: string } | null)?.id ?? null,
        categoryId: (v.categoryId as string) || null, authorName: (v.authorName as string) || null,
        tags: String(v.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean),
      })}
    />
  );
}
