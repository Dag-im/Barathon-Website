# Deploying with Coolify

`docker-compose.coolify.yml` is a standalone stack for [Coolify](https://coolify.io) running on your own server. It has four services: `web`, `api`, `postgres` and `minio`. Coolify's proxy (Traefik) replaces Caddy and handles HTTPS. The other compose files are not used.

This file has not been run on a real Coolify instance yet. Deploy to a staging subdomain first (`ENABLE_INDEXING=false`) and check the list at the end before pointing the real domain at it.

## 1. Prepare

1. Install Coolify on the server (see its docs) and make sure its dashboard is reachable.
2. Create DNS A records for the domain, and `www` if you want it, pointing to the server.
3. Generate the secrets on your own computer, not in chat or a ticket. From a checkout of the repo:

   ```bash
   sh scripts/gen-env.sh --domain example.com --acme-email ops@example.com --admin-email owner@example.com
   ```

   It writes `.env.production` (never commit it). It also prints the admin password once. `ADMIN_RESET_PASSWORD` is the value the forgot-password page resets to; keep it private.

## 2. Create the application

1. In Coolify: **Project → New resource → Public/Private Repository**, choose `Dag-im/Barathon-Website` and the branch to deploy.
2. Set **Build Pack** to **Docker Compose** and **Docker Compose Location** to `/docker-compose.coolify.yml`.
3. Open **Environment Variables → Developer view** and paste the lines you need from `.env.production`:

   | Variable | Notes |
   |---|---|
   | `PUBLIC_SITE_URL` | `https://example.com`, no trailing slash |
   | `ALLOWED_ORIGINS` | `https://example.com,https://www.example.com` (optional; defaults to `PUBLIC_SITE_URL`) |
   | `REDIRECT_ALLOWED_HOSTS` | `example.com,www.example.com` |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_RESET_PASSWORD` | required |
   | `POSTGRES_PASSWORD`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` | required |
   | `JWT_ACCESS_SECRET`, `PASSWORD_PEPPER`, `REVALIDATE_SECRET`, `PREVIEW_SECRET` | required |
   | `ENABLE_INDEXING` | `false` on staging, `true` on the real domain |
   | `MINIO_IMAGE` | set a maintained MinIO image; the default is a legacy one |
   | `TRUST_PROXY` | `1`; use `2` if Cloudflare sits in front of Traefik |

   The deploy stops with a clear message when a required value is missing. `DOMAIN` and `ACME_EMAIL` from `.env.production` are not used here.
4. Under the application's configuration, set the domains:

   - **web:** `https://example.com`
   - **api:** `https://example.com/api/v1,https://example.com/media`

   Traefik picks the longest matching path, so anything that is not `/api/v1` or `/media` goes to `web`. Turn on the redirect from `www` to the main domain in Coolify if you use `www`.
5. Deploy. The first build takes several minutes. The API runs the idempotent bootstrap on every start: migrations, first admin and MinIO buckets.

## 3. After the first deploy

Check, in this order:

1. All four services are healthy in Coolify.
2. `https://example.com/api/v1/health/ready` returns 200.
3. The public site loads, with images.
4. Sign in at `https://example.com/admin` with `ADMIN_EMAIL` and `ADMIN_PASSWORD`, then upload an image and a video, and open them on the public site. This confirms MinIO and the `/media` route.
5. Edit a page in the admin and confirm the public page updates. This confirms the revalidation call between `api` and `web`.
6. Use forgot password once on staging and confirm the forced password change.

To read or rotate the reset password later, open the application's **Environment Variables** in Coolify, change `ADMIN_RESET_PASSWORD`, and redeploy.

## 4. Things that differ from the plain VPS setup

- **Uploads.** Caddy enforced per-route body limits (230 MB for media and video uploads, 2 MB elsewhere). Traefik does not. The API still enforces its own per-file limits. If large uploads fail, check for a timeout or size setting on Coolify's proxy or on Cloudflare.
- **Secrets.** They live in Coolify's environment, not in the generated secrets volume. Anyone with Coolify access can read them.
- **Backups.** `scripts/backup.sh` and `restore.sh` expect the other compose files and do not work here. Schedule a `pg_dump` of the `postgres` service and a copy of the MinIO data volume yourself, store them off the server, and do a restore drill before launch.
- **Updates.** Pushing to the deployed branch (with auto-deploy on) or pressing Redeploy rebuilds the images. Run a backup first when a release contains migrations.
- **External database.** Set `BARATHON_DATABASE_URL` to use a managed Postgres, and remove the `postgres` service from the file.

## 5. Admin commands

Run them in the server terminal, against the `api` container:

```bash
API=$(docker ps --format '{{.Names}}' | grep '^api-' | head -1)
docker exec $API /app/cli admin:list
docker exec $API /app/cli admin:unlock --email admin@example.com
docker exec $API /app/cli admin:reset-password --email admin@example.com
```

Use `/app/cli`, not `node dist/cli.js`: `docker exec` skips the container entrypoint, so the database URL is only set up by the wrapper. (This wrapper is in images built from commit after `0f25cd4`; redeploy to get it.)
