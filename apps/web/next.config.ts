import type { NextConfig } from "next";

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
    // Only static files under public/ go through the optimiser. CMS media is never passed to next/image (see
    // src/components/media/cms-image.tsx): the API's own AVIF/WebP variants are used instead, so there are no remote
    // patterns here and no /_next/image request for media, which the web container could not reach in local Docker.
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 31536000,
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
    return [...base, ...admin];
  },
};

export default nextConfig;
