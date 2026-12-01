"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm, type Control, type FieldValues } from "react-hook-form";
import { Plus, Pencil, Trash2, Eye, EyeOff, ArrowDown, ArrowUp } from "lucide-react";
import { toast } from "sonner";
import { adminApi, type AdminRow } from "@/lib/api/admin";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { Paginated } from "@/lib/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { StatusEmpty } from "@/components/content/status-empty";
import { Badge } from "@/components/ui/badge";
import { MediaField, type MediaValue } from "@/components/admin/media-picker";
import { RichTextField } from "@/components/admin/rich-text-field";
import { saveProblems, htmlIsEmpty } from "@/lib/admin/form-errors";
import { cn } from "@/lib/utils";
import { SeoPanel, seoBody, seoDefaults, type SeoValues } from "@/components/admin/seo-panel";
import { RESTORABLE, RevisionsButton } from "@/components/admin/revisions-drawer";


export const SLUG_TAKEN_MESSAGE = "This slug is already used by another item (possibly in the trash)";
export const PAGE_EMPTY_MESSAGE = "This page has no sections yet. Add at least one section, then publish.";

export interface FieldDef {
  key: string;
  label: string;
  type: "text" | "url" | "number" | "slug" | "textarea" | "html" | "select" | "checkbox" | "list" | "media" | "relation" | "tags";
  required?: boolean;
  rows?: number;
  help?: string;
  options?: { value: string; label: string }[];
  /** For type "relation": list endpoint and label field (for example brands, name). */
  relation?: { resource: string; labelKey: string; query?: Record<string, string> };
  /** For type "media": the media kind to offer in the picker. */
  mediaKind?: "IMAGE" | "DOCUMENT" | "VIDEO" | "ICON" | "SVG";
  /** Optional nullable text: empty input is sent as null. */
  nullable?: boolean;
  /** Value used when a new record is created. */
  defaultValue?: unknown;
}

export interface ColumnDef { key: string; label: string; render?: (row: AdminRow) => ReactNode }

const STATUS_TONE: Record<string, string> = {
  PUBLISHED: "bg-[#DCFCE7] text-[#166534]", DRAFT: "bg-[#F1F3F5] text-[#374151]", ARCHIVED: "bg-[#FEF3C7] text-[#92400E]", NEW: "bg-[#F4DDDF] text-[#6D3034]", READ: "bg-[#F1F3F5] text-[#374151]",
};

/** Generic CRUD list (plan 8.1). Editors can replace the dialog with `renderForm` for complex resources. */
export function ResourceScreen({
  title, resource, singular, columns, fields, emptyTitle, canPublish = true, canCreate = true, canDelete = true, extraQuery, toForm, fromForm, renderForm, searchPlaceholder, nameKey = "title", seo, reorderable = false, visibleField, titleAs,
}: {
  title: string; resource: string; singular: string; columns: ColumnDef[]; fields: FieldDef[];
  emptyTitle: string; canPublish?: boolean; canCreate?: boolean; canDelete?: boolean; extraQuery?: Record<string, string>;
  toForm?: (row: AdminRow) => Record<string, unknown>; fromForm?: (values: Record<string, unknown>) => Record<string, unknown>;
  /** Replaces the generic dialog form with a bespoke editor. */
  renderForm?: (args: { row: AdminRow | null; onClose: () => void; onSaved: () => void }) => ReactNode;
  searchPlaceholder?: string;
  /** Row field used to name the item in button labels. */
  nameKey?: string;
  /** When set, the form shows the SEO panel and sends `seo` (SeoInput) with the record. */
  seo?: { basePath: string; entity: string };
  /** Shows Move up and Move down buttons that call PATCH /reorder with the full list (backend plan 6.3.0). */
  reorderable?: boolean;
  /** Boolean field toggled from the row (for example "visible"). */
  visibleField?: string;
  /** Heading level of the screen title (use h2 when the screen sits inside a tab panel). */
  titleAs?: "h1" | "h2";
}) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<AdminRow | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminRow | null>(null);
  const list = useQuery({
    queryKey: ["admin", resource, q, status, extraQuery ?? {}, reorderable ? "ordered" : "paged"],
    queryFn: () => adminApi.list(resource, { q, status, ...extraQuery, ...(reorderable ? { pageSize: 100 } : {}) }),
  });
  const Title = titleAs ?? "h1";

  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin", resource] });
  const reorder = useMutation({
    mutationFn: (ids: string[]) => adminApi.reorder(resource, ids, extraQuery),
    onSuccess: () => invalidate(),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not change the order"),
  });
  const toggleVisible = useMutation({
    mutationFn: (r: AdminRow) => adminApi.update(resource, r.id, { [visibleField as string]: !r[visibleField as string], expectedVersion: r.version }),
    onSuccess: () => { toast.success("Visibility updated"); invalidate(); },
    onError: (e) => toast.error(e instanceof ApiError && e.status === 409 ? "This item was changed elsewhere. Reload and try again." : "Could not change visibility"),
  });
  const transition = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "publish" | "unpublish" }) => adminApi.transition(resource, id, action),
    onSuccess: (_d, v) => { toast.success(v.action === "publish" ? "Published" : "Unpublished"); invalidate(); },
    onError: (e) => toast.error(e instanceof ApiError && e.code === "PAGE_EMPTY" ? e.message || PAGE_EMPTY_MESSAGE : e instanceof ApiError ? e.message : "Could not change status"),
  });
  const remove = useMutation({
    mutationFn: (id: string) => adminApi.remove(resource, id),
    onSuccess: () => { toast.success("Moved to trash"); setConfirmDelete(null); invalidate(); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Delete failed"),
  });

  const rows = list.data?.data ?? [];
  const nameOf = (r: AdminRow) => String(r[nameKey] ?? r.title ?? r.name ?? r.question ?? r.quote ?? singular);
  const moveRow = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const ids = rows.map((x) => x.id);
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    reorder.mutate(ids);
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Title className="text-2xl font-semibold leading-8">{title}</Title>
          <p className="text-[13px] text-[#4B5563]">{list.data ? `${list.data.meta.total} records` : " "}</p>
        </div>
        {canCreate ? <Button onClick={() => setEditing("new")}><Plus aria-hidden className="size-4" />New {singular}</Button> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-3">
        <Input placeholder={searchPlaceholder ?? `Search ${title.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} className="h-9 w-72" aria-label="Search" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 border border-[#878F9D] bg-white px-2" aria-label="Status filter">
          <option value="">All statuses</option>
          <option value="PUBLISHED">Published</option>
          <option value="DRAFT">Draft</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>
      {list.isError ? (
        <div role="alert" className="border border-[#FCA5A5] bg-[#FEE2E2] p-4 text-[#991B1B]">Could not load {title.toLowerCase()}. <Button variant="link" className="text-[#991B1B]" onClick={() => list.refetch()}>Try again</Button></div>
      ) : list.isPending ? (
        <div className="space-y-2" aria-busy="true">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-10 animate-pulse bg-[#E5E7EB]" />)}</div>
      ) : rows.length === 0 ? (
        <StatusEmpty title={emptyTitle} action={canCreate ? <Button size="sm" onClick={() => setEditing("new")}>Add your first {singular}</Button> : null} />
      ) : (
        <div className="overflow-x-auto border border-[#E5E7EB] bg-white">
          <table className="w-full text-left text-[14px]">
            <caption className="sr-only">{title}</caption>
            <thead className="bg-[#F1F3F5] text-[12px] uppercase tracking-[0.06em] text-[#4B5563]">
              <tr>{columns.map((c) => <th key={c.key} scope="col" className="h-10 px-3 font-medium">{c.label}</th>)}<th scope="col" className="px-3 text-right font-medium">Actions</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className="border-t border-[#E5E7EB] align-top hover:bg-[#F8F9FA]">
                  {columns.map((c) => <td key={c.key} className="px-3 py-2.5">{c.render ? c.render(r) : String(r[c.key] ?? "")}</td>)}
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap justify-end gap-1">
                      {r.status ? <span className={cn("me-2 inline-flex h-6 items-center px-2 text-xs font-medium", STATUS_TONE[String(r.status)] ?? "bg-[#F1F3F5]")}>{String(r.status).toLowerCase()}</span> : null}
                      {visibleField ? (
                        <Button variant="ghost" size="icon-sm" aria-label={`${r[visibleField] ? "Hide" : "Show"} ${nameOf(r)}`} aria-pressed={Boolean(r[visibleField])} onClick={() => toggleVisible.mutate(r)} disabled={toggleVisible.isPending}>
                          {r[visibleField] ? <Eye aria-hidden className="size-4" /> : <EyeOff aria-hidden className="size-4" />}
                        </Button>
                      ) : null}
                      {reorderable ? (
                        <>
                          <Button variant="ghost" size="icon-sm" aria-label={`Move ${nameOf(r)} up`} disabled={i === 0 || reorder.isPending} onClick={() => moveRow(i, -1)}><ArrowUp aria-hidden className="size-4" /></Button>
                          <Button variant="ghost" size="icon-sm" aria-label={`Move ${nameOf(r)} down`} disabled={i === rows.length - 1 || reorder.isPending} onClick={() => moveRow(i, 1)}><ArrowDown aria-hidden className="size-4" /></Button>
                        </>
                      ) : null}
                      {canPublish && r.status ? (
                        <Button variant="ghost" size="icon-sm" aria-label={r.status === "PUBLISHED" ? `Unpublish ${nameOf(r)}` : `Publish ${nameOf(r)}`} onClick={() => transition.mutate({ id: r.id, action: r.status === "PUBLISHED" ? "unpublish" : "publish" })}>
                          {r.status === "PUBLISHED" ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
                        </Button>
                      ) : null}
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${nameOf(r)}`} onClick={() => setEditing(r)}><Pencil aria-hidden className="size-4" /></Button>
                      {(RESTORABLE as readonly string[]).includes(resource) ? <RevisionsButton resource={resource} id={r.id} name={nameOf(r)} /> : null}
                      {canDelete ? <Button variant="ghost" size="icon-sm" aria-label={`Delete ${nameOf(r)}`} onClick={() => setConfirmDelete(r)}><Trash2 aria-hidden className="size-4 text-[#B91C1C]" /></Button> : null}
                    </div>
                    {r.warnings?.length ? (
                      <ul className="mt-1 space-y-0.5 text-end" aria-label="Warnings">
                        {r.warnings.map((w) => <li key={w.code} className="text-xs text-[#92400E]" title={w.message}>{w.message}</li>)}
                      </ul>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && renderForm ? renderForm({ row: editing === "new" ? null : editing, onClose: () => setEditing(null), onSaved: () => { setEditing(null); invalidate(); } }) : null}
      {editing && !renderForm ? (
        <ResourceForm
          key={editing === "new" ? "new" : editing.id}
          resource={resource}
          singular={singular}
          fields={fields}
          row={editing === "new" ? null : editing}
          toForm={toForm}
          fromForm={fromForm}
          seo={seo}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); invalidate(); }}
        />
      ) : null}
      <AlertDialog open={Boolean(confirmDelete)} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this {singular}?</AlertDialogTitle>
            <AlertDialogDescription>It moves to the trash and disappears from the public site after the cache refreshes.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-[#B91C1C] text-white hover:bg-[#991B1B]" onClick={() => confirmDelete && remove.mutate(confirmDelete.id)}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Option list for a relation field (the referenced resource, first 100 records). */
function useRelationOptions(f: FieldDef) {
  return useQuery({
    queryKey: ["admin", "relation", f.relation?.resource, f.relation?.query ?? {}],
    enabled: Boolean(f.relation),
    queryFn: () => apiRequest<Paginated<AdminRow>>(`/admin/${f.relation!.resource}`, { query: { pageSize: 100, ...(f.relation?.query ?? {}) } }),
    select: (d) => d.data.map((r) => ({ value: r.id, label: String(r[f.relation!.labelKey] ?? r.id) })),
  });
}

function RelationSelect({ f, control, error }: { f: FieldDef; control: Control<FieldValues>; error?: string }) {
  const opts = useRelationOptions(f);
  return (
    <Controller control={control} name={f.key} render={({ field }) => (
      <div className="grid gap-1.5">
        <Label htmlFor={`f-${f.key}`}>{f.label}{f.required ? <span className="text-[#B91C1C]" aria-hidden> *</span> : null}</Label>
        <select id={`f-${f.key}`} className="h-9 border border-[#878F9D] bg-white px-2" value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value || null)} aria-invalid={error ? true : undefined}>
          <option value="">None</option>
          {(opts.data ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {opts.isError ? <p className="text-xs text-[#B91C1C]">Could not load options</p> : null}
        {f.help ? <p className="text-xs text-[#6B7280]">{f.help}</p> : null}
        {error ? <p role="alert" className="text-xs text-[#B91C1C]">{error}</p> : null}
      </div>
    )} />
  );
}

function ResourceForm({ resource, singular, fields, row, toForm, fromForm, onClose, onSaved, seo }: {
  resource: string; singular: string; fields: FieldDef[]; row: AdminRow | null; toForm?: (r: AdminRow) => Record<string, unknown>; fromForm?: (v: Record<string, unknown>) => Record<string, unknown>; onClose: () => void; onSaved: () => void;
  seo?: { basePath: string; entity: string };
}) {
  const initial: Record<string, unknown> = row
    ? (toForm ? toForm(row) : Object.fromEntries(fields.map((f) => [f.key, valueFromRow(row, f)])))
    : Object.fromEntries(fields.map((f) => [f.key, f.defaultValue !== undefined ? f.defaultValue : f.type === "checkbox" ? false : f.type === "media" || f.type === "relation" ? null : ""]));
  if (seo) initial.seo = seoDefaults(row?.seo as Record<string, unknown> | undefined);
  const { register, handleSubmit, setError, clearErrors, control, watch, formState: { errors, isDirty } } = useForm<Record<string, unknown>>({ defaultValues: initial });
  // Server problems that do not belong to a field on this form, listed in full above the fields (defect N6).
  const [issues, setIssues] = useState<string[]>([]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const fieldNames = fields.map((f) => f.key);

  const save = useMutation({
    mutationFn: (values: Record<string, unknown>) => {
      const body: Record<string, unknown> = { ...(fromForm ? fromForm(values) : defaultPayload(fields, values)) };
      if (seo) body.seo = seoBody(values.seo as SeoValues | undefined);
      return row ? adminApi.update(resource, row.id, { ...body, expectedVersion: row.version }) : adminApi.create(resource, body);
    },
    onSuccess: () => { toast.success("Saved"); onSaved(); },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 422) {
        const { mapped, problems } = saveProblems(e, fieldNames);
        for (const [k, m] of Object.entries(mapped)) setError(k, { message: m });
        setIssues(problems);
        toast.error(Object.keys(mapped).length ? "Check the highlighted fields" : problems[0] ?? "Please correct the form");
      } else if (e instanceof ApiError && e.status === 409 && e.code === "SLUG_TAKEN") {
        // The slug belongs to another item, possibly one in the trash (defect F6). Shown on the slug field.
        const message = SLUG_TAKEN_MESSAGE;
        if (fieldNames.includes("slug")) setError("slug", { message });
        setIssues([message]);
        toast.error(message);
      } else if (e instanceof ApiError && e.status === 409) {
        setIssues(["This item was changed elsewhere. Close the form, reload and try again."]);
        toast.error("This item was changed elsewhere. Reload and try again.");
      } else {
        const message = e instanceof ApiError ? e.message : "Could not save. Check your connection and try again.";
        setIssues([message]);
        toast.error(message);
      }
    },
  });

  const requestClose = () => (isDirty && !save.isPending ? setConfirmDiscard(true) : onClose());
  const errorOf = (k: string) => (errors[k] as { message?: string } | undefined)?.message;

  return (
    <Dialog open onOpenChange={(o) => !o && requestClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[760px]">
        <DialogHeader>
          <DialogTitle>{row ? `Edit ${singular}` : `New ${singular}`}</DialogTitle>
          <DialogDescription>Changes are saved as a draft until you publish. Fields marked * are required.</DialogDescription>
        </DialogHeader>
        {issues.length ? (
          <div role="alert" className="border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-sm text-[#991B1B]">
            <p className="font-medium">The change was not saved:</p>
            <ul className="mt-1 list-disc ps-5">{issues.map((m) => <li key={m}>{m}</li>)}</ul>
          </div>
        ) : null}
        <form id="resource-form" noValidate className="grid gap-4" onSubmit={handleSubmit((v) => {
          clearErrors();
          setIssues([]);
          const missing = fields.filter((f) => {
            if (!f.required) return false;
            const raw = v[f.key];
            return f.type === "media" || f.type === "relation" ? !raw : f.type === "checkbox" ? false : f.type === "html" ? htmlIsEmpty(raw) : !String(raw ?? "").trim();
          });
          if (missing.length) {
            for (const f of missing) setError(f.key, { message: `${f.label} is required` });
            setIssues(missing.map((f) => `${f.label} is required`));
            document.getElementById(`f-${missing[0]!.key}`)?.focus();
            return;
          }
          save.mutate(v);
        })}>
          {fields.map((f) => {
            const id = `f-${f.key}`;
            const err = errorOf(f.key);
            const common = { "aria-invalid": Boolean(err) || undefined, "aria-describedby": err ? `${id}-err` : undefined };
            if (f.type === "checkbox") {
              return (
                <div key={f.key} className="flex items-start gap-2">
                  <input id={id} type="checkbox" className="mt-1 size-4 accent-[#2F447D]" {...register(f.key)} />
                  <div><Label htmlFor={id}>{f.label}</Label>{f.help ? <p className="text-xs text-[#6B7280]">{f.help}</p> : null}</div>
                </div>
              );
            }
            if (f.type === "html") {
              return <Controller key={f.key} control={control} name={f.key} render={({ field }) => <RichTextField id={id} label={f.label} required={f.required} value={String(field.value ?? "")} onChange={(v) => { field.onChange(v); if (errorOf(f.key)) clearErrors(f.key); }} help={f.help} error={err} />} />;
            }
            if (f.type === "media") {
              return <Controller key={f.key} control={control} name={f.key} render={({ field }) => (
                <MediaField label={f.label} value={(field.value as MediaValue | null) ?? null} onChange={(m) => field.onChange(m)} kind={f.mediaKind} help={f.help} required={f.required} error={err} />
              )} />;
            }
            if (f.type === "relation") return <RelationSelect key={f.key} f={f} control={control} error={err} />;
            if (f.type === "select") {
              return (
                <div key={f.key} className="grid gap-1.5">
                  <Label htmlFor={id}>{f.label}{f.required ? <span className="text-[#B91C1C]" aria-hidden> *</span> : null}</Label>
                  <select id={id} className="h-9 border border-[#878F9D] bg-white px-2" {...register(f.key)} {...common}>
                    <option value="">Choose...</option>
                    {(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  {f.help ? <p className="text-xs text-[#6B7280]">{f.help}</p> : null}
                  {err ? <p id={`${id}-err`} role="alert" className="text-xs text-[#B91C1C]">{err}</p> : null}
                </div>
              );
            }
            const isArea = f.type === "textarea" || f.type === "list" || f.type === "tags";
            return (
              <div key={f.key} className="grid gap-1.5">
                <Label htmlFor={id}>{f.label}{f.required ? <span className="text-[#B91C1C]" aria-hidden> *</span> : null}</Label>
                {isArea ? (
                  <Textarea id={id} rows={f.rows ?? (f.type === "list" ? 4 : 3)} {...register(f.key)} {...common} />
                ) : (
                  <Input id={id} type={f.type === "number" ? "number" : f.type === "url" ? "url" : "text"} className="h-9" {...register(f.key)} {...common} />
                )}
                {f.help ? <p className="text-xs text-[#6B7280]">{f.help}</p> : null}
                {err ? <p id={`${id}-err`} role="alert" className="text-xs text-[#B91C1C]">{err}</p> : null}
              </div>
            );
          })}
          {seo ? (
            <SeoPanel entity={seo.entity} basePath={seo.basePath} slug={row?.slug as string | undefined} fallbackTitle={String(watch("title") ?? watch("name") ?? "")} fallbackDescription={String(watch("shortDescription") ?? watch("excerpt") ?? "")} register={register} watch={watch} control={control} />
          ) : null}
        </form>
        <DialogFooter>
          <Button variant="ghost" type="button" onClick={requestClose}>Cancel</Button>
          <Button type="submit" form="resource-form" loading={save.isPending} disabled={save.isPending}>Save</Button>
        </DialogFooter>
        <DiscardPrompt open={confirmDiscard} onCancel={() => setConfirmDiscard(false)} onDiscard={onClose} />
      </DialogContent>
    </Dialog>
  );
}

/** Confirms before closing a form with unsaved changes (defect N18). */
export function DiscardPrompt({ open, onCancel, onDiscard }: { open: boolean; onCancel: () => void; onDiscard: () => void }) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
          <AlertDialogDescription>Your edits to this form have not been saved. Closing now loses them.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>Keep editing</AlertDialogCancel>
          <AlertDialogAction className="bg-[#B91C1C] text-white hover:bg-[#991B1B]" onClick={onDiscard}>Discard</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function valueFromRow(row: AdminRow, f: FieldDef): unknown {
  const v = row[f.key];
  if (f.type === "list") return ((v as string[] | undefined) ?? []).join("\n");
  if (f.type === "tags") return ((v as string[] | undefined) ?? []).join(", ");
  if (f.type === "media") return v ?? null;
  if (f.type === "relation") return v ?? null;
  if (f.type === "checkbox") return Boolean(v);
  return v ?? "";
}

/** Default mapping from form values to the API body (empty optional text becomes null). */
function defaultPayload(fields: FieldDef[], values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.key];
    if (f.type === "list") out[f.key] = String(v ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
    else if (f.type === "tags") out[f.key] = String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    else if (f.type === "number") out[f.key] = v === "" || v === null || v === undefined ? null : Number(v);
    else if (f.type === "media") out[f.key] = (v as MediaValue | null)?.id ?? null;
    else if (f.type === "relation") out[f.key] = v || null;
    else if (f.type === "checkbox") out[f.key] = Boolean(v);
    else if (f.type === "slug") {
      // An empty slug is left out so the API generates one (defect N4); it is never sent as null.
      const slug = String(v ?? "").trim().toLowerCase();
      if (slug) out[f.key] = slug;
    }
    else if (typeof v === "string") out[f.key] = f.nullable || f.type === "url" ? (v.trim() || null) : v;
    else out[f.key] = v;
  }
  return out;
}

export { defaultPayload, valueFromRow };
