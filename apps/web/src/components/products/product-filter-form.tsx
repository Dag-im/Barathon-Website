"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { ProductListResponse } from "@/lib/api/types";

const SORTS = [
  { value: "order", label: "Featured first" },
  { value: "title", label: "Name A to Z" },
  { value: "-title", label: "Name Z to A" },
  { value: "-publishedAt", label: "Newest first" },
] as const;

const FILTER_KEYS = ["q", "country", "category", "brand"] as const;
const selectClass = "h-11 w-full border border-[#878F9D] bg-white px-3.5 text-[16px] text-[#111827]";

/**
 * Filter bar as a plain GET form (works without JS; filters live in the URL). On phones the same form opens in a
 * Sheet from a Filters button (defect N18). Filtered results are noindex (plan 5.8).
 */
export function ProductFilterForm({ facets, values, total }: { facets: ProductListResponse["facets"]; values: Record<string, string>; total: number }) {
  const [open, setOpen] = useState(false);
  const uid = useId();
  const active = FILTER_KEYS.filter((k) => values[k]).map((k) => [k, values[k]] as const);
  const sortOptions = SORTS.some((s) => s.value === values.sort) ? values.sort : "order";

  const form = (prefix: string) => (
    <form method="get" action="/products" role="search" className="grid gap-3 md:grid-cols-12 md:items-end">
      <label htmlFor={`${prefix}-q`} className="md:col-span-3">
        <span className="mb-1.5 block text-sm font-medium">Search</span>
        <input id={`${prefix}-q`} name="q" defaultValue={values.q} placeholder="Model, part or keyword" className={selectClass} autoComplete="off" minLength={2} maxLength={80} />
      </label>
      <label htmlFor={`${prefix}-country`} className="md:col-span-2">
        <span className="mb-1.5 block text-sm font-medium">Country</span>
        <select id={`${prefix}-country`} name="country" defaultValue={values.country} className={selectClass}>
          <option value="">All countries</option>
          {facets.countries.map((c) => <option key={c.code} value={c.code}>{c.name} ({c.count})</option>)}
        </select>
      </label>
      <label htmlFor={`${prefix}-category`} className="md:col-span-2">
        <span className="mb-1.5 block text-sm font-medium">Category</span>
        <select id={`${prefix}-category`} name="category" defaultValue={values.category} className={selectClass}>
          <option value="">All categories</option>
          {facets.categories.map((c) => <option key={c.slug} value={c.slug}>{c.name} ({c.count})</option>)}
        </select>
      </label>
      <label htmlFor={`${prefix}-brand`} className="md:col-span-2">
        <span className="mb-1.5 block text-sm font-medium">Brand</span>
        <select id={`${prefix}-brand`} name="brand" defaultValue={values.brand} className={selectClass}>
          <option value="">All brands</option>
          {facets.brands.map((b) => <option key={b.slug} value={b.slug}>{b.name} ({b.count})</option>)}
        </select>
      </label>
      <label htmlFor={`${prefix}-sort`} className="md:col-span-2">
        <span className="mb-1.5 block text-sm font-medium">Sort</span>
        <select id={`${prefix}-sort`} name="sort" defaultValue={sortOptions} className={selectClass}>
          {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </label>
      <div className="md:col-span-1">
        <Button type="submit" className="h-11 w-full">Apply</Button>
      </div>
    </form>
  );

  return (
    <div className="sticky top-16 z-20 -mx-4 border-y border-[#E5E7EB] bg-white/96 px-4 py-4 sm:-mx-8 sm:px-8 lg:top-20 lg:-mx-10 lg:px-10">
      <div className="flex items-center justify-between gap-3 md:hidden">
        <span aria-live="polite" className="text-[#4B5563]">{total} {total === 1 ? "product" : "products"}</span>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button type="button" variant="outline" className="min-h-11 min-w-11" aria-controls={`${uid}-sheet`}>
              <SlidersHorizontal aria-hidden className="size-4" /> Filters{active.length ? ` (${active.length})` : ""}
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" id={`${uid}-sheet`} className="max-h-[88dvh] overflow-y-auto">
            <SheetHeader>
              <SheetTitle>Filter products</SheetTitle>
              <SheetDescription>Choose a country, category, brand or search term, then apply.</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-6">{form("sheet")}</div>
          </SheetContent>
        </Sheet>
      </div>
      <div className="hidden md:block">{form("bar")}</div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span aria-live="polite" className="hidden text-[#4B5563] md:inline">{total} {total === 1 ? "product" : "products"}</span>
        {active.map(([k, v]) => (
          <span key={k} className="inline-flex items-center gap-1 bg-[#E0E7FF] px-2.5 py-1 text-[#2F447D]">{k}: {v}</span>
        ))}
        {active.length ? <Link href="/products" className="ms-1 inline-flex min-h-11 items-center font-medium text-[#0D5380] underline underline-offset-[3px]">Clear filters</Link> : null}
      </div>
    </div>
  );
}
