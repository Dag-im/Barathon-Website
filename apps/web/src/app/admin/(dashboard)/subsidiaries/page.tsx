"use client";

import { ResourceScreen, type ColumnDef, type FieldDef } from "@/components/admin/resource-screen";
import { toMediaValue } from "@/lib/admin/media-values";

const columns: ColumnDef[] = [
  { key: "name", label: "Name" },
  { key: "countryCode", label: "Country", render: (r) => String(r.countryCode ?? "") },
  { key: "regionNote", label: "Region", render: (r) => String(r.regionNote ?? "—") },
  { key: "kind", label: "Legal form" },
];

const fields: FieldDef[] = [
  { key: "name", label: "Name", type: "text", required: true },
  { key: "slug", label: "Slug", type: "slug", nullable: true },
  { key: "legalName", label: "Legal name", type: "text", nullable: true },
  { key: "kind", label: "Legal form", type: "select", required: true, defaultValue: "OTHER", options: [{ value: "LLC", label: "LLC" }, { value: "PLC", label: "PLC" }, { value: "OTHER", label: "Other" }] },
  { key: "countryCode", label: "Country code", type: "text", required: true, help: "Two letters, for example US or ET" },
  { key: "regionNote", label: "Region note", type: "text", nullable: true, help: "For example Florida, USA" },
  { key: "tagline", label: "Tagline", type: "text", nullable: true },
  { key: "introHtml", label: "Introduction", type: "html", required: true },
  { key: "bodyHtml", label: "Body", type: "html" },
  { key: "logoMediaId", label: "Logo", type: "media", mediaKind: "IMAGE" },
  { key: "imageMediaId", label: "Image", type: "media", mediaKind: "IMAGE" },
  { key: "websiteUrl", label: "Website", type: "url", nullable: true },
];

/**
 * Subsidiaries. Brand links and the bullet lists are shown on the public page and are kept when this form is saved.
 */
export default function SubsidiariesPage() {
  return (
    <ResourceScreen
      title="Subsidiaries" resource="subsidiaries" singular="subsidiary" columns={columns} fields={fields} emptyTitle="No subsidiaries yet"
      searchPlaceholder="Search subsidiaries" seo={{ basePath: "/about", entity: "Subsidiary" }}
      toForm={(r) => ({ ...r, logoMediaId: toMediaValue(r.logo), imageMediaId: toMediaValue(r.image), legalName: r.legalName ?? "", regionNote: r.regionNote ?? "", tagline: r.tagline ?? "", bodyHtml: r.bodyHtml ?? "", websiteUrl: r.websiteUrl ?? "" })}
      fromForm={(v) => ({
        name: v.name, ...(v.slug ? { slug: String(v.slug).trim().toLowerCase() } : {}), legalName: (v.legalName as string) || null, kind: v.kind, countryCode: String(v.countryCode ?? "").toUpperCase(),
        regionNote: (v.regionNote as string) || null, tagline: (v.tagline as string) || null, introHtml: v.introHtml, bodyHtml: (v.bodyHtml as string) || null,
        logoMediaId: (v.logoMediaId as { id?: string } | null)?.id ?? null, imageMediaId: (v.imageMediaId as { id?: string } | null)?.id ?? null,
        websiteUrl: (v.websiteUrl as string) || null,
      })}
    />
  );
}
