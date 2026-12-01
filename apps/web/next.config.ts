import type { NextConfig } from "next";

const mediaBase = process.env.NEXT_PUBLIC_MEDIA_BASE_URL;

const mediaHost = (() => {
  if (!mediaBase) return null;
  try {
    return new URL(mediaBase);
  } catch {
    return null;
  }
})();

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: false,
  // Trailing slashes and case are normalised in src/middleware.ts in one 301 (defect N18: /About/ used to take two hops).
  skipTrailingSlashRedirect: true,
  experimental: {
    optimizePackageImports: ["lucide-react", "date-fns"],
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 31536000,
    remotePatterns: [
      ...(mediaHost
        ? [
            {
              protocol: mediaHost.protocol.replace(":", "") as "http" | "https",
              hostname: mediaHost.hostname,
              ...(mediaHost.port ? { port: mediaHost.port } : {}),
              pathname: "/**",
            },
          ]
        : []),
      { protocol: "http", hostname: "localhost", port: "9000", pathname: "/**" },
    ],
  },
  async redirects() {
    // Runtime proxies: /api/v1/* and /media/* are route handlers (src/app/api/v1, src/app/media) that read
    // API_INTERNAL_URL and MEDIA_PROXY_TARGET per request, so no upstream address is baked into the build.
    // Static legacy URLs from the live site (plan 5.11). Id-based legacy URLs (/product/<id>, /company/<id>, /comapny/<id>)
    // and CMS redirects are resolved at request time in src/middleware.ts from the API redirect table.
    const permanent = (source: string, destination: string) => ({ source, destination, permanent: true });
    return [
      permanent("/home", "/"),
      permanent("/index", "/"),
      permanent("/about-us", "/about"),
      permanent("/aboutus", "/about"),
      permanent("/contact-us", "/contact"),
      permanent("/contactus", "/contact"),
      permanent("/service", "/services"),
      permanent("/companies", "/brands"),
    ];
  },
  async headers() {
    const base = [{ source: "/:path*", headers: securityHeaders }];
    const admin = [
      {
        source: "/admin/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }],
      },
    ];
    // Base hubs (defect F8). When the image is built without an API these pages render on request, which Next answers
    // with no-store; this keeps them cacheable at the edge like the statically built pages (same TTL as ISR).
    const hubs = ["/", "/about", "/products", "/brands", "/news", "/contact", "/services", "/faq"].map((source) => ({
      source,
      headers: [{ key: "Cache-Control", value: "public, s-maxage=600, stale-while-revalidate=31535400" }],
    }));
    return [...base, ...admin, ...hubs];
  },
};

export default nextConfig;
