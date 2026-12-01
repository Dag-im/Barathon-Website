"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { ResourceScreen, type ColumnDef, type FieldDef } from "@/components/admin/resource-screen";
import { RichTextField } from "@/components/admin/rich-text-field";
import { TextAreaInput, TextInput } from "@/components/admin/forms/form-kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useForm, Controller } from "react-hook-form";
import { DiscardPrompt } from "@/components/admin/resource-screen";
import { saveProblems, htmlIsEmpty } from "@/lib/admin/form-errors";

type Faq = { id: string; question: string; answerHtml: string; sortOrder: number; status?: string };
type Group = { id: string; title: string; slug: string; version: number; items?: Faq[]; faqs?: Faq[] };

const groupFields: FieldDef[] = [
  { key: "title", label: "Group title", type: "text", required: true },
  { key: "slug", label: "Slug", type: "slug", nullable: true },
];

/**
 * FAQ groups and their questions (defects D7). Groups use the generic screen. Choose "Questions" on a group to edit its
 * items through /admin/faq-groups/:id/faqs, which keeps the item order with reorder.
 */
export default function FaqPage() {
  const [selected, setSelected] = useState<Group | null>(null);
  const columns: ColumnDef[] = [
    { key: "title", label: "Group" },
    { key: "slug", label: "Slug" },
    { key: "questions", label: "Questions", render: (r) => String(((r.items ?? r.faqs ?? []) as unknown[]).length) },
    { key: "actions", label: "", render: (r) => (
      <Button variant="outline" size="sm" onClick={() => setSelected(r as unknown as Group)}>Questions</Button>
    ) },
  ];
  return (
    <div className="space-y-8">
      <ResourceScreen
        title="FAQ groups" resource="faq-groups" singular="FAQ group" columns={columns} fields={groupFields} emptyTitle="No FAQ groups yet"
        nameKey="title" searchPlaceholder="Search FAQ groups"
      />
      {selected ? <FaqItems group={selected} onClose={() => setSelected(null)} /> : null}
    </div>
  );
}

function FaqItems({ group, onClose }: { group: Group; onClose: () => void }) {
  const qc = useQueryClient();
  const detail = useQuery({ queryKey: ["admin", "faq-groups", group.id], queryFn: () => apiRequest<Group>(`/admin/faq-groups/${group.id}`) });
  const items = [...(detail.data?.items ?? detail.data?.faqs ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const [editing, setEditing] = useState<Faq | "new" | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "faq-groups"] }); };
  const remove = useMutation({
    mutationFn: (id: string) => apiRequest(`/admin/faq-groups/${group.id}/faqs/${id}`, { method: "DELETE" }),
    onSuccess: () => { toast.success("Question deleted"); refresh(); },
    onError: () => toast.error("Could not delete the question"),
  });
  const reorder = useMutation({
    mutationFn: (ids: string[]) => apiRequest(`/admin/faq-groups/${group.id}/faqs/reorder`, { method: "PATCH", body: { ids } }),
    onSuccess: refresh,
    onError: () => toast.error("Could not change the order"),
  });
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const ids = items.map((x) => x.id);
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    reorder.mutate(ids);
  };
  return (
    <section aria-labelledby="faq-items-h" className="space-y-4 border-t border-[#E5E7EB] pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="faq-items-h" className="text-lg font-semibold">Questions in “{group.title}”</h2>
          <p className="text-[13px] text-[#4B5563]">Answers can use bold, lists and links. Shown in the order below.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setEditing("new")}><Plus aria-hidden className="size-4" />New question</Button>
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </div>
      </div>
      {detail.isError ? <p role="alert" className="text-[#991B1B]">Could not load this group.</p> : null}
      {items.length === 0 && !detail.isPending ? <p className="text-[#4B5563]">No questions yet.</p> : null}
      <ol className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-white">
        {items.map((it, i) => (
          <li key={it.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
            <div className="min-w-[220px] flex-1">
              <p className="font-medium">{it.question}</p>
              <div className="prose-site mt-1 line-clamp-2 text-sm text-[#4B5563]" dangerouslySetInnerHTML={{ __html: it.answerHtml }} />
            </div>
            <div className="flex gap-1">
              <Button variant="ghost" size="icon-sm" aria-label={`Move question ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp aria-hidden className="size-4" /></Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Move question ${i + 1} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown aria-hidden className="size-4" /></Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Edit question ${i + 1}`} onClick={() => setEditing(it)}><Pencil aria-hidden className="size-4" /></Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Delete question ${i + 1}`} onClick={() => remove.mutate(it.id)}><Trash2 aria-hidden className="size-4 text-[#B91C1C]" /></Button>
            </div>
          </li>
        ))}
      </ol>
      {editing ? <FaqItemForm groupId={group.id} item={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} /> : null}
    </section>
  );
}

function FaqItemForm({ groupId, item, onClose, onSaved }: { groupId: string; item: Faq | null; onClose: () => void; onSaved: () => void }) {
  const [issues, setIssues] = useState<string[]>([]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const { register, handleSubmit, control, setError, clearErrors, formState: { errors, isDirty } } = useForm<{ question: string; answerHtml: string }>({
    defaultValues: { question: item?.question ?? "", answerHtml: item?.answerHtml ?? "" },
  });
  const save = useMutation({
    mutationFn: (v: { question: string; answerHtml: string }) => {
      const body = { question: v.question.trim(), answerHtml: v.answerHtml };
      return item
        ? apiRequest(`/admin/faq-groups/${groupId}/faqs/${item.id}`, { method: "PATCH", body })
        : apiRequest(`/admin/faq-groups/${groupId}/faqs`, { method: "POST", body: { ...body, status: "PUBLISHED" } });
    },
    onSuccess: () => { toast.success("Question saved"); onSaved(); },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 422) {
        const { mapped, problems } = saveProblems(e, ["question", "answerHtml"]);
        for (const [k, m] of Object.entries(mapped)) setError(k as "question" | "answerHtml", { message: m });
        setIssues(problems);
        toast.error(Object.keys(mapped).length ? "Check the highlighted fields" : problems[0] ?? "Check the question");
      } else {
        const message = e instanceof ApiError ? e.message : "Could not save the question. Try again.";
        setIssues([message]);
        toast.error(message);
      }
    },
  });
  const requestClose = () => (isDirty && !save.isPending ? setConfirmDiscard(true) : onClose());
  return (
    <Dialog open onOpenChange={(o) => !o && requestClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[720px]">
        <DialogHeader><DialogTitle>{item ? "Edit question" : "New question"}</DialogTitle><DialogDescription>Keep answers short and factual. Fields marked * are required.</DialogDescription></DialogHeader>
        {issues.length ? (
          <div role="alert" className="border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-sm text-[#991B1B]"><ul className="list-disc ps-5">{issues.map((m) => <li key={m}>{m}</li>)}</ul></div>
        ) : null}
        <form id="faq-item-form" noValidate className="grid gap-4" onSubmit={handleSubmit((v) => {
          clearErrors();
          setIssues([]);
          if (!v.question.trim()) { setError("question", { message: "The question is required" }); setIssues(["The question is required"]); return; }
          if (htmlIsEmpty(v.answerHtml)) { setError("answerHtml", { message: "The answer is required" }); setIssues(["The answer is required"]); return; }
          save.mutate(v);
        })}>
          <TextAreaInput id="faq-q" label="Question" rows={2} required {...register("question")} error={errors.question} />
          <Controller control={control} name="answerHtml" render={({ field }) => <RichTextField id="faq-a" label="Answer" required value={field.value} onChange={field.onChange} error={errors.answerHtml?.message} />} />
        </form>
        <DialogFooter><Button variant="ghost" onClick={requestClose}>Cancel</Button><Button type="submit" form="faq-item-form" loading={save.isPending} disabled={save.isPending}>Save question</Button></DialogFooter>
        <DiscardPrompt open={confirmDiscard} onCancel={() => setConfirmDiscard(false)} onDiscard={onClose} />
      </DialogContent>
    </Dialog>
  );
}
