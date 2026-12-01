"use client";

import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * Share with visible feedback (defect N18). Uses the Web Share API when the device offers it, otherwise copies the
 * link and confirms with a toast. A cancelled share sheet is not an error.
 */
export function ShareButton({ url, title, label = "Share", variant = "ghost" }: { url: string; title: string; label?: string; variant?: "ghost" | "outline" }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied to the clipboard");
    } catch {
      toast.error("Could not copy the link. Copy it from the address bar.");
    }
  };
  const onClick = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ url, title });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    await copy();
  };
  return (
    <Button type="button" variant={variant} size="md" className="min-h-11" onClick={onClick} aria-label={`${label}: ${title}`}>
      <Share2 aria-hidden className="size-5" />
      {label}
    </Button>
  );
}
