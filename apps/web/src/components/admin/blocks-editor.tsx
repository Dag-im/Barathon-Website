"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Copy, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { SchemaForm, type JsonSchema } from "@/components/admin/schema-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type BlockType = { type: string; label: string; jsonSchema: JsonSchema; defaultData?: Record<string, unknown> };
type Block = { key: string; type: string; anchorId: string | null; navLabel: string | null; showInTabNav: boolean; visible: boolean; data: Record<string, unknown> };
type ApiBlock = { id: string; type: string; anchorId: string | null; navLabel: string | null; showInTabNav: boolean; visible: boolean; data: Record<string, unknown> };

const uid = () => Math.random().toString(36).slice(2, 10);

/**
 * Ordered block editor (plan 8.7, defect item 4). Works for the home and about pages (by key) and for generic pages (by id).
 * Each block's fields come from its JSON Schema (GET /admin/block-types). Save replaces the whole list in one PUT.
 */
export function BlocksEditor({ pageKey, pageId, title, titleAs = "h1" }: { pageKey?: "home" | "about"; pageId?: string; title: string; titleAs?: "h1" | "h2" }) {
  const Title = titleAs;
  const qc = useQueryClient();
  const types = useQuery({ queryKey: ["admin", "block-types"], queryFn: () => apiRequest<{ data: BlockType[] }>("/admin/block-types"), staleTime: 300_000 });
  const page = useQuery({
    queryKey: ["admin", "page-blocks", pageKey ?? pageId],
    queryFn: async () => {
      const p = pageKey
        ? await apiRequest<{ id: string; title: string; blocks: ApiBlock[] }>(`/admin/pages/by-key/${pageKey}`)
        : await apiRequest<{ id: string; title: string; blocks: ApiBlock[] }>(`/admin/pages/${pageId}`);
      return p;
    },
  });
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [adding, setAdding] = useState("");
  const typeMap = useMemo(() => new Map((types.data?.data ?? []).map((t) => [t.type, t])), [types.data]);

  // Warn before leaving the page with unsaved block changes (defect N18).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (!page.data) return;
    setBlocks((page.data.blocks ?? []).map((b) => ({ key: b.id, type: b.type, anchorId: b.anchorId, navLabel: b.navLabel, showInTabNav: b.showInTabNav, visible: b.visible, data: b.data ?? {} })));
    setSelected((s) => s ?? page.data.blocks?.[0]?.id ?? null);
    setDirty(false);
  }, [page.data]);

  const update = (key: string, patch: Partial<Block>) => { setBlocks((bs) => bs.map((b) => (b.key === key ? { ...b, ...patch } : b))); setDirty(true); };
  const move = (i: number, d: -1 | 1) => { setBlocks((bs) => { const j = i + d; if (j < 0 || j >= bs.length) return bs; const c = [...bs]; [c[i], c[j]] = [c[j]!, c[i]!]; return c; }); setDirty(true); };
  const add = (type: string) => {
    const t = typeMap.get(type);
    const b: Block = { key: uid(), type, anchorId: null, navLabel: null, showInTabNav: false, visible: true, data: { ...(t?.defaultData ?? {}) } };
    setBlocks((bs) => [...bs, b]); setSelected(b.key); setDirty(true); setAdding("");
  };
  const duplicate = (b: Block) => {
    const c: Block = { ...b, key: uid(), anchorId: null, data: JSON.parse(JSON.stringify(b.data)) };
    const idx = blocks.findIndex((x) => x.key === b.key);
    setBlocks((bs) => [...bs.slice(0, idx + 1), c, ...bs.slice(idx + 1)]); setSelected(c.key); setDirty(true);
  };
  const remove = (key: string) => { setBlocks((bs) => bs.filter((b) => b.key !== key)); setSelected(null); setDirty(true); };

  const save = useMutation({
    mutationFn: () => {
      const id = page.data?.id;
      if (!id) throw new ApiError(0, "NO_PAGE", "The page has not loaded");
      return apiRequest(`/admin/pages/${id}/blocks`, {
        method: "PUT",
        body: { blocks: blocks.map((b) => ({ type: b.type, anchorId: b.anchorId || null, navLabel: b.navLabel || null, showInTabNav: b.showInTabNav, visible: b.visible, data: b.data })) },
      });
    },
    onSuccess: () => { toast.success("Blocks saved"); setDirty(false); qc.invalidateQueries({ queryKey: ["admin", "page-blocks"] }); },
    onError: (e) => toast.error(e instanceof ApiError ? (e.details[0] ? `${e.details[0].field}: ${e.details[0].message}` : e.message) : "Could not save"),
  });

  if (page.isError) return <p role="alert" className="border border-[#FCA5A5] bg-[#FEE2E2] p-4 text-[#991B1B]">Could not load this page.</p>;
  if (page.isPending || types.isPending) return <div className="h-40 animate-pulse bg-[#E5E7EB]" aria-busy="true" />;
  const current = blocks.find((b) => b.key === selected) ?? null;
  const currentType = current ? typeMap.get(current.type) : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Title className="text-2xl font-semibold leading-8">{title}</Title>
          <p className="text-[13px] text-[#4B5563]">{blocks.length} blocks{dirty ? " · unsaved changes" : ""}. Hidden blocks stay in the list but do not show on the site.</p>
        </div>
        <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending} loading={save.isPending}><Save aria-hidden className="size-4" />Save blocks</Button>
      </div>
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <nav aria-label="Blocks in order" className="grid content-start gap-2">
          <ol className="grid gap-1.5">
            {blocks.map((b, i) => {
              const label = typeMap.get(b.type)?.label ?? b.type;
              return (
                <li key={b.key} className={cn("flex items-center gap-1 border bg-white ps-2", selected === b.key ? "border-[#2F447D]" : "border-[#E5E7EB]", !b.visible && "opacity-60")}>
                  <button type="button" onClick={() => setSelected(b.key)} aria-current={selected === b.key ? "true" : undefined} className="min-w-0 flex-1 truncate py-2 text-start text-sm font-medium">
                    {i + 1}. {label}{!b.visible ? " (hidden)" : ""}
                  </button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${label} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp aria-hidden className="size-4" /></Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${label} down`} disabled={i === blocks.length - 1} onClick={() => move(i, 1)}><ArrowDown aria-hidden className="size-4" /></Button>
                </li>
              );
            })}
          </ol>
          <div className="flex gap-2 pt-2">
            <select aria-label="Block type to add" value={adding} onChange={(e) => setAdding(e.target.value)} className="h-9 min-w-0 flex-1 border border-[#878F9D] bg-white px-2 text-sm">
              <option value="">Choose a block type</option>
              {(types.data?.data ?? []).map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
            </select>
            <Button type="button" variant="outline" disabled={!adding} onClick={() => add(adding)}><Plus aria-hidden className="size-4" />Add</Button>
          </div>
        </nav>
        <section aria-label="Block settings" className="min-w-0">
          {current ? (
            <Card className="rounded-none shadow-none">
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
                <CardTitle className="text-base">{currentType?.label ?? current.type}</CardTitle>
                <div className="flex gap-1">
                  <Button type="button" variant="outline" size="sm" onClick={() => duplicate(current)}><Copy aria-hidden className="size-4" />Duplicate</Button>
                  <Button type="button" variant="ghost" size="sm" className="text-[#B91C1C]" onClick={() => remove(current.key)}><Trash2 aria-hidden className="size-4" />Remove</Button>
                </div>
              </CardHeader>
              <CardContent className="grid gap-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="grid gap-1.5"><Label htmlFor="b-anchor">Anchor id (for links to this block)</Label><Input id="b-anchor" className="h-9" value={current.anchorId ?? ""} onChange={(e) => update(current.key, { anchorId: e.target.value || null })} placeholder="ceo-message" /></div>
                  <div className="grid gap-1.5"><Label htmlFor="b-nav">Tab label</Label><Input id="b-nav" className="h-9" value={current.navLabel ?? ""} onChange={(e) => update(current.key, { navLabel: e.target.value || null })} /></div>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#2F447D]" checked={current.showInTabNav} onChange={(e) => update(current.key, { showInTabNav: e.target.checked })} />Show as a tab</label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#2F447D]" checked={current.visible} onChange={(e) => update(current.key, { visible: e.target.checked })} />Visible on the site</label>
                </div>
                {currentType ? (
                  <SchemaForm schema={currentType.jsonSchema} value={current.data} onChange={(d) => update(current.key, { data: d })} />
                ) : <p className="text-sm text-[#6B7280]">This block type is not available in this build.</p>}
              </CardContent>
            </Card>
          ) : <p className="border border-dashed border-[#D1D5DB] p-8 text-center text-[#4B5563]">Choose a block to edit, or add one.</p>}
        </section>
      </div>
    </div>
  );
}
