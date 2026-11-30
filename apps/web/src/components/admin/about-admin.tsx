"use client";

import { ResourceScreen, defaultPayload, type ColumnDef, type FieldDef } from "@/components/admin/resource-screen";
import { toMediaValue } from "@/lib/admin/media-values";
import type { AdminRow } from "@/lib/api/admin";

/*
 * About page content (defect N12, backend plan 3.12 and 6.3.5): leader message, timeline entries, mission items and values.
 * Each screen uses the standard admin routes of its resource (list, create, update, delete, reorder, publish).
 */

const yesNo = (v: unknown) => (v ? "Yes" : "No");

/** CEO and leader messages. One message is primary; the About page shows it by default. */
const leaderFields: FieldDef[] = [
  { key: "heading", label: "Heading", type: "text", required: true, defaultValue: "CEO's Message", help: "Shown above the message, for example CEO's Message." },
  { key: "name", label: "Name", type: "text", nullable: true },
  { key: "jobTitle", label: "Job title", type: "text", nullable: true },
  { key: "photoMediaId", label: "Photo", type: "media", mediaKind: "IMAGE", help: "Portrait photo. Choose from the media library or upload." },
  { key: "messageHtml", label: "Message", type: "html", required: true, help: "The message itself. Two short paragraphs are typical." },
  { key: "signatureMediaId", label: "Signature image", type: "media", mediaKind: "IMAGE", help: "Optional scanned signature." },
  { key: "isPrimary", label: "Primary message (shown on the About page)", type: "checkbox", defaultValue: false, help: "Choosing this clears the flag on the other messages." },
];

const leaderColumns: ColumnDef[] = [
  { key: "heading", label: "Heading" },
  { key: "name", label: "Name", render: (r) => String(r.name ?? "—") },
  { key: "jobTitle", label: "Job title", render: (r) => String(r.jobTitle ?? "—") },
  { key: "isPrimary", label: "Primary", render: (r) => yesNo(r.isPrimary) },
];

export function LeaderMessagesScreen() {
  return (
    <ResourceScreen
      title="CEO message" titleAs="h2" resource="leader-messages" singular="leader message" columns={leaderColumns} fields={leaderFields}
      emptyTitle="No leader message yet" nameKey="heading" searchPlaceholder="Search leader messages" reorderable
      toForm={(r: AdminRow) => ({
        ...r,
        heading: r.heading ?? "",
        name: r.name ?? "",
        jobTitle: r.jobTitle ?? "",
        messageHtml: r.messageHtml ?? "",
        photoMediaId: toMediaValue(r.photo ?? r.photoMedia),
        signatureMediaId: toMediaValue(r.signature ?? r.signatureMedia),
        isPrimary: Boolean(r.isPrimary),
      })}
    />
  );
}

/** Timeline entries, shown on the About page in the order below. */
const timelineFields: FieldDef[] = [
  { key: "yearLabel", label: "Year or period", type: "text", required: true, help: "For example 2007, 2007 - 2024 or Today." },
  { key: "startYear", label: "Start year (for sorting)", type: "number", nullable: true, help: "Optional four-digit year." },
  { key: "title", label: "Title", type: "text", required: true },
  { key: "description", label: "Description", type: "textarea", nullable: true, rows: 4 },
  { key: "imageMediaId", label: "Image", type: "media", mediaKind: "IMAGE" },
  { key: "icon", label: "Icon name", type: "text", nullable: true, help: "Optional icon name from the design library." },
  { key: "visible", label: "Visible on the site", type: "checkbox", defaultValue: true },
];

const timelineColumns: ColumnDef[] = [
  { key: "yearLabel", label: "Year" },
  { key: "title", label: "Title" },
  { key: "visible", label: "Visible", render: (r) => yesNo(r.visible) },
];

export function TimelineScreen() {
  return (
    <ResourceScreen
      title="Timeline" titleAs="h2" resource="timeline" singular="timeline entry" columns={timelineColumns} fields={timelineFields}
      emptyTitle="No timeline entries yet" nameKey="title" searchPlaceholder="Search timeline" reorderable visibleField="visible"
      toForm={(r: AdminRow) => ({
        ...r,
        startYear: r.startYear ?? "",
        description: r.description ?? "",
        icon: r.icon ?? "",
        imageMediaId: toMediaValue(r.image ?? r.imageMedia),
        visible: Boolean(r.visible),
      })}
    />
  );
}

/** Mission statements and values. Both use the core values resource, filtered by group. */
function coreValueFields(label: string): FieldDef[] {
  return [
    { key: "title", label, type: "text", required: true },
    { key: "description", label: "Details", type: "textarea", nullable: true, rows: 3 },
    { key: "icon", label: "Icon name", type: "text", nullable: true },
  ];
}

const coreValueColumns: ColumnDef[] = [
  { key: "title", label: "Text" },
  { key: "description", label: "Details", render: (r) => String(r.description ?? "—") },
];

export function CoreValuesScreen({ group }: { group: "MISSION" | "VALUE" }) {
  const isMission = group === "MISSION";
  return (
    <ResourceScreen
      title={isMission ? "Mission statements" : "Values"} titleAs="h2" resource="core-values" singular={isMission ? "mission statement" : "value"}
      columns={coreValueColumns} fields={coreValueFields(isMission ? "Statement" : "Value")} emptyTitle={isMission ? "No mission statements yet" : "No values yet"}
      nameKey="title" searchPlaceholder={isMission ? "Search mission statements" : "Search values"} reorderable extraQuery={{ group }}
      fromForm={(v) => ({ ...defaultPayload(coreValueFields(isMission ? "Statement" : "Value"), v), group })}
    />
  );
}
