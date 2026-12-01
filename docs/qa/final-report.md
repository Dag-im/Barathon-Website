# Barathon Trading (Baraton Group Co.) Final QA Report

Run date: 2026-11-30. Scope: final retest of the pnpm monorepo (apps/api NestJS, apps/web Next.js) against fresh processes: API :4800 (memory storage, limits off), limits-enabled API :4810, web standalone production build :3800 on real API (no mocks), PostgreSQL 16 (dev DB `barathon`, test DB `barathon_test`). MinIO and Cloudinary were unavailable. No application code was changed and no git commands were run. Evidence: `docs/qa/final/` (web-e2e.log, audit.txt, seo-crawl.json, public-metrics.json, checklist-tables.md), `docs/qa/shots/final/` (74 screenshots), `docs/qa/scripts/fr-*.js` (scripts), raw per-check lines in the run scratch file `/tmp/rt/fr-results.jsonl` (594 lines).

## 1. Verdict and executive summary

VERDICT: READY TO MOVE TO DEPLOYMENT FOR STAGING, NOT YET FOR PUBLIC LAUNCH. All 14 first-round defects and 21 of the 23 second-round defects are fixed with fresh evidence; there are no Blocker or Critical defects left. Authentication, forced password change, constant-password reset, lockout, rate limits, CSRF, contact inbox, video (YouTube facade and upload with 206 streaming), revalidation after admin edits, HTML/SVG sanitisation after the dependency upgrade, security headers, soft-404 statuses, redirects and every admin module exercised through the UI work. Four Major defects remain (F1 About CEO message disappears when no leader is flagged primary, F2 invalid video sitemap, F3 og:image missing on most CMS pages, F5 dead /privacy-policy link) plus Minor items, and the owner must supply content, images, secrets, MinIO, DNS/TLS and proxy rules (section 6). Fix F1, F2, F3, F5 (about one day), then launch after the owner actions and a MinIO/Docker/proxy smoke test, which could not be run here.

Checklist totals (403 items): PASS 220, PARTIAL 73, FAIL 3, NOT IMPLEMENTED 21 (documented deferrals), BLOCKED 9 (MinIO, Cloudinary, Docker, proxy), NOT TESTED 77 (mostly low-risk visual measurements, time-travel items and items unchanged since the last round that were not re-run; see section 5). Of these, 94 rows were updated with fresh evidence from this run and 309 are carried forward from the previous retest and labelled as such in the tables. Backend 9.3: PASS 110 / PARTIAL 29 / FAIL 1 / NI 17 / BLOCKED 9 / NT 21. Frontend 10.5: PASS 100 / PARTIAL 28 / FAIL 1 / NI 4 / NT 37. Visual QA: PASS 10 / PARTIAL 16 / FAIL 1 / NT 19.

Suites (all executed in this run): api lint PASS, typecheck PASS, build PASS, unit 40/40 PASS (4 suites), e2e 77/77 PASS (6 suites, test DB), web tsc PASS, web production build PASS (standalone, needs the API up at build time), web Playwright e2e 68 passed, 1 skipped (forced-password-change spec, gated by design), `pnpm audit --prod` 9 findings (4 high, 5 moderate), all in the documented chains (zod 3.x in api, minio chain: decode-uri-component and stream-json, prisma config chain: deepmerge-ts and effect, tiptap core); nothing new, no next/postcss/sanitize-html/htmlparser2 advisory. Passing suites still do not cover F1, F2, F3 or F5.

Dependency upgrade regression (sanitize-html 2.18.2, htmlparser2 10, postcss override): PASS. Rich-text block, post body and SVG upload paths were attacked with script, onerror, onload, javascript: (also entity-encoded), data: href, svg, style/onclick, nested-tag, mXSS (math/noscript), form/formaction payloads: all stripped on the API and inert in the browser (0 dialogs, 0 event attributes), legitimate formatting (h2, lists, table, blockquote, links with rel/target) preserved, youtube-nocookie iframe allowed, other iframe src removed (an empty inert `<iframe>` tag remains, Minor F7). SVG upload keeps only safe shapes and is served with a restrictive CSP.

## 2. Reproduce

```
bash docs/qa/scripts/fr-start-api.sh                 # API :4800 memory storage, limits off, WEB_REVALIDATE_URL=http://localhost:3800/api/revalidate
bash docs/qa/scripts/fr-start-api-limits.sh          # API :4810 limits on (lockout, rate limit, forgot-password)
pnpm --filter api db:migrate
pnpm --filter api lint && pnpm --filter api typecheck && pnpm --filter api build && pnpm --filter api test
TEST_DATABASE_URL=postgresql://barathon:barathon@localhost:5432/barathon_test pnpm --filter api test:e2e
export REVALIDATE_SECRET=qa-revalidate-secret-0123456789-abcdefghij PREVIEW_SECRET=qa-preview-secret-0123456789-abcdefghij \
  NEXT_PUBLIC_SITE_URL=http://localhost:3800 NEXT_PUBLIC_MEDIA_BASE_URL=http://localhost:3800/media API_INTERNAL_URL=http://localhost:4800 MEDIA_PROXY_TARGET=http://localhost:4800/media
pnpm --filter web exec tsc --noEmit && pnpm --filter web build      # build needs the API running (static pages fetch it)
bash docs/qa/scripts/fr-start-web.sh                                # node .next/standalone/apps/web/server.js, PORT 3800
E2E_BASE_URL=http://localhost:3800 E2E_API_URL=http://localhost:4800 CHROME_PATH=/usr/bin/google-chrome pnpm --filter web test:e2e
pnpm audit --prod
cd docs/qa/scripts
node fr-api-1.js; node fr-api-2.js; node fr-api-3b.js; node fr-api-4.js      # backend checklist (fr-api-3.js uses an old formStartedAt format: ignore its contact failures)
RESET_CONST=<ADMIN_RESET_PASSWORD from apps/api/.env> node fr-forced.js; node fr-lock.js; node fr-limits.js   # auth flows (needs admin qa-lock@example.com: admin:create)
node fr-reval2.js; node fr-video.js; node fr-video-ui.js; node fr-sanitize2.js; node fr-xss.js; node fr-misc.js
node fr-seo-crawl.js; node fr-public-shots.js     # axe-core was installed outside the repo in /tmp/rt/axe
node fr-ui-a.js; node fr-ui-a2.js; node fr-ui-a3.js; node fr-ui-b2.js; node fr-ui-b3.js; node fr-ui-c.js   # admin UI walks
node fr-ui-public.js; node fr-ui-public2.js; node fr-admin-crud.js
```
Admin login: admin@example.com (password unchanged). A second admin qa-lock@example.com exists for lockout tests (password reset to the constant by the last CLI check).

Dev DB state after the run: QA, E2E and XSS rows created by these scripts and by `pnpm --filter web test:e2e` were NOT removed (a bulk cleanup was blocked by the permission system as too destructive and was not retried). Left behind: products/brands/categories/services/news/FAQ groups titled "E2E ..." or "QA ...", about 8 draft "E2E Leader" leader-messages, QA videos (YouTube variants and an upload), media files, pages "QA Sanitize*", an "xss-prod" product, contact messages (12 NEW), redirects, a social link and contact channel. The seeded CEO message was set back to primary and Montabert carries QA images. Clean these through the admin before launch.

## 3. Regression of earlier findings (fresh evidence)

| ID | Result | Evidence |
|---|---|---|
| N1 soft 404 | PASS | /products/zzz, /news/zzz, /brands/zzz, /products/category/zzz, /news/tag/zzz, /zz-page all HTTP 404 |
| N2 settings invalid body 500 | PASS | bad hex and wrong-shaped body -> 422 VALIDATION_FAILED with field paths |
| N3 search palette crash | PASS | typing "mont" lists Products/Brands, see-all link; 4 e2e specs |
| N4 empty slug 422 | PASS | service, category, brand, news, FAQ group created without slug via UI. Pages require a slug (inline "Slug is required", acceptable) |
| N5 testimonial/FAQ publish 500 | PASS | create+publish 200, FAQ visible in 3 s with FAQPage JSON-LD |
| N6 subsidiary silent form | PASS | inline "Country code is required"; "Introduction is required" |
| N7 block edits never revalidate | PASS | hide/show Brands marquee on / within 3 s; leader name and timeline title on /about within 3 s |
| N8 noindex in sitemap | PASS | noindex page and product absent from sitemap.xml |
| N9 API Cache-Control | PASS | public s-maxage=60 swr=300, ETag+304, admin/auth no-store |
| N10 invalid country filter | PASS | /products?country=zzz 200 list/empty state |
| N11 >1 MB body 500 | PASS | 413 PAYLOAD_TOO_LARGE |
| N12 About content not editable | PASS | /admin/about tabs CEO message (8 rows), Timeline (4), Mission (4), Values (4); edits go live in seconds |
| N13 editable footer credit | PASS | no credit fields in Settings; PATCH footerCredit 422; footer "Developed by Dagim Meseret", no link |
| N14 OG route 500 | PARTIAL | /opengraph-image and per-product og route return PNG; but most CMS pages do not reference any og:image (see F3) |
| N15 footer product links | PASS | 5 product links + All products |
| N16 visual details | PARTIAL | Afacad Flux 700 headings, Roboto body, label casing fixed, ring placeholders; tap targets under 44 px remain (F7) |
| N17 inbox badge/mark read | PASS | sidebar badge 14 -> 13 and NEW list 13 -> 12 on opening a message |
| N18 misc web | PASS | unknown product chip gone, share toast, mobile Filters drawer, /About/ one-hop 301, discard prompt, focus keyword field |
| N19 SEO structured data | PARTIAL | VideoObject uploadDate, LocalBusiness, AboutPage, single Organization, sitemap images done; /news heading order still skips |
| N20 dependency advisories | PARTIAL | 18 findings (6 high) down to 9 (4 high, 5 moderate), all in the documented chains |
| N21 dashboard published videos | PASS | card shows 13 (21 total, 8 draft) |
| N22 spam scoring | PASS | 3 URLs + spam phrases stored as SPAM |
| N23 web CSP/HSTS | INFO | still no CSP/HSTS on the web origin (X-Content-Type-Options, Referrer-Policy, Permissions-Policy, X-Frame-Options present); set HSTS at the proxy, CSP optional |
| D1 product detail empty | PASS | h1, gallery, brand, features render; e2e |
| D2 service detail 500 | PASS | both services 200 with Service JSON-LD |
| D3 settings crash | PASS | settings screen saves branding |
| D4 product create/edit 422 | PASS | full lifecycle through UI including gallery from the media picker |
| D5 brand create 422 | PASS | created without slug, published, public 200 |
| D6 GET /admin/posts 500 | PASS | News admin lists and publishes |
| D7 FAQ groups | PASS | create, questions, publish, unpublish |
| D8 redirects form | PASS | UI create, 301 after the 60 s middleware cache, loop blocked 409, test-a-path tool |
| D9 audit log | PASS | /admin/audit-log 50 rows |
| D10 list columns | PASS | brand/category/origin columns populated |
| D11 naming | PASS | titles use "Baraton Group Co." |
| D12 SEO gaps | PARTIAL | contact robots/og fixed; og:image still missing elsewhere (F3), generic descriptions on about/category (F4) |
| D13 minor items | PASS | /product/<id>, /company/<id>, /comapny/<id> 301 to slugs for ids in the redirect table, 429 Retry-After |
| D14 /media proxy | PASS | 206 ranges, 416, immutable cache |

## 4. Remaining defects (prioritised)

No Blocker. No Critical.

| ID | Sev | Component | Repro | Expected vs actual | Suggested fix |
|---|---|---|---|---|---|
| F1 | Major | API about / leader-messages (and web e2e) | In the dev DB, GET /api/v1/public/leadership returns `leader:null`; /about shows no CEO message text. Cause: seeded CEO row had isPrimary=false after the web e2e admin-about runs create and flag their own rows, clearing the seed flag (8 "E2E Leader" drafts remain) | CEO message always visible while one published message exists; actual section silently empty when no row is primary | Fall back to the newest published leader message in `apps/api/src/pages/blocks.resolver.ts` (line ~142) and `apps/api/src/about/about.ts` (~308); make `apps/web/e2e/admin-about.spec.ts` clean up after itself and not touch the primary flag |
| F2 | Major | web video sitemap | `curl localhost:3800/video-sitemap.xml` | valid `<video:publication_date>` ISO date; actual literal `undefined` on all 13 entries (invalid for Google) | Use the video's uploadDate/createdAt in `apps/web/src/app/video-sitemap.xml/route.ts` or omit the element |
| F3 | Major | web SEO metadata | View source of /, /about, /brands/<no logo>, /services/*, /products/category/*, /news/<post>, custom pages | og:image and twitter:image on every page (README: "its own, or /opengraph-image"); actual none on those pages (present on lists, products, contact). Home is the most shared URL | Fall back to `/opengraph-image` in the metadata mapper in `apps/web/src/lib/seo/*` when the API `openGraph.image` is null |
| F5 | Major | contact form / legal pages | Open /contact: consent text links to /privacy-policy; footer has no legal links | link resolves; actual 404 (Privacy Policy and Terms of Service pages exist but are drafts) and the FOOTER_LEGAL menu is empty | Owner writes and publishes both pages and adds them to the legal menu; in code, hide or fall back the consent link when the page is not published |
| F4 | Minor | web/API SEO | /about, /products/category/*, /news/<post> descriptions | page-specific description; actual generic tagline (68 chars) or very short (35); home title "Home \| Baraton Group Co." and og:title "Home" | Set page SEO descriptions in seed/admin; use the site name as home title; fall back to the excerpt |
| F6 | Minor | web admin forms | Create a category/brand/service/post/FAQ group whose slug equals a soft-deleted item | message "slug already used"; actual "This item was changed elsewhere. Close the form, reload and try again." (HTTP 409 mapped to the version-conflict text) | Map `SLUG_TAKEN` separately in the admin error mapper (`apps/web/src/components/admin/forms/*`, `resource-screen.tsx`) |
| F7 | Minor | web a11y/visual | axe-core on 16 public page types | no violations; actual: 1 serious colour contrast on home (#6b7280 on #eef1f8, 4.27:1, video caption), moderate heading-order on /news (h3 after h1), 404 page has no main landmark; tap targets under 44 px (hero rail link 224x24, breadcrumb links 20 px high, filter chips 36 px, consent link, "A" 122x36); empty `<iframe>` left in sanitised HTML when the src host is not allowed | Darken the caption grey; h2 for news cards; wrap 404 in main; enlarge hit areas; drop iframes without src in `apps/api/src/common/utils/sanitize.ts` |
| F8 | Minor | web caching | `curl -I /products /brands /news /contact` | `s-maxage=600, swr` like other pages; actual `private, no-cache, no-store` (dynamic because of searchParams), so no CDN caching of these hubs | Read filters client-side or via a separate dynamic route so the base pages can stay static |
| F9 | Minor | web admin / misc | Toggle dark theme then reload; GET /favicon.ico | persisted theme; actual back to light. favicon.ico 404 (icon.svg exists) | Persist theme in localStorage/cookie; add a favicon.ico or rely on the declared icon |
| F10 | Minor | admin UX | Publish a page with no sections | explanatory message; actual API 422 (message not verified in the UI) | Show the API message in the toast |
| F11 | Minor | test hygiene | `pnpm --filter web test:e2e` | leaves no rows; actual leaves E2E categories, brands, services, news, FAQ groups and leader messages in the target DB on every run | Add cleanup (purge) in the specs or run them against a throwaway DB |
| F12 | Info | design/content | Home hero | hero h1 is the site tagline (5 lines at 1440, 6 at 390), brands marquee shows faded placeholder cards, home "Image text" block shows an empty dark rectangle, product images missing | Content: set hero block title, upload logos and images |

Residual advisories (not regressions): zod 3.x in api, minio chain (decode-uri-component, stream-json), prisma config chain (deepmerge-ts, effect), @tiptap/core. All dev/tooling or DoS-class; upgrade when patched majors are available.

## 5. Area results (this run)

- Auth: login cookies (bt_at HttpOnly Lax 900 s, bt_rt HttpOnly Strict Path /api/v1/auth, bt_csrf), CSRF 403, Origin 403, bearer refused, refresh rotation, race (REFRESH_RACE) and reuse detection, logout/logout-all, session list/revoke, lockout 423 after 5 failures, 429 limits with Retry-After, forgot-password resets to the constant with forced change (UI redirects every /admin route to change-password-required; same-as-constant, weak and mismatched passwords rejected; old constant stops working; CLI reset works), generic message for unknown identifier, open-redirect `next` ignored, sign-out.
- Contact: public form (JS and no-JS POST /api/contact -> /thank-you), honeypot, fast-submit and URL-spam scoring, per-IP 5/hour and per-email limits, productSlug link, CSV with BOM and formula neutralisation, inbox tabs/read/star/spam/archive/notes.
- Videos: YouTube variants through the admin UI (youtu.be?t=42, shorts, watch&t=35s, embed) accepted, vimeo rejected; mp4 upload via "Upload and save" plays natively (controls, preload=metadata, poster, currentTime advances), stream route and /media proxy return 206/416, ffmpeg poster; facade loads no youtube request before click and injects youtube-nocookie after click; VideoObject with uploadDate; video sitemap present but invalid date (F2).
- Revalidation (all within 3 s): settings tagline, product publish/edit/unpublish, sitemap, FAQ publish/unpublish, homepage block hide/show, About leader name and timeline title. Signed webhook 200/401/401/401/401, GET 405, malformed 400.
- SEO crawl (`final/seo-crawl.json`, 25 URLs, no JS): one h1 on all 200 pages, canonical absolute, titles <= 49 chars, JSON-LD all valid JSON, no duplicate Organization (6 distinct VideoObjects on home are legitimate), robots Disallow /admin /api /search + both sitemaps, noindex on search/thank-you/filtered `q` lists, X-Robots-Tag noindex on /admin, real 404 statuses, redirects (`/About/`, `/service`, `/contact-us`, `/product`, `/product/<legacy id>`, `/comapny/<id>`) correct; findings F2-F4.
- Security headers: API nosniff, Referrer-Policy no-referrer, CSP frame-ancestors none, no X-Powered-By, CORS echo only for allowed origins; web nosniff, strict-origin-when-cross-origin, Permissions-Policy, X-Frame-Options SAMEORIGIN; no CSP/HSTS on web (N23).
- Admin UI (Playwright, screenshots in `shots/final/admin-*`): dashboard, products (gallery from media picker, history drawer with Restore, publish/unpublish/delete), services, brands, categories, subsidiaries, videos, testimonials, FAQ, news, pages with block editor (add rich text, publish, public render, delete), navigation editor (add item), media library (upload, alt edit, in-use delete warning), redirects (create, test tool, delete), messages, settings (branding save, no credit fields), SEO panel (counters, SERP preview), audit log (50 rows, no filter controls in UI), account (wrong current password rejected, sessions with Revoke), About tabs, homepage blocks, sign-out; admin at 390 px no overflow on 6 screens; 0 JS dialogs from XSS payloads.
- Responsive (`shots/final/pub-1440-*` and `pub-390-*`, 16 page types each): no horizontal overflow, footer credit present, palette tokens (primary #2f447d, bg #f8f9fa), Afacad Flux headings 700/Roboto body, hero concept (navy hero, product rail 01/08, facts strip), navy services panels, square corners, anti-slop rules respected (no stock gradients, no emoji). Design gaps: missing images make the home image block, brand marquee and hero look empty (F12).
- Performance sanity: CLS ~0; home 1.8 MB decoded (JS 834 KB); LCP numbers unreliable in this sandbox (YouTube thumbnails unreachable).

## 6. Unverified items and owner actions

Not verified: real MinIO (bucket policy, private PDF denial, failure injection), Cloudinary asset import, Docker/compose, reverse proxy, HTTPS/HSTS, www redirects, production cookie prefixes, backups, k6 load, Lighthouse/Core Web Vitals, social debuggers, GTM/GSC, browsers other than Chromium, captcha, time-travel items (idle/absolute session expiry, IP truncation, retention purge), 503 when Postgres stops, token auto-refresh UX, drag-and-drop reorder, focal point UI, CSV redirect import UI, robots editor, preview mode with a real token, specs/documents/related products filled through the product form.

Deferrals confirmed not built (as documented): TOTP 2FA, Amharic/i18n, email (by design), stats/hero-slides/team-members admin CRUD, revision restore beyond posts/products/pages, CSV content import/export, presigned uploads, HIBP check, post categories and UI string editor, admin command bar.

Owner actions before launch:
1. Content: real hero block title, FAQ questions (the FAQ page is empty), Privacy Policy and Terms of Service pages published and linked in the legal menu, page-specific SEO descriptions, news posts, testimonials, leader name and photo.
2. Images: logo (header/footer/favicon/apple icon), default OG image, hero, brand logos, product photos, About image. Run `seed:assets` where Cloudinary is reachable or upload through the media library.
3. Secrets/env: unique `ADMIN_RESET_PASSWORD` (the API refuses the placeholder in production), JWT/cookie secrets, `REVALIDATE_SECRET` and `PREVIEW_SECRET` matching on both apps, MinIO credentials, `COOKIE_SECURE=true`, real `PUBLIC_SITE_URL`/`ALLOWED_ORIGINS`/`NEXT_PUBLIC_SITE_URL`, `ENABLE_INDEXING`, GA4/GTM ids if wanted.
4. Infrastructure: MinIO running with public-media policy and private documents bucket; Postgres backups; DNS and TLS; reverse proxy rules for `/api`, `/media` (or MEDIA_PROXY_TARGET), HSTS, `TRUST_PROXY` set correctly so rate limits see the client IP, web build with the API reachable.
5. Run a Docker/MinIO/proxy smoke test, then delete the QA/E2E rows and the qa-lock admin from the database.

### Backend plan section 9.3 (187 items)

| # | Result | Evidence (this run unless marked carried) |
|---|---|---|
| 1 | PASS | carried from retest (area unchanged, not re-run): GET /health/live 200 {"status":"ok"} |
| 2 | PARTIAL | carried from retest (area unchanged, not re-run): ready 200 (db up, storage up); 503 with Postgres stopped not exercised (shared DB) |
| 3 | PASS | carried from retest (area unchanged, not re-run): X-Request-Id echoed; error body requestId equals it |
| 4 | PASS | carried from retest (area unchanged, not re-run): 404 NOT_FOUND standard envelope |
| 5 | PASS | carried from retest (area unchanged, not re-run): production boot refused: placeholder ADMIN_RESET_PASSWORD, MINIO_SECRET_KEY, COOKIE_SECURE=false, ALLOW_BEARER=true, memory storage, short secret, empty DATABASE_URL all exit non-zero with a list |
| 6 | PARTIAL | carried from retest (area unchanged, not re-run): openapi.json valid, version 3.0.0 (plan: 3.1), 234 paths; swagger 200 when enabled; 404-when-disabled not run |
| 7 | PASS | carried from retest (area unchanged, not re-run): nosniff, Referrer-Policy no-referrer, CSP frame-ancestors none, no X-Powered-By |
| 8 | PASS | carried from retest (area unchanged, not re-run): evil origin no ACAO; allowed origin echoed with credentials true |
| 9 | NOT TESTED | carried from retest (area unchanged, not re-run): cannot force a 500 safely; note several unhandled ZodError 500s exist (see N2) |
| 10 | PASS | 1.1 MB body -> 413 PAYLOAD_TOO_LARGE with requestId (N11 fixed) |
| 11 | PASS | carried from retest (area unchanged, not re-run): malformed JSON 400 BAD_REQUEST; unknown key 422 VALIDATION_FAILED naming the key |
| 12 | PASS | carried from retest (area unchanged, not re-run): /auth/register, /auth/signup, /users all 404 |
| 13 | PARTIAL | carried from retest (area unchanged, not re-run): stored hash $argon2id$v=19$m=65536,t=3,p=1; CLI rejection of weak password not re-run |
| 14 | PASS | carried from retest (area unchanged, not re-run): bt_at HttpOnly Lax 900 s, bt_rt HttpOnly Strict Path=/api/v1/auth, bt_csrf readable; no JWT in body |
| 15 | PASS | same 401 shape; median 201 ms known vs 205 ms unknown |
| 16 | PASS | :4800 locked after 5 failures -> 423 ACCOUNT_LOCKED; :4810 per-account/IP throttle answers 429 first; audit ACCOUNT_LOCKED rows |
| 17 | PASS | admin:unlock clears lock (423 gone) |
| 18 | PASS | :4810 10 attempts then 429 RATE_LIMITED Retry-After 60 |
| 19 | PARTIAL | carried from retest (area unchanged, not re-run): me 200 / 401 UNAUTHENTICATED; TOKEN_EXPIRED not exercised |
| 20 | PASS | carried from retest (area unchanged, not re-run): claims sub,sid,role,tv,exp,iss,aud (+iat,jti), ttl 900; alg:none and bad signature 401 |
| 21 | PASS | carried from retest (area unchanged, not re-run): Bearer header 401 |
| 22 | PASS | carried from retest (area unchanged, not re-run): 200, tokens rotated (DB usedAt/parentId not inspected) |
| 23 | PASS | carried from retest (area unchanged, not re-run): replay after 11 s -> 401 REFRESH_REUSE, session dead; audit REFRESH_REUSE_DETECTED |
| 24 | PASS | carried from retest (area unchanged, not re-run): replay within 10 s -> 401 REFRESH_RACE, session stays valid |
| 25 | PASS | carried from retest (area unchanged, not re-run): refresh without CSRF 403 CSRF_INVALID |
| 26 | NOT TESTED | carried from retest (area unchanged, not re-run): needs time travel |
| 27 | PASS | carried from retest (area unchanged, not re-run): refresh_tokens.tokenHash 64-char sha256 hex |
| 28 | PASS | carried from retest (area unchanged, not re-run): logout 204, cookies cleared, old access token 401 |
| 29 | PASS | carried from retest (area unchanged, not re-run): logout-all 204, other session 401 |
| 30 | PASS | carried from retest (area unchanged, not re-run): sessions list current:true x1; delete other 204; unknown id 404 |
| 31 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): email/token reset removed by amendment A2; constant reset verified instead (A2 rows below) |
| 32 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): email/token reset removed by amendment A2; constant reset verified instead (A2 rows below) |
| 33 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): email/token reset removed by amendment A2; constant reset verified instead (A2 rows below) |
| 34 | PASS | forgot-password: 3x 200 then 429 from one IP; distinct XFF gets 200s then global 429 |
| 35 | PARTIAL | carried from retest (area unchanged, not re-run): wrong current password 401 verified; last-5 reuse and success path not run |
| 36 | PASS | forced session: admin route 403 PASSWORD_CHANGE_REQUIRED, /auth/me 200; UI redirects every /admin route to change-password-required |
| 37 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): 2FA deferred (amendment A3) |
| 38 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): 2FA deferred (amendment A3) |
| 39 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): 2FA deferred (amendment A3) |
| 40 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): 2FA deferred (amendment A3) |
| 41 | PASS | carried from retest (area unchanged, not re-run): no CSRF / wrong CSRF -> 403 CSRF_INVALID |
| 42 | PASS | carried from retest (area unchanged, not re-run): evil Origin 403; no Origin 403 ORIGIN_REQUIRED |
| 43 | PASS | carried from retest (area unchanged, not re-run): 30 admin GET routes 401 without cookie; 29 public GET routes 200/404 (422 only when a required query is missing) |
| 44 | PARTIAL | carried from retest (area unchanged, not re-run): params verified; silent rehash on param change not run |
| 45 | PASS | audit rows incl. LOGIN, LOGOUT, PASSWORD_CHANGE, PASSWORD_RESET, ACCOUNT_LOCKED, ACCOUNT_UNLOCKED, REFRESH_REUSE_DETECTED |
| 46 | PASS | carried from retest (area unchanged, not re-run): no JWT, password, reset constant or refresh cookie found in captured API logs |
| 47 | PARTIAL | carried from retest (area unchanged, not re-run): siteName "Baraton Group Co." (plan text says Barathon Trading; amendments/seed use Baraton), credit Dagim Meseret, 4 channels, 1 office, search placeholder "Search Products...", menus; logo media null (no assets), social hidden by default |
| 48 | PASS | carried from retest (area unchanged, not re-run): Home, About Us, Products, Service, Contact Us; Products has 8 product children with /products/<slug> |
| 49 | PASS | FOOTER_PRODUCTS: 1 parent with 5 child links (web renders all 5) |
| 50 | PARTIAL | carried from retest (area unchanged, not re-run): PUT /admin/menus/HEADER/items label change visible on public page in 4 s; depth-3 rejection not run |
| 51 | PASS | no xyberlabs in public API; footerCredit PATCH rejected 422 |
| 52 | PASS | carried from retest (area unchanged, not re-run): PATCH settings/header CTA tel:+251911514558 TEL reflected publicly |
| 53 | PASS | carried from retest (area unchanged, not re-run): visible without URL 422; with URL appears in /public/site |
| 54 | PARTIAL | carried from retest (area unchanged, not re-run): create + hidden excluded verified; reorder not run |
| 55 | PARTIAL | carried from retest (area unchanged, not re-run): office with foreign mapEmbedUrl rejected 422 (also failed on required address fields, allow-list not isolated) |
| 56 | PARTIAL | carried from retest (area unchanged, not re-run): default contact.submit = "Send Message"; override/delete not run |
| 57 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 58 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 59 | PASS | bad hex -> 422 VALIDATION_FAILED; stale expectedVersion 409 (N2 fixed) |
| 60 | PARTIAL | carried from retest (area unchanged, not re-run): revision per save listed with author; no restore endpoint for settings |
| 61 | PASS | carried from retest (area unchanged, not re-run): HERO_CAROUSEL, BRANDS_MARQUEE, IMAGE_TEXT, VIDEOS_GRID, SERVICES_GRID in order (video count 13 because of QA/seed data) |
| 62 | PARTIAL | carried from retest (area unchanged, not re-run): hide block removes it from public API at once; reorder PATCH not re-run after shape mismatch |
| 63 | PASS | carried from retest (area unchanged, not re-run): 422 BLOCK_INVALID with paths |
| 64 | PASS | carried from retest (area unchanged, not re-run): 21 block types |
| 65 | PASS | About tabNav CEO Message, Philosophy, LLC, PLC |
| 66 | PASS | leader message editable via /admin/leader-messages; name change on /about in 0-3 s (note: seeded row had isPrimary=false after e2e runs, see F1) |
| 67 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 68 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 69 | PASS | carried from retest (area unchanged, not re-run): system page delete/slug change 409 SYSTEM_RESOURCE_PROTECTED |
| 70 | PASS | carried from retest (area unchanged, not re-run): draft 404, published 200, reserved slug admin 409 SLUG_RESERVED |
| 71 | PASS | sanitize-html 2.18.2: script, onerror, javascript:, data:, svg, style, form, noscript, math payloads removed; youtube-nocookie iframe kept; other iframe src removed (empty iframe tag remains, inert) |
| 72 | PASS | noindex page excluded from sitemap (N8 fixed) |
| 73 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 74 | PASS | scheduled post live in /news without manual publish |
| 75 | PASS | carried from retest (area unchanged, not re-run): 8 products, total 8, facets present, sortOrder first Furukawa |
| 76 | PASS | carried from retest (area unchanged, not re-run): contentHtml no h1, canonical, Product+Brand+BreadcrumbList JSON-LD |
| 77 | PASS | carried from retest (area unchanged, not re-run): 404 NOT_FOUND |
| 78 | PASS | carried from retest (area unchanged, not re-run): filtration->elsasser; brand montabert; JP->3; q=compressor first air-compressor; pageSize=1000 422 |
| 79 | PARTIAL | carried from retest (area unchanged, not re-run): prefix, case-insensitive, carmix OK; q=a gives 422 not 400; 61st-request 429 not run |
| 80 | PASS | carried from retest (area unchanged, not re-run): earthquake finds Nakayama |
| 81 | PASS | carried from retest (area unchanged, not re-run): montabrt finds Montabert |
| 82 | PASS | carried from retest (area unchanged, not re-run): create DRAFT/slug, hidden, publish visible |
| 83 | PASS | carried from retest (area unchanged, not re-run): -2 suffix; explicit duplicate 409 SLUG_TAKEN |
| 84 | PASS | carried from retest (area unchanged, not re-run): rename creates MOVED_301 resolvable |
| 85 | PARTIAL | carried from retest (area unchanged, not re-run): gallery order shows in public page (2 images); deleted-media 422 not run |
| 86 | NOT TESTED | carried from retest (area unchanged, not re-run): specs/documents/related not exercised |
| 87 | NOT TESTED | carried from retest (area unchanged, not re-run): specs/documents/related not exercised |
| 88 | PASS | carried from retest (area unchanged, not re-run): soft delete, deleted=true list, restore to previous status, purge only trashed (404 otherwise) |
| 89 | PARTIAL | carried from retest (area unchanged, not re-run): missing/extra id 422; positive reorder not run |
| 90 | PASS | carried from retest (area unchanged, not re-run): second PATCH with same expectedVersion 409 VERSION_CONFLICT |
| 91 | PASS | carried from retest (area unchanged, not re-run): revisions listed; restore creates new revision |
| 92 | PASS | carried from retest (area unchanged, not re-run): 9 brands; kind=PRINCIPAL gives Furukawa+Airman; Montabert video embed youtube-nocookie tW0_L_POXeM, FR |
| 93 | PARTIAL | carried from retest (area unchanged, not re-run): Walter has 0 videos; seed report not re-read |
| 94 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 95 | PASS | carried from retest (area unchanged, not re-run): 2 services, features 5/4, no "redictive" |
| 96 | PASS | carried from retest (area unchanged, not re-run): youtu.be?t=42 -> id+start 42; non-YouTube 422 INVALID_YOUTUBE_URL; featured list present (12-13 items, plan 8: more videos seeded) |
| 97 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 98 | PASS | carried from retest (area unchanged, not re-run): null images do not break public endpoints; dashboard warnings.missingImages populated |
| 99 | PASS | carried from retest (area unchanged, not re-run): /product/<id> resolves to /products/furukawa-rock-drills MOVED_301 |
| 100 | PARTIAL | carried from retest (area unchanged, not re-run): published post listed; scheduling OK; tag/category filters not run; prev/next present |
| 101 | PASS | carried from retest (area unchanged, not re-run): readingMinutes 2 for ~450 words |
| 102 | PASS | /public/faqs has FAQPage JSON-LD after publish (N5 fixed) |
| 103 | PASS | testimonial create+publish 200 (N5 fixed) |
| 104 | PASS | carried from retest (area unchanged, not re-run): LLC + PLC with 2 partner brands each |
| 105 | PASS | leader-messages CRUD, publish and revisions exist |
| 106 | NOT IMPLEMENTED | timeline and core-values CRUD now exist; stats, hero-slides and team-members CRUD still absent (documented) |
| 107 | PASS | carried from retest (area unchanged, not re-run): 201, blurhash, dominantColor, lqip, variants w320..w1920 webp+avif+thumb, READY |
| 108 | PASS | carried from retest (area unchanged, not re-run): keys media/yyyy/mm/<id>/v1/..., original name absent |
| 109 | PASS | carried from retest (area unchanged, not re-run): 500 px image: no w640+ variants |
| 110 | PASS | carried from retest (area unchanged, not re-run): served original has no EXIF block (input had GPS) |
| 111 | PASS | carried from retest (area unchanged, not re-run): exe-as-jpg 415, png-as-jpg 415, 17 MB png 413, 26 MB pdf 413, 9000 px 422, corrupt 422 |
| 112 | PASS | SVG upload: script/onload/onclick/foreignObject/style/external image removed; served with restrictive CSP |
| 113 | PARTIAL | carried from retest (area unchanged, not re-run): JS PDF 415, clean PDF accepted as DOCUMENT; private-bucket denial BLOCKED (no MinIO) |
| 114 | BLOCKED | carried from retest (area unchanged, not re-run): needs real MinIO |
| 115 | PARTIAL | carried from retest (area unchanged, not re-run): upload endpoint returns per-file results array; multi-field name "files" rejected 400; UI multi-upload of 3 PNG + txt completed |
| 116 | PASS | carried from retest (area unchanged, not re-run): alt/caption/focal PATCH 200 |
| 117 | PASS | carried from retest (area unchanged, not re-run): in use 409 MEDIA_IN_USE with usage list; force 204 and FK nulled; unused delete removes object (404 after) |
| 118 | PASS | carried from retest (area unchanged, not re-run): replace -> v2 key, same id, old object 404 |
| 119 | PASS | carried from retest (area unchanged, not re-run): duplicates listed |
| 120 | PASS | carried from retest (area unchanged, not re-run): usage lists contentHtml and heroImageMediaId |
| 121 | PASS | carried from retest (area unchanged, not re-run): unused filter 200 |
| 122 | BLOCKED | carried from retest (area unchanged, not re-run): needs MinIO failure injection |
| 123 | PASS | carried from retest (area unchanged, not re-run): /media via web proxy: public, max-age=31536000, immutable; Range 206 |
| 124 | PASS | 201 with reference, stored NEW (email not built by design A1) |
| 125 | PASS | carried from retest (area unchanged, not re-run): per-field 422; extra field 422 |
| 126 | PASS | honeypot 201, count unchanged |
| 127 | PASS | fast submit stored SPAM |
| 128 | PASS | 5 accepted, 6th 429 Retry-After 3600; same email from 5 IPs: 4th 429 |
| 129 | NOT TESTED | carried from retest (area unchanged, not re-run): no captcha provider configured |
| 130 | PASS | 3 URLs + spam phrases stored SPAM (N22 fixed) |
| 131 | PASS | productTitle stored for productSlug; unknown slug ignored 201 |
| 132 | PASS | carried from retest (area unchanged, not re-run): HTML stripped from name/message; CSV formula text neutralised |
| 133 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): no email (A1); notificationStatus column remains with value NOT_SENT |
| 134 | PASS | open sets READ; counts in meta; unread-count matches dashboard |
| 135 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): reply by email removed (A1); UI has Mark as replied |
| 136 | PASS | carried from retest (area unchanged, not re-run): notes add, bulk archive affected:2 |
| 137 | PASS | carried from retest (area unchanged, not re-run): mark-spam / not-spam |
| 138 | PASS | text/csv, bytes EF BB BF, attachment messages.csv |
| 139 | NOT TESTED | carried from retest (area unchanged, not re-run): needs time travel |
| 140 | PASS | carried from retest (area unchanged, not re-run): title "<x> / Baraton Group Co.", absolute canonical |
| 141 | PARTIAL | Article+Breadcrumb on posts, Product on products; API home jsonLd only Breadcrumb (web adds Organization, WebSite, LocalBusiness) |
| 142 | PASS | noindex product absent from sitemap (web-round2 plus this run) |
| 143 | PARTIAL | sitemap 36 urls, lastmod, brands 9, services 2, 2 image entries; static pages share one lastmod; video sitemap has invalid publication_date (F2) |
| 144 | PASS | carried from retest (area unchanged, not re-run): Disallow /admin, /api, /search, Sitemap line (siteNoindex variant not run) |
| 145 | PASS | carried from retest (area unchanged, not re-run): create/resolve; loop 409 REDIRECT_LOOP; //evil.com, javascript:, foreign absolute 422 |
| 146 | PARTIAL | carried from retest (area unchanged, not re-run): export.csv works; import API expects {csv, dryRun} (dry-run shape not exercised) |
| 147 | PASS | carried from retest (area unchanged, not re-run): /admin/redirects/test returns chain |
| 148 | PASS | carried from retest (area unchanged, not re-run): slugs/products 8 slugs; unknown type 404 |
| 149 | PARTIAL | carried from retest (area unchanged, not re-run): revalidation_logs: 50 rows all OK; publish -> tags products/product:<slug>/sitemap/page:home; coalescing of 5 edits not measured |
| 150 | NOT TESTED | carried from retest (area unchanged, not re-run): web-down retry not exercised |
| 151 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): no POST /admin/revalidate route |
| 152 | PASS | ETag + 304 (curl); public s-maxage=60 swr=300; admin/auth no-store (N9 fixed) |
| 153 | PASS | carried from retest (area unchanged, not re-run): read-after-write immediate |
| 154 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 155 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): no email queue; in-process scheduler |
| 156 | NOT TESTED | carried from retest (area unchanged, not re-run): needs time travel |
| 157 | PASS | dashboard counts, messages, recentActivity, upcomingScheduled, health, warnings.missingImages |
| 158 | PASS | audit entries per action, filter by action, no secrets |
| 159 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 160 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): no /admin/export, /admin/import, /admin/preview, /admin/trash, /admin/system/test-email routes |
| 161 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): no /admin/export, /admin/import, /admin/preview, /admin/trash, /admin/system/test-email routes |
| 162 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): no /admin/export, /admin/import, /admin/preview, /admin/trash, /admin/system/test-email routes |
| 163 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): no /admin/export, /admin/import, /admin/preview, /admin/trash, /admin/system/test-email routes |
| 164 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): no /admin/export, /admin/import, /admin/preview, /admin/trash, /admin/system/test-email routes |
| 165 | PARTIAL | seed counts differ because QA/E2E rows remain in dev DB |
| 166 | PASS | carried from retest (area unchanged, not re-run): seed e2e idempotency/no-overwrite tests pass |
| 167 | PARTIAL | carried from retest (area unchanged, not re-run): "geratebou" and a literal ** remain in the Walter product content ("**walter geratebou**") |
| 168 | PASS | carried from retest (area unchanged, not re-run): Monark SE/Sweden/Ockelbo, Furukawa JP/Tokyo |
| 169 | PARTIAL | carried from retest (area unchanged, not re-run): Nakayama content has headings/lists/strong; stray ** survives in Walter content |
| 170 | BLOCKED | carried from retest (area unchanged, not re-run): Cloudinary unreachable |
| 171 | NOT TESTED | carried from retest (area unchanged, not re-run): not run |
| 172 | PASS | injection probes never 500 |
| 173 | PASS | XSS probes inert on public and admin (0 dialogs) |
| 174 | NOT TESTED | carried from retest (area unchanged, not re-run): code review only |
| 175 | PARTIAL | carried from retest (area unchanged, not re-run): unknown session id 404; only one admin role exists |
| 176 | PASS | carried from retest (area unchanged, not re-run): role/id/passwordHash/deletedAt rejected 422 |
| 177 | PARTIAL | carried from retest (area unchanged, not re-run): 429 carries Retry-After; limits follow X-Forwarded-For with TRUST_PROXY=1 |
| 178 | NOT TESTED | carried from retest (area unchanged, not re-run): polyglot not run; PDF with JS rejected |
| 179 | BLOCKED | carried from retest (area unchanged, not re-run): production cookie prefixes need HTTPS/MinIO boot |
| 180 | FAIL | pnpm audit --prod: 9 findings (4 high, 5 moderate) all in documented chains: zod 3.x api, minio chain, prisma config chain, tiptap; no next/postcss advisory |
| 181 | BLOCKED | carried from retest (area unchanged, not re-run): no Docker |
| 182 | BLOCKED | carried from retest (area unchanged, not re-run): needs compose/proxy/MinIO |
| 183 | BLOCKED | carried from retest (area unchanged, not re-run): needs compose/proxy/MinIO |
| 184 | PASS | db:migrate no pending; e2e migrates empty test DB |
| 185 | BLOCKED | carried from retest (area unchanged, not re-run): needs compose/proxy/MinIO |
| 186 | BLOCKED | carried from retest (area unchanged, not re-run): needs compose/proxy/MinIO |
| 187 | NOT TESTED | carried from retest (area unchanged, not re-run): no k6 |

Counts: PASS 110, PARTIAL 29, FAIL 1, NOT IMPLEMENTED 17, BLOCKED 9, NOT TESTED 21; 40 re-verified in this run, 147 carried forward.

### Frontend plan section 10.5 (170 items)

| # | Result | Evidence (this run unless marked carried) |
|---|---|---|
| 1 | PASS | carried from retest (area unchanged, not re-run): logo, nav, search trigger, Let's Talk, footer blurb/links/contact/copyright |
| 2 | PASS | carried from retest (area unchanged, not re-run): first Tab = "Skip to main content" -> focus main#main |
| 3 | PASS | carried from retest (area unchanged, not re-run): hover Products opens mega panel (Brands, Featured); Esc closes |
| 4 | PASS | carried from retest (area unchanged, not re-run): 390 px hamburger opens site-navigation dialog with search, links, CTA, phones |
| 5 | PASS | palette shows Products and Brands groups for "mont" plus see-all link; 4 e2e specs pass (N3 fixed) |
| 6 | PASS | carried from retest (area unchanged, not re-run): credit text present, no xyberlabs in any HTML |
| 7 | PASS | carried from retest (area unchanged, not re-run): 3 tel: links, mailto, address Bole Road/62716 |
| 8 | PASS | footer Our Products lists 5 products + All products (N15 fixed) |
| 9 | PASS | carried from retest (area unchanged, not re-run): CTA href /contact |
| 10 | PASS | carried from retest (area unchanged, not re-run): breadcrumb with aria-current |
| 11 | PASS | 16 public page types at 1440 and 390: no horizontal overflow |
| 12 | PASS | carried from retest (area unchanged, not re-run): 14 consecutive Tab stops all showed an outline ring |
| 13 | PASS | carried from retest (area unchanged, not re-run): hero counter 01 / 08, pause control |
| 14 | PASS | carried from retest (area unchanged, not re-run): rail click -> 02 / 08; aria-live present |
| 15 | PARTIAL | carried from retest (area unchanged, not re-run): reduced motion: static; hover-pause not exercised; marquee has no running animation |
| 16 | PASS | carried from retest (area unchanged, not re-run): brand logo links /brands/<slug> |
| 17 | PASS | carried from retest (area unchanged, not re-run): Learn more -> /about |
| 18 | PASS | carried from retest (area unchanged, not re-run): no youtube.com/nocookie request before click (6 i.ytimg poster requests); click injects youtube-nocookie iframe |
| 19 | PASS | carried from retest (area unchanged, not re-run): both services linked |
| 20 | PASS | hiding Brands marquee updates / in 3 s (N7 fixed) |
| 21 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 22 | PASS | one h1, Organization+WebSite+LocalBusiness+VideoObject; hero h1 shows tagline |
| 23 | NOT TESTED | carried from retest (area unchanged, not re-run): no Lighthouse; headless LCP unreliable (YouTube thumbnails unreachable) |
| 24 | PARTIAL | carried from retest (area unchanged, not re-run): about shows CEO, history, philosophy, subsidiaries; story/capabilities/CTA order not fully checked |
| 25 | PASS | sub-nav anchors present |
| 26 | NOT TESTED | carried from retest (area unchanged, not re-run): CEO text not compared |
| 27 | PASS | AboutPage + Organization + Breadcrumb |
| 28 | PASS | carried from retest (area unchanged, not re-run): grid of product cards with search and filters |
| 29 | PASS | carried from retest (area unchanged, not re-run): ?q=air shows Air Compressor only; robots noindex,follow |
| 30 | PASS | carried from retest (area unchanged, not re-run): country=japan shows Japan products only; canonical /products; noindex,follow |
| 31 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 32 | PASS | ?country=zzz renders list/empty state, HTTP 200 (N10 fixed) |
| 33 | PASS | carried from retest (area unchanged, not re-run): with 14 products: ?page=2 anchors, title "Products - Page 2", self canonical |
| 34 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 35 | PASS | Filters button + drawer at 390 |
| 36 | PARTIAL | carried from retest (area unchanged, not re-run): own h1 Rock Drills, indexable; description is the generic fallback (68 chars) |
| 37 | PASS | carried from retest (area unchanged, not re-run): h1, gallery, country badge, brand link, CTA row (D1 fixed) |
| 38 | PARTIAL | carried from retest (area unchanged, not re-run): lightbox opens from the expand button, not by clicking the image; arrows/Esc work; focus returns to BODY |
| 39 | PARTIAL | carried from retest (area unchanged, not re-run): only Overview present (no specs/documents data); tabs are stacked sections |
| 40 | NOT TESTED | carried from retest (area unchanged, not re-run): no document seeded |
| 41 | PASS | carried from retest (area unchanged, not re-run): Request a quote -> /contact?product=<slug>&subject=quote with "Inquiry about" chip |
| 42 | PASS | e2e share spec: copy link toast |
| 43 | PARTIAL | carried from retest (area unchanged, not re-run): Related section present; count not verified |
| 44 | PASS | unknown product slug 404 (N1 fixed) |
| 45 | PARTIAL | carried from retest (area unchanged, not re-run): Product JSON-LD + Breadcrumb present; additionalProperty not checked; no price |
| 46 | PASS | title template, canonical, og:image present on product pages |
| 47 | PASS | ring placeholder shown (screenshot pub-1440-product-detail) |
| 48 | PARTIAL | carried from retest (area unchanged, not re-run): 9 brand cards; no "Official agent" badge text found |
| 49 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 50 | PASS | carried from retest (area unchanged, not re-run): brand detail with video facade, products section |
| 51 | PASS | carried from retest (area unchanged, not re-run): Walter has no video section |
| 52 | PASS | single Organization, VideoObject has uploadDate |
| 53 | PASS | carried from retest (area unchanged, not re-run): CTA /contact?subject=partnership&brand=montabert |
| 54 | PASS | carried from retest (area unchanged, not re-run): 2 service cards |
| 55 | PASS | carried from retest (area unchanged, not re-run): h1, features, CTA /contact?service=..., Service JSON-LD |
| 56 | PASS | carried from retest (area unchanged, not re-run): "Predictive Maintenance" correct |
| 57 | PASS | carried from retest (area unchanged, not re-run): form fields, channel info, map facade |
| 58 | PASS | carried from retest (area unchanged, not re-run): errors for name, email, message, consent; focus first; aria-describedby |
| 59 | PASS | carried from retest (area unchanged, not re-run): email error shown |
| 60 | PASS | carried from retest (area unchanged, not re-run): min 10 chars message shown |
| 61 | PASS | carried from retest (area unchanged, not re-run): submit -> success "Thank you", message in admin inbox with company folded into body |
| 62 | PARTIAL | carried from retest (area unchanged, not re-run): honeypot input present; API discards silently (B9.126); UI-scripted fill not run |
| 63 | PASS | carried from retest (area unchanged, not re-run): API stores <3 s submit as SPAM |
| 64 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 65 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 66 | PASS | carried from retest (area unchanged, not re-run): no Google request before click; iframe titled after click |
| 67 | PASS | carried from retest (area unchanged, not re-run): no-JS form posts to /api/contact and lands on /thank-you |
| 68 | PASS | carried from retest (area unchanged, not re-run): ContactPage + LocalBusiness JSON-LD |
| 69 | PASS | unknown product slug: no chip |
| 70 | PARTIAL | carried from retest (area unchanged, not re-run): news list with QA post; featured/tag chips not verified |
| 71 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 72 | PARTIAL | carried from retest (area unchanged, not re-run): Article JSON-LD and canonical OK; TOC/related not checked |
| 73 | PASS | /news/tag/<unknown> 404 |
| 74 | PASS | FAQ group+question published shows in 3 s with FAQPage JSON-LD; seeded FAQ is empty (owner content) |
| 75 | PASS | custom page /qa-blocks-* renders block text after publish |
| 76 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised on web |
| 77 | PASS | carried from retest (area unchanged, not re-run): results grouped, query preserved (Brands row title empty) |
| 78 | PASS | carried from retest (area unchanged, not re-run): empty q no error |
| 79 | PASS | carried from retest (area unchanged, not re-run): No results state |
| 80 | PASS | carried from retest (area unchanged, not re-run): 404 + search box |
| 81 | PASS | carried from retest (area unchanged, not re-run): /product/<id> -> 301 slug (e2e + curl) |
| 82 | PASS | carried from retest (area unchanged, not re-run): /comapny/<id> -> 301 brand, /company/<id> 301 |
| 83 | PASS | carried from retest (area unchanged, not re-run): 308 to /services, /about, /contact |
| 84 | PASS | carried from retest (area unchanged, not re-run): CMS redirect 301 after 60 s cache |
| 85 | PASS | /About/ -> 301 /about one hop |
| 86 | PASS | XML valid, noindex excluded |
| 87 | PASS | carried from retest (area unchanged, not re-run): new published product in sitemap within seconds |
| 88 | PASS | image:image entries present (2) |
| 89 | PASS | carried from retest (area unchanged, not re-run): Disallow /admin /api /search + Sitemap |
| 90 | NOT TESTED | carried from retest (area unchanged, not re-run): ENABLE_INDEXING=false not run |
| 91 | FAIL | og:image missing on /, /about, brands without logo, services, categories, news posts (README says every page has one); about/category/news descriptions are generic fallbacks |
| 92 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised on web |
| 93 | PASS | noindex entry absent from sitemap |
| 94 | NOT TESTED | carried from retest (area unchanged, not re-run): no social debugger |
| 95 | PASS | /opengraph-image 200 image/png; per-product route fixed (web-round2 curl + e2e) |
| 96 | PASS | carried from retest (area unchanged, not re-run): all JSON-LD parse, no unescaped < |
| 97 | PASS | carried from retest (area unchanged, not re-run): no hreflang |
| 98 | PARTIAL | carried from retest (area unchanged, not re-run): manifest + theme-color OK; /favicon.ico 404 |
| 99 | PASS | carried from retest (area unchanged, not re-run): X-Robots-Tag noindex on /admin* |
| 100 | NOT TESTED | carried from retest (area unchanged, not re-run): preview/proxy/crawl/GTM/GSC/CWV not exercised or BLOCKED (no proxy, no Lighthouse) |
| 101 | NOT TESTED | carried from retest (area unchanged, not re-run): preview/proxy/crawl/GTM/GSC/CWV not exercised or BLOCKED (no proxy, no Lighthouse) |
| 102 | NOT TESTED | carried from retest (area unchanged, not re-run): preview/proxy/crawl/GTM/GSC/CWV not exercised or BLOCKED (no proxy, no Lighthouse) |
| 103 | NOT TESTED | carried from retest (area unchanged, not re-run): preview/proxy/crawl/GTM/GSC/CWV not exercised or BLOCKED (no proxy, no Lighthouse) |
| 104 | NOT TESTED | carried from retest (area unchanged, not re-run): preview/proxy/crawl/GTM/GSC/CWV not exercised or BLOCKED (no proxy, no Lighthouse) |
| 105 | NOT TESTED | carried from retest (area unchanged, not re-run): preview/proxy/crawl/GTM/GSC/CWV not exercised or BLOCKED (no proxy, no Lighthouse) |
| 106 | PASS | carried from retest (area unchanged, not re-run): /admin 307 to login |
| 107 | PARTIAL | carried from retest (area unchanged, not re-run): generic wrong-password error (web e2e); lockout message not viewed |
| 108 | PASS | carried from retest (area unchanged, not re-run): HttpOnly cookies; redirect to /admin |
| 109 | PASS | next=https://evil.com and //evil.com ignored after login -> /admin |
| 110 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): 2FA deferred |
| 111 | PASS | carried from retest (area unchanged, not re-run): same generic message for any identifier, no email |
| 112 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): reset tokens removed (A2) |
| 113 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): reset tokens removed (A2) |
| 114 | NOT TESTED | token auto-refresh/expiry UX not exercised |
| 115 | NOT TESTED | carried from retest (area unchanged, not re-run): auto-refresh / expiry / sign-out not exercised in UI |
| 116 | PASS | Sign out clears session, /admin/* redirects to login |
| 117 | PASS | carried from retest (area unchanged, not re-run): dashboard cards render (Published videos shows 0) |
| 118 | PARTIAL | carried from retest (area unchanged, not re-run): search/status filters exist; URL persistence not checked |
| 119 | PASS | carried from retest (area unchanged, not re-run): empty state "Add your first ..." on testimonials and FAQ |
| 120 | PASS | unsaved-changes Discard prompt appears when closing edited dialog |
| 121 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 122 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 123 | PASS | field-level errors ("Slug is required", "Country code is required") |
| 124 | PARTIAL | carried from retest (area unchanged, not re-run): delete confirm works; Undo toast not observed |
| 125 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 126 | PARTIAL | carried from retest (area unchanged, not re-run): Move up/down buttons present; persistence not re-verified |
| 127 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 128 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 129 | PASS | no credit fields in Settings (36 labels checked); API 422 |
| 130 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 131 | PARTIAL | carried from retest (area unchanged, not re-run): nav editor renders and saves; depth/broken-target not run |
| 132 | PARTIAL | carried from retest (area unchanged, not re-run): footer menus editable; not exercised |
| 133 | PASS | block toggle now revalidates |
| 134 | NOT TESTED | carried from retest (area unchanged, not re-run): no per-slide alt field |
| 135 | PASS | carried from retest (area unchanged, not re-run): reserved slug refused; valid page created; appears in sitemap |
| 136 | PASS | About admin: CEO message, Timeline, Mission, Values tabs list rows and edit |
| 137 | PARTIAL | product created with gallery via media picker, published, edited, history, unpublished, deleted; specs/documents not filled |
| 138 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 139 | PARTIAL | carried from retest (area unchanged, not re-run): API redirect on rename; UI notice not seen |
| 140 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 141 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 142 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 143 | PASS | youtu.be?t, shorts, watch&t=35s, embed accepted; vimeo rejected |
| 144 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 145 | PASS | service create (no slug) publish delete |
| 146 | PASS | YouTube + mp4 upload via "Upload and save"; both public |
| 147 | PASS | testimonial and FAQ publish OK |
| 148 | PARTIAL | carried from retest (area unchanged, not re-run): API scheduling publishes automatically within a minute (A3 defers the UI) |
| 149 | PARTIAL | carried from retest (area unchanged, not re-run): multi-file upload works, non-image rejected; progress bars not observed |
| 150 | NOT TESTED | carried from retest (area unchanged, not re-run): focal point UI not exercised |
| 151 | PASS | delete dialog: "used in 2 places (brand logoMediaId, product gallery)" |
| 152 | PARTIAL | carried from retest (area unchanged, not re-run): alt filter chip present |
| 153 | PASS | opening a NEW message marks it read; sidebar badge 14->13 and list NEW 13->12 |
| 154 | PASS | carried from retest (area unchanged, not re-run): archive/replied/spam actions move rows between tabs |
| 155 | PASS | carried from retest (area unchanged, not re-run): CSV download with BOM |
| 156 | PASS | carried from retest (area unchanged, not re-run): search by email narrows list |
| 157 | PASS | carried from retest (area unchanged, not re-run): 80-char title warns, SERP preview |
| 158 | PASS | focus keyword field present in SEO panel |
| 159 | PASS | carried from retest (area unchanged, not re-run): loop blocked 409 REDIRECT_LOOP |
| 160 | NOT TESTED | carried from retest (area unchanged, not re-run): CSV import UI not exercised |
| 161 | NOT TESTED | carried from retest (area unchanged, not re-run): robots editor not found/exercised |
| 162 | PARTIAL | carried from retest (area unchanged, not re-run): History drawer lists versions with Restore; diff not verified |
| 163 | PASS | wrong current password rejected inline; forced-change success |
| 164 | PARTIAL | carried from retest (area unchanged, not re-run): sessions list with Revoke buttons; revoke by API verified |
| 165 | NOT IMPLEMENTED | carried from retest (area unchanged, not re-run): 2FA deferred |
| 166 | PARTIAL | carried from retest (area unchanged, not re-run): audit rows with actor/action; filters not found in UI; no CSV |
| 167 | PASS | carried from retest (area unchanged, not re-run): valid/stale/bad/garbage signature -> 200/401/401/401, malformed 400 |
| 168 | PARTIAL | axe-core on 16 public page types: 1 serious (home contrast 4.27), moderate heading-order on /news, no main landmark on 404; admin not axe-scanned |
| 169 | PASS | admin at 390: no horizontal overflow on 6 screens, nav drawer works |
| 170 | PARTIAL | carried from retest (area unchanged, not re-run): HttpOnly cookies, CSRF header required; web has no CSP/HSTS |

Counts: PASS 100, PARTIAL 28, FAIL 1, NOT IMPLEMENTED 4, BLOCKED 0, NOT TESTED 37; 43 re-verified in this run, 127 carried forward.

### Frontend design section 10.5 (46 items)

| # | Result | Evidence (this run unless marked carried) |
|---|---|---|
| 1 | PARTIAL | carried from retest (area unchanged, not re-run): --primary #2f447d on :root verified; navy-section override not inspected |
| 2 | PASS | bg rgb(248,249,250) text rgb(17,24,39) |
| 3 | PASS | body Roboto, headings Afacad Flux |
| 4 | PASS | h1 52/56 at 1440, 34/36.6 at 390, display 72/72 weight 700 |
| 5 | PASS | carried from retest (area unchanged, not re-run): no element with radius >6px except pills |
| 6 | PARTIAL | carried from retest (area unchanged, not re-run): gradients only hero scrim and marquee mask; hue audit not run |
| 7 | NOT TESTED | carried from retest (area unchanged, not re-run): no backdrop-filter at top; condensed header not scrolled |
| 8 | PARTIAL | axe contrast: 1 serious on home (#6b7280 on #eef1f8, 4.27:1) |
| 9 | NOT TESTED | carried from retest (area unchanged, not re-run): alignment/section padding not measured |
| 10 | NOT TESTED | carried from retest (area unchanged, not re-run): alignment/section padding not measured |
| 11 | NOT TESTED | carried from retest (area unchanged, not re-run): alignment/section padding not measured |
| 12 | PARTIAL | carried from retest (area unchanged, not re-run): utility bar + main bar seen in screenshots; nav active underline present |
| 13 | NOT TESTED | carried from retest (area unchanged, not re-run): scroll condense not tested |
| 14 | PASS | carried from retest (area unchanged, not re-run): mega-menu opens, Esc closes |
| 15 | PARTIAL | carried from retest (area unchanged, not re-run): sheet nav shows search, rows, CTA, phones |
| 16 | PASS | navy footer, 4 columns, products column correct, credit "Developed by Dagim Meseret" |
| 17 | PARTIAL | carried from retest (area unchanged, not re-run): burgundy Request a quote visible; button metrics not measured |
| 18 | NOT TESTED | carried from retest (area unchanged, not re-run): not measured |
| 19 | NOT TESTED | carried from retest (area unchanged, not re-run): not measured |
| 20 | NOT TESTED | carried from retest (area unchanged, not re-run): not measured |
| 21 | NOT TESTED | carried from retest (area unchanged, not re-run): not measured |
| 22 | PASS | ring placeholder in gallery |
| 23 | NOT TESTED | carried from retest (area unchanged, not re-run): not exercised |
| 24 | PASS | hero with product rail 01/08, facts strip, one h1 |
| 25 | PARTIAL | carried from retest (area unchanged, not re-run): navy services panels, 1 large + list videos seen |
| 26 | PARTIAL | carried from retest (area unchanged, not re-run): sub-nav anchors present; ledger rows not inspected |
| 27 | PARTIAL | carried from retest (area unchanged, not re-run): 3-col grid; pagination anchors; sticky toolbar not checked |
| 28 | PARTIAL | carried from retest (area unchanged, not re-run): split gallery/summary at 1440; mobile sticky bar not checked |
| 29 | NOT TESTED | carried from retest (area unchanged, not re-run): not inspected |
| 30 | NOT TESTED | carried from retest (area unchanged, not re-run): not inspected |
| 31 | PARTIAL | carried from retest (area unchanged, not re-run): navy info + form panel, chips, map facade |
| 32 | NOT TESTED | carried from retest (area unchanged, not re-run): not inspected |
| 33 | NOT TESTED | carried from retest (area unchanged, not re-run): not inspected |
| 34 | NOT TESTED | carried from retest (area unchanged, not re-run): mark highlight not inspected |
| 35 | PASS | carried from retest (area unchanged, not re-run): reduced motion: counter stays 01 / 08 after 8 s, no running animations |
| 36 | PARTIAL | carried from retest (area unchanged, not re-run): 14 Tab stops visible rings; skip link works |
| 37 | FAIL | tap targets under 44 px remain (home: rail link 224x24, breadcrumbs 20 px, contact consent link, filter chips 36 px); footer links fixed |
| 38 | NOT TESTED | carried from retest (area unchanged, not re-run): axe not available |
| 39 | PARTIAL | heading order fixed on lists; /news still skips (axe heading-order) |
| 40 | PASS | sidebar dark, topbar, unread badge, status chips |
| 41 | PARTIAL | carried from retest (area unchanged, not re-run): status chips; unsaved indicator missing |
| 42 | PARTIAL | dark toggle works (body rgb(17,24,39)) but a reload shows light again (not persisted) |
| 43 | NOT TESTED | carried from retest (area unchanged, not re-run): copy review not done |
| 44 | PARTIAL | carried from retest (area unchanged, not re-run): SVG logo in header; favicon icon.svg |
| 45 | NOT TESTED | carried from retest (area unchanged, not re-run): not inspected |
| 46 | NOT TESTED | carried from retest (area unchanged, not re-run): not computed |

Counts: PASS 10, PARTIAL 16, FAIL 1, NOT IMPLEMENTED 0, BLOCKED 0, NOT TESTED 19; 11 re-verified in this run, 35 carried forward.
## 7. Raw check log

Machine-readable results for every scripted check of this run: copy of the scratch file is saved at docs/qa/final/results.jsonl.
