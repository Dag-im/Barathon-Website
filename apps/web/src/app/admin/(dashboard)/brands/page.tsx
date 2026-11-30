"use client";

import { ResourceScreen, type ColumnDef, type FieldDef } from "@/components/admin/resource-screen";
import type { MediaValue } from "@/components/admin/media-picker";
import { toMediaValue } from "@/lib/admin/media-values";

const columns: ColumnDef[] = [
  { key: "name", label: "Name" },
  { key: "kind", label: "Type", render: (r) => (r.kind === "PRINCIPAL" ? "Principal" : "Partner") },
  { key: "countryName", label: "Country", render: (r) => String(r.countryName ?? "—") },
  { key: "isFeatured", label: "Featured", render: (r) => (r.isFeatured ? "Yes" : "No") },
];

/** Brands (D5). Uses the API fields kind, countryName, countryCode and city. The logo and hero are chosen from the media library. */
const fields: FieldDef[] = [
  { key: "name", label: "Name", type: "text", required: true },
  { key: "slug", label: "Slug", type: "slug", nullable: true, help: "Changing a published slug creates a redirect." },
  { key: "kind", label: "Type", type: "select", required: true, options: [{ value: "PRINCIPAL", label: "Principal brand (we are the distributor)" }, { value: "PARTNER", label: "Partner brand" }] },
  { key: "shortDescription", label: "Short description", type: "textarea", required: true, rows: 2 },
  { key: "countryName", label: "Country", type: "text", nullable: true },
  { key: "countryCode", label: "Country code", type: "text", nullable: true, help: "Two letters, for example JP" },
  { key: "city", label: "City", type: "text", nullable: true },
  { key: "websiteUrl", label: "Website", type: "url", nullable: true },
  { key: "logoMediaId", label: "Logo", type: "media", mediaKind: "IMAGE" },
  { key: "logoDarkMediaId", label: "Logo for dark backgrounds", type: "media", mediaKind: "IMAGE" },
  { key: "heroImageMediaId", label: "Hero image", type: "media", mediaKind: "IMAGE" },
  { key: "descriptionHtml", label: "Description", type: "html" },
  { key: "isFeatured", label: "Featured", type: "checkbox" },
  { key: "showInMarquee", label: "Show in the brands marquee", type: "checkbox" },
];

export default function BrandsPage() {
  return (
    <ResourceScreen
      title="Brands" resource="brands" singular="brand" columns={columns} fields={fields} emptyTitle="No brands found"
      searchPlaceholder="Search brands" nameKey="name"
      seo={{ basePath: "/brands", entity: "Brand" }}
      toForm={(r) => ({
        ...r,
        logoMediaId: toMediaValue(r.logo),
        logoDarkMediaId: toMediaValue(r.logoDark),
        heroImageMediaId: toMediaValue(r.heroImage),
        countryName: r.countryName ?? "",
        countryCode: r.countryCode ?? "",
        city: r.city ?? "",
        websiteUrl: r.websiteUrl ?? "",
        descriptionHtml: r.descriptionHtml ?? "",
      }) as unknown as Record<string, unknown> as Record<string, unknown> & { logoMediaId: MediaValue | null }}
    />
  );
}
