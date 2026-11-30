"use client";

import { useEffect, useState } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Underline from "@tiptap/extension-underline";
import Image from "@tiptap/extension-image";
import { Bold, Italic, Underline as UnderlineIcon, Heading2, Heading3, List, ListOrdered, Quote, Link2, ImagePlus, Minus, Youtube, Undo2, Redo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MediaPickerDialog, type MediaValue } from "@/components/admin/media-picker";
import { parseYoutube } from "@/lib/utils/youtube";
import { cn } from "@/lib/utils";

/**
 * Rich-text editor (Tiptap). Produces HTML limited to the tags the API sanitiser allows (defect gap: plain textareas).
 * Images come from the media library. YouTube links become the [video:ID] shortcode that the public site renders
 * as a playable in-page video. The API sanitises the HTML again on save.
 */
export function RichTextField({ label, value, onChange, help, id = "rich-text", required, error }: { label: string; value: string; onChange: (html: string) => void; help?: string; id?: string; required?: boolean; error?: string }) {
  const [imageOpen, setImageOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3, 4] } }),
      Underline,
      Image.configure({ allowBase64: false, HTMLAttributes: { loading: "lazy" } }),
      Link.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer" } }),
    ],
    content: value || "",
    immediatelyRender: false,
    editorProps: {
      attributes: { id, "aria-label": label, class: "prose-site min-h-[220px] px-4 py-3 outline-none focus:outline-none" },
    },
    onUpdate: ({ editor: e }) => onChange(e.getHTML()),
  });

  // Keep the editor in sync when the form is reset to a different record.
  useEffect(() => {
    if (editor && value !== editor.getHTML() && !editor.isFocused) editor.commands.setContent(value || "", false);
  }, [value, editor]);

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}{required ? <span className="text-[#B91C1C]" aria-hidden> *</span> : null}</Label>
      <div className="border border-[#878F9D] bg-white focus-within:ring-2 focus-within:ring-[#2F447D]/30">
        <Toolbar editor={editor} onImage={() => setImageOpen(true)} onLink={() => setLinkOpen(true)} onVideo={() => setVideoOpen(true)} />
        <EditorContent editor={editor} />
      </div>
      {help ? <p className="text-xs text-[#6B7280]">{help}</p> : null}
      {error ? <p id={`${id}-err`} role="alert" className="text-xs text-[#B91C1C]">{error}</p> : null}
      <MediaPickerDialog open={imageOpen} onOpenChange={setImageOpen} kind="IMAGE" onPick={(m: MediaValue) => { editor?.chain().focus().setImage({ src: m.url, alt: m.alt ?? "" }).run(); setImageOpen(false); }} />
      <LinkDialog open={linkOpen} onOpenChange={setLinkOpen} editor={editor} />
      <VideoDialog open={videoOpen} onOpenChange={setVideoOpen} editor={editor} />
    </div>
  );
}

function Toolbar({ editor, onImage, onLink, onVideo }: { editor: Editor | null; onImage: () => void; onLink: () => void; onVideo: () => void }) {
  if (!editor) return <div className="h-10 border-b border-[#E5E7EB] bg-[#F8F9FA]" />;
  const btn = (label: string, active: boolean, onClick: () => void, Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>) => (
    <Button key={label} type="button" variant="ghost" size="icon-sm" aria-label={label} aria-pressed={active} onClick={onClick} className={cn("text-[#374151]", active && "bg-[#E0E7F5] text-[#1E3A8A]")}>
      <Icon aria-hidden className="size-4" />
    </Button>
  );
  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5 border-b border-[#E5E7EB] bg-[#F8F9FA] px-2 py-1">
      {btn("Bold", editor.isActive("bold"), () => editor.chain().focus().toggleBold().run(), Bold)}
      {btn("Italic", editor.isActive("italic"), () => editor.chain().focus().toggleItalic().run(), Italic)}
      {btn("Underline", editor.isActive("underline"), () => editor.chain().focus().toggleUnderline().run(), UnderlineIcon)}
      {btn("Heading 2", editor.isActive("heading", { level: 2 }), () => editor.chain().focus().toggleHeading({ level: 2 }).run(), Heading2)}
      {btn("Heading 3", editor.isActive("heading", { level: 3 }), () => editor.chain().focus().toggleHeading({ level: 3 }).run(), Heading3)}
      {btn("Bulleted list", editor.isActive("bulletList"), () => editor.chain().focus().toggleBulletList().run(), List)}
      {btn("Numbered list", editor.isActive("orderedList"), () => editor.chain().focus().toggleOrderedList().run(), ListOrdered)}
      {btn("Quote", editor.isActive("blockquote"), () => editor.chain().focus().toggleBlockquote().run(), Quote)}
      {btn("Link", editor.isActive("link"), onLink, Link2)}
      {btn("Insert image", false, onImage, ImagePlus)}
      {btn("Insert YouTube video", false, onVideo, Youtube)}
      {btn("Divider", false, () => editor.chain().focus().setHorizontalRule().run(), Minus)}
      {btn("Undo", false, () => editor.chain().focus().undo().run(), Undo2)}
      {btn("Redo", false, () => editor.chain().focus().redo().run(), Redo2)}
    </div>
  );
}

function LinkDialog({ open, onOpenChange, editor }: { open: boolean; onOpenChange: (o: boolean) => void; editor: Editor | null }) {
  const [href, setHref] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const apply = () => {
    const url = href.trim();
    if (!url) { editor?.chain().focus().unsetLink().run(); onOpenChange(false); return; }
    if (!/^(https?:\/\/|mailto:|tel:|\/)/i.test(url)) { setErr("Use a full https:// link, a path starting with /, mailto: or tel:"); return; }
    editor?.chain().focus().extendMarkRange("link").setLink({ href: url, target: url.startsWith("http") ? "_blank" : null }).run();
    setErr(null);
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (o) setHref(editor?.getAttributes("link").href ?? ""); onOpenChange(o); }}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader><DialogTitle>Link</DialogTitle><DialogDescription>Leave empty to remove the link.</DialogDescription></DialogHeader>
        <div className="grid gap-1.5"><Label htmlFor="rt-link">Address</Label><Input id="rt-link" className="h-9" value={href} onChange={(e) => setHref(e.target.value)} aria-invalid={err ? true : undefined} />{err ? <p role="alert" className="text-xs text-[#B91C1C]">{err}</p> : null}</div>
        <DialogFooter><Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={apply}>Apply</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Inserts the [video:ID] shortcode for a YouTube URL (validated the same way as the API). */
function VideoDialog({ open, onOpenChange, editor }: { open: boolean; onOpenChange: (o: boolean) => void; editor: Editor | null }) {
  const [url, setUrl] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const parsed = parseYoutube(url);
  const insert = () => {
    if (!parsed) { setErr("Paste a YouTube link, for example https://youtu.be/AJSPVh_fCoY"); return; }
    editor?.chain().focus().insertContent({ type: "paragraph", content: [{ type: "text", text: `[video:${parsed.youtubeId}]` }] }).run();
    setUrl(""); setErr(null); onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader><DialogTitle>Insert YouTube video</DialogTitle><DialogDescription>The video plays on the page. Uploaded videos are added from the Videos module.</DialogDescription></DialogHeader>
        <div className="grid gap-1.5"><Label htmlFor="rt-video">YouTube link</Label><Input id="rt-video" className="h-9" value={url} onChange={(e) => { setUrl(e.target.value); setErr(null); }} aria-invalid={err ? true : undefined} />{err ? <p role="alert" className="text-xs text-[#B91C1C]">{err}</p> : parsed ? <p className="text-xs text-[#166534]">Video ID {parsed.youtubeId}</p> : null}</div>
        <DialogFooter><Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={insert}>Insert</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
