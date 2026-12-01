"use client";

import { ResourceScreen, type ColumnDef } from "@/components/admin/resource-screen";
import { ProductForm } from "@/components/admin/forms/product-form";

const columns: ColumnDef[] = [
  { key: "title", label: "Title" },
  { key: "brand", label: "Brand", render: (r) => String((r.brand as { name?: string } | null)?.name ?? "—") },
  { key: "category", label: "Category", render: (r) => String((r.category as { name?: string } | null)?.name ?? "—") },
  { key: "countryName", label: "Origin", render: (r) => String(r.countryName ?? "—") },
  { key: "isFeatured", label: "Featured", render: (r) => (r.isFeatured ? "Yes" : "No") },
];

/** Products (plan 8.10). Uses the real API fields: brandId, categoryId, countryCode and countryName. Videos are linked from the Videos module. */
export default function ProductsPage() {
  return (
    <ResourceScreen
      title="Products" resource="products" singular="product" columns={columns} fields={[]} emptyTitle="No products found"
      searchPlaceholder="Search products"
      renderForm={({ row, onClose, onSaved }) => <ProductForm row={row} onClose={onClose} onSaved={onSaved} />}
    />
  );
}
