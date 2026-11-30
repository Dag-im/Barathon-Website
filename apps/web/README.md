# apps/web: Baraton Group Co. website and admin

Next.js 15 (App Router, TypeScript), Tailwind CSS 4, shadcn/ui, react-hook-form + zod, TanStack Query, Tiptap.
Public site, SEO, and the `/admin` content screens. Talks to the NestJS API in `apps/api` over `/api/v1`.

## Develop

```bash
pnpm install
cp .env.example .env.local          # then edit values
pnpm --filter web dev               # http://localhost:3000 (needs the API running at API_INTERNAL_URL)
```

Without the API, the dev mock layer can be used (development only, never in production):

```bash
NEXT_PUBLIC_USE_MOCKS=1 pnpm --filter web dev
```

## Production

The build uses `output: standalone`. Do not run `next start` for this build (Next warns and the output is not the
standalone server). Run the standalone server instead:

```bash
# The API must be reachable at API_INTERNAL_URL while the build runs (ISR pages are prerendered at build time).
NEXT_PUBLIC_SITE_URL=https://www.example.com \
NEXT_PUBLIC_MEDIA_BASE_URL=https://www.example.com/media \
API_INTERNAL_URL=http://localhost:3001 \
MEDIA_PROXY_TARGET=http://localhost:3001/media \
REVALIDATE_SECRET=... PREVIEW_SECRET=... \
pnpm --filter web build          # next build, then scripts/prepare-standalone.mjs copies static assets

pnpm --filter web start          # = node .next/standalone/apps/web/server.js (PORT, HOSTNAME honoured)
```

Equivalent by hand: `node .next/standalone/apps/web/server.js` after `scripts/prepare-standalone.mjs`.

Rewrites (`/api/v1/*` to `API_INTERNAL_URL`, and `/media/*` to `MEDIA_PROXY_TARGET`) are fixed at build time, so pass the
same values at build and run time. `MEDIA_PROXY_TARGET` is the origin plus the path prefix that serves media, for example
`http://localhost:3001/media` for the API's local media route or `https://bucket.example.com/barathon/media` for MinIO.
Leave it empty to serve media from another origin.

The Dockerfile builds the same standalone output and runs `node apps/web/server.js`.

## Environment

See `.env.example`. Required for production: `NEXT_PUBLIC_SITE_URL`, `API_INTERNAL_URL`, `REVALIDATE_SECRET` (32+ chars,
must match the API), `PREVIEW_SECRET`, `NEXT_PUBLIC_MEDIA_BASE_URL`, `MEDIA_PROXY_TARGET` (when media is proxied).
Optional: `NEXT_PUBLIC_CAPTCHA_SITE_KEY` (shows the captcha widget when the site settings choose Turnstile or hCaptcha).

## Tests

End-to-end tests (Playwright) run against a web server and an API that are already started:

```bash
E2E_BASE_URL=http://localhost:3200 E2E_API_URL=http://localhost:4300 \
CHROME_PATH=/usr/bin/google-chrome \
pnpm --filter web test:e2e
```

Specs live in `e2e/`: public pages, admin sign-in, contact form, and admin product editing. The forced password
change test is skipped unless `E2E_ALLOW_PASSWORD_RESET=1` (it changes the admin password; restore it afterwards with
`pnpm --filter api admin:reset-password`).

| Script | What it does |
|---|---|
| `pnpm --filter web dev` | Development server |
| `pnpm --filter web build` | Production build and standalone preparation |
| `pnpm --filter web start` | Runs the standalone production server |
| `pnpm --filter web typecheck` | `tsc --noEmit` |
| `pnpm --filter web test:e2e` | Playwright end-to-end tests |

## Key decisions

- **Auth**: httpOnly cookies set by the API (`bt_at`/`bt_rt`, prefixed in production). Browser calls go through the
  same-origin `/api/v1` rewrite and send `X-CSRF-Token` from the `bt_csrf` cookie. A 401 triggers a single-flight refresh.
  Middleware gates `/admin` on cookie presence; the admin layout verifies the session with `GET /auth/me`.
  A forced password change (`mustChangePassword`) redirects to `/admin/change-password-required`.
- **Forgot password** (amendment A2): identifier only, always the same generic message. No email (amendment A1).
- **Developer credit** (amendment A4): "Developed by Dagim Meseret" is fixed in `SiteFooter` and not CMS-editable.
- **Rendering and caching**: public pages are statically rendered with ISR (`s-maxage` from the fetch `revalidate`). Tagged
  fetches are refreshed by `POST /api/revalidate`, which verifies `X-Revalidate-Signature` = `sha256=HMAC(secret,
  "${X-Revalidate-Timestamp}.${rawBody}")` and rejects timestamps more than five minutes away (401 for bad or stale
  signatures). Detail routes prerender the slugs known at build time (`generateStaticParams`) and render others on demand.
  Pages that read query strings (`/products`, `/brands`, `/news`, `/search`, `/contact`) are server-rendered per request;
  their API data is still cached by tag. Nothing public calls `headers()` or `cookies()`; the global 404 page does not either.
- **Redirects**: static legacy rules in `next.config.ts`. CMS redirects (including `/product/<id>`, `/company/<id>` and the
  `/comapny/<id>` typo) are resolved in `src/middleware.ts` from the API redirect list, cached for 60 seconds, with the
  stored status code (301, 302, 307 or 308).
- **Videos** (amendment A6): `VideoPlayer` shows a poster facade and loads the `youtube-nocookie` iframe on click;
  uploads use a native `<video controls preload="metadata">`.
- **Images**: `CmsImage` renders next/image, or the ring placeholder when no media exists.
- **SEO**: one `BreadcrumbList` (from `Breadcrumbs`), one `Product`/`Service`/`FAQPage` block from the API data, and
  `VideoObject` where videos appear. API JSON-LD is filtered so a second breadcrumb is never emitted. Every page gets
  an `og:image` (its own, or `/opengraph-image`).
- **Contact**: phone and email come from the site channels, never hard-coded. The form posts to `/api/contact` when
  JavaScript is unavailable. The captcha widget renders only when a provider and site key are configured.

## Known gaps

- Admin: subsidiary brand links and bullet lists are preserved but not editable in the subsidiary form yet.
  Post categories and the UI string editor are not built. The admin command bar is not built.
- Public: tabs on product and about pages are stacked sections, not interactive tabs. The Embla carousel is replaced by a
  CSS and state carousel.
- Logo: `docs/source/logo.png` only contains the ring mark, so the wordmark in `logo-full*.svg` is live SVG text
  (Afacad Flux, falls back to Arial when the font is not installed).
- Legacy `/product/:id` redirects depend on the redirect rows the seed created; new legacy ids need a redirect row.

## Layout

```
src/app/(public)/...      public routes (home, about, products, brands, services, contact, news, faq, search, [slug])
src/app/admin/...         (auth) login, forgot, forced change; (dashboard) session-guarded module screens
src/app/api/...           revalidate, preview, contact (no-JS fallback), health
src/components/           ui (shadcn), layout, sections (block renderer), media, forms, admin (resource screen, media picker,
                          Tiptap rich text, SEO panel, schema-driven block editor)
src/lib/api/              typed client, public fetchers (cache tags), normalisers, admin calls, DTO types
src/lib/seo/              metadata mapping, JSON-LD builders, list-page metadata
src/lib/mocks/            dev-only mock API (seed from docs/source)
e2e/                      Playwright specs
scripts/                  prepare-standalone.mjs
```
