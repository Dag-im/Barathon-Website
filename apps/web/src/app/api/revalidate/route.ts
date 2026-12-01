import { revalidatePath, revalidateTag } from "next/cache";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SKEW_SECONDS = 300;

/**
 * On-demand revalidation from the API (defect item 8).
 * Contract with apps/api RevalidationService.send():
 *   X-Revalidate-Timestamp: the timestamp as a string, in milliseconds
 *   X-Revalidate-Signature: "sha256=" + HMAC-SHA256(REVALIDATE_SECRET, `${timestampHeader}.${rawBody}`) in hex
 *   body: JSON { tags, paths, ts (seconds) }
 * Responses: 401 for a missing or wrong signature, 401 "stale" for a timestamp more than five minutes away,
 * 400 for a malformed body, 200 with the revalidated tags and paths otherwise.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("x-revalidate-signature") ?? "";
  const tsHeader = req.headers.get("x-revalidate-timestamp") ?? "";
  if (!env.revalidateSecret || !sig.startsWith("sha256=")) return Response.json({ error: "unauthorised" }, { status: 401 });

  const tsNumber = Number(tsHeader);
  if (!tsHeader || !Number.isFinite(tsNumber) || tsNumber <= 0) return Response.json({ error: "stale" }, { status: 401 });
  // Accept milliseconds (what the API sends) or seconds.
  const tsSeconds = tsNumber > 1e11 ? tsNumber / 1000 : tsNumber;
  if (Math.abs(Date.now() / 1000 - tsSeconds) > MAX_SKEW_SECONDS) return Response.json({ error: "stale" }, { status: 401 });

  const expected = createHmac("sha256", env.revalidateSecret).update(`${tsHeader}.${raw}`).digest("hex");
  const given = sig.slice("sha256=".length);
  const ok = given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return Response.json({ error: "unauthorised" }, { status: 401 });

  let body: { tags?: unknown; paths?: unknown };
  try {
    body = JSON.parse(raw) as { tags?: unknown; paths?: unknown };
  } catch {
    return Response.json({ error: "malformed" }, { status: 400 });
  }
  const tags = Array.isArray(body.tags) ? body.tags.filter((t): t is string => typeof t === "string" && t.length > 0 && t.length < 200) : [];
  const paths = Array.isArray(body.paths) ? body.paths.filter((p): p is string => typeof p === "string" && p.startsWith("/") && p.length < 500) : [];
  for (const t of tags) revalidateTag(t);
  for (const p of paths) revalidatePath(p);
  return Response.json({ revalidated: true, tags, paths, now: Date.now() });
}
