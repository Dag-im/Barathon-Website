/** Plain text from sanitised HTML (for JSON-LD answers). Never used for rendering. */
export function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

/**
 * Removes iframes that have no usable src (defect F7). A sanitiser that drops a disallowed embed can leave an empty
 * `<iframe>` behind; an empty frame is inert but still shows as an empty box and a focusable element for some readers.
 */
export function stripEmptyIframes(html: string): string {
  return html.replace(/<iframe\b(?![^>]*\bsrc\s*=\s*["']\s*[^"'\s][^"']*["'])[^>]*>(?:\s*<\/iframe>)?/gi, "");
}
