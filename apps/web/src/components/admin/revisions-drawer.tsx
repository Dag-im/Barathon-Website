"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { RevisionDto } from "@/lib/api/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Revisions of one record with restore. Only products, pages and posts support restore (the API returns 422 for others). */
export const RESTORABLE = ["products", "pages", "posts"] as const;

export function RevisionsButton({ resource, id, name }: { resource: string; id: string; name: string }) {
  const qc = useQueryClient();
  return (
    <RevisionsDialog resource={resource} id={id} name={name} onRestored={() => qc.invalidateQueries({ queryKey: ["admin", resource] })} />
  );
}

function RevisionsDialog({ resource, id, name, onRestored }: { resource: string; id: string; name: string; onRestored: () => void }) {
  return (
    <RevisionsTrigger resource={resource} id={id} name={name} onRestored={onRestored} />
  );
}

function RevisionsTrigger({ resource, id, name, onRestored }: { resource: string; id: string; name: string; onRestored: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label={`History of ${name}`} onClick={() => setOpen(true)}><History aria-hidden className="size-4" /></Button>
      {open ? <RevisionsContent resource={resource} id={id} name={name} onClose={() => setOpen(false)} onRestored={onRestored} /> : null}
    </>
  );
}

function RevisionsContent({ resource, id, name, onClose, onRestored }: { resource: string; id: string; name: string; onClose: () => void; onRestored: () => void }) {
  const qc = useQueryClient();
  const revs = useQuery({ queryKey: ["admin", resource, id, "revisions"], queryFn: () => apiRequest<{ data: RevisionDto[] }>(`/admin/${resource}/${id}/revisions`) });
  const restore = useMutation({
    mutationFn: (revisionId: string) => apiRequest(`/admin/${resource}/${id}/revisions/${revisionId}/restore`, { method: "POST", body: {} }),
    onSuccess: () => { toast.success("Restored as a new draft version"); qc.invalidateQueries({ queryKey: ["admin", resource, id] }); onRestored(); onClose(); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not restore this version"),
  });
  const list = revs.data?.data ?? [];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>History of “{name}”</DialogTitle>
          <DialogDescription>Restoring puts an earlier version back as a draft. The current version is kept in the history.</DialogDescription>
        </DialogHeader>
        {revs.isPending ? <div className="h-24 animate-pulse bg-[#E5E7EB]" aria-busy="true" /> : null}
        {revs.isError ? <p role="alert" className="text-[#991B1B]">Could not load the history.</p> : null}
        {!revs.isPending && list.length === 0 ? <p className="text-[#4B5563]">No earlier versions yet.</p> : null}
        <ol className="divide-y divide-[#E5E7EB] border border-[#E5E7EB]">
          {list.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
              <div className="text-sm">
                <p className="font-medium">Version {r.versionNo}{r.changeNote ? ` · ${r.changeNote}` : ""}</p>
                <p className="text-xs text-[#6B7280]">{r.author?.name ?? "System"} · {new Date(r.createdAt).toLocaleString()}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => restore.mutate(r.id)} disabled={restore.isPending}><RotateCcw aria-hidden className="size-4" />Restore</Button>
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  );
}
