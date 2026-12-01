# Barathon Trading API (`apps/api`)

NestJS 11 REST API for the Barathon Trading site and admin CMS. PostgreSQL 16 through Prisma 6,
MinIO (S3 API) for files, Passport.js (local, JWT and refresh strategies) for authentication,
argon2id for password hashing, sharp for images.

Base URL: `/api/v1`. Public read endpoints live under `/api/v1/public`, admin endpoints under
`/api/v1/admin`, identity endpoints under `/api/v1/auth`.

## Prerequisites

- Node.js 22 and pnpm 10 (monorepo root: `pnpm install`)
- PostgreSQL 16
- MinIO (or any S3-compatible server) for uploads and media. The API starts without it, but
  `/health/ready` reports 503 and uploads fail with `503 STORAGE_UNAVAILABLE`.

## Setup and run

```bash
cp apps/api/.env.example apps/api/.env        # then edit the secrets
pnpm --filter api db:migrate                  # = prisma migrate deploy (also run by the Docker entrypoint)
pnpm --filter api build
pnpm --filter api start                       # node dist/main.js on PORT (default 4000)
pnpm --filter api start:dev                   # tsx watch, for development
```

Useful endpoints once running: `GET /api/v1/health/live`, `GET /api/v1/health/ready`,
Swagger UI at `/api/docs` (when `SWAGGER_ENABLED=true`), OpenAPI JSON at `/api/v1/openapi.json`.

## Commands (`node dist/cli.js <command>`, or `pnpm --filter api <script>`)

| Command | Purpose |
|---------|---------|
| `admin:create --email you@x.com --name "Name" [--password-stdin]` | Creates the first (or another) administrator. The password is read from stdin or prompted, and must pass the policy (12+ characters, zxcvbn score 3+, no email name). |
| `admin:reset-password --email you@x.com` | Resets the account to the constant from `ADMIN_RESET_PASSWORD`, forces a password change and revokes all sessions. |
| `admin:unlock --email you@x.com` | Clears a lockout immediately. |
| `admin:list` | Lists accounts with their lock and change-password flags. |
| `seed` | Imports the legacy content from `docs/source` (idempotent, see below). Writes `apps/api/seed-report.json`. |
| `seed:assets` | Downloads the legacy images from allow-listed hosts and stores them in MinIO. Failures are recorded in the report and the command still exits 0. |
| `db:check` | Row counts for the main tables. |
| `bootstrap` | Idempotent start-up for every container start: migrations, MinIO buckets, seed when the database is empty, primary leader message and legal pages, first administrator when none exists. See "Start-up and bootstrap". Flags: `--skip-migrate`. |
| `db:clean-test-data` | Deletes rows created by the E2E and QA runs (names, titles, slugs or emails starting with `E2E`, `QA`, `e2e-` or `qa-`). Refuses `NODE_ENV=production`. `--dry-run` only counts. |

Bootstrap without the CLI: set `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD`, then run
`seed`. The account is created only when no user exists, with `mustChangePassword=true`. Remove
both variables after the first start.

## Start-up and bootstrap

`node dist/cli.js bootstrap` (`pnpm --filter api bootstrap`) is the start-up contract for the Docker
local mode and production containers. It is safe on every start and does, in order:

1. Runs `prisma migrate deploy` (the Prisma CLI shipped with the API, schema `prisma/schema.prisma`).
   Skipped with `--skip-migrate` or `DB_AUTO_MIGRATE=false`. A failed migration stops the command with exit 1.
2. With `STORAGE_DRIVER=minio`, creates `MINIO_BUCKET_PUBLIC` and `MINIO_BUCKET_PRIVATE` and the public-read
   policy for `media/*`, retrying for up to about 2 minutes while MinIO starts. If MinIO is still unreachable,
   it warns and continues; the API keeps retrying in the background.
3. Seeds the legacy content when the database is empty (no page, product, brand, service or post). The seed
   honours `SEED_DEMO_CONTENT`.
4. Restores the primary leader message when no published primary exists (see "About content"). Only the flag
   moves; edited text is kept.
5. Creates the first administrator when no user exists, from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Without
   `ADMIN_PASSWORD` a 24-character password is generated and printed ONCE to stdout, between two rule lines,
   and the account must change it at first sign-in. An existing administrator is never changed.

It ends with one line, `bootstrap complete: {...}`, showing what happened (`migrations`, `storage`, `seeded`,
`admin`). A second run on the same database changes nothing.

Docker Compose or the container entrypoint should run `node dist/cli.js bootstrap` before `node dist/main.js`.
`docker-entrypoint.sh` runs `prisma migrate deploy` itself when `DB_AUTO_MIGRATE` is not `false`; running it
again inside `bootstrap` is harmless.

### Local Docker mode

Local containers serve the site on `http://localhost:<port>` with `NODE_ENV=production`. Set:

- `PUBLIC_SITE_URL`, `ADMIN_URL` and `ALLOWED_ORIGINS` to that origin (or a list). The CORS and CSRF origin checks accept
  `ALLOWED_ORIGINS` plus `PUBLIC_SITE_URL` and `ADMIN_URL`.
- `COOKIE_SECURE=false`. Cookies are then set without `Secure` and without the `__Host-`/`__Secure-` prefixes, so
  they work over plain http. An explicit `COOKIE_SECURE=false` is refused when `PUBLIC_SITE_URL` starts with `https`.
- `STORAGE_DRIVER=minio` (the memory driver is refused in production).
- `SEED_DEMO_CONTENT=true` for a complete demo (published Privacy Policy and Terms of Service templates, footer legal
  menu). Without it the legal pages stay drafts and the site hides the consent link and footer legal links.

`GET /api/v1/health/ready` answers 200 only when the database answers and the MinIO buckets exist. The `info` object
reports `database` and `storage` (`up` or `down`). It is 503 while MinIO is unreachable, and the readiness probe
retries bucket creation each time it runs.

## Environment variables

All variables are validated at boot (zod). Missing or invalid values stop the process with a list
of problems. In `NODE_ENV=production` the process also refuses placeholder secrets
(`change-me`, `placeholder`, `example.com`), `ALLOW_BEARER=true` and the memory driver. `COOKIE_SECURE=false`
is refused for an https `PUBLIC_SITE_URL` in every mode; over plain http (local Docker mode) it is allowed.
The full list with comments is in `.env.example`. The important ones:

| Variable | Notes |
|----------|-------|
| `DATABASE_URL` | PostgreSQL connection string. |
| `JWT_ACCESS_SECRET`, `PASSWORD_PEPPER` | At least 32 characters. Rotating the pepper invalidates existing password hashes. |
| `ADMIN_RESET_PASSWORD` | The constant that forgot-password resets to. At least 12 characters. See below. |
| `ALLOWED_ORIGINS` | Exact origins allowed by CORS and by the CSRF origin check. `PUBLIC_SITE_URL` and `ADMIN_URL` are always accepted as well. |
| `TRUST_PROXY` | Number of reverse proxies in front of the API (default 1). See "Production proxy requirements". |
| `COOKIE_SECURE` | Unset: `true` when `PUBLIC_SITE_URL` is https, otherwise `false`. `false` is refused for an https site. `true` enables the `__Host-bt_at` and `__Secure-` cookie prefixes. |
| `SEED_DEMO_CONTENT` | `true` publishes the legal template pages and adds them to the footer legal menu when seeding (default `false`: drafts). |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First administrator for `bootstrap`, used only when no user exists. An empty password is generated and printed once. |
| `STORAGE_DRIVER` | `minio` (default) or `memory`. `memory` keeps uploads in process memory, so the API runs without MinIO for local work. Uploads are lost on restart. Refused when `NODE_ENV=production`. `/health/ready` reports the store as up. |
| `MINIO_*`, `MINIO_BUCKET_PUBLIC`, `MINIO_BUCKET_PRIVATE` | Object storage (used when `STORAGE_DRIVER=minio`). Buckets and the anonymous-read policy for `media/*` are created at boot, retrying while MinIO starts. `/health/ready` is 503 until they exist. |
| `PUBLIC_MEDIA_BASE_URL` | Public base for media URLs (the proxy maps `/media/*` to the public bucket, see "Media"). |
| `MESSAGE_RETENTION_DAYS` | Contact messages and their notes older than this are purged once a day (default 365). Each purge writes one audit entry. |
| `MAX_IMAGE_UPLOAD_MB`, `MAX_VIDEO_UPLOAD_MB` (200), `MAX_DOCUMENT_UPLOAD_MB` | Upload limits per kind. |
| `FFMPEG_PATH` | Optional. Enables video duration and automatic poster frames. |
| `WEB_REVALIDATE_URL`, `REVALIDATE_SECRET` | Revalidation webhook to the Next.js app. Empty values disable it. |
| `RATE_LIMITS_ENABLED` | `false` disables throttling (tests only). |
| `CAPTCHA_PROVIDER`, `CAPTCHA_SECRET` | Optional captcha for the contact form. |

There are no SMTP or email variables. The API sends no email.

## Authentication, forgot password and forced change

- `POST /auth/login` sets three cookies: `bt_at` (access JWT, HttpOnly, 15 minutes), `bt_rt`
  (opaque refresh token, HttpOnly, SameSite=Strict, scoped to `/api/v1/auth`) and `bt_csrf`
  (readable by the frontend). No token is returned in the body.
- Refresh rotates the token. Reusing a rotated token within 10 seconds returns `REFRESH_RACE`.
  Reusing it later revokes the whole session (`REFRESH_REUSE`) and writes an audit entry.
- Every unsafe request under `/admin` and `/auth` needs `X-CSRF-Token` equal to the `bt_csrf`
  cookie, and an `Origin` (or `Referer`) from `ALLOWED_ORIGINS`.
- Five consecutive wrong passwords lock the account (15 minutes, doubling, capped at 24 hours).
  A locked account answers `423 ACCOUNT_LOCKED`. `admin:unlock` clears the lock.

**Forgot password is a constant reset, not an email flow.** `POST /auth/forgot-password`
with `{ "identifier": "<admin email>" }` always returns the same 200 message:
"If the account exists, its password was reset to the default password. Sign in and you will be
asked to choose a new one." When the account exists, its password is set to the value of
`ADMIN_RESET_PASSWORD`, all sessions are revoked, and `mustChangePassword` is set. Limits: 3 requests
per hour per IP and 5 per hour overall.

While `mustChangePassword` is set, every `/admin` route returns `403 PASSWORD_CHANGE_REQUIRED`.
`GET /auth/me`, `POST /auth/change-password` and `POST /auth/logout` stay available. The change
needs only `newPassword` (and optionally `confirmPassword`). It must meet the policy and must differ
from `ADMIN_RESET_PASSWORD`. A normal change also needs `currentPassword` and rejects the last
five passwords.

**Keep `ADMIN_RESET_PASSWORD` secret.** Anyone who knows it can sign in and reset the admin
password to it. Rotate it by changing the environment variable and restarting the API. Existing
passwords are not affected until a reset happens.

Two-factor authentication is not implemented in this build. The `totpSecretEnc`, `totpEnabledAt`
and `totpLastStep` columns exist so it can be added later without a migration.

## Content model and endpoints

Every resource is documented in `docs/plan/backend-plan.md`. Summary:

- `GET /public/site` includes `legalLinks: [{ label, href }]`, in the order Privacy Policy, Terms of Service. It lists
  only pages whose status is PUBLISHED and due (`href` is `/privacy-policy` or `/terms-of-service`). The web hides
  the consent link and the footer legal links when a page is not in this array.
- Public: `/public/site`, `/public/ui-strings`, `/public/menus[/:location]`, `/public/pages[/:slug]`,
  `/public/leadership` (primary leader message and team), `/public/timeline`
  (`home`, `about` and custom pages with resolved blocks and `tabNav`), `/public/products`
  (filters, facets, `/search`, `/:slug`, document download), `/public/product-categories`,
  `/public/brands`, `/public/services`, `/public/videos` (`/:id`, `/:id/stream`),
  `/public/subsidiaries`, `/public/posts`, `/public/testimonials`, `/public/faqs`,
  `/public/search`, `/public/contact` (POST), `/public/redirects[/resolve]`, `/public/sitemap`,
  `/public/sitemap.xml`, `/public/robots.txt`, `/public/slugs/:type`.
- Frontend-plan aliases: `/public/settings`, `/public/navigation`, `/public/home`, `/public/about`,
  `/public/contact` (channels, offices and form settings), `/public/faq`, `/public/robots`,
  `/public/search/suggest`, `/public/contact-messages` (POST).
- Admin: `/admin/{products,brands,product-categories,services,videos,pages,posts,subsidiaries,
  testimonials,faq-groups,leader-messages,core-values,timeline,media,media-folders,settings,ui-strings,
  menus,redirects,messages,contact-channels,offices,social-links,audit-logs,dashboard,block-types}`.
  Publishable resources share the same routes: list, create, read, patch, soft delete, `restore`,
  `purge`, `publish`, `unpublish`, `archive`, `schedule`, `reorder`, `bulk` and `revisions`. Each of
  them, including testimonials, FAQ groups, leader messages and core values, answers the publish
  actions with 200 and returns `status`, `publishedAt` and `scheduledAt`. Timeline entries are the one
  exception (see "Known differences from the plan").
- About page content (backend-plan 6.3.0 and 6.3.5):
  - `leader-messages`: `{heading?, name?, jobTitle?, photoMediaId?, signatureMediaId?, messageHtml, isPrimary?}`.
    Setting `isPrimary` clears the flag on the other messages. The primary one is `GET /public/leadership`.
  - `core-values`: `{group: MISSION | VALUE, title, description?, icon?}`. Lists and reorders take
    `?group=MISSION` or `?group=VALUE` (`PATCH /admin/core-values/reorder?group=MISSION` with the full
    ordered `{ids}` of that group only).
  - `timeline`: `{yearLabel, startYear?, title, description?, imageMediaId?, icon?, visible?}`. Entries are
    shown when `visible` is true. `POST /admin/timeline/:id/publish` and `/unpublish` set that flag.
  - Every write takes an optional `expectedVersion`; a stale value is `409 VERSION_CONFLICT`. Every About
    write revalidates the `about` page (tag `page:about`, path `/about`).
- Block writes (`/admin/pages/:id/blocks` POST, PATCH, DELETE, reorder, duplicate and PUT) queue
  revalidation of the page like every other content write.
- Slugs are optional on create and update for categories, brands, services, FAQ groups, posts,
  post categories, products, pages and subsidiaries. A slug that is omitted, `null` or empty is
  generated from the title or name and suffixed (`-2`, `-3`) on collision. A slug typed by hand that is
  taken is `409 SLUG_TAKEN`. A slug held by a trashed item is `409 SLUG_TAKEN` too, with the message "This slug
  is already used by another item (possibly in the trash)". A unique-index race on a slug is the same error.
- Publishing a page with no visible block is `422 PAGE_EMPTY` with the message "Add at least one visible section
  before publishing" and a `details` entry on `blocks` carrying `code: PAGE_EMPTY`.
- Revisions: every create and every change that alters the DTO stores a snapshot. The last 20 are
  kept per record. `GET /admin/{resource}/:id/revisions` lists them and
  `POST /admin/{resource}/:id/revisions/:revisionId/restore` writes a snapshot back as a new
  revision. Restore is implemented for `posts`, `products` and `pages`; other resources answer
  `422 RESTORE_UNSUPPORTED`.
- Sorting: `?sort=field` or `?sort=-field` accepts scalar columns of the resource only. Any other
  field is `422 VALIDATION_FAILED` with `details[0].field = "sort"`. `posts` have no manual order, so
  `PATCH /admin/posts/reorder` answers `422 NOT_ORDERABLE`.
- Public product detail includes `features: string[]` (empty when unset). Public service detail
  includes `process` (`{ step, title, text }[]`), `faqs` (`{ question, answerHtml }[]`),
  `relatedBrands` (brand cards) and `relatedProducts` (product cards). Every array key is always
  present, as `[]` when there is nothing to show.
- Footer credit: the footer credit is fixed by the owner's amendment A4 ("Developed by Dagim
  Meseret"). It is not stored, not in the admin settings and not editable. `GET /public/site` returns
  `footer.credit = { enabled: true, prefix: "Developed by", name: "Dagim Meseret", url: null }`. A PATCH
  that includes `footerCredit` is `422` (unknown key). The old column is removed by the migration
  `20261201000000_publish_columns_about_versions`.
- Sitemap: entries whose SEO panel is `noindex` are left out of `/public/sitemap` and
  `/public/sitemap.xml`, for products, brands, services, posts, categories, custom pages and the home
  and about pages.
- `GET /admin/system` returns an operational snapshot for administrators: database check and
  migration count, storage driver and bucket names, last scheduler runs, retention settings,
  upload limits and enabled features. It never returns connection strings or secrets.

Errors use one envelope: `{ statusCode, code, message, details?, requestId, timestamp, path }`.
Validation failures are 422 `VALIDATION_FAILED`, and each entry of `details` names its field path
(`{ field, message, code }`). A missing required field reads "`<field>` is required", an enum reads
"`<field>` must be one of ...", and an unknown key is reported as the key itself ("`<field>` is not an
editable field"). Settings groups report paths such as `header.headerCta.enabled` or
`branding.brandColors.primary`. A JSON body over 1 MB is `413 PAYLOAD_TOO_LARGE`, malformed JSON is
`400 BAD_REQUEST`, and both carry the request id. Every response carries `X-Request-Id`.

Cache headers: public `GET` responses (`/api/v1/public/*`, except `/public/preview/*`) send
`Cache-Control: public, s-maxage=60, stale-while-revalidate=300`. Everything under `/api/v1/admin` and
`/api/v1/auth`, and every error response, sends `Cache-Control: no-store`.

## Videos (YouTube or uploaded file)

- **YouTube**: `POST /admin/videos` with `{ title, url, startSeconds? }`. Any youtube.com,
  youtu.be or youtube-nocookie.com link form is accepted (watch, short, embed, live, v). Other
  hosts return `422 INVALID_YOUTUBE_URL`. The 11-character id and the start time are stored.
  Public responses include `embedUrl` (`https://www.youtube-nocookie.com/embed/<id>`), `posterUrl`
  (the uploaded poster, or `i.ytimg.com` hqdefault), `sourceType`, `youtubeId`, `startSeconds`.
- **Upload**: `POST /admin/videos/upload` (multipart: `file` mp4 or webm up to
  `MAX_VIDEO_UPLOAD_MB`, optional `poster` image, `title`, `brandId`, `productId`, `isFeatured`).
  The file is checked by magic bytes and stored in the public bucket. Public responses include
  `mediaUrl` and `posterUrl`. `GET /public/videos/:id/stream` serves byte ranges (206, `Accept-Ranges`).
  In production the reverse proxy serves `/media/*` from MinIO, which also supports ranges.
- Videos can be linked to a brand, a product and the home page (`isFeatured`). Brand, product and
  home-grid reads all use the same DTO. Video entries with `VideoObject` JSON-LD are included in
  the sitemap for their brand page.

## Seeding the legacy content

`seed` reads `docs/source/product.json`, `company.json`, `service.json`, and the copy from
`ui-strings.txt` and the brand block, applies the typo fixes in `src/seed/data/typo-fixes.json`,
and maps countries (table in the same file). Every applied fix is written to `seed-report.json`
under `typoFixes`. The seed inserts only missing rows, so edited rows are never overwritten.
Walter Gerätebau's video link (`a`) is skipped and listed in the report. The six YouTube ids from
the brief are seeded as videos: two are linked to brands, and four appear as "Featured video N"
for the admin to retitle, because they are not present in `docs/source`.

`seed:assets` downloads the Cloudinary images (host allow-list, HTTPS only, no redirects, 12 MB
cap, timeout, 3 retries). It stores them through the media pipeline and records a manifest in
`assets-manifest.json`, so reruns skip images already stored.

## Media

Public media URLs are `${PUBLIC_MEDIA_BASE_URL}/<key without the media/ prefix>`, for example
`https://example.com/media/2026/11/<id>/v1/w640.webp`.

The production reverse proxy must map `/media/*` to the public bucket. Use one of these rules:

- Caddy (the compose file's proxy). Only GET and HEAD are allowed, the `/media` prefix is stripped
  and the bucket path is prepended. MinIO handles Range requests, so byte ranges pass through.
  The immutable cache header is set on successful responses only:

  ```
  handle_path /media/* {
    @write not method GET HEAD
    respond @write 405
    rewrite * /public-media/media{path}
    reverse_proxy minio:9000
    @ok status 200 206
    header @ok Cache-Control "public, max-age=31536000, immutable"
  }
  ```

- nginx:

  ```
  location /media/ {
    limit_except GET HEAD { deny all; }
    proxy_pass http://minio:9000/public-media/media/;
    add_header Cache-Control "public, max-age=31536000, immutable";
  }
  ```

- No MinIO exposure: route `/media/*` to the API unchanged (no prefix stripping). The API serves the
  same paths from the public bucket with Range (206/416), `Accept-Ranges`, `X-Content-Type-Options:
  nosniff`, `Content-Disposition: inline` and `Cache-Control: public, max-age=31536000, immutable`.
  Unknown or traversal paths answer 404. The route is outside the `/api/v1` prefix.

Video files under `/public/videos/:id/stream` use the same range logic with a one-day cache.

Uploads are validated by magic bytes, extension and size. Raster images are re-encoded (EXIF
removed), and WebP and AVIF variants at 320, 640, 960, 1280 and 1920 px (never upscaled) are
generated, along with a 400 px thumbnail, blurhash, dominant colour and LQIP. SVG files are
sanitised (scripts, handlers, foreignObject, external references removed). PDFs with JavaScript or
launch actions are rejected. Object keys are `media/{yyyy}/{mm}/{mediaId}/v{n}/...` and never contain the
original file name. Deleting media that is still referenced returns `409 MEDIA_IN_USE` unless
`?force=true`.

## Revalidation

Changes that affect public output queue tags and paths (debounced for 2 seconds). The API POSTs
them to `WEB_REVALIDATE_URL` with `X-Revalidate-Timestamp` and
`X-Revalidate-Signature: sha256=HMAC_SHA256(REVALIDATE_SECRET, "<timestamp>.<body>")`.
The receiver should reject signatures that do not match or timestamps more than five minutes
old. Failed deliveries are retried with backoff (2 s, 10 s, 30 s, 2 min, 10 min) and recorded in
`revalidation_logs`. Admin writes never wait for the webhook.

## Scheduled publishing and retention

An in-process scheduler runs every minute. It publishes rows whose `scheduledAt` has passed,
using a guarded update so overlapping ticks publish a row once, and writes an audit entry as
`SYSTEM`. Once a day it purges trash older than `TRASH_RETENTION_DAYS`, audit rows older than
`AUDIT_RETENTION_DAYS`, and contact messages older than `MESSAGE_RETENTION_DAYS` (one audit entry
records the count). The last run times are shown on `GET /admin/system`.

## Production proxy requirements

The API serves JSON only. A reverse proxy (Caddy or nginx) must sit in front of the API and the web
app, and it must handle the following. The web app sends neither HSTS nor CSP in this build, so both
come from the proxy.

- **HSTS** on every HTTPS response of both origins: `Strict-Transport-Security: max-age=31536000;
  includeSubDomains`. The API sends the same header itself when `NODE_ENV=production`.
- **CSP** for the web origin (it is not set by the Next.js app): at minimum `default-src 'self'`,
  `frame-ancestors 'none'`, and the image, media and YouTube frame sources the site uses. The API
  sends `default-src 'none'; frame-ancestors 'none'` on its own JSON responses.
- **`TRUST_PROXY`** is the number of proxies in front of the API. Set it to that number (default 1).
  The API reads the client address from `X-Forwarded-For` only up to that many hops. Rate limits, the
  audit log and the contact throttle use this address. Never set it higher than the real hop count, and
  make the proxy overwrite `X-Forwarded-For` instead of appending to a client-supplied value.
- **`Retry-After`** is set by the API on every `429 RATE_LIMITED`. The proxy must pass it through and must
  not add its own 429 responses without it.
- **`Cache-Control`**: pass the API headers through unchanged. The proxy must not add a cache rule to
  `/api/v1/admin/*` or `/api/v1/auth/*`, and must not cache the `/api/v1/public/preview/*` responses.
- **Body size**: the proxy limit must be at least the largest upload the API accepts
  (`MAX_VIDEO_UPLOAD_MB` for video files, plus the multipart overhead). Otherwise the proxy answers with
  its own 413 and the response has no request id.
- **Request ids**: forward `X-Request-Id` in both directions. The API echoes it in the header and in
  every error body.

## Rate limits

Throttled responses (`429 RATE_LIMITED`) always carry `Retry-After` in seconds. The header comes
from the limiter when it knows the window, and is 60 otherwise.

## Forced password change codes

Choosing the reset constant as the new password returns `422 PASSWORD_IS_DEFAULT` with the message
"Choose a password different from the default password". This applies to every password change.

## Test data cleanup

`pnpm --filter api db:clean-test-data -- --dry-run` lists the rows the cleanup would delete. Without the flag it
deletes them in one transaction: videos, products (with their images), brands, categories, services, news posts,
FAQ groups, testimonials, leader messages, subsidiaries, pages, redirects, contact messages, media and users, whose
name, title, slug, email or original file name starts with `E2E`, `QA`, `e2e-` or `qa-` (case-sensitive). Trashed rows
are included. Media still attached to a real product is detached first. The command refuses `NODE_ENV=production` and
never removes the last administrator.

## Lint and types

`pnpm --filter api lint` runs ESLint 9 with typescript-eslint (flat config in `eslint.config.mjs`,
no type-aware rules). `pnpm --filter api typecheck` runs `tsc --noEmit`. `pnpm --filter api build`
must stay clean.

## Tests

```bash
pnpm --filter api test                        # unit tests (src/**/*.spec.ts), no database needed
TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/barathon_test \
  pnpm --filter api test:e2e                  # e2e suites; applies migrations, truncates between files
```

The e2e suites use an in-memory object store in place of MinIO. `test/bootstrap-and-content.e2e-spec.ts` covers the
leader fallback, SEO descriptions, legal pages, PAGE_EMPTY, SLUG_TAKEN in the trash, the cleanup and `bootstrap`. They cover authentication
(login, lockout, refresh rotation, race and reuse, CSRF, origin, the constant-password reset and
forced change, logout), catalogue CRUD and slug rules, the YouTube parser, image and video
upload with range streaming, the contact pipeline, the site bootstrap and sitemap, page blocks, and
the legacy seed with idempotency.

## Docker

`apps/api/Dockerfile` builds from the repository root (`docker build -f apps/api/Dockerfile .`).
It runs as the non-root `node` user and applies migrations before starting, unless
`DB_AUTO_MIGRATE=false`. See "Start-up and bootstrap" for the `bootstrap` command that the container should
run on every start, and "Local Docker mode" for the environment it needs.

## Known differences from the plan

- Timeline entries use a visibility flag (`visible`) instead of the publish workflow. The admin
  publish and unpublish routes set that flag. `schedule` and `archive` answer `409`.
- The About leader message (`GET /public/leadership` and the LEADER_MESSAGE block): the published primary wins;
  without one the first published message by `sortOrder` is used, so the section is not blank.
- SEO descriptions without an explicit meta description come from the first sentence of the entity text, trimmed to 155
  characters: the About leader message and mission/vision text, the category description (or "Browse our <name> range
  from Baraton Group Co."), the news excerpt. The home page title is the site name alone; other pages use the title template.
- Stats, hero slides and team members have no admin CRUD in this build. `GET /public/leadership`
  returns the published team members, which are seeded or written directly in the database.

- Background jobs use an in-process scheduler (not pg-boss), so jobs do not survive a restart.
  Scheduled publishing still happens within a minute of the time due.
- Schema: media references are scalar columns with SQL foreign keys, and SEO rows are keyed by
  `(entityType, entityId)` rather than a `seoId` column. Column names are camelCase.
- Soft delete is applied by a Prisma query extension that filters `deletedAt` on reads. Pass
  `deletedAt: undefined` to include trashed rows.
- Uploads are buffered in memory (multer) before storage. The 200 MB video limit is therefore
  memory-bound.
- Service process steps and FAQ items are stored as JSON columns on `services`. Related brands and
  products are join tables (`service_brands`, `service_products`).
- Not implemented: email (by design), TOTP 2FA, Amharic, the CSV import/export of content bundles,
  the HIBP password check, and presigned uploads. Revision restore covers posts, products and pages
  only.
- Schema migrations include SQL-only objects that Prisma does not model (trigram and search indexes,
  and the media foreign keys). `prisma migrate diff` against the schema therefore lists them as drift;
  this is expected and they must not be dropped.
