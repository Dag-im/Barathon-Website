# Barathon Trading QA Retest Report

Run date: 2026-11-30. Scope: full retest after the fix round, against a fresh stack (API :4400, web :3400, limits-enabled API :4410), PostgreSQL 16 dev DB, in-memory object storage (MinIO unavailable, Cloudinary unreachable). Nothing in application code was changed. Evidence: `docs/qa/retest-results.jsonl` (one line per check), `docs/qa/retest-seo-crawl.json`, `docs/qa/retest-web-e2e.log`, screenshots in `docs/qa/shots/retest/`, scripts `docs/qa/scripts/rt-*.js`.

## 1. Executive summary

VERDICT: NOT READY FOR DEPLOYMENT. The 14 defects of the first round are fixed or mostly fixed (11 PASS, 3 PARTIAL), and authentication, forced password change, CSRF, media pipeline, contact inbox, YouTube/upload video playback and production-config refusal all work. But the retest found new defects in features that were untested before: the global search box crashes the whole public layout, testimonials and FAQ groups cannot be published (HTTP 500), editing homepage/page blocks never refreshes the public page, unknown product/news URLs return HTTP 200, noindex entries leak into the sitemap, several admin create forms fail unless a slug is typed, and the About page content (CEO message, timeline) cannot be edited at all.

Checklist totals (403 items): PASS 165, PARTIAL 88, FAIL 34, NOT IMPLEMENTED 22 (all known deferrals: 2FA, email, reset tokens, import/export, preview-token, scheduled-publishing UI), BLOCKED 9 (MinIO, Cloudinary, Docker, proxy), NOT TESTED 85 (listed in section 6; most are low-risk visual or time-travel items). Per list: backend 9.3 PASS 97 / PARTIAL 34 / FAIL 8 / NI 17 / BLOCKED 9 / NT 22; frontend 10.5 PASS 64 / PARTIAL 36 / FAIL 23 / NI 5 / NT 42; visual QA PASS 4 / PARTIAL 18 / FAIL 3 / NT 21.

Suites: api lint PASS, typecheck PASS, build PASS, unit 32/32 PASS, e2e 41/41 PASS (5 suites), web tsc PASS, web production build PASS (69 pages, standalone), web Playwright e2e 12 passed + 1 skipped. Passing suites still miss every new Critical/Major defect below (no test covers search palette, testimonial/FAQ publish, block revalidation, or soft 404).

## 2. Reproduce

```
# API (memory storage, limits off) and web (standalone) on fresh ports
bash docs/qa/scripts/rt-start-api.sh          # PORT 4400, STORAGE_DRIVER=memory, RATE_LIMITS_ENABLED=false, WEB_REVALIDATE_URL=http://localhost:3400/api/revalidate
export REVALIDATE_SECRET=qa-revalidate-secret-0123456789-abcdefghij PREVIEW_SECRET=qa-preview-secret-0123456789-abcdefghij NEXT_PUBLIC_USE_MOCKS=0 \
  NEXT_PUBLIC_SITE_URL=http://localhost:3400 NEXT_PUBLIC_MEDIA_BASE_URL=http://localhost:3400/media API_INTERNAL_URL=http://localhost:4400 MEDIA_PROXY_TARGET=http://localhost:4400/media
pnpm --filter web build && bash docs/qa/scripts/rt-start-web.sh   # node .next/standalone/apps/web/server.js, PORT 3400
bash docs/qa/scripts/rt-start-api-limits.sh   # PORT 4410, RATE_LIMITS_ENABLED=true (limit/lockout/forgot-password checks)
pnpm --filter api lint && pnpm --filter api typecheck && pnpm --filter api build && pnpm --filter api test
TEST_DATABASE_URL=postgresql://barathon:barathon@localhost:5432/barathon_test pnpm --filter api test:e2e
pnpm --filter web exec tsc --noEmit
E2E_BASE_URL=http://localhost:3400 E2E_API_URL=http://localhost:4400 CHROME_PATH=/usr/bin/google-chrome pnpm --filter web test:e2e
cd docs/qa/scripts && node rt-api-1.js && node rt-api-2.js && node rt-api-3.js && node rt-api-3b.js && node rt-api-4.js   # backend checklist
node rt-seo-crawl.js; node rt-shots.js; node rt-ui-public.js; node rt-ui-public2.js; node rt-admin-crud.js; node rt-admin-more.js; node rt-admin-more2.js
node rt-video.js; node rt-video-ui.js; node rt-reval.js; node rt-xss.js; node rt-limits.js; node rt-forced.js; node rt-blocks2.js; node rt-images.js; node rt-design.js; node rt-misc.js
```
Admin login used for UI/API tests: admin@example.com (unchanged password). A second admin `qa-lock@example.com` was created for lockout/forced-change tests and left in the DB (password reset to the constant by the last CLI check). QA rows (QA UI/Sweep products, videos, media, messages, redirects) remain in the dev DB.

## 3. Regression of the first-round defects

| ID | Result | Fresh evidence |
|---|---|---|
| D1 product detail empty | PASS | /products/<slug> renders h1, gallery, brand, features; `features:[]` always in API; web e2e "product detail page renders" passes; with images the gallery renders (shot product-detail-with-image.png) |
| D2 service detail 500 | PASS | /services/parts-and-accessories and /maintenance-and-service 200 with features, process, CTA, Service JSON-LD |
| D3 admin settings crash | PASS | /admin/settings renders, saving branding tagline updates public site and API; (invalid body still 500, see N2) |
| D4 product create/edit 422 | PASS | created, published, edited, unpublished, deleted a product through the UI; public page, sitemap and list followed |
| D5 brand create/edit 422 | PARTIAL | editing a brand via UI works; creating a brand fails with 422 unless a slug is typed (N4) |
| D6 GET /admin/posts 500 | PASS | News admin lists rows; create/publish/unpublish/delete through UI OK (slug typed) |
| D7 POST /admin/faq-groups 500 | PARTIAL | API create 201; UI create 422 without slug (N4); publish/unpublish/archive 500 (N5) so FAQ never goes live |
| D8 redirects form | PASS | UI create works, 301 after the 60 s middleware cache, loop blocked 409 |
| D9 audit log 404 | PASS | /admin/audit-log shows 50 rows; /admin/audit-logs filters by action |
| D10 list columns / warning badge | PASS | Brand/Category/Origin populated, no warning badges |
| D11 naming | PASS | every page title and footer uses "Baraton Group Co."; no "Barathon" in rendered HTML |
| D12 SEO gaps | PARTIAL | Product JSON-LD present, one BreadcrumbList, home/about descriptions present; still no og:image on /products, /brands, /services, /contact, /news, /faq, /contact has no robots meta, about/category descriptions only 68 chars (generic fallback) |
| D13 minor items | PASS | /product/<id> and /comapny/<id> 301 to slugs; standalone server runs; 429 has Retry-After; forced change shows "Choose a password different from the default password" |
| D14 /media proxy | PASS | web /media rewrite serves uploads with immutable cache and Range 206/416 |

## 4. New and remaining defects (prioritised)

| ID | Sev | Component | Repro | Expected vs actual | Suggested fix |
|---|---|---|---|---|---|
| N3 | Critical | web search palette | Open any page, press `/`, type "mont" | Results list; actual: whole public layout falls to "Something went wrong" (TypeError reading 'name'): API /public/search returns products[].brand and brands[].{title,excerpt}, palette reads p.country.name and b.name | Align the `Hits` type/rendering in `apps/web/src/components/layout/*search*.tsx` with the API search DTO; add a component test |
| N5 | Critical | API content-crud | `POST /admin/testimonials/:id/publish` (also unpublish, archive, schedule) and the same on `/admin/faq-groups/:id/*` | 200; actual 500 (PrismaClientValidationError in content-crud update(): status/publishedAt written to models without those columns) | Give testimonials and FAQ groups status/publishedAt columns (migration) or a per-model data mapper in `apps/api/src/common/content/content-crud.ts`; FAQ page and FAQPage JSON-LD stay empty until fixed |
| N7 | Major | API pages + revalidation | Admin Homepage: hide "Brands marquee", Save blocks; reload `/` for 60 s | Section disappears within 60 s; actual unchanged for 10 min (no revalidation_logs row for block PUT/PATCH/POST/DELETE/reorder; same for custom page blocks). Products, brands, services, categories, menus, settings and videos do revalidate | Queue `page:<key>` tag/path in the blocks endpoints of `apps/api/src/pages/*` |
| N1 | Major | web routing | `curl -I /products/zzz`, `/news/zzz`, `/products/category/zzz`, `/news/tag/zzz` | 404; actual 200 with noindex "not found" body (cached 10 min). brands/services/global 404 are correct | Cause: `app/(public)/products/loading.tsx` and `news/loading.tsx` stream a 200 before `notFound()`; remove them or move under a route group that excludes `[slug]` |
| N4 | Major | web admin forms | New category / brand / service / FAQ group / news article with Slug left empty (placeholder says auto) | Created; actual 422 "slug Expected string, received null" (body sends `slug:null`) | Omit empty slug from the payload in the admin resource form builders (`apps/web/src/components/admin/*`) or accept null in the API |
| N8 | Major | API sitemap | Set `seo.noindex=true` on a published product or page, fetch /public/sitemap.xml or web /sitemap.xml | Entry excluded; actual still listed (public robots meta correctly noindex) | Filter on the seo noindex flag in `apps/api/src/seo` sitemap builder |
| N10 | Major | web products list | `/products?country=zzz` | Empty state, HTTP 200; actual error boundary (API 422 for non 2-letter country) | Normalise/ignore invalid `country` in the products page fetcher or return empty list from the API |
| N12 | Major | admin About | /admin/about: Leader message, Timeline, Mission blocks | Edit CEO name/photo/message and timeline (plan 136, 66); actual only anchor/tab/title/subtitle fields, no leader-message or timeline endpoints exist | Add admin screens/endpoints for LeaderMessage, TimelineEntry, mission items or inline block data editors |
| N13 | Major | admin settings footer | Settings > Footer: credit enabled/prefix/name editable; PATCH footerCredit name "Someone Else" shows "Built by Someone Else" in the public footer | Credit hard-coded "Developed by Dagim Meseret" (A4, plan 129); actual editable | Remove the credit fields from the footer settings form/DTO and render the fixed text only |
| N20 | Major | dependencies | `pnpm audit --prod` | No high/critical; actual 18 findings, 6 high (postcss via next, zod 4.x in api, decode-uri-component via minio, deepmerge-ts and effect via prisma) | Bump next, zod, minio, prisma to patched versions before release |
| N2 | Major | API settings | `PATCH /admin/settings/header|footer|branding` with an invalid body (e.g. wrong enum, bad hex) | 422 VALIDATION_FAILED; actual 500 INTERNAL (unhandled ZodError, see api.log) | Parse settings groups with the validation pipe or map ZodError to ApiError.validation in the settings service |
| N11 | Minor | API body limit | POST a >1 MB JSON body | 413 PAYLOAD_TOO_LARGE; actual 500 INTERNAL, requestId "unknown" | Map body-parser PayloadTooLarge in the exception filter |
| N9 | Minor | API caching | `curl -I /api/v1/public/products`, `/api/v1/admin/products` (authed), `/api/v1/auth/me` | s-maxage=60 swr=300 on public, no-store on admin/auth; actual no Cache-Control on any | Add interceptor setting those headers |
| N14 | Minor | web SEO/OG | `GET /products/<slug>/opengraph-image-1yqe3g` | 1200x630 PNG; actual 500 (ENOENT `.next/standalone/apps/web/src/lib/og/afacad-700.woff`); product pages fall back to the generic og image; list pages have no og:image | Add `outputFileTracingIncludes` for the font in next.config.ts and wire og:image on list pages |
| N15 | Minor | web footer | Footer "Our Products" column | up to 5 product links; actual only "Our Products" + "All products" although the API menu has 5 children | Render menu children in `SiteFooter` |
| N17 | Minor | admin inbox | Sidebar and opening a message | Unread badge on Messages; opening marks read; actual no sidebar badge (dashboard has it), opening keeps New until "Mark as read" | Add count badge from /admin/messages/unread-count; PATCH read on open |
| N6 | Minor | admin subsidiaries | New subsidiary, Save without Legal form / Introduction | Inline errors; actual dialog silently stays (API 422 introHtml/kind required) | Mark fields required and show messages |
| N18 | Minor | web misc | `/contact?product=unknown` shows chip "Inquiry about: unknown"; Share button gives no feedback; mobile /products has no Filters drawer; `/About/` 308 to `/About`; no unsaved-changes prompt in admin dialogs; no focus-keyword in SEO panel | per plan items 69, 42, 35, 85, 120, 158 | see items |
| N19 | Minor | web SEO | VideoObject lacks `uploadDate`, absent on home Featured videos; two Organization nodes on brand pages; sitemap has no image entries; home has no LocalBusiness; /about has no AboutPage; heading order H1->H3 on /products; filtered /products has no h1 | plan items 22, 27, 52, 88, 91, 39 | see items |
| N16 | Minor | web visual | Tap targets <44 px on mobile home (footer links 36 px, "Pause slides" 20 px); headings compute weight 400 (spec 700) in family "afacad"; block-editor labels render "TItle", "SUbtitle", "SOurce" etc.; hero h1 reads "Home"; product gallery blank when no image (no ring placeholder); brand marquee logos faded placeholders | design 22, 37, 3-4 | see items |
| N21 | Minor | admin dashboard | "Published videos" card | 12; actual 0 (API counts.videos has only total) | return published count |
| N22 | Minor | API contact | Message with 3 URLs + 2 spam phrases | stored SPAM; actual score 4 stored as READ | lower threshold or raise weights in contact.service.ts |
| N23 | Info | security | Web origin has no CSP/HSTS headers (HSTS expected at proxy); limits trust X-Forwarded-For (TRUST_PROXY=1) | document proxy requirements | |

## 5. Area results (non-numbered checks)

- Contact end to end: PASS. Public form with JS and without JS (POST /api/contact -> /thank-you) both create inbox messages (company field folded into the message body); honeypot and fast-submit handled; admin inbox with tabs, status, star, notes, spam, archive, CSV with BOM, search all work; rate limits 6/h per IP and 4/h per email verified on :4410.
- No email path: PASS. Repo-wide grep (ts/tsx/js/json/prisma/yml/env, excluding node_modules, dist, docs) for nodemailer, smtp, sendmail, sendgrid, mailgun, postmark, mailer, reset-token, `reset-password/` returns nothing; no SMTP variables in .env, .env.example or READMEs; only a leftover `notificationStatus: 'NOT_SENT'` column value. Forgot-password sets the constant, revokes sessions, audits, rate limits (3/h/IP, 5/h global), same generic message for unknown identifiers.
- Videos: YouTube URL variants via admin UI (youtu.be?t=42, shorts, watch&t=35s, embed) store id and start; vimeo and example.com rejected (UI and API 422 INVALID_YOUTUBE_URL); mp4 upload plays natively (`controls preload=metadata poster`, currentTime advanced), `/public/videos/:id/stream` and `/media/...mp4` return 206 with Content-Range, out-of-range 416, poster generated by ffmpeg; home facade makes no youtube.com/nocookie request before click (only i.ytimg thumbnails) and injects the youtube-nocookie iframe after click; video-sitemap.xml lists 13 videos and is referenced from robots.txt (not from sitemap.xml); VideoObject only on brand pages and without uploadDate (N19).
- Revalidation: signed webhook valid 200, bad signature 401, stale 401, garbage 401, missing 401, malformed 400; admin edits of product/brand/service/category/menu/footer settings/video/news appear on the public site within seconds; block edits do not (N7).
- XSS: payloads in titles, short text, tagline, features, SEO fields, rich text, contact name/subject/message and SVG upload are stripped or inert on public and admin pages (0 dialogs, no handlers); search/products/contact/news-tag query reflection safe.
- SEO crawl (25 URLs, no JS): see N1, N8, N14, N19; titles <= 65 chars, canonical absolute, JSON-LD all valid JSON, no hreflang, noindex on search/thank-you/filtered lists, `X-Robots-Tag: noindex` on /admin.
- Caching: static pages `s-maxage=600, swr`; query-driven lists `private, no-store`; admin `no-store` + noindex; sitemap/robots `max-age=0, must-revalidate`.
- Performance sanity (headless, YouTube thumbnails unreachable so LCP numbers are unreliable): home 1.8 MB decoded (JS 832 KB, 478 KB RSC prefetch payloads), products 1.6 MB, CLS 0 on all measured pages; images served through /_next/image with srcset and alt.
- Accessibility spot checks: lang set, main landmark, labels present, no unlabeled controls, skip link, visible focus on 14 tab stops, reduced motion respected; failures: heading skips, tap targets (N16, N19). axe/Lighthouse not installed: not run.
- Production placeholder refusal: PASS (see backend 5).
- Rate limit / lockout / forgot password re-check: PASS (backend 16-18, 34, 128; A2 rows).


## 6. Not verified, and why

- BLOCKED: real MinIO (bucket policy, private PDF denial, failure injection, key listing), Cloudinary asset import (`seed:assets`), Docker/compose/proxy/HTTPS/HSTS/www redirects, production cookie prefixes over HTTPS, backups and restore drills, k6 load.
- Not run for lack of tooling or time: axe-core and Lighthouse (not installed), Core Web Vitals on a throttled device, social debuggers, browser matrix other than Chromium, admin at 390 px, admin dark mode, token auto-refresh and expiry UX, sign-out UI, drag-and-drop reorder, logo/favicon upload and focal point UI, CSV redirect import UI, robots editor, product specs/documents/brochure download, related products, FAQ question items, news tags/TOC, preview mode, GA4/GTM consent, time-travel items (idle/absolute session expiry, IP truncation, retention purge), captcha, 503 when Postgres is stopped, forced 500 body.
- Data caveats: the dev DB carries QA rows; featured videos are 12-13 (plan 8) because of seed + QA data; no images exist in the seed, so image behaviour was tested with synthetic uploads attached to Montabert only.

## 7. Verdict and what must be fixed first

NOT READY for deployment. Fix, then run a short focused retest (these are about two days of work):

1. N3 search palette crash (Critical, every page's header search).
2. N5 testimonials and FAQ publish 500 (Critical; FAQ page cannot ever show content).
3. N7 block edits never revalidate, N1 soft 404s, N8 noindex leaking into sitemap, N10 invalid country filter crash.
4. N4 empty-slug create failures, N12 About page content not editable, N13 editable footer credit (violates the owner's amendment A4).
5. N20 dependency advisories (6 high) and N2/N11 error-handling 500s.
6. Then Minor items N6, N9, N14-N19, N21, N22, and a Docker/MinIO/proxy smoke test (BLOCKED here) before go-live.

Strengths worth keeping: authentication, CSRF/Origin checks, refresh rotation/reuse detection, constant-password reset with forced change, production config guard, media pipeline (variants, EXIF stripping, SVG/PDF sanitising, in-use protection), YouTube/upload video handling and range streaming, contact pipeline, XSS hygiene, slugs/redirects/revisions.

## 8. Full checklist tables

Status legend: PASS (evidence from this run), PARTIAL (core verified, part not), FAIL, NOT IMPLEMENTED (documented deferral or removed by amendment), BLOCKED (environment), NOT TESTED. Backend items use the numbering of backend-plan.md section 9.3, frontend of frontend-plan.md 10.5, visual of frontend-design.md 10.5.

### Backend plan section 9.3 (187 items)

| # | Result | Evidence |
|---|---|---|
| 1 | PASS | GET /health/live 200 {"status":"ok"} |
| 2 | PARTIAL | ready 200 (db up, storage up); 503 with Postgres stopped not exercised (shared DB) |
| 3 | PASS | X-Request-Id echoed; error body requestId equals it |
| 4 | PASS | 404 NOT_FOUND standard envelope |
| 5 | PASS | production boot refused: placeholder ADMIN_RESET_PASSWORD, MINIO_SECRET_KEY, COOKIE_SECURE=false, ALLOW_BEARER=true, memory storage, short secret, empty DATABASE_URL all exit non-zero with a list |
| 6 | PARTIAL | openapi.json valid, version 3.0.0 (plan: 3.1), 234 paths; swagger 200 when enabled; 404-when-disabled not run |
| 7 | PASS | nosniff, Referrer-Policy no-referrer, CSP frame-ancestors none, no X-Powered-By |
| 8 | PASS | evil origin no ACAO; allowed origin echoed with credentials true |
| 9 | NOT TESTED | cannot force a 500 safely; note several unhandled ZodError 500s exist (see N2) |
| 10 | FAIL | 1.1 MB JSON body -> 500 INTERNAL (requestId "unknown"), expected 413 PAYLOAD_TOO_LARGE |
| 11 | PASS | malformed JSON 400 BAD_REQUEST; unknown key 422 VALIDATION_FAILED naming the key |
| 12 | PASS | /auth/register, /auth/signup, /users all 404 |
| 13 | PARTIAL | stored hash $argon2id$v=19$m=65536,t=3,p=1; CLI rejection of weak password not re-run |
| 14 | PASS | bt_at HttpOnly Lax 900 s, bt_rt HttpOnly Strict Path=/api/v1/auth, bt_csrf readable; no JWT in body |
| 15 | PASS | identical 401 INVALID_CREDENTIALS shape; median 209 ms known vs 191 ms unknown (4 tries each) |
| 16 | PASS | 423 ACCOUNT_LOCKED after repeated failures on :4400; audit LOGIN_FAILED x5 + ACCOUNT_LOCKED; on limited :4410 per-account throttle returns 429 first |
| 17 | PASS | admin:unlock then login 200 |
| 18 | PASS | :4410: 10 attempts then 429 RATE_LIMITED with Retry-After 60 |
| 19 | PARTIAL | me 200 / 401 UNAUTHENTICATED; TOKEN_EXPIRED not exercised |
| 20 | PASS | claims sub,sid,role,tv,exp,iss,aud (+iat,jti), ttl 900; alg:none and bad signature 401 |
| 21 | PASS | Bearer header 401 |
| 22 | PASS | 200, tokens rotated (DB usedAt/parentId not inspected) |
| 23 | PASS | replay after 11 s -> 401 REFRESH_REUSE, session dead; audit REFRESH_REUSE_DETECTED |
| 24 | PASS | replay within 10 s -> 401 REFRESH_RACE, session stays valid |
| 25 | PASS | refresh without CSRF 403 CSRF_INVALID |
| 26 | NOT TESTED | needs time travel |
| 27 | PASS | refresh_tokens.tokenHash 64-char sha256 hex |
| 28 | PASS | logout 204, cookies cleared, old access token 401 |
| 29 | PASS | logout-all 204, other session 401 |
| 30 | PASS | sessions list current:true x1; delete other 204; unknown id 404 |
| 31 | NOT IMPLEMENTED | email/token reset removed by amendment A2; constant reset verified instead (A2 rows below) |
| 32 | NOT IMPLEMENTED | email/token reset removed by amendment A2; constant reset verified instead (A2 rows below) |
| 33 | NOT IMPLEMENTED | email/token reset removed by amendment A2; constant reset verified instead (A2 rows below) |
| 34 | PASS | forgot-password 4th request in an hour from one IP -> 429; global 5/h cap trips too |
| 35 | PARTIAL | wrong current password 401 verified; last-5 reuse and success path not run |
| 36 | PASS | forced-change session: admin routes 403 PASSWORD_CHANGE_REQUIRED, /auth/me 200 |
| 37 | NOT IMPLEMENTED | 2FA deferred (amendment A3) |
| 38 | NOT IMPLEMENTED | 2FA deferred (amendment A3) |
| 39 | NOT IMPLEMENTED | 2FA deferred (amendment A3) |
| 40 | NOT IMPLEMENTED | 2FA deferred (amendment A3) |
| 41 | PASS | no CSRF / wrong CSRF -> 403 CSRF_INVALID |
| 42 | PASS | evil Origin 403; no Origin 403 ORIGIN_REQUIRED |
| 43 | PASS | 30 admin GET routes 401 without cookie; 29 public GET routes 200/404 (422 only when a required query is missing) |
| 44 | PARTIAL | params verified; silent rehash on param change not run |
| 45 | PARTIAL | LOGIN, LOGOUT, PASSWORD_CHANGE, PASSWORD_RESET, SESSION_REVOKE, REFRESH_REUSE_DETECTED, ACCOUNT_LOCKED rows present with actor/ip; no secrets in /admin/audit-logs payload; 2FA rows N/A |
| 46 | PASS | no JWT, password, reset constant or refresh cookie found in captured API logs |
| 47 | PARTIAL | siteName "Baraton Group Co." (plan text says Barathon Trading; amendments/seed use Baraton), credit Dagim Meseret, 4 channels, 1 office, search placeholder "Search Products...", menus; logo media null (no assets), social hidden by default |
| 48 | PASS | Home, About Us, Products, Service, Contact Us; Products has 8 product children with /products/<slug> |
| 49 | PASS | FOOTER_PRODUCTS: "Our Products" with exactly 5 children |
| 50 | PARTIAL | PUT /admin/menus/HEADER/items label change visible on public page in 4 s; depth-3 rejection not run |
| 51 | PARTIAL | no "xyberlabs" in any public API response; admin can edit credit name (see F.129) |
| 52 | PASS | PATCH settings/header CTA tel:+251911514558 TEL reflected publicly |
| 53 | PASS | visible without URL 422; with URL appears in /public/site |
| 54 | PARTIAL | create + hidden excluded verified; reorder not run |
| 55 | PARTIAL | office with foreign mapEmbedUrl rejected 422 (also failed on required address fields, allow-list not isolated) |
| 56 | PARTIAL | default contact.submit = "Send Message"; override/delete not run |
| 57 | NOT TESTED | not exercised |
| 58 | NOT TESTED | not exercised |
| 59 | FAIL | stale expectedVersion 409 PASS, but invalid hex (and any malformed settings body) -> 500 INTERNAL not 422 (N2) |
| 60 | PARTIAL | revision per save listed with author; no restore endpoint for settings |
| 61 | PASS | HERO_CAROUSEL, BRANDS_MARQUEE, IMAGE_TEXT, VIDEOS_GRID, SERVICES_GRID in order (video count 13 because of QA/seed data) |
| 62 | PARTIAL | hide block removes it from public API at once; reorder PATCH not re-run after shape mismatch |
| 63 | PASS | 422 BLOCK_INVALID with paths |
| 64 | PASS | 21 block types |
| 65 | PASS | tabNav CEO Message, Philosophy, Baraton Trade LLC, Baraton Trade PLC; 4 blocks |
| 66 | PARTIAL | CEO block present; text/name/photo not editable in admin (F.136) |
| 67 | NOT TESTED | not exercised |
| 68 | NOT TESTED | not exercised |
| 69 | PASS | system page delete/slug change 409 SYSTEM_RESOURCE_PROTECTED |
| 70 | PASS | draft 404, published 200, reserved slug admin 409 SLUG_RESERVED |
| 71 | PASS | script, onerror, javascript:, svg onload removed from stored and public HTML |
| 72 | FAIL | seo.robots = noindex,follow returned, but the noindex page is still listed in sitemap (N8) |
| 73 | NOT TESTED | not exercised |
| 74 | PASS | post scheduled 90 s ahead appeared in /news automatically (scheduler) |
| 75 | PASS | 8 products, total 8, facets present, sortOrder first Furukawa |
| 76 | PASS | contentHtml no h1, canonical, Product+Brand+BreadcrumbList JSON-LD |
| 77 | PASS | 404 NOT_FOUND |
| 78 | PASS | filtration->elsasser; brand montabert; JP->3; q=compressor first air-compressor; pageSize=1000 422 |
| 79 | PARTIAL | prefix, case-insensitive, carmix OK; q=a gives 422 not 400; 61st-request 429 not run |
| 80 | PASS | earthquake finds Nakayama |
| 81 | PASS | montabrt finds Montabert |
| 82 | PASS | create DRAFT/slug, hidden, publish visible |
| 83 | PASS | -2 suffix; explicit duplicate 409 SLUG_TAKEN |
| 84 | PASS | rename creates MOVED_301 resolvable |
| 85 | PARTIAL | gallery order shows in public page (2 images); deleted-media 422 not run |
| 86 | NOT TESTED | specs/documents/related not exercised |
| 87 | NOT TESTED | specs/documents/related not exercised |
| 88 | PASS | soft delete, deleted=true list, restore to previous status, purge only trashed (404 otherwise) |
| 89 | PARTIAL | missing/extra id 422; positive reorder not run |
| 90 | PASS | second PATCH with same expectedVersion 409 VERSION_CONFLICT |
| 91 | PASS | revisions listed; restore creates new revision |
| 92 | PASS | 9 brands; kind=PRINCIPAL gives Furukawa+Airman; Montabert video embed youtube-nocookie tW0_L_POXeM, FR |
| 93 | PARTIAL | Walter has 0 videos; seed report not re-read |
| 94 | NOT TESTED | not exercised |
| 95 | PASS | 2 services, features 5/4, no "redictive" |
| 96 | PASS | youtu.be?t=42 -> id+start 42; non-YouTube 422 INVALID_YOUTUBE_URL; featured list present (12-13 items, plan 8: more videos seeded) |
| 97 | NOT TESTED | not exercised |
| 98 | PASS | null images do not break public endpoints; dashboard warnings.missingImages populated |
| 99 | PASS | /product/<id> resolves to /products/furukawa-rock-drills MOVED_301 |
| 100 | PARTIAL | published post listed; scheduling OK; tag/category filters not run; prev/next present |
| 101 | PASS | readingMinutes 2 for ~450 words |
| 102 | FAIL | GET /public/faqs has no FAQPage JSON-LD and no data: FAQ groups cannot be published (N5) |
| 103 | PARTIAL | rating validation message order unclear; testimonial publish fails 500 (N5) |
| 104 | PASS | LLC + PLC with 2 partner brands each |
| 105 | NOT TESTED | LeaderMessage endpoints do not exist |
| 106 | NOT IMPLEMENTED | stats/timeline/core-values/hero-slide CRUD not in OpenAPI |
| 107 | PASS | 201, blurhash, dominantColor, lqip, variants w320..w1920 webp+avif+thumb, READY |
| 108 | PASS | keys media/yyyy/mm/<id>/v1/..., original name absent |
| 109 | PASS | 500 px image: no w640+ variants |
| 110 | PASS | served original has no EXIF block (input had GPS) |
| 111 | PASS | exe-as-jpg 415, png-as-jpg 415, 17 MB png 413, 26 MB pdf 413, 9000 px 422, corrupt 422 |
| 112 | PASS | script, onload, onclick, foreignObject, external href stripped; served with restrictive CSP |
| 113 | PARTIAL | JS PDF 415, clean PDF accepted as DOCUMENT; private-bucket denial BLOCKED (no MinIO) |
| 114 | BLOCKED | needs real MinIO |
| 115 | PARTIAL | upload endpoint returns per-file results array; multi-field name "files" rejected 400; UI multi-upload of 3 PNG + txt completed |
| 116 | PASS | alt/caption/focal PATCH 200 |
| 117 | PASS | in use 409 MEDIA_IN_USE with usage list; force 204 and FK nulled; unused delete removes object (404 after) |
| 118 | PASS | replace -> v2 key, same id, old object 404 |
| 119 | PASS | duplicates listed |
| 120 | PASS | usage lists contentHtml and heroImageMediaId |
| 121 | PASS | unused filter 200 |
| 122 | BLOCKED | needs MinIO failure injection |
| 123 | PASS | /media via web proxy: public, max-age=31536000, immutable; Range 206 |
| 124 | PARTIAL | 201 with reference BT-261130-XXXX, stored NEW; email part not implemented by design (A1) |
| 125 | PASS | per-field 422; extra field 422 |
| 126 | PASS | honeypot 201, count unchanged |
| 127 | PASS | submit <3 s stored SPAM, 201 |
| 128 | PASS | :4410: 6th submission from one IP -> 429 (Retry-After 3600); 4th with the same email from other IPs -> 429 |
| 129 | NOT TESTED | no captcha provider configured |
| 130 | FAIL | 3 URLs + 2 spam phrases scored 4, stored READ not SPAM (threshold above plan) |
| 131 | PASS | productSlug stored with productTitle; unknown ignored |
| 132 | PASS | HTML stripped from name/message; CSV formula text neutralised |
| 133 | NOT IMPLEMENTED | no email (A1); notificationStatus column remains with value NOT_SENT |
| 134 | PASS | status counts in meta.counts, open sets READ, unread-count matches dashboard |
| 135 | NOT IMPLEMENTED | reply by email removed (A1); UI has Mark as replied |
| 136 | PASS | notes add, bulk archive affected:2 |
| 137 | PASS | mark-spam / not-spam |
| 138 | PASS | text/csv, BOM EF BB BF, attachment messages.csv |
| 139 | NOT TESTED | needs time travel |
| 140 | PASS | title "<x> | Baraton Group Co.", absolute canonical |
| 141 | PARTIAL | Article + Breadcrumb on posts, Product on products; API home jsonLd lacks Organization/WebSite (web adds them) |
| 142 | FAIL | noindex product still in sitemap.xml (N8) |
| 143 | PARTIAL | home, about, products, brands (9), services (2), contact present with lastmod; draft/trashed absent; noindex leak (142) |
| 144 | PASS | Disallow /admin, /api, /search, Sitemap line (siteNoindex variant not run) |
| 145 | PASS | create/resolve; loop 409 REDIRECT_LOOP; //evil.com, javascript:, foreign absolute 422 |
| 146 | PARTIAL | export.csv works; import API expects {csv, dryRun} (dry-run shape not exercised) |
| 147 | PASS | /admin/redirects/test returns chain |
| 148 | PASS | slugs/products 8 slugs; unknown type 404 |
| 149 | PARTIAL | revalidation_logs: 50 rows all OK; publish -> tags products/product:<slug>/sitemap/page:home; coalescing of 5 edits not measured |
| 150 | NOT TESTED | web-down retry not exercised |
| 151 | NOT IMPLEMENTED | no POST /admin/revalidate route |
| 152 | FAIL | ETag/304 PASS but no Cache-Control on public API responses and no no-store on admin/auth JSON (N9) |
| 153 | PASS | read-after-write immediate |
| 154 | NOT TESTED | not exercised |
| 155 | NOT IMPLEMENTED | no email queue; in-process scheduler |
| 156 | NOT TESTED | needs time travel |
| 157 | PASS | counts, messages.new, recentActivity<=10, upcomingScheduled, health, warnings.missingImages |
| 158 | PASS | audit entries per action with filters by action; no secrets |
| 159 | NOT TESTED | not exercised |
| 160 | NOT IMPLEMENTED | no /admin/export, /admin/import, /admin/preview, /admin/trash, /admin/system/test-email routes |
| 161 | NOT IMPLEMENTED | no /admin/export, /admin/import, /admin/preview, /admin/trash, /admin/system/test-email routes |
| 162 | NOT IMPLEMENTED | no /admin/export, /admin/import, /admin/preview, /admin/trash, /admin/system/test-email routes |
| 163 | NOT IMPLEMENTED | no /admin/export, /admin/import, /admin/preview, /admin/trash, /admin/system/test-email routes |
| 164 | NOT IMPLEMENTED | no /admin/export, /admin/import, /admin/preview, /admin/trash, /admin/system/test-email routes |
| 165 | PARTIAL | seed e2e suite passes (2 tests); live DB now has extra QA rows so counts differ (9 brands, 8 categories, 2 subsidiaries match) |
| 166 | PASS | seed e2e idempotency/no-overwrite tests pass |
| 167 | PARTIAL | "geratebou" and a literal ** remain in the Walter product content ("**walter geratebou**") |
| 168 | PASS | Monark SE/Sweden/Ockelbo, Furukawa JP/Tokyo |
| 169 | PARTIAL | Nakayama content has headings/lists/strong; stray ** survives in Walter content |
| 170 | BLOCKED | Cloudinary unreachable |
| 171 | NOT TESTED | not run |
| 172 | PASS | ' OR 1=1--, sort=title;drop table, category=%27 never 500; invalid sort 422 |
| 173 | PASS | XSS probes in product text/rich text/contact/SVG sanitised or inert on public and admin |
| 174 | NOT TESTED | code review only |
| 175 | PARTIAL | unknown session id 404; only one admin role exists |
| 176 | PASS | role/id/passwordHash/deletedAt rejected 422 |
| 177 | PARTIAL | 429 carries Retry-After; limits follow X-Forwarded-For with TRUST_PROXY=1 |
| 178 | NOT TESTED | polyglot not run; PDF with JS rejected |
| 179 | BLOCKED | production cookie prefixes need HTTPS/MinIO boot |
| 180 | FAIL | pnpm audit --prod: 18 vulns (6 high: postcss x2 via next, zod<4.6.6 in api, decode-uri-component via minio, deepmerge-ts, effect via prisma) |
| 181 | BLOCKED | no Docker |
| 182 | BLOCKED | needs compose/proxy/MinIO |
| 183 | BLOCKED | needs compose/proxy/MinIO |
| 184 | PASS | migrate deploy no-op on dev DB; empty test DB migrated by e2e |
| 185 | BLOCKED | needs compose/proxy/MinIO |
| 186 | BLOCKED | needs compose/proxy/MinIO |
| 187 | NOT TESTED | no k6 |

Counts: BLOCKED 9, FAIL 8, NOT IMPLEMENTED 17, NOT TESTED 22, PARTIAL 34, PASS 97

### Frontend plan section 10.5 (170 items)

| # | Result | Evidence |
|---|---|---|
| 1 | PASS | logo, nav, search trigger, Let's Talk, footer blurb/links/contact/copyright |
| 2 | PASS | first Tab = "Skip to main content" -> focus main#main |
| 3 | PASS | hover Products opens mega panel (Brands, Featured); Esc closes |
| 4 | PASS | 390 px hamburger opens site-navigation dialog with search, links, CTA, phones |
| 5 | FAIL | palette opens but typing "mont" crashes the layout to "Something went wrong" (N3) |
| 6 | PASS | credit text present, no xyberlabs in any HTML |
| 7 | PASS | 3 tel: links, mailto, address Bole Road/62716 |
| 8 | FAIL | footer Our Products column shows only "Our Products" + "All products" |
| 9 | PASS | CTA href /contact |
| 10 | PASS | breadcrumb with aria-current |
| 11 | PASS | no horizontal scroll at 1440 and 390 on 13 pages (320 not run) |
| 12 | PASS | 14 consecutive Tab stops all showed an outline ring |
| 13 | PASS | hero counter 01 / 08, pause control |
| 14 | PASS | rail click -> 02 / 08; aria-live present |
| 15 | PARTIAL | reduced motion: static; hover-pause not exercised; marquee has no running animation |
| 16 | PASS | brand logo links /brands/<slug> |
| 17 | PASS | Learn more -> /about |
| 18 | PASS | no youtube.com/nocookie request before click (6 i.ytimg poster requests); click injects youtube-nocookie iframe |
| 19 | PASS | both services linked |
| 20 | FAIL | hidden section still public after 60 s (N7) |
| 21 | NOT TESTED | not exercised |
| 22 | PARTIAL | one h1; Organization + WebSite+SearchAction; no LocalBusiness; hero h1 text is "Home" |
| 23 | NOT TESTED | no Lighthouse; headless LCP unreliable (YouTube thumbnails unreachable) |
| 24 | PARTIAL | about shows CEO, history, philosophy, subsidiaries; story/capabilities/CTA order not fully checked |
| 25 | PASS | sub-nav anchors #ceo-message, #philosophy, #baraton-trade-llc/plc exist in HTML |
| 26 | NOT TESTED | CEO text not compared |
| 27 | FAIL | JSON-LD on /about is BreadcrumbList + Organization + WebSite, no AboutPage |
| 28 | PASS | grid of product cards with search and filters |
| 29 | PASS | ?q=air shows Air Compressor only; robots noindex,follow |
| 30 | PASS | country=japan shows Japan products only; canonical /products; noindex,follow |
| 31 | NOT TESTED | not exercised |
| 32 | FAIL | ?country=zzz -> API 422 -> error boundary instead of empty state (N10) |
| 33 | PASS | with 14 products: ?page=2 anchors, title "Products - Page 2", self canonical |
| 34 | NOT TESTED | not exercised |
| 35 | FAIL | no Filters button/drawer at 390 (inline form + Apply) |
| 36 | PARTIAL | own h1 Rock Drills, indexable; description is the generic fallback (68 chars) |
| 37 | PASS | h1, gallery, country badge, brand link, CTA row (D1 fixed) |
| 38 | PARTIAL | lightbox opens from the expand button, not by clicking the image; arrows/Esc work; focus returns to BODY |
| 39 | PARTIAL | only Overview present (no specs/documents data); tabs are stacked sections |
| 40 | NOT TESTED | no document seeded |
| 41 | PASS | Request a quote -> /contact?product=<slug>&subject=quote with "Inquiry about" chip |
| 42 | FAIL | Share click gives no menu/toast |
| 43 | PARTIAL | Related section present; count not verified |
| 44 | FAIL | unknown product slug returns HTTP 200 (soft 404) (N1) |
| 45 | PARTIAL | Product JSON-LD + Breadcrumb present; additionalProperty not checked; no price |
| 46 | PARTIAL | title template + self canonical OK; og:image is the generic /opengraph-image |
| 47 | FAIL | blank gallery area, no ring placeholder, when no image |
| 48 | PARTIAL | 9 brand cards; no "Official agent" badge text found |
| 49 | NOT TESTED | not exercised |
| 50 | PASS | brand detail with video facade, products section |
| 51 | PASS | Walter has no video section |
| 52 | PARTIAL | Organization + VideoObject + Breadcrumb present (duplicate Organization nodes, VideoObject without uploadDate) |
| 53 | PASS | CTA /contact?subject=partnership&brand=montabert |
| 54 | PASS | 2 service cards |
| 55 | PASS | h1, features, CTA /contact?service=..., Service JSON-LD |
| 56 | PASS | "Predictive Maintenance" correct |
| 57 | PASS | form fields, channel info, map facade |
| 58 | PASS | errors for name, email, message, consent; focus first; aria-describedby |
| 59 | PASS | email error shown |
| 60 | PASS | min 10 chars message shown |
| 61 | PASS | submit -> success "Thank you", message in admin inbox with company folded into body |
| 62 | PARTIAL | honeypot input present; API discards silently (B9.126); UI-scripted fill not run |
| 63 | PASS | API stores <3 s submit as SPAM |
| 64 | NOT TESTED | not exercised |
| 65 | NOT TESTED | not exercised |
| 66 | PASS | no Google request before click; iframe titled after click |
| 67 | PASS | no-JS form posts to /api/contact and lands on /thank-you |
| 68 | PASS | ContactPage + LocalBusiness JSON-LD |
| 69 | FAIL | /contact?product=unknown shows chip "Inquiry about: unknown" |
| 70 | PARTIAL | news list with QA post; featured/tag chips not verified |
| 71 | NOT TESTED | not exercised |
| 72 | PARTIAL | Article JSON-LD and canonical OK; TOC/related not checked |
| 73 | NOT TESTED | /news/tag/<unknown> returns 200 (soft 404 family) |
| 74 | FAIL | FAQ shows "No questions published yet"; FAQ groups cannot be published (N5) |
| 75 | PARTIAL | custom pages render at /<slug> (checked with QA page); legal template not checked |
| 76 | NOT TESTED | not exercised on web |
| 77 | PASS | results grouped, query preserved (Brands row title empty) |
| 78 | PASS | empty q no error |
| 79 | PASS | No results state |
| 80 | PASS | 404 + search box |
| 81 | PASS | /product/<id> -> 301 slug (e2e + curl) |
| 82 | PASS | /comapny/<id> -> 301 brand, /company/<id> 301 |
| 83 | PASS | 308 to /services, /about, /contact |
| 84 | PASS | CMS redirect 301 after 60 s cache |
| 85 | FAIL | /About/ -> 308 /About |
| 86 | FAIL | XML valid with lastmod, brands/services, but noindex entries included (N8) |
| 87 | PASS | new published product in sitemap within seconds |
| 88 | FAIL | no image:image entries in sitemap.xml |
| 89 | PASS | Disallow /admin /api /search + Sitemap |
| 90 | NOT TESTED | ENABLE_INDEXING=false not run |
| 91 | FAIL | crawl of 25 URLs: one h1 except filtered list (h1=0); og:image missing on /products, /brands, /services, /contact, /news, /faq; descriptions 68 chars on about/category |
| 92 | NOT TESTED | not exercised on web |
| 93 | FAIL | noindex entry kept in sitemap (N8) |
| 94 | NOT TESTED | no social debugger |
| 95 | FAIL | per-product opengraph-image route 500 (font not in standalone) |
| 96 | PASS | all JSON-LD parse, no unescaped < |
| 97 | PASS | no hreflang |
| 98 | PARTIAL | manifest + theme-color OK; /favicon.ico 404 |
| 99 | PASS | X-Robots-Tag noindex on /admin* |
| 100 | NOT TESTED | preview/proxy/crawl/GTM/GSC/CWV not exercised or BLOCKED (no proxy, no Lighthouse) |
| 101 | NOT TESTED | preview/proxy/crawl/GTM/GSC/CWV not exercised or BLOCKED (no proxy, no Lighthouse) |
| 102 | NOT TESTED | preview/proxy/crawl/GTM/GSC/CWV not exercised or BLOCKED (no proxy, no Lighthouse) |
| 103 | NOT TESTED | preview/proxy/crawl/GTM/GSC/CWV not exercised or BLOCKED (no proxy, no Lighthouse) |
| 104 | NOT TESTED | preview/proxy/crawl/GTM/GSC/CWV not exercised or BLOCKED (no proxy, no Lighthouse) |
| 105 | NOT TESTED | preview/proxy/crawl/GTM/GSC/CWV not exercised or BLOCKED (no proxy, no Lighthouse) |
| 106 | PASS | /admin 307 to login |
| 107 | PARTIAL | generic wrong-password error (web e2e); lockout message not viewed |
| 108 | PASS | HttpOnly cookies; redirect to /admin |
| 109 | NOT TESTED | open redirect next=https://evil.com not exercised after login |
| 110 | NOT IMPLEMENTED | 2FA deferred |
| 111 | PASS | same generic message for any identifier, no email |
| 112 | NOT IMPLEMENTED | reset tokens removed (A2) |
| 113 | NOT IMPLEMENTED | reset tokens removed (A2) |
| 114 | NOT TESTED | auto-refresh / expiry / sign-out not exercised in UI |
| 115 | NOT TESTED | auto-refresh / expiry / sign-out not exercised in UI |
| 116 | NOT TESTED | auto-refresh / expiry / sign-out not exercised in UI |
| 117 | PASS | dashboard cards render (Published videos shows 0) |
| 118 | PARTIAL | search/status filters exist; URL persistence not checked |
| 119 | PASS | empty state "Add your first ..." on testimonials and FAQ |
| 120 | FAIL | no unsaved-changes prompt |
| 121 | NOT TESTED | not exercised |
| 122 | NOT TESTED | not exercised |
| 123 | PARTIAL | 422 shown as message but generic ("Expected string, received null") (N4) |
| 124 | PARTIAL | delete confirm works; Undo toast not observed |
| 125 | NOT TESTED | not exercised |
| 126 | PARTIAL | Move up/down buttons present; persistence not re-verified |
| 127 | NOT TESTED | not exercised |
| 128 | NOT TESTED | not exercised |
| 129 | FAIL | credit editable in Settings > Footer (F.129) |
| 130 | NOT TESTED | not exercised |
| 131 | PARTIAL | nav editor renders and saves; depth/broken-target not run |
| 132 | PARTIAL | footer menus editable; not exercised |
| 133 | FAIL | toggle/reorder saved but public stale (N7) |
| 134 | NOT TESTED | no per-slide alt field |
| 135 | PASS | reserved slug refused; valid page created; appears in sitemap |
| 136 | FAIL | CEO/timeline not editable (no UI/API) |
| 137 | PARTIAL | product create/publish/edit via UI works, sitemap and list updated; specs/documents tabs not exercised |
| 138 | NOT TESTED | not exercised |
| 139 | PARTIAL | API redirect on rename; UI notice not seen |
| 140 | NOT TESTED | not exercised |
| 141 | NOT TESTED | not exercised |
| 142 | NOT TESTED | not exercised |
| 143 | PARTIAL | non-YouTube rejected in UI/API; variants normalised; preview not checked |
| 144 | NOT TESTED | not exercised |
| 145 | PASS | service created with features and process; public page shows them |
| 146 | PARTIAL | YouTube URL accepted, poster derived from i.ytimg, upload plays; appears in home featured |
| 147 | FAIL | testimonial/FAQ publish 500 (N5) |
| 148 | PARTIAL | API scheduling publishes automatically within a minute (A3 defers the UI) |
| 149 | PARTIAL | multi-file upload works, non-image rejected; progress bars not observed |
| 150 | NOT TESTED | focal point UI not exercised |
| 151 | PARTIAL | API 409 MEDIA_IN_USE with usage list; UI warning not exercised |
| 152 | PARTIAL | alt filter chip present |
| 153 | FAIL | opening a NEW message in the UI does not mark it read (needs "Mark as read"); sidebar badge missing |
| 154 | PASS | archive/replied/spam actions move rows between tabs |
| 155 | PASS | CSV download with BOM |
| 156 | PASS | search by email narrows list |
| 157 | PASS | 80-char title warns, SERP preview |
| 158 | NOT IMPLEMENTED | no focus keyword |
| 159 | PASS | loop blocked 409 REDIRECT_LOOP |
| 160 | NOT TESTED | CSV import UI not exercised |
| 161 | NOT TESTED | robots editor not found/exercised |
| 162 | PARTIAL | History drawer lists versions with Restore; diff not verified |
| 163 | PARTIAL | wrong current password rejected; forced-change success verified |
| 164 | PARTIAL | sessions list with Revoke buttons; revoke by API verified |
| 165 | NOT IMPLEMENTED | 2FA deferred |
| 166 | PARTIAL | audit rows with actor/action; filters not found in UI; no CSV |
| 167 | PASS | valid/stale/bad/garbage signature -> 200/401/401/401, malformed 400 |
| 168 | NOT TESTED | axe not installed |
| 169 | NOT TESTED | admin at 390 not exercised |
| 170 | PARTIAL | HttpOnly cookies, CSRF header required; web has no CSP/HSTS |

Counts: FAIL 23, NOT IMPLEMENTED 5, NOT TESTED 42, PARTIAL 36, PASS 64

### Frontend design section 10.5 visual QA (46 items)

| # | Result | Evidence |
|---|---|---|
| 1 | PARTIAL | --primary #2f447d on :root verified; navy-section override not inspected |
| 2 | PASS | bg rgb(248,249,250), text rgb(17,24,39) |
| 3 | PARTIAL | Roboto body; headings "afacad" (not "Afacad Flux" family); heading weight computes 400 |
| 4 | PARTIAL | h1 52/56 at 1440, 34/36.6 at 390, display 72/72; weight 400 not 700 |
| 5 | PASS | no element with radius >6px except pills |
| 6 | PARTIAL | gradients only hero scrim and marquee mask; hue audit not run |
| 7 | NOT TESTED | no backdrop-filter at top; condensed header not scrolled |
| 8 | NOT TESTED | axe not available |
| 9 | NOT TESTED | alignment/section padding not measured |
| 10 | NOT TESTED | alignment/section padding not measured |
| 11 | NOT TESTED | alignment/section padding not measured |
| 12 | PARTIAL | utility bar + main bar seen in screenshots; nav active underline present |
| 13 | NOT TESTED | scroll condense not tested |
| 14 | PASS | mega-menu opens, Esc closes |
| 15 | PARTIAL | sheet nav shows search, rows, CTA, phones |
| 16 | PARTIAL | footer navy with credit and copyright; 4 columns seen; product column wrong (F.8) |
| 17 | PARTIAL | burgundy Request a quote visible; button metrics not measured |
| 18 | NOT TESTED | not measured |
| 19 | NOT TESTED | not measured |
| 20 | NOT TESTED | not measured |
| 21 | NOT TESTED | not measured |
| 22 | FAIL | product gallery blank without image |
| 23 | NOT TESTED | not exercised |
| 24 | PARTIAL | hero with product rail 01-08, facts strip, one h1 (text "Home") |
| 25 | PARTIAL | navy services panels, 1 large + list videos seen |
| 26 | PARTIAL | sub-nav anchors present; ledger rows not inspected |
| 27 | PARTIAL | 3-col grid; pagination anchors; sticky toolbar not checked |
| 28 | PARTIAL | split gallery/summary at 1440; mobile sticky bar not checked |
| 29 | NOT TESTED | not inspected |
| 30 | NOT TESTED | not inspected |
| 31 | PARTIAL | navy info + form panel, chips, map facade |
| 32 | NOT TESTED | not inspected |
| 33 | NOT TESTED | not inspected |
| 34 | NOT TESTED | mark highlight not inspected |
| 35 | PASS | reduced motion: counter stays 01 / 08 after 8 s, no running animations |
| 36 | PARTIAL | 14 Tab stops visible rings; skip link works |
| 37 | FAIL | tap targets under 44 px on home at 390 |
| 38 | NOT TESTED | axe not available |
| 39 | FAIL | /products heading order H1 -> H3 |
| 40 | PARTIAL | sidebar dark, topbar; metrics not measured |
| 41 | PARTIAL | status chips; unsaved indicator missing |
| 42 | NOT TESTED | admin dark mode not exercised (toggle exists) |
| 43 | NOT TESTED | copy review not done |
| 44 | PARTIAL | SVG logo in header; favicon icon.svg |
| 45 | NOT TESTED | not inspected |
| 46 | NOT TESTED | not computed |

Counts: FAIL 3, NOT TESTED 21, PARTIAL 18, PASS 4
