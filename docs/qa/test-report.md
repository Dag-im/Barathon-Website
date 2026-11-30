# Barathon Trading QA Report (PARTIAL, updated as the run progresses)

Status: in progress. Sections marked TODO are not yet verified.

## 1. Environment and how it was run

- Node 22, pnpm 10, Postgres 16 (localhost:5432, DB `barathon` seeded: 9 products, 9 brands, 2 services, 12 videos, 4 pages, 1 admin).
- MinIO unavailable, Cloudinary unreachable. The API has no env switch for the in-memory storage driver (only tests override it), so a QA launcher `docs/qa/scripts/api-memory.js` boots the built API like `main.ts` but with `MemoryStorageDriver`. Used for upload tests. Anything about real MinIO is BLOCKED.
- API: `pnpm --filter api build`; from `apps/api`: `REVALIDATE_SECRET=qa-revalidate-secret-0123456789-abcdefghij WEB_REVALIDATE_URL=http://localhost:3100/api/revalidate PORT=4010 ALLOWED_ORIGINS=http://localhost:3100 PUBLIC_SITE_URL=http://localhost:3100 PUBLIC_MEDIA_BASE_URL=http://localhost:3100/media API_PUBLIC_URL=http://localhost:4010/api/v1 FFMPEG_PATH=/usr/bin/ffmpeg node ../../docs/qa/scripts/api-memory.js`
- Web (production build, real API): `NEXT_PUBLIC_USE_MOCKS=0 NEXT_PUBLIC_SITE_URL=http://localhost:3100 API_INTERNAL_URL=http://localhost:4010 REVALIDATE_SECRET=<same> PREVIEW_SECRET=qa-preview-secret-0123456789-abcdefghij NEXT_PUBLIC_MEDIA_BASE_URL=http://localhost:3100/media pnpm --filter web build` then `pnpm exec next start -p 3100` (Next warns that `next start` does not work with `output: standalone`; it ran anyway).
- Scripts in `docs/qa/scripts/`: api-memory.js, contract-public.js, seo-crawl.js, auth-probe.js, admin-auth-ui.js, admin-tour.js, admin-crud-ui.js.

## 2. Suite results (evidence)

| Suite | Result |
|---|---|
| `pnpm --filter api test` | PASS 26/26 (1 suite) |
| `pnpm --filter api test:e2e` (TEST_DATABASE_URL=barathon_test) | PASS 21/21 (auth 9, catalogue 10, seed 2) |
| `pnpm --filter web exec tsc --noEmit` | PASS |
| `pnpm --filter web build` against real API | PASS, 40 pages. Note every public route is `ƒ` dynamic and responses carry `Cache-Control: private, no-cache, no-store` (ISR not effective) |

Passing suites did not catch any of the contract defects below: there are no web tests, and the API tests never use the web's request bodies.

## 3. Defects found so far (prioritised)

| ID | Sev | Component | Finding |
|---|---|---|---|
| D1 | Blocker | web product detail | `/products/<slug>` renders an empty main (HTTP 200, server component throws `Cannot read properties of undefined (reading 'length')`). Web `ProductDto.features` (page.tsx `p.features.length`) is not in the API response. All 9 product pages broken. Fix: add `features` to API DTO or make web tolerant. File: apps/web/src/app/(public)/products/[slug]/page.tsx, apps/api/src/catalogue/products.read.ts |
| D2 | Blocker | web service detail | `/services/<slug>` returns HTTP 500. API service detail lacks `process`, `relatedBrands`, `relatedProducts`, `faqs` that the page reads. File: apps/web/src/app/(public)/services/[slug]/page.tsx, apps/api/src/catalogue/services.ts |
| D3 | Blocker | admin settings | `/admin/settings` crashes to the global "Something went wrong" page. Web expects flat `{siteName, seoDefaults, footer.copyright}`; API returns grouped `{branding, header, footer.copyrightText, seo.seoDefaults, ...}`. The PUT body is also wrong. Site settings cannot be edited. File: apps/web/src/app/admin/(dashboard)/settings/page.tsx |
| D4 | Blocker | admin products | Create/edit product returns 422 `Unrecognized key(s): categorySlug, brandSlug, country`. API takes `brandId`, `categoryId`, `countryName/countryCode`. Products cannot be created or edited via UI. File: apps/web/src/app/admin/(dashboard)/products/page.tsx |
| D5 | Blocker | admin brands | Create/edit brand 422: `isExclusiveAgent`, `country` unrecognized (API: `kind`, `countryName`, `countryCode`). File: .../brands/page.tsx |
| D6 | Critical | API admin posts | `GET /admin/posts` returns 500 (Prisma validation: list orders by `sortOrder`, which Post lacks). News admin list unusable ("Could not load news"). File: apps/api/src/common/content/content-crud.ts / editorial.ts PostsService |
| D7 | Critical | API admin FAQ | `POST /admin/faq-groups` returns 500 (same default `sortOrder` ordering suspected). FAQ groups cannot be created. File: apps/api/src/editorial/editorial.ts |
| D8 | Major | admin redirects | Form sends `{source,target,type:""}`; API requires `sourcePath`, `targetPath`, `type` enum. Redirect creation fails with 422. Redirect list also depends on field names. File: .../seo/redirects/page.tsx |
| D9 | Major | admin audit log | Web calls `GET /admin/audit-log`; API route is `/admin/audit-logs`. 404, audit screen empty. File: apps/web/src/lib/api/admin.ts |
| D10 | Major | admin lists | Product list Brand/Category columns are empty (web reads `brandSlug/categorySlug`, API returns `brand`/`category` objects). Every product shows a "1 warning" badge. |
| D11 | Minor | branding | Names inconsistent: titles on home/about/detail pages use "Barathon Trading" (API seed siteName, template `%s | Barathon Trading`), list pages use hard-coded "Baraton Group Co.", footer "Baraton Group Co.". Plan seed default is "Baraton Group Co." |
| D12 | Major | SEO | No `og:image` on any page; Product pages have no Product JSON-LD (only Organization+WebSite, because they crash); two BreadcrumbList blocks emitted on most pages; Home/About/category have empty meta description; /contact has no robots meta. |
| D13 | Minor | web | Legacy `/product/<id>` redirects to `/products` (documented known gap). `next start` incompatible with `output: standalone`. API 429 lacks `Retry-After`. Forced-change page shows generic "Validation failed" when the new password equals the reset constant. |
| D14 | Minor | media | Web has no `/media/*` rewrite/proxy, while `PUBLIC_MEDIA_BASE_URL` points at the web origin; deployment must provide the proxy. |

## 4. Verified working (evidence this run)

- Login through web proxy sets `bt_at` (HttpOnly, 15 min), `bt_rt` (HttpOnly, SameSite=Strict, Path=/api/v1/auth), `bt_csrf` (readable); no token in body.
- CSRF: POST without/wrong token 403 `CSRF_INVALID`; evil Origin 403; no cookie 401; CORS blocks foreign origin; Bearer header rejected 401.
- Refresh rotation; replay within 10 s `REFRESH_RACE`; replay after 10 s `REFRESH_REUSE` and family revoked.
- Login rate limit 429 after ~5 attempts/window; lockout 423 `ACCOUNT_LOCKED` after repeated failures; `admin:unlock` clears.
- Forgot password via UI: generic message; login with the constant redirects every /admin route to `/admin/change-password-required`; restricted API: admin routes 403 `PASSWORD_CHANGE_REQUIRED`, `/auth/me` 200; new password equal to the constant rejected (422); weak password rejected; valid change then dashboard loads. Unknown identifier returns the identical 200 message. 4th request in the hour: 429 (3/hour/IP).
- Production boot with `ADMIN_RESET_PASSWORD` placeholder (`change-me-...`, `...Placeholder...`) is refused: "ADMIN_RESET_PASSWORD is a placeholder value".
- Real `dist/main.js` headers: CSP, `Permissions-Policy`, no `X-Powered-By`, `Referrer-Policy: no-referrer`.
- Public pages home/about/products/brands/services/contact/news/faq/search/thank-you return 200 with one h1 each; 404 page returns 404 + noindex; footer credit "Developed by Dagim Meseret" present on all pages, no "xyberlabs" in any crawled page HTML; sitemap.xml, video-sitemap.xml, robots.txt, manifest respond 200; /admin redirects to login; admin has `X-Robots-Tag: noindex`.

## 5. TODO (remaining)

Contact form end to end, videos (YouTube/upload/range/facade), revalidation webhook, XSS in rich text, homepage blocks, redirects, screenshots 1440/390, accessibility, checklists table, verdict.
