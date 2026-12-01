"use client";

import { useParams } from "next/navigation";
import { BlocksEditor } from "@/components/admin/blocks-editor";

/** Sections of one generic page (block editor, plan 8.8). */
export default function PageSectionsPage() {
  const { id } = useParams<{ id: string }>();
  return <BlocksEditor pageId={id} title="Page sections" />;
}
