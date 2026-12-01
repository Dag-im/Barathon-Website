"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { apiRequest } from "@/lib/api/client";
import type { Paginated } from "@/lib/api/types";
import { MediaField, type MediaValue } from "@/components/admin/media-picker";
import { RichTextField } from "@/components/admin/rich-text-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/**
 * Renders a form from a JSON Schema (block types come from GET /admin/block-types). Ids are chosen from the API lists:
 * `xxxMediaId` opens the media picker, `xxxIds` and `xxxId` read the matching admin list (see REFS).
 */
export type JsonSchema = {
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
  enum?: string[];
  format?: string;
  maxLength?: number;
  minLength?: number;
  minimum?: number;
  maximum?: number;
  maxItems?: number;
  required?: string[];
  default?: unknown;
};

/** Field name to admin list resource that supplies the choices. */
export const REFS: Record<string, { resource: string; label: string }> = {
  productIds: { resource: "products", label: "name" }, productId: { resource: "products", label: "name" },
  brandIds: { resource: "brands", label: "name" }, brandId: { resource: "brands", label: "name" },
  videoIds: { resource: "videos", label: "title" },
  serviceIds: { resource: "services", label: "title" },
  testimonialIds: { resource: "testimonials", label: "personName" },
  subsidiaryIds: { resource: "subsidiaries", label: "name" },
  categoryId: { resource: "product-categories", label: "name" },
  groupId: { resource: "faq-groups", label: "title" },
  postCategoryId: { resource: "post-categories", label: "name" },
  categoryIds: { resource: "product-categories", label: "name" },
};

export function SchemaForm({ schema, value, onChange, path = "", depth = 0 }: {
  schema: JsonSchema; value: Record<string, unknown>; onChange: (next: Record<string, unknown>) => void; path?: string; depth?: number;
}) {
  const props = schema.properties ?? {};
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  return (
    <div className={depth ? "grid gap-3 border-s-2 border-[#E5E7EB] ps-3" : "grid gap-4 md:grid-cols-2"}>
      {Object.entries(props).map(([key, s]) => (
        <FieldFor key={`${path}${key}`} name={key} schema={s} value={value[key]} onChange={(v) => set(key, v)} path={`${path}${key}.`} depth={depth} />
      ))}
    </div>
  );
}

function FieldFor({ name, schema, value, onChange, path, depth }: { name: string; schema: JsonSchema; value: unknown; onChange: (v: unknown) => void; path: string; depth: number }) {
  const label = humanize(name);
  const id = `sf-${path.replace(/[^A-Za-z0-9]+/g, "-")}${name}`;
  const wide = depth > 0 || (schema.type === "string" && ((schema.maxLength ?? 0) > 200 || /html|body|text|description/i.test(name)));

  if (name.endsWith("MediaId") && (schema.type === "string" || !schema.type)) {
    return <div className="md:col-span-2"><MediaIdField label={label} value={typeof value === "string" ? value : null} onChange={onChange} /></div>;
  }
  if (REFS[name] && schema.type === "string") {
    return <RefSelect id={id} label={label} refKey={name} value={typeof value === "string" ? value : ""} onChange={onChange} />;
  }
  if (REFS[name] && schema.type === "array") {
    return <RefMulti id={id} label={label} refKey={name} value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} max={schema.maxItems} />;
  }
  if (schema.type === "boolean") {
    return (
      <div className="flex items-start gap-2 md:col-span-2">
        <input id={id} type="checkbox" className="mt-1 size-4 accent-[#2F447D]" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
        <Label htmlFor={id}>{label}</Label>
      </div>
    );
  }
  if ((schema.type === "integer" || schema.type === "number")) {
    return (
      <div className="grid gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        <Input id={id} type="number" className="h-9" min={schema.minimum} max={schema.maximum} value={typeof value === "number" ? value : ""} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} />
      </div>
    );
  }
  if (schema.type === "string" && schema.enum) {
    return (
      <div className="grid gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        <select id={id} className="h-9 border border-[#878F9D] bg-white px-2" value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">Default</option>
          {schema.enum.map((o) => <option key={o} value={o}>{humanize(o)}</option>)}
        </select>
      </div>
    );
  }
  if (schema.type === "string" && (schema.format === "uuid")) {
    return (
      <div className="grid gap-1.5 md:col-span-2">
        <Label htmlFor={id}>{label} (id)</Label>
        <Input id={id} className="h-9 font-mono text-xs" value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value || undefined)} />
      </div>
    );
  }
  if (schema.type === "string" && name.toLowerCase().includes("html")) {
    return <div className="md:col-span-2"><RichTextField id={id} label={label} value={typeof value === "string" ? value : ""} onChange={(v) => onChange(v)} /></div>;
  }
  if (schema.type === "string") {
    return (
      <div className={cn2(wide)}>
        <div className="grid gap-1.5">
          <Label htmlFor={id}>{label}</Label>
          {wide ? <Textarea id={id} rows={3} maxLength={schema.maxLength} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value || undefined)} /> : <Input id={id} className="h-9" maxLength={schema.maxLength} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value || undefined)} />}
        </div>
      </div>
    );
  }
  if (schema.type === "array" && schema.items?.type === "object") {
    return <ObjectList name={name} label={label} items={schema.items} value={Array.isArray(value) ? (value as Record<string, unknown>[]) : []} onChange={onChange} path={path} depth={depth} max={schema.maxItems} />;
  }
  if (schema.type === "array" && schema.items?.type === "string" && schema.items.format !== "uuid") {
    const list = Array.isArray(value) ? (value as string[]) : [];
    return (
      <div className="grid gap-1.5 md:col-span-2">
        <Label htmlFor={id}>{label} (one per line)</Label>
        <Textarea id={id} rows={3} value={list.join("\n")} onChange={(e) => onChange(e.target.value.split("\n").filter((x) => x.trim()))} />
      </div>
    );
  }
  if (schema.type === "array" && schema.items?.format === "uuid") {
    const list = Array.isArray(value) ? (value as string[]) : [];
    return (
      <div className="grid gap-1.5 md:col-span-2">
        <Label htmlFor={id}>{label} (ids, one per line)</Label>
        <Textarea id={id} rows={2} className="font-mono text-xs" value={list.join("\n")} onChange={(e) => onChange(e.target.value.split("\n").map((x) => x.trim()).filter(Boolean))} />
      </div>
    );
  }
  if (schema.type === "object" && schema.properties) {
    return (
      <fieldset className="md:col-span-2 grid gap-2">
        <legend className="text-sm font-medium">{label}</legend>
        <SchemaForm schema={schema} value={(value as Record<string, unknown>) ?? {}} onChange={(v) => onChange(v)} path={path} depth={depth + 1} />
      </fieldset>
    );
  }
  return null;
}

function cn2(wide: boolean) {
  return wide ? "md:col-span-2" : "";
}

export function humanize(key: string): string {
  const spaced = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ").replace(/\bIds?\b|\bMedia\b|\bId\b/g, (m) => (m.trim() === "Id" || m.trim() === "Ids" ? "" : m)).replace(/\s+/g, " ").trim();
  // Lower-case once, then capitalise the first letter only ("title" -> "Title", not "TItle").
  const lower = spaced.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function MediaIdField({ label, value, onChange }: { label: string; value: string | null; onChange: (v: unknown) => void }) {
  const media = useQuery({
    queryKey: ["admin", "media-by-id", value],
    enabled: Boolean(value),
    queryFn: () => apiRequest<MediaValue & { alt: string | null }>(`/admin/media/${value}`),
  });
  const current: MediaValue | null = value && media.data ? { id: value, url: media.data.url, alt: media.data.alt, kind: media.data.kind, mimeType: media.data.mimeType } : null;
  return <MediaField label={label} value={current} onChange={(m) => onChange(m?.id ?? undefined)} />;
}

function useRefOptions(refKey: string) {
  const ref = REFS[refKey]!;
  return useQuery({
    queryKey: ["admin", "ref", ref.resource],
    queryFn: () => apiRequest<Paginated<Record<string, unknown>>>(`/admin/${ref.resource}`, { query: { pageSize: 100 } }),
    select: (d) => d.data.map((r) => ({ id: String(r.id), label: String(r[ref.label] ?? r.title ?? r.name ?? r.id) })),
  });
}

function RefSelect({ id, label, refKey, value, onChange }: { id: string; label: string; refKey: string; value: string; onChange: (v: unknown) => void }) {
  const opts = useRefOptions(refKey);
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select id={id} className="h-9 border border-[#878F9D] bg-white px-2" value={value} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">None</option>
        {(opts.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </div>
  );
}

function RefMulti({ id, label, refKey, value, onChange, max }: { id: string; label: string; refKey: string; value: string[]; onChange: (v: unknown) => void; max?: number }) {
  const opts = useRefOptions(refKey);
  return (
    <fieldset className="grid gap-1.5 md:col-span-2">
      <legend className="text-sm font-medium">{label}{max ? ` (up to ${max})` : ""}</legend>
      <div className="grid max-h-44 gap-1 overflow-y-auto border border-[#E5E7EB] bg-white p-2 md:grid-cols-2" id={id}>
        {(opts.data ?? []).length === 0 ? <p className="p-1 text-sm text-[#6B7280]">No items yet.</p> : null}
        {(opts.data ?? []).map((o) => (
          <label key={o.id} className="flex items-center gap-2 px-1 py-0.5 text-sm">
            <input type="checkbox" className="size-4 accent-[#2F447D]" checked={value.includes(o.id)} disabled={!value.includes(o.id) && max !== undefined && value.length >= max} onChange={(e) => onChange(e.target.checked ? [...value, o.id] : value.filter((x) => x !== o.id))} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ObjectList({ name, label, items, value, onChange, path, depth, max }: { name: string; label: string; items: JsonSchema; value: Record<string, unknown>[]; onChange: (v: unknown) => void; path: string; depth: number; max?: number }) {
  const [open, setOpen] = useState<number | null>(0);
  const move = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= value.length) return; const c = [...value]; [c[i], c[j]] = [c[j]!, c[i]!]; onChange(c); };
  const blank = Object.fromEntries(Object.entries(items.properties ?? {}).filter(([, s]) => s.default !== undefined).map(([k, s]) => [k, s.default]));
  return (
    <fieldset className="md:col-span-2 grid gap-2">
      <legend className="text-sm font-medium">{label} ({value.length})</legend>
      <ol className="grid gap-2">
        {value.map((item, i) => (
          <li key={`${name}-${i}`} className="border border-[#E5E7EB] bg-[#FAFBFC]">
            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <button type="button" className="text-start text-sm font-medium" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                {label} {i + 1}{item.label ? `: ${String(item.label)}` : item.heading ? `: ${String(item.heading)}` : item.title ? `: ${String(item.title)}` : ""}
              </button>
              <div className="flex gap-1">
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${label} ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp aria-hidden className="size-4" /></Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${label} ${i + 1} down`} disabled={i === value.length - 1} onClick={() => move(i, 1)}><ArrowDown aria-hidden className="size-4" /></Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${label} ${i + 1}`} onClick={() => onChange(value.filter((_, x) => x !== i))}><Trash2 aria-hidden className="size-4 text-[#B91C1C]" /></Button>
              </div>
            </div>
            {open === i ? (
              <div className="px-3 pb-3">
                <SchemaForm schema={items} value={item} onChange={(next) => onChange(value.map((x, n) => (n === i ? next : x)))} path={`${path}${i}.`} depth={depth + 1} />
              </div>
            ) : null}
          </li>
        ))}
      </ol>
      <div>
        <Button type="button" variant="outline" size="sm" disabled={max !== undefined && value.length >= max} onClick={() => { onChange([...value, blank]); setOpen(value.length); }}>
          <Plus aria-hidden className="size-4" />Add {label.toLowerCase()}
        </Button>
      </div>
    </fieldset>
  );
}
