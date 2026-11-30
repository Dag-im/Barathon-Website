import type { ApiError } from "@/lib/api/errors";

export type ApiDetail = { field: string; message: string; code?: string };

/**
 * Maps the API 422 details onto form fields (defect N6). A detail names a field path such as `introHtml` or
 * `lists.0.title`; the first path segment is used when it is a form field. Anything that has no field on the form is
 * returned in `unmapped` so the dialog can show it in full instead of failing silently.
 */
export function mapServerErrors(details: ApiDetail[], fieldNames: string[]): { mapped: Record<string, string>; unmapped: string[] } {
  const mapped: Record<string, string> = {};
  const unmapped: string[] = [];
  for (const d of details) {
    const path = d.field ?? "";
    const head = path.split(".")[0] ?? "";
    const target = fieldNames.includes(path) ? path : head && head !== "seo" && fieldNames.includes(head) ? head : null;
    if (target) {
      if (!mapped[target]) mapped[target] = d.message;
    } else {
      unmapped.push(path && path !== "body" ? `${path}: ${d.message}` : d.message);
    }
  }
  return { mapped, unmapped };
}

/** The list of problems to show for a failed save: field messages first, then the unmapped ones, or the envelope message. */
export function saveProblems(e: ApiError, fieldNames: string[]) {
  const { mapped, unmapped } = mapServerErrors(e.details ?? [], fieldNames);
  const problems = unmapped.length ? unmapped : Object.values(mapped);
  return { mapped, problems: problems.length ? problems : [e.message || "The server rejected the change."] };
}

/** True when the rich text value has no visible text (an empty editor is "<p></p>"). */
export const htmlIsEmpty = (html: unknown): boolean => String(html ?? "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim() === "";
