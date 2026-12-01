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
NEXT_PUBLIC_SITE_URL=https://www.example.com \
NEXT_PUBLIC_MEDIA_BASE_URL=https://www.example.com/media \
REVALIDATE_SECRET=... PREVIEW_SECRET=... \
API_INTERNAL_URL=http://localhost:3001 \
pnpm --filter web build          # next build, then scripts/prepare-standalone.mjs copies static assets

pnpm --filter web start          # = node .next/standalone/apps/web/server.js (PORT, HOSTNAME honoured)
```

The API does not have to be reachable while the build runs. Two build modes follow from that:

- **API reachable at build time** (a local or staging build): known slugs and the public pages are prerendered, and
  they are served as static pages revalidated every 10 minutes (`s-maxage=600`) or by tag.
- **API unreachable at build time** (the Docker image build): the build still exits 0. Pages whose data cannot be read
  are not prerendered at all (`generateStaticParams` returns `[]`, and the pages call `connection()` so Next renders
  them on request). The first request for each page reads the API and fills the fetch cache; detail routes are then
  cached as ISR pages (`dynamicParams = true`, `revalidate` set). Nothing is baked into the image as an error or an empty
  state.
  The base hub pages (`/`, `/about`, `/products`, `/brands`, `/news`, `/contact`, `/services`, `/faq`) are dynamic in this
  build, so they send `Cache-Control: private, no-cache, no-store` on every response, the successful ones included. Their
  data still comes from Next's fetch cache, and a tagged revalidation updates it. The trade-off: a CDN in front of the
  Docker or VPS stack will not cache the hub pages. Caddy does not cache, so the default stack is unaffected.
  Verified with the API stopped: every hub answers 500 with `no-store`.

Runtime behaviour when the API later stops (`lib/api/client.ts`):

- A public read that cannot reach the API, or gets a 5xx, is answered from the last good response held in this process.
  An ISR regeneration during an outage therefore re-renders the last good content and is cached; it never caches an error.
- A page that has never been read successfully still fails with a server error, which is not cached.
- A 4xx from the API is never masked: a refused filter shows the empty state, an unknown slug is a real 404.

`API_INTERNAL_URL`, `MEDIA_PROXY_TARGET`, `REVALIDATE_SECRET` and `PREVIEW_SECRET` are read at runtime. Only the
`NEXT_PUBLIC_*` values are inlined into the build (see Environment), so one image runs in any compose network.

### Images

CMS images are not passed to `next/image`. The API generates WebP and AVIF variants (widths 320 to 1920) and returns
them in `srcset`, so `CmsImage` (`src/components/media/cms-image.tsx`) renders a `<picture>` with one `<source>` per
format and the original file as the `<img>` fallback. The browser chooses the size from `sizes`. The image URLs are the
`/media/...` URLs of the API, so the browser loads them from the same origin as the page: through the proxy in Docker and on
the VPS, or through the `/media` route in development. No request goes to `/_next/image` for media.

The reason: the optimiser runs inside the web container, where the public URL (`http://localhost:8080/media/...` in local
Docker) is not reachable. The `remotePatterns` for the media host were removed for the same reason. Only the static files
under `public/` still go through the Next.js optimiser.

The API also returns `blurhash`, `lqip` and `dominantColor`. They are not used yet.

## Environment

See `.env.example`, which lists each variable as build-time or runtime.

Build-time (inlined by `next build`, so they must be set when the image is built):

- `NEXT_PUBLIC_SITE_URL`: canonical origin (metadata, sitemaps, JSON-LD).
- `NEXT_PUBLIC_MEDIA_BASE_URL`: public media base (media is served at `/media`). CMS images use the absolute URLs the API
  returns, which the API builds from its own `PUBLIC_MEDIA_BASE_URL`, so the two values must name the same origin.
- `NEXT_PUBLIC_API_BASE_PATH`, `NEXT_PUBLIC_DEFAULT_LOCALE`, `NEXT_PUBLIC_ENABLE_INDEXING`, `NEXT_PUBLIC_DEVELOPER_URL`,
  `NEXT_PUBLIC_CAPTCHA_SITE_KEY` (optional).

Runtime (read on every request by the route handlers and the server code, never baked in):

- `API_INTERNAL_URL`: origin of the API, for example `http://api:3001`. Used by the `/api/v1/*` route handler, the page
  data and the middleware redirect lookup.
- `MEDIA_PROXY_TARGET`: origin plus path that serves media (`http://api:3001/media` or the MinIO bucket). Empty means
  `/media` answers 404.
- `REVALIDATE_SECRET` (32+ characters, identical on the API) and `PREVIEW_SECRET`.

The browser calls `/api/v1/*` on the web origin. `src/app/api/v1/[...path]/route.ts` and `src/app/media/[...path]/route.ts`
forward the method, headers, cookies, bodies and `Range` requests to the upstream at request time, so no upstream address
is fixed in `next.config.ts` (no build-time rewrites).

## Tests

End-to-end tests (Playwright) run against a web server and an API that are already started:

```bash
E2E_BASE_URL=http://localhost:3200 E2E_API_URL=http://localhost:4300 \
CHROME_PATH=/usr/bin/google-chrome \
pnpm --filter web test:e2e
```

Specs live in `e2e/`. Every spec that creates content names it with the prefix `E2E ` and purges those rows through the
admin API in `test.afterAll` (`e2e/cleanup.ts`), so repeated runs leave the database as they found it. `media-delivery.spec.ts`
uploads `e2e/fixtures/media-sample.jpg` through the admin API and checks that the product page and an image-block page show
it from `/media`, with no `/_next/image` request and no console error. Seeded rows are
never touched. The forced password change test is skipped unless `E2E_ALLOW_PASSWORD_RESET=1` (it changes the admin
password; restore it afterwards with `pnpm --filter api admin:reset-password`).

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
  signatures). Detail routes prerender the slugs known at build time (`generateStaticParams`, `[]` when the API is
  unreachable) and render others on demand, cached as ISR. Base hub pages (`/products`, `/brands`, `/news`, `/contact`,
  `/about`, `/services`, `/faq`, `/`) never read `searchParams`, so they stay cacheable. Each sets
  `export const revalidate = 600`, so a build with the API reachable makes them ISR pages with `s-maxage=600`.
  There is no global header for them: a header that applies to every response would also apply to the 500 of an outage.
- **Query strings**: a request to `/products`, `/brands`, `/news`, `/contact` or `/products/category/<slug>` with a query
  string is rewritten by `src/middleware.ts` to the matching `src/app/(public)/filtered/...` route, which reads the filters
  and paging. The URL the visitor sees is unchanged. Filtered views are `noindex,follow` (canonical to the base page).
  `/filtered/...` without a query string is a 404.
- **Redirects**: static legacy rules in `next.config.ts`. CMS redirects (including `/product/<id>`, `/company/<id>` and the
  `/comapny/<id>` typo) are resolved in `src/middleware.ts` from the API redirect list, cached for 60 seconds, with the
  stored status code (301, 302, 307 or 308).
- **Videos** (amendment A6): `VideoPlayer` shows a poster facade and loads the `youtube-nocookie` iframe on click;
  uploads use a native `<video controls preload="metadata">`.
- **Images**: `CmsImage` renders a `<picture>` from the API variants (see Images above), or the ring placeholder when no
  media exists.
- **SEO**: one `BreadcrumbList` (from `Breadcrumbs`), one `Product`/`Service`/`FAQPage` block from the API data, and
  `VideoObject` where videos appear. API JSON-LD is filtered so a second breadcrumb is never emitted. Every page gets an
  `og:image` and `twitter:image`: its own, else `/opengraph-image`, and on product pages the product's own generated
  image route. The home title is the site name. A missing description falls back to the first sentence of the content.
- **Video sitemap** (`/video-sitemap.xml`): one `<url>` per published video with the required `video:` children. The
  `publication_date` comes from `publishedAt`, `createdAt`, then the VideoObject `uploadDate`, and is omitted when none
  exists. A failed API read returns 503, never an empty file.
- **Legal links**: the consent text links to the privacy page only when `/public/site` `legalLinks` lists it. The footer
  legal row renders `legalLinks` and nothing when the list is empty.
- **Theme**: the admin dark theme is stored in `localStorage` (`bt-theme`) and applied before paint on `/admin` only.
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
