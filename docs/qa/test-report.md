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

## 5. NOT TESTED (cover these in the retest after fixes)

The run was stopped on request. Everything below has NO evidence from this run and must not be read as PASS. A script `docs/qa/scripts/api-flows.js` (and `start-servers.sh`) was written for the first group but never completed a run (Postgres had stopped during the session and was restarted; a server restart was in flight when the run was halted).

1. Contact form end to end: public submit, honeypot, validation, message in admin inbox, unread badge, dashboard count; confirmation that no email code path exists (only a repo-wide grep was started; no result recorded).
2. Videos: create YouTube video via admin; URL variants (youtu.be, shorts, `&t=35s`, embed); rejection of non-YouTube hosts; mp4 upload and HTTP 206 range streaming (memory storage launcher); public playback markup; facade not requesting youtube.com before click; VideoObject JSON-LD (only seen present on a brand page); video sitemap contents.
3. Revalidation webhook (`/api/revalidate`): valid, invalid and stale signature; whether admin edits appear on the public site after revalidation (cannot be reached anyway while D3/D4/D5 block editing).
4. XSS sanitising of rich text (API sanitiser and public render).
5. Admin CMS flows: edit site settings and see on public site; create/edit/publish/unpublish a product and see it appear/disappear; reorder homepage blocks; FAQ, news, redirects, testimonials create/edit through UI (only create attempts observed, see D4-D8); messages inbox; media upload; navigation editor; videos admin screen forms; audit log content.
6. Homepage block coverage versus plan (API home page returns only HERO_CAROUSEL, BRANDS_MARQUEE, IMAGE_TEXT, VIDEOS_GRID, SERVICES_GRID; no featured products, stats, testimonials, CTA, news blocks were seen; not compared against the plan).
7. SEO details beyond the crawl: JSON-LD field validity per type, sitemap.xml and video-sitemap.xml content correctness, robots.txt content, CMS redirect application on the public site, legacy URL map beyond `/product/<id>`.
8. Visual QA: screenshots at 1440 and 390 of public pages against frontend-design.md (46-item checklist); only admin screenshots were taken and only products and settings were looked at.
9. Accessibility (accessibility snapshot, focus order, labels, contrast), page weight/CLS/image sizes (only raw byte counts from the crawl exist), responsive overflow at 390.
10. Other rate limits: 5/hour global forgot-password limit, contact form limit; auth sessions endpoints, logout-all; security headers on the web app beyond the four set in next.config (no CSP or HSTS on the web origin was seen).
11. Real MinIO behaviour, real image import (`seed:assets`), image variants through next/image: BLOCKED (no MinIO, no Cloudinary access). All catalogue images are `null` in the seeded data, so image rendering was not exercised.
12. Checklists: backend-plan.md section 9 (187 items), frontend-plan.md section 10 (170 items) and frontend-design.md section 10 (46 items) were NOT walked item by item. Only the items in section 6 below were verified.

## 6. Checklist items verified in this run (partial, by topic; plan item numbers were not mapped)

| Topic | Result | Evidence |
|---|---|---|
| Login sets HttpOnly cookies, no token in body | PASS | auth-probe.js |
| Refresh rotation, race window, reuse detection | PASS | REFRESH_RACE / REFRESH_REUSE / REFRESH_INVALID |
| CSRF header + Origin check on unsafe admin calls | PASS | 403 CSRF_INVALID / FORBIDDEN |
| CORS limited to ALLOWED_ORIGINS; Bearer rejected | PASS | no ACAO for foreign origin; 401 |
| Login rate limit and account lockout | PASS | 429 then 423 ACCOUNT_LOCKED; admin:unlock clears |
| Forgot password generic response, no account enumeration | PASS | identical 200 body for unknown id |
| Forgot password rate limit 3/h/IP | PASS | 4th call 429 |
| Forgot password 5/h global | NOT TESTED | |
| Reset to ADMIN_RESET_PASSWORD, forced change, restricted session | PASS | UI + API run (403 PASSWORD_CHANGE_REQUIRED, /auth/me 200) |
| New password equal to the constant rejected; weak rejected | PASS | 422 (UI shows only "Validation failed") |
| Normal change after forced change, dashboard reachable | PASS | |
| Production refuses placeholder ADMIN_RESET_PASSWORD | PASS | boot error captured |
| No SMTP/email variables documented | PASS (docs only) | README; code grep not completed |
| API security headers (CSP, Permissions-Policy, no X-Powered-By) | PASS | real dist/main.js |
| Public pages 200 with one h1 (home, about, products, brands, services index, contact, news, faq, search, 404 with 404 status) | PASS | seo-crawl.js |
| Product detail page | FAIL | D1 |
| Service detail page | FAIL | D2 |
| Footer credit "Developed by Dagim Meseret"; no xyberlabs in HTML | PASS | all crawled pages |
| Admin gated by login, noindex header | PASS | 307 to login; X-Robots-Tag |
| Admin settings, products, brands, news list, FAQ create, redirects create, audit log | FAIL | D3-D9 |
| Admin service create, news create | PASS | 201 via UI |
| Legacy redirects /home, /about-us, /contact-us, /service | PASS | 308 |
| Legacy /product/<id> to the product slug | NOT IMPLEMENTED (known gap) | redirects to /products |
| og:image, Product JSON-LD, single BreadcrumbList, meta descriptions on all pages | FAIL | D12 |
| Unit tests, e2e tests, tsc, web build | PASS | section 2 |

Counts for the verified items above: PASS 24, FAIL 5 groups (covering defects D1-D12), NOT IMPLEMENTED 1, NOT TESTED/BLOCKED: everything else (the vast majority of the 403 checklist items).

## 7. Verdict

NOT READY FOR DEPLOYMENT. The web and API were built against each other without contract tests, and the core content flows break. Must be fixed first, then fully retested (section 5):

1. D1 product detail pages render empty (missing `features`).
2. D2 service detail pages return 500 (missing `process`, `relatedBrands`, `relatedProducts`, `faqs`).
3. D3 admin site settings crash (settings shape mismatch).
4. D4 and D5 admin product and brand create/edit rejected with 422 (field name mismatch), so the CMS cannot manage the catalogue.
5. D6 and D7 API 500s on `GET /admin/posts` and `POST /admin/faq-groups`.
6. D8 and D9 redirects form and audit log mismatches (Major), D12 SEO gaps, D11 naming inconsistency.

The authentication, forced password change, CSRF and rate-limit areas that were tested behave as specified.

Note on environment: PostgreSQL stopped during the session and was restarted with `service postgresql start`; QA servers on ports 4010/3100 may still be running from `start-servers.sh` and should be killed (`pkill -f api-memory.js; pkill -f next`). The seeded dev DB now also holds QA data (QA Service, QA News Post, videos/services created by test runs) and the admin password is `Correct-Horse-Battery-9`.
