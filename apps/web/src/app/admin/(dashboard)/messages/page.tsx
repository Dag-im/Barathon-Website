"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Star, StarOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import type { MessageDto, MessageListItemDto, Paginated } from "@/lib/api/types";
import { StatusEmpty } from "@/components/content/status-empty";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

type Status = "NEW" | "READ" | "REPLIED" | "ARCHIVED" | "SPAM";
type ListMeta = Paginated<MessageListItemDto>["meta"] & { counts?: Record<Status, number> };

const TABS: { value: "" | Status; label: string }[] = [
  { value: "NEW", label: "New" }, { value: "READ", label: "Read" }, { value: "REPLIED", label: "Replied" }, { value: "ARCHIVED", label: "Archived" }, { value: "SPAM", label: "Spam" }, { value: "", label: "All" },
];

/**
 * Contact inbox (plan 8.13, amendment A1). Messages are stored only. The admin copies the sender's details and replies
 * outside the site. Status, star, internal notes and spam handling all use the API endpoints.
 */
export default function MessagesPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"" | Status>("NEW");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["admin", "messages", tab, q],
    queryFn: () => apiRequest<Paginated<MessageListItemDto> & { meta: ListMeta }>("/admin/messages", { query: { status: tab || undefined, q: q || undefined, pageSize: 50 } }),
  });
  const counts = list.data?.meta.counts;
  const rows = list.data?.data ?? [];
  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin", "messages"] });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold leading-8">Messages</h1>
          <p className="text-[13px] text-[#4B5563]">Messages from the contact form. Reply by email or phone using the sender’s details.</p>
        </div>
        <a href={`${env.apiBasePath}/admin/messages/export.csv`} className="inline-flex h-9 items-center gap-2 border border-[#878F9D] bg-white px-3 text-sm hover:bg-[#F8F9FA]"><Download aria-hidden className="size-4" />Export CSV</a>
      </div>
      <div role="tablist" aria-label="Filter by status" className="flex flex-wrap gap-1 border-b border-[#E5E7EB]">
        {TABS.map((t) => (
          <button key={t.label} role="tab" aria-selected={tab === t.value} type="button" onClick={() => setTab(t.value)} className={cn("h-10 border-b-2 px-3 text-sm", tab === t.value ? "border-[#2F447D] font-semibold text-[#111827]" : "border-transparent text-[#4B5563] hover:text-[#111827]")}>
            {t.label}{counts && t.value ? <span className="ms-1.5 tabular-nums text-[#6B7280]">{counts[t.value] ?? 0}</span> : null}
          </button>
        ))}
      </div>
      <Input placeholder="Search by name, email or message" value={q} onChange={(e) => setQ(e.target.value)} className="h-9 max-w-sm" aria-label="Search messages" />
      {list.isError ? <p role="alert" className="border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-[#991B1B]">Could not load messages.</p> : null}
      {!list.isPending && rows.length === 0 ? <StatusEmpty title="No messages here" description="New contact-form messages appear in this inbox." /> : (
        <ul className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-white">
          {rows.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => setOpen(m.id)} className="flex w-full flex-wrap items-start gap-3 px-4 py-3 text-left hover:bg-[#F8F9FA]">
                <span className={cn("mt-2 size-2 shrink-0 rounded-full", m.status === "NEW" ? "bg-[#843C40]" : "bg-transparent")} aria-hidden />
                <span className="min-w-[180px] flex-1">
                  <span className="block font-medium">{m.name} {m.isStarred ? <span className="sr-only">(starred)</span> : null}</span>
                  <span className="block text-sm text-[#4B5563]">{m.email}{m.phone ? ` · ${m.phone}` : ""}{m.productTitle ? ` · ${m.productTitle}` : ""}</span>
                  <span className="mt-1 block text-sm text-[#374151]">{m.excerpt}</span>
                </span>
                <time dateTime={m.createdAt} className="text-xs text-[#6B7280] tabular-nums">{new Date(m.createdAt).toLocaleString()}</time>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open ? <MessageDialog id={open} onClose={() => setOpen(null)} onChanged={invalidate} /> : null}
    </div>
  );
}

function MessageDialog({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const qc = useQueryClient();
  const detail = useQuery({ queryKey: ["admin", "message", id], queryFn: () => apiRequest<MessageDto>(`/admin/messages/${id}`) });
  const [note, setNote] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "message", id] }); onChanged(); qc.invalidateQueries({ queryKey: ["admin", "messages", "unread-count"] }); };
  const patch = useMutation({
    mutationFn: (body: { status?: Status; isStarred?: boolean }) => apiRequest(`/admin/messages/${id}`, { method: "PATCH", body }),
    onSuccess: () => refresh(),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not update the message"),
  });
  const addNote = useMutation({
    mutationFn: () => apiRequest(`/admin/messages/${id}/notes`, { method: "POST", body: { body: note.trim() } }),
    onSuccess: () => { setNote(""); toast.success("Note added"); refresh(); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not add the note"),
  });
  const remove = useMutation({
    mutationFn: () => apiRequest(`/admin/messages/${id}`, { method: "DELETE" }),
    onSuccess: () => { toast.success("Message deleted"); onChanged(); onClose(); },
    onError: () => toast.error("Could not delete the message"),
  });
  const m = detail.data;
  // Opening a new message marks it read (defect N17). Sent once per dialog, so a failed request does not loop.
  const markedRead = useRef(false);
  useEffect(() => {
    if (m?.status === "NEW" && !markedRead.current) {
      markedRead.current = true;
      patch.mutate({ status: "READ" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m?.status]);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[680px]">
        <DialogHeader>
          <DialogTitle>{m ? `${m.name}` : "Message"}</DialogTitle>
          <DialogDescription>{m ? `Reference ${m.reference} · ${new Date(m.createdAt).toLocaleString()}` : "Loading..."}</DialogDescription>
        </DialogHeader>
        {detail.isError ? <p role="alert" className="text-[#991B1B]">Could not load this message.</p> : null}
        {m ? (
          <div className="grid gap-4">
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="text-[#6B7280]">Email</dt><dd><a className="text-[#0D5380] underline" href={`mailto:${m.email}`}>{m.email}</a></dd></div>
              <div><dt className="text-[#6B7280]">Phone</dt><dd>{m.phone ? <a className="text-[#0D5380] underline" href={`tel:${m.phone}`}>{m.phone}</a> : "Not given"}</dd></div>
              {m.subject ? <div><dt className="text-[#6B7280]">Subject</dt><dd>{m.subject}</dd></div> : null}
              {m.productTitle ? <div><dt className="text-[#6B7280]">About product</dt><dd>{m.productTitle}</dd></div> : null}
              {m.sourcePath ? <div><dt className="text-[#6B7280]">Sent from</dt><dd>{m.sourcePath}</dd></div> : null}
            </dl>
            <p className="whitespace-pre-wrap border border-[#E5E7EB] bg-[#F8F9FA] p-3 text-[15px]">{m.message}</p>
            {m.spamScore > 0 ? <p className="text-sm text-[#92400E]">Spam score {m.spamScore}{m.spamReasons.length ? `: ${m.spamReasons.join(", ")}` : ""}</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => patch.mutate({ status: "READ" })} disabled={patch.isPending}>Mark as read</Button>
              <Button variant="outline" size="sm" onClick={() => patch.mutate({ status: "REPLIED" })} disabled={patch.isPending}>Mark as replied</Button>
              <Button variant="outline" size="sm" onClick={() => patch.mutate({ status: "ARCHIVED" })} disabled={patch.isPending}>Archive</Button>
              <Button variant="outline" size="sm" onClick={() => patch.mutate({ status: "SPAM" })} disabled={patch.isPending}>Mark as spam</Button>
              <Button variant="outline" size="sm" onClick={() => patch.mutate({ isStarred: !m.isStarred })} disabled={patch.isPending}>{m.isStarred ? <StarOff aria-hidden className="size-4" /> : <Star aria-hidden className="size-4" />}{m.isStarred ? "Unstar" : "Star"}</Button>
              <Button variant="ghost" size="sm" className="text-[#B91C1C]" onClick={() => setConfirmDelete(true)}><Trash2 aria-hidden className="size-4" />Delete</Button>
            </div>
            <section aria-labelledby="notes-h" className="grid gap-2">
              <h3 id="notes-h" className="text-sm font-semibold">Internal notes</h3>
              {m.notes.length === 0 ? <p className="text-sm text-[#6B7280]">No notes yet.</p> : (
                <ul className="grid gap-2">{m.notes.map((n) => (
                  <li key={n.id} className="border border-[#E5E7EB] bg-white p-2 text-sm"><p>{n.body}</p><p className="mt-1 text-xs text-[#6B7280]">{n.author?.name ?? "Admin"} · {new Date(n.createdAt).toLocaleString()}</p></li>
                ))}</ul>
              )}
              <Textarea aria-label="New note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="Add a note for the team" />
              <div><Button size="sm" variant="outline" onClick={() => addNote.mutate()} disabled={!note.trim() || addNote.isPending}>Add note</Button></div>
            </section>
          </div>
        ) : null}
        <DialogFooter><Button variant="ghost" onClick={onClose}>Close</Button></DialogFooter>
        <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Delete this message?</AlertDialogTitle><AlertDialogDescription>The message and its notes are removed from the inbox.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction className="bg-[#B91C1C] text-white hover:bg-[#991B1B]" onClick={() => remove.mutate()}>Delete</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
