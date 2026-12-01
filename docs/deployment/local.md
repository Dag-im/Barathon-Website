# Local run with Docker

This guide runs the whole site on one machine: website, admin, API, PostgreSQL, MinIO (S3-compatible uploads) and a reverse proxy. It works on macOS, Windows (WSL 2) and Linux, on Intel/AMD and Apple Silicon. For a public server, see [vps.md](vps.md).

## What starts

| Service | Image | Purpose | Reachable from the host |
|---|---|---|---|
| `proxy` | `caddy:2-alpine` | Single entry point. Sends `/api/v1/*` and `/media/*` to the API and everything else to the website | Yes: `http://localhost:8080` |
| `web` | built from `apps/web` | Public site and `/admin` (Next.js, standalone server) | No (through the proxy only) |
| `api` | built from `apps/api` | REST API, migrations, seed, MinIO buckets, first administrator | No (through the proxy only) |
| `postgres` | `postgres:16-alpine` | Database (volume `barathon_postgres-data`) | No |
| `minio` | `bitnamilegacy/minio` | Object storage for uploads (volume `barathon_minio-data`) | No |
| `init-secrets` | `node:22-slim` | Runs once. Writes generated secrets to the volume `barathon_secrets` | No |

Two Docker networks separate the services: `edge` (proxy, web, API) and `backend` (API, PostgreSQL, MinIO), which has no route to the internet.

## First start

```bash
docker compose up --build
```

Wait until `docker compose ps` shows every service as `healthy` (a few minutes the first time, including the image build). Then:

- Website: http://localhost:8080
- Admin: http://localhost:8080/admin

The first start:

1. `init-secrets` generates random values for the database password, the MinIO keys, the JWT and password-pepper secrets, the revalidation and preview secrets, the admin password and the forgot-password reset value. They are stored once, in the `barathon_secrets` volume. Later starts keep them.
2. The API bootstrap runs migrations, creates the MinIO buckets, imports the demo content (`SEED_DEMO_CONTENT=true` locally), and creates the administrator (`admin@barathon.local` unless you set `ADMIN_EMAIL`).
3. The website and proxy start and wait for the API to be healthy.

### Administrator credentials

```bash
sh scripts/show-credentials.sh
```

On Windows PowerShell: `powershell -ExecutionPolicy Bypass -File scripts/show-credentials.ps1`.

The script prints the email, the password, and the forgot-password reset value. You can also read them from the log: `docker compose logs init-secrets | grep -A6 "generated local"`.

Sign in at http://localhost:8080/admin. The administrator is created with the generated password and is not forced to change it. Change the password after the first sign-in if other people have access to the machine.

**Forgot password** (on the sign-in page) does not send an e-mail. It sets the admin password to the reset value shown by the script and asks you to choose a new one. Anyone who knows the reset value can sign in, so keep it private even on a laptop.

## Daily use

| Task | Command |
|---|---|
| Start (after a reboot or a `down`) | `docker compose up -d` |
| Stop, keep data | `docker compose down` |
| Look at the API log | `docker compose logs -f api` |
| Show all service states | `docker compose ps` |
| Rebuild after changing code | `docker compose up -d --build` |
| Full health check | `sh scripts/healthcheck.sh` |
| Open a shell in the API | `docker compose exec api sh` |
| Run an admin command | `docker compose exec api node dist/cli.js admin:list` |
| Database backup | `sh scripts/backup.sh` (writes `backups/`, see vps.md) |

### Reset to a fresh site

```bash
docker compose down -v
docker compose up --build
```

`down -v` deletes the database, uploads and generated secrets. The next start creates a new site, a new admin password and new reset value. Run `down` without `-v` to keep everything.

**Important:** do not delete only the `barathon_secrets` volume. The database password lives in it, so the database would reject the API. Always remove the volumes together (`down -v`).

## Settings (`.env`)

Compose reads an optional `.env` file in the repository root. Without it, the defaults below apply. Copy `.env.example` to start.

| Variable | Default | Notes |
|---|---|---|
| `HTTP_PORT` | `8080` | Host port of the site. |
| `HTTP_BIND` | `127.0.0.1` | Use `0.0.0.0` to open the site to other devices on your network (the admin is then reachable from the LAN, with the demo credentials: only do this on a trusted network). |
| `PUBLIC_SITE_URL` | `http://localhost:8080` | Must match the port you open. If you change it, rebuild the web image: `docker compose build web`. |
| `ADMIN_EMAIL` | `admin@barathon.local` | Used when the administrator is created (first start only). |
| `ADMIN_PASSWORD` | generated | Set it before the first start to choose the password. |
| `ADMIN_RESET_PASSWORD` | generated | Value that forgot-password resets to. |
| `SEED_DEMO_CONTENT` | `true` | `false` imports only the legacy site content. Applies when the database is empty. |
| `ENABLE_INDEXING` | `false` | Local sites are not indexed. |
| `MINIO_IMAGE` | `bitnamilegacy/minio:2025.7.23-debian-12-r0` | See the note below. |
| `BARATHON_TAG` | `local` | Image tag: `barathon-api:<tag>`, `barathon-web:<tag>`. |

The other variables in `.env.example` are optional. Secrets left empty are generated. Values in `.env` always override generated ones.

Every comment in `.env.example` sits on its own line. Compose and the helper scripts read the text after `=` as the value, so never add a comment after a value or after an empty `=`: `ADMIN_PASSWORD=   # generated` would make the comment the password. Keep comments on separate lines starting with `#`.

### Shell variables

The `DATABASE_URL` exported in your shell (for Prisma or another project) is deliberately not used: Compose reads the external database only from `BARATHON_DATABASE_URL` in `.env`. `NODE_ENV` is fixed in the compose file. Compose does take some other names from your shell, such as `COOKIE_SECURE`, `POSTGRES_USER`, `ADMIN_EMAIL` and `HTTP_PORT`, so check them before the first start: `env | grep -E 'COOKIE_SECURE|POSTGRES_|ADMIN_|PUBLIC_SITE_URL|HTTP_PORT'`. To use an external PostgreSQL database instead of the bundled one, put its URL in `.env` as `BARATHON_DATABASE_URL`. The bundled database is used when it is empty.

| Variable | Default | Notes |
|---|---|---|
| `BARATHON_DATABASE_URL` | empty | URL of an external PostgreSQL database. Empty = the bundled `postgres` service. |

### Note on the MinIO image

The default is the Bitnami build of the MinIO server, pinned to a 2025 release. MinIO's own images could not be pulled anonymously from Docker Hub or Quay when this was written, so the Bitnami build is used for local work. The 2025 MinIO builds also ship without the web console. To use another MinIO image, set `MINIO_IMAGE` (for example one from your own registry). The API uses the standard S3 API, so any S3-compatible server works if it supports bucket policies. Before a public launch, replace this image (see vps.md).

## Ports and what is exposed

Only the proxy publishes a port: `127.0.0.1:8080` by default. PostgreSQL and MinIO are not reachable from your machine.

To look inside the object storage, use the MinIO client from the `tools` profile (it runs on the internal network and reads the keys from the secrets volume):

```bash
docker compose --profile tools run --rm -T --no-deps --entrypoint sh minio-client -c '. /secrets/load-secrets.sh && load_barathon_secrets && export MC_CONFIG_DIR=/tmp/mc && mc alias set b http://minio:9000 "$MINIO_ACCESS_KEY" "$MINIO_SECRET_KEY" >/dev/null && mc ls --recursive b/public-media | head -20'
```

## Logs

```bash
docker compose logs -f              # everything
docker compose logs --tail=200 api  # last lines of the API
docker compose logs proxy           # proxy start-up and errors (local mode writes no per-request access log)
```

Each service keeps 5 files of 10 MB in Docker's log store.

## Troubleshooting

**`port is already allocated` on `docker compose up`.** Another program uses 8080. Set `HTTP_PORT=8081` and `PUBLIC_SITE_URL=http://localhost:8081` in `.env`, then run `docker compose build web` and `docker compose up -d`.

**`api` is `unhealthy` or keeps restarting.** Read its log: `docker compose logs --tail=200 api`. Common causes:

- A secret was deleted while the database kept its data. Run `docker compose down -v` and start again (this removes the local data).
- A `.env` value is invalid (the API prints the list of problems and exits).
- Not enough memory. Docker needs at least 4 GB in total; the API itself uses about 80 MB at idle.

**The website shows an error but the API is healthy.** The web image was built with another public URL. Run `docker compose build web && docker compose up -d`.

**Windows: scripts fail with `sh\r`, `not found` or `bad interpreter`.** Git checked the scripts out with Windows line endings. The repository includes `.gitattributes` that forces LF for scripts, so re-clone the repository (or run `git config core.autocrlf input` and `git checkout -- .`). Do not edit the shell files in an editor that saves CRLF.

**Windows (WSL 2): slow builds or very slow file access.** Keep the repository in the Linux file system (`~/barathon-trading`), not under `/mnt/c/...`. Docker Desktop: enable "Use the WSL 2 based engine".

**Apple Silicon.** The base images and the MinIO images provide arm64 builds, so no emulation is needed. If you pulled an amd64-only image from your own registry, Docker runs it through emulation and it is slower.

**Low memory (Docker Desktop shows "out of memory" or the build is killed).** Give Docker at least 4 GB in Settings, Resources. Stop other containers first.

**`docker compose` reports "variable is not set" for a `:?` message.** You are using the production overlay without `.env.production`. For local work, run plain `docker compose up --build`.

## Check first on the first real build

Docker was not available when the release check was written, so these were never run on a real machine. Work through them in order after the first `docker compose up --build`:

1. `docker compose build` finishes on a normal network (not behind a proxy that rewrites TLS).
2. `docker compose ps` shows `postgres`, `minio`, `api`, `web` and `proxy` as healthy. If `minio` or `proxy` is not healthy, read its log first (`docker compose logs minio`, `docker compose logs proxy`).
3. `docker compose logs init-secrets` shows the generated-password banner, and you can sign in at http://localhost:8080/admin with no `.env` file.
4. In **Media**, upload one image and then open the home page: the image must show. Images are served from `/media` by the browser, not through the Next.js optimiser.
5. Submit the contact form and check that the message appears in **Messages** (no e-mail is sent by design).
6. Publish the Privacy Policy, then check that the consent link and the footer link appear on the contact page and in the footer. They should appear at once; if they do not, save any site setting and report it.

On Windows, also check that `http://localhost:8080` (not `127.0.0.1`) signs in, and that the repository is not under `/mnt/c`.

## Upload limits

The proxy (`docker/caddy/routes.caddy`) limits request bodies: 230 MB for the video upload (`/api/v1/admin/videos/upload`), the media library upload (`/api/v1/admin/media`, up to 10 files per request) and replacing a file (`PUT /api/v1/admin/media/:id/file`). Everything else is limited to 2 MB, which is more than the API accepts for JSON. A request above the limit gets `413` from the proxy before it reaches the API. If you raise `MAX_VIDEO_UPLOAD_MB` or `MAX_IMAGE_UPLOAD_MB` in the API, raise the matching limit in `routes.caddy` too.

## How the pieces connect (for debugging)

- Browser calls go to `http://localhost:8080/api/v1/...` (same origin). The proxy forwards them to `api:4000`.
- Pages are rendered by `web:3000`. Server-side calls from the website go to `API_INTERNAL_URL=http://api:4000`.
- Uploaded files are served by the API at `/media/...` (MinIO objects). Caching and Range requests (video playback) pass through the proxy.
- Images on the site are plain `<picture>` elements that point at the API's WebP and AVIF variants under `/media/...`. The browser fetches them directly, so no image request goes through the Next.js optimiser. The optimiser is only used for the static files shipped with the website.
- The API calls the website's `/api/revalidate` when content changes, using `REVALIDATE_SECRET` (shared through the secrets volume).
