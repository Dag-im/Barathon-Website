"use client";

import type { ReactNode } from "react";
import type { FieldError } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** Small presentational helpers shared by the admin resource forms. Errors come from the API 422 details. */

export function FieldShell({ id, label, required, help, error, className, children }: { id: string; label: string; required?: boolean; help?: string; error?: FieldError | string; className?: string; children: ReactNode }) {
  const message = typeof error === "string" ? error : error?.message;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}{required ? <span className="text-[#B91C1C]" aria-hidden> *</span> : null}</Label>
      {children}
      {help ? <p id={`${id}-help`} className="text-xs text-[#6B7280]">{help}</p> : null}
      {message ? <p id={`${id}-err`} role="alert" className="text-xs text-[#B91C1C]">{message}</p> : null}
    </div>
  );
}

export const inputClass = "h-9";
export const selectClass = "h-9 w-full border border-[#878F9D] bg-white px-2 text-[14px]";

export function TextInput(props: React.ComponentProps<typeof Input> & { id: string; label: string; required?: boolean; help?: string; error?: FieldError | string }) {
  const { label, required, help, error, className, ...rest } = props;
  return (
    <FieldShell id={props.id} label={label} required={required} help={help} error={error}>
      <Input className={cn(inputClass, className)} aria-invalid={error ? true : undefined} {...rest} />
    </FieldShell>
  );
}

export function TextAreaInput(props: React.ComponentProps<typeof Textarea> & { id: string; label: string; required?: boolean; help?: string; error?: FieldError | string }) {
  const { label, required, help, error, className, ...rest } = props;
  return (
    <FieldShell id={props.id} label={label} required={required} help={help} error={error}>
      <Textarea className={className} aria-invalid={error ? true : undefined} {...rest} />
    </FieldShell>
  );
}

export function SelectInput({ id, label, options, required, help, error, value, onChange, placeholder = "None" }: {
  id: string; label: string; options: { value: string; label: string }[]; required?: boolean; help?: string; error?: FieldError | string;
  value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <FieldShell id={id} label={label} required={required} help={help} error={error}>
      <select id={id} className={selectClass} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </FieldShell>
  );
}

export function CheckInput({ id, label, checked, onChange, help }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void; help?: string }) {
  return (
    <div className="flex items-start gap-2">
      <input id={id} type="checkbox" className="mt-1 size-4 accent-[#2F447D]" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby={help ? `${id}-help` : undefined} />
      <div>
        <Label htmlFor={id}>{label}</Label>
        {help ? <p id={`${id}-help`} className="text-xs text-[#6B7280]">{help}</p> : null}
      </div>
    </div>
  );
}

/** Builds a message list from an API 422 so the form can show every problem, not just the first. */
export function apiFieldMessages(details: { field: string; message: string }[] | undefined): string[] {
  return (details ?? []).map((d) => (d.field && d.field !== "body" ? `${d.field}: ${d.message}` : d.message));
}

/** Empty string to null for optional fields. */
export const nn = (v: string | null | undefined): string | null => {
  const t = (v ?? "").trim();
  return t ? t : null;
};
