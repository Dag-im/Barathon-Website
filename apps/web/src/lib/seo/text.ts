/**
 * Plain-text helpers for meta descriptions. Used when the API provides no description for a page: the first sentence of
 * the page content is used instead, so no page falls back to a generic tagline (defect F4).
 */

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "-", mdash: "-", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"' };

export function htmlToText(html: string | null | undefined): string {
  return String(html ?? "")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
      if (code.startsWith("#x")) return String.fromCodePoint(parseInt(code.slice(2), 16));
      if (code.startsWith("#")) return String.fromCodePoint(parseInt(code.slice(1), 10));
      return ENTITY[code.toLowerCase()] ?? " ";
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** The first sentence of the text, cut at a word boundary when it is longer than `max` characters. */
export function firstSentence(text: string | null | undefined, max = 160): string | null {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return null;
  const match = clean.match(/^.*?[.!?](?=\s|$)/);
  let sentence = (match ? match[0] : clean).trim();
  if (sentence.length > max) {
    const cut = sentence.slice(0, max - 1);
    sentence = `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 40)).trimEnd()}…`;
  }
  return sentence.length >= 20 ? sentence : null;
}

/** Walks a block list and returns the first HTML or text field that has visible words. */
export function contentText(value: unknown, depth = 0): string | null {
  if (depth > 6 || value === null || value === undefined) return null;
  if (typeof value === "string") return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = contentText(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const [key, field] of Object.entries(record)) {
      if (typeof field === "string" && /html$/i.test(key)) {
        const text = htmlToText(field);
        if (text) return text;
      }
    }
    for (const [key, field] of Object.entries(record)) {
      if (typeof field === "object" && field !== null && key !== "image" && key !== "logo" && key !== "photo") {
        const hit = contentText(field, depth + 1);
        if (hit) return hit;
      }
    }
  }
  return null;
}
