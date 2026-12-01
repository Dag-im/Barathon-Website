"use client";

import { ResourceScreen, type ColumnDef, type FieldDef } from "@/components/admin/resource-screen";
import { toMediaValue } from "@/lib/admin/media-values";

const lines = (v: unknown): string[] => String(v ?? "").split("\n").map((x) => x.trim()).filter(Boolean);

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
  { key: "processText", label: "Process steps (one per line, \"Title – description\")", type: "list", rows: 4 },
  { key: "faqsText", label: "Questions (one per line, \"Question – answer\")", type: "list", rows: 4 },
  { key: "relatedBrandIds", label: "Related brands (ids, one per line)", type: "list", rows: 2 },
  { key: "relatedProductIds", label: "Related products (ids, one per line)", type: "list", rows: 2 },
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
        processText: ((r.process as { title: string; text: string }[] | undefined) ?? []).map((p) => `${p.title} – ${p.text}`).join("\n"),
        faqsText: ((r.faqs as { question: string; answerHtml: string }[] | undefined) ?? []).map((f) => `${f.question} – ${f.answerHtml.replace(/<[^>]+>/g, "")}`).join("\n"),
        relatedBrandIds: ((r.relatedBrands as { id: string }[] | undefined) ?? []).map((b) => b.id).join("\n"),
        relatedProductIds: ((r.relatedProducts as { id: string }[] | undefined) ?? []).map((p) => p.id).join("\n"),
      })}
      fromForm={(v) => ({
        title: v.title, ...(v.slug ? { slug: String(v.slug).trim().toLowerCase() } : {}), shortDescription: v.shortDescription,
        imageMediaId: (v.imageMediaId as { id?: string } | null)?.id ?? null,
        bodyHtml: v.bodyHtml || null, ctaLabel: v.ctaLabel || null, ctaHref: v.ctaHref || null, iconName: v.iconName || null,
        features: String(v.featuresText ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
          const m = l.match(/^(.*?)\s+[–-]\s+(.*)$/);
          return { title: (m?.[1] ?? l).slice(0, 200), description: m?.[2] ?? null };
        }),
        process: String(v.processText ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
          const m = l.match(/^(.*?)\s+[–-]\s+(.*)$/);
          return { title: (m?.[1] ?? l).slice(0, 200), text: (m?.[2] ?? l).slice(0, 1000) };
        }),
        faqs: String(v.faqsText ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
          const m = l.match(/^(.*?)\s+[–-]\s+(.*)$/);
          return { question: (m?.[1] ?? l).slice(0, 300), answerHtml: `<p>${(m?.[2] ?? l).replace(/[<>]/g, "")}</p>` };
        }),
        relatedBrandIds: lines(v.relatedBrandIds),
        relatedProductIds: lines(v.relatedProductIds),
      })}
    />
  );
}
