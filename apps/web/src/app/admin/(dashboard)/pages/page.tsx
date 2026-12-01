"use client";

import Link from "next/link";
import { LayoutList } from "lucide-react";
import { ResourceScreen, type ColumnDef, type FieldDef } from "@/components/admin/resource-screen";
import { toMediaValue } from "@/lib/admin/media-values";
import { Button } from "@/components/ui/button";

const columns: ColumnDef[] = [
  { key: "title", label: "Title" },
  { key: "slug", label: "Address", render: (r) => <code className="text-[13px]">/{String(r.slug)}</code> },
  { key: "template", label: "Template", render: (r) => String(r.template ?? "DEFAULT").toLowerCase() },
  { key: "blocks", label: "Sections", render: (r) => <Link href={`/admin/pages/${r.id}`} className="inline-flex"><Button variant="outline" size="sm"><LayoutList aria-hidden className="size-4" />Edit sections</Button></Link> },
];

const fields: FieldDef[] = [
  { key: "title", label: "Title", type: "text", required: true },
  { key: "slug", label: "Slug", type: "slug", required: true, help: "The address on the site. Reserved words such as products or contact cannot be used." },
  { key: "template", label: "Template", type: "select", defaultValue: "DEFAULT", options: [{ value: "DEFAULT", label: "Standard" }, { value: "LEGAL", label: "Legal text" }, { value: "LANDING", label: "Landing page" }] },
  { key: "heroTitle", label: "Heading", type: "text", nullable: true },
  { key: "heroSubtitle", label: "Intro text", type: "textarea", rows: 2, nullable: true },
  { key: "heroImageMediaId", label: "Header image", type: "media", mediaKind: "IMAGE" },
  { key: "showInSitemap", label: "Show in the sitemap", type: "checkbox", defaultValue: true },
];

/** Generic pages (plan 8.8): create, edit the header and SEO here; the sections are edited on the page's own screen. */
export default function PagesPage() {
  return (
    <ResourceScreen
      title="Pages" resource="pages" singular="page" columns={columns} fields={fields} emptyTitle="No pages yet"
      seo={{ basePath: "", entity: "Page" }} searchPlaceholder="Search pages"
      toForm={(r) => ({ ...r, heroImageMediaId: toMediaValue(r.heroImage), heroTitle: r.heroTitle ?? "", heroSubtitle: r.heroSubtitle ?? "" })}
      fromForm={(v) => ({
        title: v.title, slug: v.slug, template: v.template,
        heroTitle: (v.heroTitle as string) || null, heroSubtitle: (v.heroSubtitle as string) || null,
        heroImageMediaId: (v.heroImageMediaId as { id?: string } | null)?.id ?? null, showInSitemap: Boolean(v.showInSitemap),
      })}
    />
  );
}
