"use client";

import { ResourceScreen, type ColumnDef, type FieldDef } from "@/components/admin/resource-screen";
import { toMediaValue } from "@/lib/admin/media-values";

const columns: ColumnDef[] = [
  { key: "title", label: "Title" },
  { key: "features", label: "Features", render: (r) => String((r.features as unknown[] | undefined)?.length ?? 0) },
];

const fields: FieldDef[] = [
  { key: "title", label: "Title", type: "text", required: true },
  { key: "slug", label: "Slug", type: "slug", nullable: true },
  { key: "shortDescription", label: "Short description", type: "textarea", required: true, rows: 2 },
  { key: "imageMediaId", label: "Image", type: "media", mediaKind: "IMAGE" },
  { key: "bodyHtml", label: "Body", type: "html" },
  { key: "ctaLabel", label: "Button label", type: "text", nullable: true },
  { key: "ctaHref", label: "Button link", type: "text", nullable: true, help: "For example /contact" },
  { key: "iconName", label: "Icon name", type: "text", nullable: true },
  { key: "featuresText", label: "What is included (one per line, \"Title – description\")", type: "list", rows: 6 },
];

/** Services (plan 8.11). Features are edited one per line; the dash separates the title and the description. */
export default function ServicesPage() {
  return (
    <ResourceScreen
      title="Services" resource="services" singular="service" columns={columns} fields={fields} emptyTitle="No services found"
      searchPlaceholder="Search services" seo={{ basePath: "/services", entity: "Service" }}
      toForm={(r) => ({
        ...r,
        imageMediaId: toMediaValue(r.image),
        bodyHtml: r.bodyHtml ?? "",
        ctaLabel: r.ctaLabel ?? "",
        ctaHref: r.ctaHref ?? "",
        iconName: r.iconName ?? "",
        featuresText: ((r.features as { title: string; description: string | null }[] | undefined) ?? [])
          .map((f) => (f.description ? `${f.title} – ${f.description}` : f.title)).join("\n"),
      })}
      fromForm={(v) => ({
        title: v.title, slug: v.slug || null, shortDescription: v.shortDescription,
        imageMediaId: (v.imageMediaId as { id?: string } | null)?.id ?? null,
        bodyHtml: v.bodyHtml || null, ctaLabel: v.ctaLabel || null, ctaHref: v.ctaHref || null, iconName: v.iconName || null,
        features: String(v.featuresText ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
          const m = l.match(/^(.*?)\s+[–-]\s+(.*)$/);
          return { title: (m?.[1] ?? l).slice(0, 200), description: m?.[2] ?? null };
        }),
      })}
    />
  );
}
