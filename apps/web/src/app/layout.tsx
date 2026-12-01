import type { Metadata } from "next";
import { Toaster } from "@/components/ui/sonner";
import { roboto } from "./fonts";
import { getSite } from "@/lib/api/public";
import { toMetadata } from "@/lib/seo/metadata";
import { env } from "@/lib/env";
import { absoluteUrl } from "@/lib/seo/urls";
import { fallbackAtBuild } from "@/lib/api/build";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite().catch(fallbackAtBuild(null));
  const siteName = site?.siteName || "Baraton Group Co.";
  const defaults = site?.seoDefaults;
  return {
    metadataBase: new URL(env.siteUrl),
    title: { default: defaults?.defaultTitle || siteName, template: defaults?.titleTemplate?.includes("%s") ? defaults.titleTemplate : "%s | Baraton Group Co." },
    description: defaults?.defaultDescription ?? site?.tagline ?? "Importer and distributor of rock drilling, compressed air and construction equipment in Ethiopia.",
    applicationName: siteName,
    formatDetection: { telephone: true, email: true, address: false },
    openGraph: { siteName, locale: "en_US", type: "website", images: [{ url: absoluteUrl("/opengraph-image"), width: 1200, height: 630, alt: siteName }] },
    twitter: { card: "summary_large_image", site: defaults?.twitterHandle ?? undefined, images: [absoluteUrl("/opengraph-image")] },
    verification: site?.analytics.searchConsoleVerification ? { google: site.analytics.searchConsoleVerification } : undefined,
    icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }], apple: [{ url: "/apple-icon.png" }] },
    manifest: "/manifest.webmanifest",
    robots: !env.enableIndexing || defaults?.siteNoindex ? { index: false, follow: false } : undefined,
    other: { "msapplication-TileColor": "#2F447D" },
  };
}

export const viewport = { themeColor: "#2F447D", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={env.defaultLocale} className={roboto.variable} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(location.pathname.indexOf('/admin')===0&&localStorage.getItem('bt-theme')==='dark'){document.documentElement.classList.add('dark')}}catch(e){}",
          }}
        />
        <link rel="preload" href="/fonts/afacad-flux-latin-700.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {children}
        <Toaster position="bottom-right" richColors={false} />
      </body>
    </html>
  );
}
