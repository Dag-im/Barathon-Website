import { NextResponse } from "next/server";
import { submitContact } from "@/lib/api/public";
import { ApiError } from "@/lib/api/errors";
import { contactSchema } from "@/lib/forms/contact";
import { env } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * No-JavaScript fallback for the contact form (defect gap). The form posts here as application/x-www-form-urlencoded.
 * On success the visitor is redirected (303) to /thank-you. On failure they return to /contact with an error code.
 * The same validation and API call as the server action are used.
 */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const back = (code: string, extra: Record<string, string> = {}) => {
    const url = new URL("/contact", env.siteUrl);
    url.searchParams.set("error", code);
    for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
    return NextResponse.redirect(url, 303);
  };
  if (!form) return back("invalid");
  const get = (k: string) => String(form.get(k) ?? "");
  if (get("website")) return NextResponse.redirect(new URL("/thank-you", env.siteUrl), 303);

  const parsed = contactSchema.safeParse({
    name: get("name"), email: get("email"), phone: get("phone"), company: get("company"),
    subject: get("subject") || "General enquiry", productSlug: get("productSlug"), message: get("message"),
    consent: get("consent") === "on" || get("consent") === "true", website: "", formStartedAt: Date.now() - 5000,
  });
  if (!parsed.success) return back("invalid");
  const d = parsed.data;
  try {
    await submitContact({
      name: d.name,
      email: d.email,
      phone: d.phone || undefined,
      message: [d.company ? `Company: ${d.company}` : null, d.message].filter(Boolean).join("\n"),
      subject: d.subject || undefined,
      productSlug: d.productSlug || undefined,
      sourcePath: "/contact",
      consent: d.consent,
      formStartedAt: d.formStartedAt,
    });
    return NextResponse.redirect(new URL("/thank-you", env.siteUrl), 303);
  } catch (e) {
    if (e instanceof ApiError && e.status === 429) return back("rate");
    return back("failed");
  }
}
