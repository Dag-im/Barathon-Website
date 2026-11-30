"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { ResourceScreen, type ColumnDef, type FieldDef } from "@/components/admin/resource-screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const TYPES = [
  { value: "MOVED_301", label: "301 Moved permanently" },
  { value: "PERM_308", label: "308 Permanent redirect" },
  { value: "FOUND_302", label: "302 Found (temporary)" },
  { value: "TEMP_307", label: "307 Temporary redirect" },
];
const TYPE_LABEL = Object.fromEntries(TYPES.map((t) => [t.value, t.label.split(" ")[0]]));

const columns: ColumnDef[] = [
  { key: "sourcePath", label: "From", render: (r) => <code className="text-[13px]">{String(r.sourcePath)}</code> },
  { key: "targetPath", label: "To", render: (r) => <code className="text-[13px]">{String(r.targetPath)}</code> },
  { key: "type", label: "Type", render: (r) => TYPE_LABEL[String(r.type)] ?? String(r.type) },
  { key: "matchType", label: "Match", render: (r) => (r.matchType === "PREFIX" ? "Prefix" : "Exact") },
  { key: "hitCount", label: "Hits", render: (r) => String(r.hitCount ?? 0) },
  { key: "auto", label: "Source", render: (r) => (r.auto ? "Created by a slug change" : "Manual") },
];

const fields: FieldDef[] = [
  { key: "sourcePath", label: "From (path on this site)", type: "text", required: true, help: "Starts with /, for example /old-product-page" },
  { key: "targetPath", label: "To (path or full URL)", type: "text", required: true, help: "For example /products/new-slug" },
  { key: "type", label: "Redirect type", type: "select", required: true, options: TYPES, defaultValue: "MOVED_301" },
  { key: "matchType", label: "Match", type: "select", options: [{ value: "EXACT", label: "Exact path" }, { value: "PREFIX", label: "Everything under this path" }], defaultValue: "EXACT" },
  { key: "note", label: "Note", type: "text", nullable: true },
  { key: "enabled", label: "Enabled", type: "checkbox", defaultValue: true },
];

/** Redirects (defect D8). Sends sourcePath, targetPath, type (enum) and matchType, as the API requires. */
export default function RedirectsPage() {
  const [path, setPath] = useState("");
  const [testResult, setTestResult] = useState<string | null>(null);
  const test = useMutation({
    mutationFn: () => apiRequest<{ match: boolean; target?: string; type?: string }>("/admin/redirects/test", { method: "POST", body: { path } }),
    onSuccess: (r) => setTestResult(r.match ? `Redirects to ${r.target} (${TYPE_LABEL[r.type ?? ""] ?? r.type})` : "No redirect matches this path"),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Test failed"),
  });
  return (
    <div className="space-y-6">
      <section aria-labelledby="test-h" className="grid gap-3 border border-[#E5E7EB] bg-white p-4 md:max-w-[720px]">
        <h2 id="test-h" className="text-base font-semibold">Test a path</h2>
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1.5"><Label htmlFor="test-path">Path</Label><Input id="test-path" className="h-9 w-80" value={path} onChange={(e) => { setPath(e.target.value); setTestResult(null); }} placeholder="/product/…" /></div>
          <Button variant="outline" onClick={() => test.mutate()} disabled={!path.trim() || test.isPending}>Check</Button>
        </div>
        {testResult ? <p role="status" className="text-sm text-[#374151]">{testResult}</p> : null}
      </section>
      <ResourceScreen
        title="Redirects" resource="redirects" singular="redirect" columns={columns} fields={fields} emptyTitle="No redirects yet"
        canPublish={false} nameKey="sourcePath" searchPlaceholder="Search redirects"
      />
    </div>
  );
}
