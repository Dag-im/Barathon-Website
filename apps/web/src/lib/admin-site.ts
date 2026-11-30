import { env } from "@/lib/env";

/** Absolute URL on the public origin, used by admin previews only (never on the public site). */
export const absoluteSiteUrl = (path: string) => `${env.siteUrl}${path.startsWith("/") ? path : `/${path}`}`;
