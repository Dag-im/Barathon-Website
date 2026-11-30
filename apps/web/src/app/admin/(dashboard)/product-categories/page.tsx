"use client";

import { ResourceScreen, type ColumnDef, type FieldDef } from "@/components/admin/resource-screen";
import { toMediaValue } from "@/lib/admin/media-values";

const columns: ColumnDef[] = [
  { key: "name", label: "Name" },
  { key: "slug", label: "Slug" },
  { key: "productCount", label: "Products", render: (r) => String(r.productCount ?? 0) },
];

const fields: FieldDef[] = [
  { key: "name", label: "Name", type: "text", required: true },
  { key: "slug", label: "Slug", type: "slug", nullable: true },
  { key: "description", label: "Description", type: "textarea", rows: 3, nullable: true },
  { key: "parentId", label: "Parent category", type: "relation", relation: { resource: "product-categories", labelKey: "name" }, help: "Leave empty for a top-level category." },
  { key: "imageMediaId", label: "Image", type: "media", mediaKind: "IMAGE" },
];

/** Product categories. Products reference them by categoryId. */
export default function CategoriesPage() {
  return (
    <ResourceScreen
      title="Product categories" resource="product-categories" singular="category" columns={columns} fields={fields} emptyTitle="No categories yet"
      searchPlaceholder="Search categories" seo={{ basePath: "/products/category", entity: "Category" }}
      toForm={(r) => ({ ...r, imageMediaId: toMediaValue(r.image), description: r.description ?? "" })}
    />
  );
}
