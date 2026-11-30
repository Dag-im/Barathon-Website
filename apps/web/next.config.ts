import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const mediaBase = process.env.NEXT_PUBLIC_MEDIA_BASE_URL;
const apiInternal = process.env.API_INTERNAL_URL ?? "http://localhost:3001";
// Origin that serves the public media bucket (MinIO or a CDN). When set, /media/* on this site is proxied there, so
// NEXT_PUBLIC_MEDIA_BASE_URL can point at the web origin (defect D14). Rewrites are fixed at build time.
const mediaProxyTarget = (process.env.MEDIA_PROXY_TARGET ?? "").replace(/\/+$/, "");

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
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiInternal}/api/v1/:path*`,
      },
      ...(mediaProxyTarget ? [{ source: "/media/:path*", destination: `${mediaProxyTarget}/:path*` }] : []),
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
    return isProd ? [...base, ...admin] : [...base, ...admin];
  },
};

export default nextConfig;
