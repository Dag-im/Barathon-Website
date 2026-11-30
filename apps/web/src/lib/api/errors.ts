/** Problem-details error from the API (backend plan 6.1.4). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: { field: string; message: string; code?: string }[];
  readonly requestId: string | null;
  /** Seconds to wait before retrying (from the Retry-After header on 429 responses). */
  readonly retryAfter: number | null;

  constructor(status: number, code: string, message: string, details: ApiError["details"] = [], requestId: string | null = null, retryAfter: number | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
    this.retryAfter = retryAfter;
  }

  /** Field errors keyed by field name, for react-hook-form setError. */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const d of this.details) if (d.field && !out[d.field]) out[d.field] = d.message;
    return out;
  }
}

export async function toApiError(res: Response): Promise<ApiError> {
  let body: Partial<{ statusCode: number; code: string; message: string; details: ApiError["details"]; requestId: string }> = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON error body */
  }
  return new ApiError(
    res.status,
    body.code ?? (res.status === 404 ? "NOT_FOUND" : "INTERNAL"),
    body.message ?? res.statusText ?? "Request failed",
    body.details ?? [],
    body.requestId ?? null,
    retryAfterSeconds(res.headers.get("retry-after")),
  );
}

/** Parses Retry-After as seconds (the header may also be an HTTP date). */
export function retryAfterSeconds(value: string | null): number | null {
  if (!value) return null;
  const n = Number(value);
  if (Number.isFinite(n)) return Math.max(0, Math.round(n));
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : Math.max(0, Math.round((t - Date.now()) / 1000));
}

/** Human message for a 429, using Retry-After when present. */
export function rateLimitMessage(e: ApiError, fallback = "Too many attempts."): string {
  if (e.status !== 429) return e.message;
  return e.retryAfter ? `${fallback} Try again in ${e.retryAfter} seconds.` : fallback;
}
