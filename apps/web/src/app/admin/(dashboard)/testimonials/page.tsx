"use client";

import { ResourceScreen, type ColumnDef, type FieldDef } from "@/components/admin/resource-screen";
import { toMediaValue } from "@/lib/admin/media-values";

const columns: ColumnDef[] = [
  { key: "personName", label: "Name" },
  { key: "companyName", label: "Company", render: (r) => String(r.companyName ?? "—") },
  { key: "rating", label: "Rating", render: (r) => (r.rating ? `${r.rating}/5` : "—") },
  { key: "quote", label: "Quote", render: (r) => String(r.quote ?? "").slice(0, 80) },
];

const fields: FieldDef[] = [
  { key: "quote", label: "Quote", type: "textarea", required: true, rows: 4 },
  { key: "personName", label: "Name", type: "text", required: true },
  { key: "personRole", label: "Role", type: "text", nullable: true },
  { key: "companyName", label: "Company", type: "text", nullable: true },
  { key: "rating", label: "Rating (1 to 5)", type: "number" },
  { key: "photoMediaId", label: "Photo", type: "media", mediaKind: "IMAGE" },
];

export default function TestimonialsPage() {
  return (
    <ResourceScreen
      title="Testimonials" resource="testimonials" singular="testimonial" columns={columns} fields={fields} emptyTitle="No testimonials yet"
      nameKey="personName"
      toForm={(r) => ({ ...r, photoMediaId: toMediaValue(r.photo), personRole: r.personRole ?? "", companyName: r.companyName ?? "", rating: r.rating ?? "" })}
      fromForm={(v) => ({
        quote: v.quote, personName: v.personName, personRole: (v.personRole as string) || null, companyName: (v.companyName as string) || null,
        rating: v.rating === "" || v.rating === null || v.rating === undefined ? null : Number(v.rating),
        photoMediaId: (v.photoMediaId as { id?: string } | null)?.id ?? null,
      })}
    />
  );
}
