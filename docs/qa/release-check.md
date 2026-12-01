# Barathon Trading release check (focused verification)

Run date: 2026-12-01. Scope: re-verification of defects F1 to F12 from `docs/qa/final-report.md` after the last fix round, the full suite run, and a critical review of the Docker deliverables. No application code was changed and no git command was run. All output is under `docs/qa/release/` (scripts `rc-*.js`, `results.jsonl`, logs, two screenshots).

Environment: Node 22.23, pnpm 10.28, Postgres 16 (dev DB `barathon`, test DB `barathon_test`), Chromium/Chrome, storage driver `memory` (MinIO not available). The Docker daemon is not running and images cannot be built here, so every Docker statement below is either a static review, a `docker compose config` check, or a faithful step-by-step simulation of the Dockerfile and entrypoint on the host (stated explicitly each time). Nothing in this report proves that `docker compose up --build` succeeds; it lowers the risk and lists what to check first.

## 1. Verdict

| Question | Verdict |
|---|---|
| Ready for the owner to run locally with Docker? | YES, WITH CONDITIONS. Use plain `docker compose up --build` with NO `.env` file. Do not run `cp .env.example .env` until finding D1 is fixed (it creates a known admin password). After the first start, upload one image in the admin and check it renders (finding D2). Everything I could test without a daemon works (bootstrap, secret generator, compose files, scripts). |
| Ready for a staging deploy (VPS, real domain, no public traffic)? | YES, CONDITIONALLY. Do it after a first local `docker compose up --build` has passed, D1 and D2 are resolved or ruled out, and the MinIO image decision is taken. New minor defect N1 (legal links lag up to one hour) must be known to whoever tests the legal pages. |
| Ready for public launch? | NO. Content, images, legal pages, secrets, DNS/TLS and the first real container build and backup/restore drill are owner actions (section 8). Application defects are small; the blockers are unverified infrastructure and missing content. |

Application status: F1 to F11 are fixed with fresh evidence (F7 tap targets only partially). No Blocker or Critical application defect was found. Two new minor application defects (N1, N2) and one new dependency advisory (N3) were found. The Docker deliverables have one High finding that is a one-line documentation fix (D1) and one High-but-unverified finding (D2).

## 2. Commands run

Production build of the web (`output: standalone`) was started with `node .next/standalone/apps/web/server.js` on port 5200 and the API (`node dist/main.js`, `STORAGE_DRIVER=memory`, `RATE_LIMITS_ENABLED=false`) on port 5100, both against the dev database. Origin `http://localhost:5200`.

```
pnpm --filter api db:migrate                              # no pending migrations
pnpm --filter api lint ; pnpm --filter api typecheck ; pnpm --filter api build ; pnpm --filter api test
TEST_DATABASE_URL=postgresql://barathon:barathon@localhost:5432/barathon_test pnpm --filter api test:e2e
pnpm --filter web exec tsc --noEmit
# API stopped (port 5100 closed), API_INTERNAL_URL=http://localhost:5100:
pnpm --filter web build                                    # exit 0, run twice
node .next/standalone/apps/web/server.js                   # API down: data pages 500, nothing cached; API started: real data
E2E_BASE_URL=http://localhost:5200 E2E_API_URL=http://localhost:5100 CHROME_PATH=/usr/bin/google-chrome pnpm --filter web test:e2e
pnpm audit --prod
node docs/qa/release/rc-f1.js ; rc-seo.js ; rc-f5.js ; rc-ui.js ; rc-a11y.js ; rc-sanitize.js ; rc-cookies.js
docker compose config ; docker compose --env-file <scratch>/.env.production -f docker-compose.yml -f docker-compose.prod.yml config
sh scripts/gen-env.sh ... (run in a scratch copy, file never committed) ; sh -n / bash -n on every script ; node --check docker/init/init-secrets.mjs
node docker/init/init-secrets.mjs (copy with only the /secrets path changed) ; entrypoint + `node dist/cli.js bootstrap` against three throwaway databases (created and dropped)
```

## 3. Suite results

| Suite | Result |
|---|---|
| api lint | PASS |
| api typecheck | PASS |
| api build | PASS (exit 0) |
| api unit tests | PASS, 61 tests, 8 suites |
| api e2e (barathon_test) | PASS, 95 tests, 7 suites |
| web tsc | PASS |
| web build with the API stopped | PASS, exit 0 (twice). 46 pages generated, data pages are dynamic (`ƒ`), nothing baked as an error |
| web standalone with API down | Data pages (`/`, `/about`, `/products`, `/brands`, `/news`, `/contact`, `/faq`, `/services`) return 500, `/video-sitemap.xml` returns 503, `/sitemap.xml` 500, `/api/health` and `/robots.txt` 200. Nothing was cached: the moment the API was started, all pages returned 200 with real data (no restart). See N2 for the cache header on those 500s |
| web Playwright e2e | PASS: 70 passed, 1 skipped (forced password change, gated by design), 57 s |
| `pnpm audit --prod` | 10 findings: 9 are the documented ones (zod 3.x; decode-uri-component x2 and stream-json x3 via minio; deepmerge-ts and effect via prisma config; @tiptap/core) plus 1 NEW critical (N3, cross-spawn, Windows only). Full output in `release/audit.txt` |

Production cookie prefixes (never verified before): with `COOKIE_SECURE=true` the API sets `__Host-bt_at`, `__Secure-bt_rt` (path `/api/v1/auth`, Strict) and `__Secure-bt_csrf`; a real Chromium login through the web proxy, a CSRF-protected write (opening an inbox message) and a reload all worked, no 401/403 (`COOKIES.prefixed` PASS).

## 4. F1 to F12 re-verification

| ID | Result | Fresh evidence |
|---|---|---|
| F1 CEO message | PASS | CEO text present on `/about` and in `/api/v1/public/leadership`. In the scratch change the only leader message was set to isPrimary=false through the admin API (row.isPrimary=false confirmed); after 5 s (past the 3 s revalidation) `/about` still showed the message and the API still returned the same row (fallback to the newest published message). Flag then restored to true and re-verified in the admin API and on `/about`. DB end state identical to the start |
| F2 video sitemap | PASS | `/video-sitemap.xml` parses as XML, 12 `<url>` entries, each with thumbnail_loc, title, description, player_loc and an ISO `publication_date`; no literal `undefined` |
| F3 og/twitter image | PASS | 17 page types (home, about, products list and detail, category, brands list and two details including one with no logo, services list and two details, news list and a freshly published post, faq, contact, search, thank-you): all have og:image and twitter:image and the og image URL answers 200 with an image content type |
| F4 titles and descriptions | PASS | Home title and og:title are the site name "Baraton Group Co." (no more "Home"). Every indexable page has its own description of 51 to 160 characters, none equals the tagline, no duplicates. Only the noindex utility pages are short (`/search` 43 chars) or generic (`/thank-you`) |
| F5 consent link and footer legal row | PASS, with new defect N1 | Both legal pages are drafts: no consent link on `/contact`, no footer legal row, `/privacy-policy` 404. After publishing both through the admin API: consent link and both footer links appear; unpublishing only Terms leaves privacy and removes terms; unpublishing both returns to the original state (status DRAFT/DRAFT verified). BUT the web only updates after the `site` cache tag is revalidated: 6 s after a plain publish the footer was unchanged and did not change within 80 s (see N1). The check above includes a signed `site` revalidation, which is what saving any site setting does |
| F6 slug conflict message | PASS | API: 409 `SLUG_TAKEN` "This slug is already used by another item (possibly in the trash)" for a slug held by a soft-deleted category. Admin UI dialog shows the same text, not the old "changed elsewhere" text (`release/f6-slug-conflict.png`). Scratch rows purged |
| F7 accessibility | PASS for axe, PARTIAL for tap targets | axe-core (wcag2a/aa, 2.1, 2.2 AA and best-practice) on 16 page types at 1440 and 390 px (32 runs): 0 violations of any impact, including the old home colour contrast, `/news` heading order and 404 landmark (404 has one h1 and a main). Empty iframes: the API still stores them, but the public page renders only the youtube-nocookie iframe (the empty ones are dropped in `apps/web/src/lib/utils/html.ts`). Tap targets still small: breadcrumb and inline contact links are 19 to 21 px high (WCAG 2.2 AA 2.5.8 asks 24 px unless spaced), the consent checkbox is 14x20 px at 390 px, and many controls are under 44 px (`release/a11y-results.json`) |
| F8 caching and noindex | PASS | `/products`, `/brands`, `/news`, `/contact`: HTTP 200, `Cache-Control: public, s-maxage=600, stale-while-revalidate=31535400`. Recognised filters (`/products?q=`, `/products?country=`, `/brands?country=`) are `noindex, follow` with canonical to the base page; the base pages are `index, follow`. Unknown query parameters (`/brands?q=`, `/news?q=`, `/contact?product=`) show the base view as index with canonical to the base page, by design |
| F9 theme and favicon | PASS | Admin dark theme survives a reload, does not change the public site, light restored after reload. `/favicon.ico` 200 `image/x-icon`, 10 184 bytes; the head also links `/icon.svg` and `/apple-icon.png` |
| F10 empty page publish | PASS | API 422 `PAGE_EMPTY` "Add at least one visible section before publishing"; the admin UI shows exactly that text (`release/f10-empty-publish.png`) |
| F11 test cleanup | PASS, one residue | Web e2e: 70 passed. Row counts of every content table identical before and after; `db:clean-test-data --dry-run` shows 0 test rows in every content table; leader flag untouched. Residue: the contact spec leaves one SPAM-status "E2E Visitor" contact message per run (3 found from today and earlier runs; removed with `db:clean-test-data`). Pre-existing QA contact messages not matching the prefixes remain (see section 7) |
| F12 content | INFO (unchanged) | Hero h1 is the tagline, no logo/favicon/default og image set, 9 of 9 brands without logo, 8 of 8 products without images |

Dev database end state: identical to the start (all table counts equal) except contact messages 13 to 11 (the E2E leftovers removed). Throwaway databases `rc_boot_tmp`, `rc_boot_tmp2`, `rc_boot_tmp3` and one more used for the .env test were created and dropped; only `barathon` and `barathon_test` remain.

## 5. New application findings

| ID | Sev | Finding | Fix |
|---|---|---|---|
| N1 | Minor | Publishing or unpublishing a legal page revalidates `pages`, `sitemap` and `page:<slug>` only (log rows in `revalidation_logs`). `getSite()` (which carries `legalLinks`) is tagged `site` and cached for 3600 s, so the contact consent link and footer legal row appear or disappear up to one hour later (any site-settings save or a restart refreshes them). Reproduced three times | Add the `site` tag to `PagesService.tags()` when the slug is `privacy-policy` or `terms-of-service` (`apps/api/src/pages/pages.service.ts` line 93). Workaround for the owner: save the site settings once after publishing the legal pages |
| N2 | Minor | While the API is unreachable, the 500 responses of the data pages carry `Cache-Control: public, s-maxage=600, stale-while-revalidate=31535400` (set for the hub paths in `next.config.ts`). Next itself does not store the error (verified: recovered instantly), but a CDN placed in front (Cloudflare, Fastly) may cache a 500 for 10 minutes or serve it stale. Caddy alone is not affected | Send `no-store` on error responses, or set the hub headers in the page code only on success |
| N3 | Minor (Windows only) | `pnpm audit --prod` now reports a critical advisory in `cross-spawn` 7.0.6 (GHSA-ghv9-86vm-4v8m, command injection on Windows when spawning batch files) through `argon2 > cross-env`. Not exploitable in the Linux containers | Add the override `"cross-spawn@<7.1.0": "^7.1.2"` to the root `pnpm.overrides` (7.1.2 exists on npm) and re-run the audit |
| N4 | Minor | `docs/deployment/vps.md` security checklist tells the owner to run `db:clean-test-data` inside the api container, but that command refuses `NODE_ENV=production` (by design, covered by a unit test) | Remove the item; a fresh VPS database has no test rows |
| N5 | Minor | Tap targets: see F7 | Raise hit areas of breadcrumb and inline contact links to at least 24 px, ideally 44 px; fix the shrunken consent checkbox at 390 px |

## 6. Docker review (no daemon)

### 6.1 What was checked and how

| Check | Result |
|---|---|
| `docker compose config` local | OK (exit 0, 316 lines). Only the proxy publishes a port: `127.0.0.1:8080:80`. `backend` network is `internal: true`; `edge` is the only network with internet |
| `docker compose config` prod (env file produced by `scripts/gen-env.sh` in a scratch dir, mode 600, never in the repo) | OK. Ports replaced by `!override` with 80, 443/tcp, 443/udp only. Build args `NEXT_PUBLIC_SITE_URL=https://example.com`, `ENABLE_INDEXING=true`. `COOKIE_SECURE=true`, `SEED_DEMO_CONTENT=false`, `SWAGGER_ENABLED=false`, memory limits applied |
| Prod overlay without an env file | Fails with the intended `:?` messages (required variable ... is missing a value) |
| `sh -n` and `bash -n` on all 10 shell scripts, `node --check` on `init-secrets.mjs` | OK. All files have LF endings (0 CR in scripts, Caddyfiles, compose files, `.gitattributes`); `.gitattributes` forces LF for `*.sh`, `*.mjs`, `*.caddy`, `Caddyfile*`, `docker/**` (no shellcheck installed) |
| Dockerfile paths, workspace filters, lockfile copy, pnpm version | Verified by simulating each step on the host in a scratch copy with only the files the Dockerfile copies: `pnpm install --filter api... --frozen-lockfile` OK (681 packages), `pnpm --filter api build` OK, `pnpm --filter api deploy --prod --legacy /out` OK, `prisma generate` inside `/out` downloaded both the query and the schema engine, web `pnpm install --filter web... --frozen-lockfile` OK, and the web build with an EMPTY environment (only the NEXT_PUBLIC build args, no API, no secrets) exits 0 in 76 s and produces a standalone server that starts and serves HTML, `/_next/static` and `/brand` assets. pnpm 10.28.0 matches `packageManager`. pnpm 10 skips dependency build scripts (warning about `@prisma/engines`, `argon2`, `esbuild`): harmless here because Prisma downloads engines in `generate` and argon2/sharp ship prebuilt binaries |
| Runtime layout and entrypoint | Built a `/app`-shaped tree (deployed node_modules, dist, prisma, docs/source, bin/load-secrets.sh) and ran the real `docker-entrypoint.sh` logic (only the `/app` path and the final `exec` changed) with a compose-like environment (empty secret variables, `NODE_ENV=production`): secrets loaded from the secrets file into empty variables, `DATABASE_URL` built from `POSTGRES_*`, migrations applied, content seeded, admin created from `ADMIN_PASSWORD`, `bootstrap complete: {"migrations":"applied","storage":"pending","seeded":true,"admin":"created"}`. The server then started from that tree (`/health/live` 200, `/health/ready` 503 only because MinIO was deliberately unreachable, admin login 200, `legalLinks` present with demo content) |
| Bootstrap idempotency | Second run on the same database: `seeded:false`, `admin:"exists"`, "No pending migrations", nothing changed |
| Bootstrap with MinIO unreachable | Retries 30 times over about 2.5 minutes, then prints `storage: MinIO is not reachable yet` and continues (exit 0). In compose MinIO is healthy first, so this should not occur |
| Generated-admin-password banner | With `ADMIN_PASSWORD` empty: a 24-character password is printed once between two rule lines, the user has `mustChangePassword=true`; a second run prints nothing and changes nothing. The generated value is not written to any other log |
| Production-like configuration | Values from the generated `.env.production` (https URL, `COOKIE_SECURE=true`, `SEED_DEMO_CONTENT=false`) pass the API's production config validation; legal pages stay drafts; admin created; the password is not in the log |
| `docker/init/init-secrets.mjs` (scratch directory, only the `/secrets` constant replaced) | Fresh run generates 9 values with the right lengths (64/64/24/24/40/20/40/64/64), file mode 644 in a 755 directory, banner printed. Second run: "complete, nothing to generate", file byte-identical. One key removed: only that key regenerated. `BARATHON_MODE=production`: nothing written. Output in `release/init-secrets-run.log` (password redacted) |
| `scripts/gen-env.sh` | Produces mode 600 file with all variables the prod overlay requires, domain/e-mail validation works, refuses to overwrite without `--force` |
| Secrets not baked | No secret in any `ARG`/`ENV` of either Dockerfile; web gets `REVALIDATE_SECRET`/`PREVIEW_SECRET` only as runtime environment; the per-image `.dockerignore` files exclude `**/.env`, `**/.env.*` (the dev `apps/api/.env` exists), `seed-report.json`, `.git`, `node_modules`, `backups` |
| `.dockerignore` correctness | The per-image `apps/api/Dockerfile.dockerignore` and `apps/web/Dockerfile.dockerignore` are the files BuildKit uses (compose v2 builds with BuildKit). Needed paths are not excluded: `docker/`, `docs/source` (api), `apps/web/scripts` (the `scripts` pattern only matches the repository root), the other app's `package.json` (needed by the frozen lockfile). Web does not read `docs/` at build (its mock seed has its own copy) |
| Users, permissions, volumes | api and web run as `node`; `/app` is chowned for `seed-report.json` (written to the working directory); web `.next` is owned by `node` for the ISR/image cache. Images tag `barathon-api:local` and `barathon-web:local`; named volumes `postgres-data`, `minio-data`, `secrets`, `caddy-*` |
| Healthchecks vs ports | API 4000 (`0.0.0.0`), web 3000 (`HOSTNAME=0.0.0.0`), Caddy admin 2019, MinIO 9000, Postgres `pg_isready`; `depends_on` chain init-secrets, postgres/minio, api, web, proxy is correct; the API health URL used in compose is `/ready`, the image HEALTHCHECK uses `/live` |
| Image tags | Checked on Docker Hub today: `bitnamilegacy/minio:2025.7.23-debian-12-r0` and `bitnamilegacy/minio-client:2025.7.21-debian-12-r2` exist for linux/amd64 and linux/arm64; `caddy:2-alpine`, `postgres:16-alpine`, `node:22-slim` are multi-arch (node:22-slim: amd64, arm64, arm, ppc64le) |

### 6.2 Findings (severity)

| ID | Sev | Finding and evidence | What to do |
|---|---|---|---|
| D1 | HIGH | `.env.example` puts inline comments after EMPTY values (`ADMIN_PASSWORD=      # empty = generated ...`, `ADMIN_RESET_PASSWORD=...`, `ALLOWED_ORIGINS=...`). Docker Compose (v5.7.1 here) treats that comment text as the value for empty entries. `docker compose --env-file <copy of .env.example> config` shows `ADMIN_PASSWORD: '# empty = generated (shown by scripts/show-credentials.sh)'`, `ADMIN_RESET_PASSWORD: '# the value forgot-password resets the admin to. Empty = generated'`, `ALLOWED_ORIGINS: '# empty = PUBLIC_SITE_URL'`. I ran the bootstrap with exactly those values: it accepts them, so the admin is created with a password that is public in the repository, and the forgot-password reset value is a public string too. The README tells the owner to `cp .env.example .env` to change the port or e-mail, so this is the documented path | Put every comment on its own line in `.env.example` (no inline comments). Until then: do not copy `.env.example`; create `.env` with only the lines you need |
| D2 | HIGH (unverified, high confidence) | `next/image` optimisation is on for all raster media (`unoptimized` only for SVG) and `media.url` is absolute: `PUBLIC_SITE_URL/media/...` = `http://localhost:8080/media/...`. The optimiser runs INSIDE the web container and fetches that URL; `localhost:8080` there is the container itself, not the Caddy proxy, so `/_next/image` should fail (500) for every uploaded or seeded image in local mode. The demo content has no images, so the first symptom appears after the first upload. On a VPS the URL is `https://example.com/media/...` and works if the container can reach its own public IP (usually true) | First check after the first start: upload a logo in the admin and open the home page. If images are broken, the fix is a code/config change (relative media URLs plus `MEDIA_PROXY_TARGET=http://api:4000/media` in the web service, a custom loader, or `images.unoptimized`). Not reproducible here because host networking makes `localhost` the same machine |
| D3 | MEDIUM | `scripts/lib.sh` `env_value` keeps inline comments and trailing spaces. With a copied `.env.example`: `healthcheck.sh` builds `http://127.0.0.1:8080      # host port.../api/v1/health/ready` (curl exit 3, so it always reports failure and `update.sh --wait` ends in rollback instructions), `show-credentials.sh` and `.ps1` print the comment text as password, `update.sh` reads a wrong image tag | Strip comments and whitespace in `env_value` (and in the PowerShell helper) |
| D4 | MEDIUM | Compose interpolates the developer's shell environment: with `DATABASE_URL=postgresql://dev:dev@localhost:5432/mydb NODE_ENV=development COOKIE_SECURE=true ADMIN_EMAIL=me@corp.com docker compose config`, the api service receives those values. A developer who exports `DATABASE_URL` for Prisma gets an API container that points at `localhost` and never becomes healthy; `COOKIE_SECURE=true` breaks login over http | Use project-specific variable names or hard-code those values in the compose file; at minimum do not interpolate `DATABASE_URL` and `NODE_ENV`. Check `env | grep -E 'DATABASE_URL|NODE_ENV|COOKIE_SECURE|POSTGRES_|ADMIN_'` before the first start |
| D5 | MEDIUM | Request size limits: Caddy caps every `/api/v1/*` request at 30 MB except `/api/v1/admin/videos/upload` (210 MB). The media library accepts several files per request (12 MB images, 25 MB documents) and `PUT /admin/media/:id/file` allows 200 MB, so batch uploads or replacing a large video can fail with 413 only in Docker. The API also buffers uploads in memory (multer default), up to 200 MB per request, inside the 768 MB production limit | Raise the cap for `/api/v1/admin/media*` or document it; consider disk storage for uploads |
| D6 | MEDIUM | First build is heavy: compose builds api and web in parallel (Next build, pnpm install, Debian ffmpeg). README says 4 GB for Docker. The web build alone took 76 s and about 1.8 CPU-minutes here; memory was not measured. The production overlay's memory limits apply to containers, not to builds | Give Docker Desktop 6 GB or more, or build one at a time (`docker compose build web`, then `api`, or `COMPOSE_PARALLEL_LIMIT=1`); on a 2 GB VPS add swap |
| D7 | MEDIUM | MinIO image: `bitnamilegacy/minio` is frozen (no security updates; documented). Not verifiable without a daemon: that the image contains `curl` (used by the healthcheck) and that the entrypoint path `/opt/bitnami/scripts/minio/entrypoint.sh` is unchanged. MinIO runs as uid 1001 and sources the bind-mounted `docker/init/load-secrets.sh`; on a Linux checkout with a restrictive umask (file mode 600/640) it cannot read it and MinIO fails to start | Check `docker compose logs minio` first. On Linux run `chmod 644 docker/init/load-secrets.sh`. Replace the image before public launch (documented) |
| D8 | LOW | Proxy healthcheck is `wget ... http://localhost:2019/config/` with busybox wget; if `localhost` resolves to `::1` first while Caddy's admin binds IPv4, the proxy shows `unhealthy` although it serves traffic | Use `127.0.0.1:2019` |
| D9 | LOW | In `Caddyfile.prod`, `respond @docs 404` sits next to `handle` blocks that include a catch-all; Caddy orders `handle` before `respond`, so the block probably never fires (no Caddy binary here to confirm). Harmless: with `SWAGGER_ENABLED=false` the API does not register `/api/docs` or `/api/v1/openapi.json` (verified in `main.ts`) | Put the matcher inside a `handle` block placed first, then re-run the `curl` check in vps.md step 9 |
| D10 | LOW | The init-secrets banner prints the GENERATED `ADMIN_PASSWORD` even when `.env` supplies `ADMIN_PASSWORD` (the environment value wins), so the banner can show a password that does not work | Print the banner only when no `ADMIN_PASSWORD` is set (pass it to the init service), or say "unless overridden in .env" |
| D11 | LOW | `lib.sh` switches to production mode whenever `.env.production` exists, while the README's `docker compose up` stays local; a laptop that once ran `gen-env.sh` will get `healthcheck.sh` checking `https://DOMAIN` | Document it or name the file by environment variable |
| D12 | LOW | A hand-edited `secrets.env` with CRLF or without a final newline is mishandled by the appender (edge case, not reachable through normal use) | Ignore, or normalise on read |
| D13 | INFO | Build-time network needs (all unavailable in this sandbox, so the real build is untested): registry.npmjs.org (pnpm via corepack and packages), Debian mirrors (ffmpeg), binaries.prisma.sh (Prisma engines), Docker Hub. A corporate proxy or VPN that intercepts TLS will break the pnpm and Prisma downloads | Build on a normal network first |
| D14 | INFO | Docker publishes 80/443 on a VPS outside `ufw`'s control; the runbook already checks `ss -tlnp`. HSTS has no `includeSubDomains`/preload by design |  |

### 6.3 Risks for the first real `docker compose up --build`

| Platform | Risks | Check first |
|---|---|---|
| Windows 11 with WSL2 and Docker Desktop | Repository under `/mnt/c` (slow builds, slow bind mounts: keep it in `~/barathon-trading` inside WSL). CRLF: `.gitattributes` protects a `git clone`, not a ZIP download (re-clone). Port 8080 used by another program. Docker Desktop default memory (often 50% of RAM or 2 GB with WSL limits): the web build may be killed with exit 137, raise it in `.wslconfig` (D6). Open the site as `http://localhost:8080`, not `127.0.0.1` (origin check, cookies). PowerShell script exists for credentials | `docker compose build web` completes; `docker compose ps` all healthy; `http://localhost:8080/admin` login works |
| Apple Silicon | All pinned images are multi-arch (arm64 verified on Docker Hub); Prisma, sharp, argon2 and ffmpeg install natively; no emulation needed. The first build is slower; Docker Desktop memory (D6). Rosetta is not required | Same as above; confirm `docker image inspect barathon-api:local --format '{{.Architecture}}'` shows arm64 |
| Intel/AMD Linux | File modes on bind-mounted scripts (D7), user must be in the `docker` group, host `DATABASE_URL`/`NODE_ENV` in the shell (D4), SELinux hosts may need `:z` on bind mounts (not set) | `docker compose logs minio init-secrets` |
| All | D1 if `.env` is copied; D2 once an image is uploaded; first start takes minutes (migrate, seed, buckets); API healthcheck allows 2 minutes plus 12 retries; 30 MB upload cap (D5); `docker compose down -v` deletes data and admin password; deleting only the secrets volume breaks the database login (documented) |  |
| VPS production overlay | DNS must resolve BOTH `example.com` and `www.example.com` before the first start, otherwise Caddy retries certificates and may hit Let's Encrypt limits; ports 80/443 open at the provider firewall; Docker bypasses ufw; build memory on a 2 GB server (D6); the `bitnamilegacy` MinIO image is unpatched; admin created WITHOUT forced password change (change it at once); per-container limits (web 384 MB, api 768 MB) can kill the web during large image optimisation or the api during a 200 MB upload (D5); `TRUST_PROXY=1` is right only with Caddy as the single proxy (a CDN in front adds a hop and also needs N2); the backup and restore scripts and the update/rollback flow have never been executed | `sh scripts/healthcheck.sh --wait 300`; `curl -sI` checks from vps.md step 9; one full `scripts/backup.sh` then `scripts/restore.sh` on a spare server |

What the owner should check first, in order: (1) `docker compose build` succeeds on a normal network; (2) `docker compose ps` shows `postgres`, `minio`, `api`, `web`, `proxy` healthy (look at `minio` and `proxy` first, D7 and D8); (3) `docker compose logs init-secrets` shows the banner, then sign in at `http://localhost:8080/admin` (no `.env` file); (4) upload an image in Media and check it appears on the public site (D2); (5) submit the contact form and see it in Messages; (6) publish Privacy Policy, then save any site setting and confirm the consent link and footer link appear (N1).

## 7. Remaining known issues

- N1, N2, N3, N4, N5 above, and D1 to D14.
- F7 tap targets, F12 content (logo, favicon, default social image, hero text, brand logos, product photos).
- Dev database contains old QA contact messages that do not match the cleanup prefixes (names such as "Rate Test", "Same Email", "Xss Name", "Bold alert(1) Name", "NoJS Visitor", 11 rows). Irrelevant for the Docker flow (fresh database) but remove them before reusing the dev database anywhere.
- Residual dependency advisories (zod 3, minio chain, prisma config chain, tiptap core) as documented.
- Not verified anywhere: real MinIO, `docker compose up`, Caddy behaviour (HTTPS, headers, upload limits), backups and restore, the update/rollback script, HSTS and www redirect, GTM/GA, Lighthouse, social debuggers, browsers other than Chromium.

## 8. Owner actions before public launch

1. Run the first real `docker compose up --build`, work through the "check first" list in section 6.3, and fix or accept D1, D2, D5, D7.
2. Staging on the VPS: `gen-env.sh`, DNS for apex and www, `up -d --build`, then the runbook checks; run `scripts/backup.sh` and a restore drill on a second machine; confirm cookies, HTTPS, HSTS, `www` redirect and that `/api/docs` and `/api/v1/openapi.json` return 404.
3. Choose a maintained MinIO image (the Bitnami legacy build gets no updates) or another S3-compatible store.
4. Content: hero text, FAQ questions, real Privacy Policy and Terms of Service (publish both, then save a site setting until N1 is fixed), leader name and photo, page descriptions, news posts, testimonials, video links.
5. Images: logo (header, footer, favicon, apple icon), default social image, hero and About images, brand logos, product photos, alt text.
6. Secrets and settings: change the generated admin password at first sign-in, keep `.env.production` private (mode 600, encrypted backups, off-server copy), set `ENABLE_INDEXING=true`, submit the sitemap to Search Console and Bing, add GA4/GTM only with a consent decision.
7. Dependencies: add the `cross-spawn` override (N3) and re-run `pnpm audit --prod`.
8. Optional but recommended before launch: fix N1 and N2, raise the Caddy upload cap (D5), and remove inline comments from `.env.example` (D1, D3).
