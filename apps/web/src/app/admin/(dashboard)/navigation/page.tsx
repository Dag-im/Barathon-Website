"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { Paginated } from "@/lib/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type ItemType = "PAGE" | "CUSTOM" | "ENTITY";
type NavItem = { key: string; id?: string; type: ItemType; label: string; pageId: string | null; entityType: string | null; entityId: string | null; href: string | null; target: "SELF" | "BLANK"; visible: boolean; children: NavItem[] };
type ApiItem = { id: string; type: ItemType; label: string; pageId: string | null; entityType: string | null; entityId: string | null; href: string | null; target: "SELF" | "BLANK"; visible: boolean; children?: ApiItem[] };

const LOCATIONS = [
  { value: "HEADER", label: "Header" },
  { value: "FOOTER_QUICK", label: "Footer: quick links" },
  { value: "FOOTER_PRODUCTS", label: "Footer: products" },
  { value: "FOOTER_LEGAL", label: "Footer: legal" },
];
const uid = () => Math.random().toString(36).slice(2, 10);

const fromApi = (items: ApiItem[] = []): NavItem[] => items.map((i) => ({ key: i.id, id: i.id, type: i.type, label: i.label, pageId: i.pageId, entityType: i.entityType, entityId: i.entityId, href: i.href, target: i.target ?? "SELF", visible: i.visible !== false, children: fromApi(i.children) }));
const toApi = (items: NavItem[]): Record<string, unknown>[] => items.map((i) => ({
  type: i.type, label: i.label.trim(), pageId: i.type === "PAGE" ? i.pageId : null, entityType: i.type === "ENTITY" ? i.entityType : null, entityId: i.type === "ENTITY" ? i.entityId : null,
  href: i.type === "CUSTOM" ? i.href : null, target: i.target, visible: i.visible, children: toApi(i.children),
}));

/**
 * Navigation and footer menus (defect item 4). Add, edit, reorder and nest items; PAGE items link to a page, CUSTOM items to
 * any path or URL. Items created from entities keep their link and can be reordered or hidden.
 */
export default function NavigationPage() {
  const qc = useQueryClient();
  const [location, setLocation] = useState("HEADER");
  const menu = useQuery({ queryKey: ["admin", "menu", location], queryFn: () => apiRequest<{ location: string; items: ApiItem[] }>(`/admin/menus/${location}`) });
  const pages = useQuery({ queryKey: ["admin", "pages", "options"], queryFn: () => apiRequest<Paginated<{ id: string; title: string }>>("/admin/pages", { query: { pageSize: 100 } }) });
  const [items, setItems] = useState<NavItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [sel, setSel] = useState<string | null>(null);

  useEffect(() => { if (menu.data) { setItems(fromApi(menu.data.items)); setDirty(false); setSel(null); } }, [menu.data]);

  const save = useMutation({
    mutationFn: () => apiRequest(`/admin/menus/${location}/items`, { method: "PUT", body: { items: toApi(items) } }),
    onSuccess: () => { toast.success("Menu saved"); setDirty(false); qc.invalidateQueries({ queryKey: ["admin", "menu"] }); qc.invalidateQueries({ queryKey: ["admin", "menu-public"] }); },
    onError: (e) => toast.error(e instanceof ApiError ? (e.details[0] ? `${e.details[0].field}: ${e.details[0].message}` : e.message) : "Could not save the menu"),
  });

  // Tree helpers operate on a copy so the state updates stay pure.
  const mapTree = (list: NavItem[], f: (x: NavItem[]) => NavItem[]): NavItem[] => f(list).map((n) => ({ ...n, children: mapTree(n.children, f) }));
  const edit = (key: string, patch: Partial<NavItem>) => { setItems((xs) => mapTree(xs, (list) => list.map((n) => (n.key === key ? { ...n, ...patch } : n)))); setDirty(true); };
  const moveIn = (list: NavItem[], key: string, d: -1 | 1): NavItem[] => {
    const i = list.findIndex((n) => n.key === key);
    if (i >= 0) { const j = i + d; if (j < 0 || j >= list.length) return list; const c = [...list]; [c[i], c[j]] = [c[j]!, c[i]!]; return c; }
    return list.map((n) => ({ ...n, children: moveIn(n.children, key, d) }));
  };
  const remove = (key: string) => { setItems((xs) => mapTree(xs, (list) => list.filter((n) => n.key !== key))); setSel(null); setDirty(true); };
  const indent = (key: string) => {
    // Move the item into the previous sibling as its last child.
    setItems((xs) => {
      const walk = (list: NavItem[]): NavItem[] => {
        const i = list.findIndex((n) => n.key === key);
        if (i > 0) {
          const item = list[i]!; const prev = list[i - 1]!;
          return list.filter((_, x) => x !== i).map((n) => (n.key === prev.key ? { ...n, children: [...n.children, item] } : n));
        }
        return list.map((n) => ({ ...n, children: walk(n.children) }));
      };
      return walk(xs);
    });
    setDirty(true);
  };
  const outdent = (key: string) => {
    setItems((xs) => {
      const walk = (list: NavItem[]): NavItem[] => {
        const out: NavItem[] = [];
        for (const n of list) {
          const hit = n.children.find((c) => c.key === key);
          if (hit) { out.push({ ...n, children: n.children.filter((c) => c.key !== key) }, hit); continue; }
          out.push({ ...n, children: walk(n.children) });
        }
        return out;
      };
      return walk(xs);
    });
    setDirty(true);
  };
  const addItem = (parentKey: string | null) => {
    const fresh: NavItem = { key: uid(), type: "CUSTOM", label: "New link", pageId: null, entityType: null, entityId: null, href: "/", target: "SELF", visible: true, children: [] };
    if (!parentKey) setItems((xs) => [...xs, fresh]);
    else setItems((xs) => mapTree(xs, (list) => list.map((n) => (n.key === parentKey ? { ...n, children: [...n.children, fresh] } : n))));
    setSel(fresh.key); setDirty(true);
  };

  const findSel = (list: NavItem[]): NavItem | null => { for (const n of list) { if (n.key === sel) return n; const c = findSel(n.children); if (c) return c; } return null; };
  const current = sel ? findSel(items) : null;

  const renderList = (list: NavItem[], depth: number): React.ReactNode => (
    <ol className={cn("grid gap-1.5", depth > 0 && "ms-6 border-s-2 border-[#E5E7EB] ps-3")}>
      {list.map((n, i) => (
        <li key={n.key}>
          <div className={cn("flex items-center gap-1 border bg-white ps-2", sel === n.key ? "border-[#2F447D]" : "border-[#E5E7EB]", !n.visible && "opacity-60")}>
            <button type="button" className="min-w-0 flex-1 truncate py-2 text-start text-sm font-medium" onClick={() => setSel(n.key)} aria-current={sel === n.key ? "true" : undefined}>
              {n.label || "(no label)"}<span className="ms-2 text-xs font-normal text-[#6B7280]">{n.type === "PAGE" ? "page" : n.type === "ENTITY" ? "linked item" : "link"}{n.visible ? "" : " · hidden"}</span>
            </button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${n.label} up`} disabled={i === 0} onClick={() => { setItems((xs) => moveIn(xs, n.key, -1)); setDirty(true); }}><ArrowUp aria-hidden className="size-4" /></Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${n.label} down`} disabled={i === list.length - 1} onClick={() => { setItems((xs) => moveIn(xs, n.key, 1)); setDirty(true); }}><ArrowDown aria-hidden className="size-4" /></Button>
            {depth === 0 ? <Button type="button" variant="ghost" size="icon-sm" aria-label={`Nest ${n.label} under the item above`} disabled={i === 0} onClick={() => indent(n.key)}><ChevronRight aria-hidden className="size-4" /></Button> : <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${n.label} out of its group`} onClick={() => outdent(n.key)}><ChevronLeft aria-hidden className="size-4" /></Button>}
          </div>
          {n.children.length ? renderList(n.children, depth + 1) : null}
        </li>
      ))}
    </ol>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold leading-8">Navigation</h1>
          <p className="text-[13px] text-[#4B5563]">Use the arrows to reorder. The arrow on the right nests an item under the one above it.{dirty ? " Unsaved changes." : ""}</p>
        </div>
        <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending} loading={save.isPending}><Save aria-hidden className="size-4" />Save menu</Button>
      </div>
      <div role="tablist" aria-label="Menu location" className="flex flex-wrap gap-1 border-b border-[#E5E7EB]">
        {LOCATIONS.map((l) => (
          <button key={l.value} type="button" role="tab" aria-selected={location === l.value} onClick={() => { if (dirty && !window.confirm("Discard unsaved menu changes?")) return; setLocation(l.value); }} className={cn("h-10 border-b-2 px-3 text-sm", location === l.value ? "border-[#2F447D] font-semibold" : "border-transparent text-[#4B5563]")}>{l.label}</button>
        ))}
      </div>
      {menu.isError ? <p role="alert" className="text-[#991B1B]">Could not load this menu.</p> : null}
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="grid content-start gap-3">
          {items.length === 0 && !menu.isPending ? <p className="text-[#4B5563]">No items yet.</p> : renderList(items, 0)}
          <div><Button type="button" variant="outline" size="sm" onClick={() => addItem(null)}><Plus aria-hidden className="size-4" />Add item</Button></div>
        </div>
        <aside aria-label="Item settings" className="border border-[#E5E7EB] bg-white p-4">
          {current ? (
            <div className="grid gap-4">
              <div className="grid gap-1.5"><Label htmlFor="nav-label">Label</Label><Input id="nav-label" className="h-9" value={current.label} maxLength={80} onChange={(e) => edit(current.key, { label: e.target.value })} /></div>
              {current.type === "ENTITY" ? (
                <p className="text-sm text-[#4B5563]">This item links to a {current.entityType ?? "linked"} record. Change its label, order or visibility here.</p>
              ) : (
                <div className="grid gap-1.5">
                  <Label htmlFor="nav-type">Link to</Label>
                  <select id="nav-type" className="h-9 border border-[#878F9D] bg-white px-2" value={current.type} onChange={(e) => edit(current.key, { type: e.target.value as ItemType })}>
                    <option value="PAGE">A page</option>
                    <option value="CUSTOM">A path or URL</option>
                  </select>
                </div>
              )}
              {current.type === "PAGE" ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="nav-page">Page</Label>
                  <select id="nav-page" className="h-9 border border-[#878F9D] bg-white px-2" value={current.pageId ?? ""} onChange={(e) => edit(current.key, { pageId: e.target.value || null })}>
                    <option value="">Choose a page</option>
                    {(pages.data?.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                </div>
              ) : null}
              {current.type === "CUSTOM" ? (
                <div className="grid gap-1.5"><Label htmlFor="nav-href">Path or URL</Label><Input id="nav-href" className="h-9" value={current.href ?? ""} onChange={(e) => edit(current.key, { href: e.target.value })} placeholder="/products or https://…" /></div>
              ) : null}
              <div className="grid gap-1.5">
                <Label htmlFor="nav-target">Open in</Label>
                <select id="nav-target" className="h-9 border border-[#878F9D] bg-white px-2" value={current.target} onChange={(e) => edit(current.key, { target: e.target.value as "SELF" | "BLANK" })}>
                  <option value="SELF">Same tab</option>
                  <option value="BLANK">New tab</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#2F447D]" checked={current.visible} onChange={(e) => edit(current.key, { visible: e.target.checked })} />Show on the site</label>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => addItem(current.key)}><Plus aria-hidden className="size-4" />Add sub-item</Button>
                <Button type="button" variant="ghost" size="sm" className="text-[#B91C1C]" onClick={() => remove(current.key)}><Trash2 aria-hidden className="size-4" />Remove</Button>
              </div>
            </div>
          ) : <p className="text-sm text-[#4B5563]">Select an item to edit it.</p>}
        </aside>
      </div>
    </div>
  );
}
