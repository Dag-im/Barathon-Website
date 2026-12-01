# VPS deployment runbook

This runbook puts the site on one Ubuntu server (Hostinger VPS or any other provider) with Docker, automatic HTTPS, daily backups and a documented update and rollback path. The same images run locally (see [local.md](local.md)).

## 0. What you need

- An Ubuntu 22.04 or 24.04 server. Suggested size: 2 vCPU, 4 GB RAM, 40 GB disk. The resource limits in `docker-compose.prod.yml` add up to about 2.5 GB.
- A domain (`example.com` below) you control.
- Your laptop with an SSH key pair.
- Docker Engine with Compose v2.24.4 or newer. The production overlay uses the `!override` tag, which older Compose versions do not know.

Replace `example.com`, `ops@example.com` and `owner@example.com` with your own values everywhere.

## 1. DNS

At your DNS provider, create two A records (and AAAA records if the server has IPv6):

| Name | Type | Value |
|---|---|---|
| `@` (example.com) | A | server public IP |
| `www` | A | server public IP |

Wait until `dig +short example.com` returns the server IP. Caddy cannot obtain certificates before this.

## 2. Create a non-root administrator user

Log in as `root` once (provider console or SSH with the password the provider emailed):

```bash
adduser deploy                       # choose a strong password
usermod -aG sudo deploy
rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy   # copies root's authorised keys
```

If `~/.ssh` does not exist yet, create the key on your laptop first (`ssh-keygen -t ed25519`) and append the public key to `/home/deploy/.ssh/authorized_keys`.

Test in a **second** terminal before closing the first: `ssh deploy@<server-ip>`.

## 3. Harden SSH

Edit `/etc/ssh/sshd_config` (or a file under `/etc/ssh/sshd_config.d/`):

```
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
```

Then validate and reload: `sudo sshd -t && sudo systemctl reload ssh`. Keep your existing session open until the new login works.

## 4. Firewall and updates

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose

sudo apt-get update && sudo apt-get -y upgrade
sudo apt-get install -y unattended-upgrades fail2ban curl git openssl
sudo dpkg-reconfigure -plow unattended-upgrades
```

Only ports 22, 80 and 443 should be open. Docker publishes container ports through its own rules, so check the list in step 9 after the stack is up.

## 5. Install Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker deploy
newgrp docker            # or log out and back in
docker version && docker compose version
```

Check that `docker compose version` reports v2.24.4 or newer.

## 6. Get the code

```bash
sudo mkdir -p /opt/barathon && sudo chown deploy:deploy /opt/barathon
git clone <repository-url> /opt/barathon
cd /opt/barathon
```

## 7. Generate the production settings

```bash
sh scripts/gen-env.sh --domain example.com --acme-email ops@example.com --admin-email owner@example.com
```

The script writes `.env.production` (mode 600) with a random database password, MinIO keys, JWT and password-pepper secrets, revalidation and preview secrets, the administrator password and the forgot-password reset value. It also prints the administrator password once. Save it in a password manager.

Review the file once: `less .env.production` (do not paste it anywhere). Optional settings you may want to add: `ENABLE_INDEXING=true` is already set; `LOG_LEVEL=info`.

**Keep `.env.production` private.** It is the only copy of the secrets on the server outside backups. `scripts/backup.sh` includes a copy in every archive, so encrypt archives (step 11).

## 8. Start the stack

```bash
docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

The first build takes several minutes. Then check:

```bash
sh scripts/healthcheck.sh --wait 300
docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.prod.yml logs --tail=50 api
```

The API log shows `bootstrap complete` with `"admin":"created"` on the first start. Caddy obtains the certificates for `example.com` and `www.example.com` automatically on the first request; check `docker compose ... logs proxy` if HTTPS does not work within a minute.

**Shortcut for the rest of this runbook.** The scripts pick the production files automatically when `.env.production` exists:

```bash
sh scripts/healthcheck.sh
sh scripts/backup.sh
sh scripts/update.sh
sh scripts/show-credentials.sh
```

## 9. Verify

From your laptop:

```bash
curl -sI https://example.com/ | head -1                              # HTTP/2 200
curl -sI http://example.com/products | grep -i location              # 308 to https
curl -sI https://www.example.com/about | grep -i location            # 301 to https://example.com/about
curl -s -o /dev/null -w "%{http_code}\n" https://example.com/api/v1/openapi.json   # 404 (docs are not published)
curl -sI https://example.com/ | grep -i strict-transport             # HSTS header
```

On the server, only ports 22, 80 and 443 must be published:

```bash
docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.prod.yml ps
sudo ss -tlnp | grep -E ':(5432|9000|9001|4000|3000)\b' || echo "no database, storage or app ports on the host"
```

Then sign in at https://example.com/admin with `owner@example.com` and the generated password (or the one you set). Sign in with the password printed by `gen-env.sh` and change it right away.

Optional: test the TLS setup at https://www.ssllabs.com/ssltest/ (expect A or A+ with HSTS).

## 10. First content

Go through the checklist in [first-launch-checklist.md](first-launch-checklist.md) before you share the link.

Uploads pass through the Caddy proxy with request size limits: 230 MB for the video upload, the media library upload (up to 10 files per request) and replacing a file; 2 MB for every other request. A larger request gets `413` from the proxy. These match the API's `MAX_VIDEO_UPLOAD_MB` (200) and `MAX_IMAGE_UPLOAD_MB` (12) defaults. If you change those values in `.env.production`, change the limits in `docker/caddy/routes.caddy` as well and restart the proxy with `docker compose ... restart proxy` (Compose does not reload a changed bind-mounted file by itself).

## 11. Backups

`scripts/backup.sh` writes `backups/barathon-<UTC time>.tar.gz`. It contains a PostgreSQL dump (custom format), a mirror of both MinIO buckets (uploaded media and private documents), and a copy of `.env.production`. The archive holds secrets: encrypt it and copy it off the server.

Encrypted backups: set a passphrase and keep it in your password manager (without it the archive cannot be restored):

```bash
export BACKUP_PASSPHRASE='a long passphrase you store safely'
sh scripts/backup.sh          # writes backups/barathon-<time>.tar.gz.enc
```

Keep the last 14 local archives by default (`BACKUP_KEEP=14`).

### Daily schedule with cron

Create the schedule as the `deploy` user:

```bash
crontab -e
```

Add (the passphrase is read from a root-only file, not from the crontab):

```
15 2 * * * cd /opt/barathon && BACKUP_PASSPHRASE="$(cat /home/deploy/.barathon-backup-passphrase)" sh scripts/backup.sh >> /home/deploy/barathon-backup.log 2>&1
```

Create the passphrase file with `umask 077 && printf '%s' 'your passphrase' > /home/deploy/.barathon-backup-passphrase`.

### Copy off the server

Local archives die with the server. Copy each archive to another location after it is written, for example with `rclone` to an S3-compatible bucket (Backblaze B2, Wasabi) or with `scp` to a second server:

```
30 2 * * * cd /opt/barathon && scp -q backups/barathon-*.tar.gz.enc backup-host:/srv/barathon/ 2>>/home/deploy/barathon-backup.log
```

Test the copy once by hand. A backup you have never restored is not a backup.

### Restore

On the same or a new server (with the stack stopped or not; the script stops what it needs):

```bash
sh scripts/restore.sh backups/barathon-<time>.tar.gz.enc --yes      # with BACKUP_PASSPHRASE set
```

On a new server: install Docker, clone the repository, copy the archive into `backups/`, copy `.env.production` out of the archive (`tar -xzf ... -C /tmp`; the restore script also writes `.env.production.restored`), move it to `.env.production`, then run the restore. The restore replaces the database and the buckets. On a server, the archive's `.env.production` copy must match the database: restoring a database with different secrets fails to sign in. Run `sh scripts/healthcheck.sh --wait 300` at the end.

Restore drill: run a restore on a test server at least once after setup.

## 12. Updates

```bash
cd /opt/barathon
sh scripts/update.sh
```

The script:

1. pulls the latest commit (`git pull --ff-only`; use `--no-git` to skip),
2. takes a backup (`--no-backup` skips it, not recommended),
3. keeps the current images as `barathon-api:previous` and `barathon-web:previous`,
4. rebuilds with `--pull` (fresh base images),
5. restarts the services; the API applies new migrations at start (`bootstrap`),
6. waits for the health check and prints the rollback steps on failure.

Migrations are forward-only.

### Rollback

If the health check fails, the script prints the commands. In short:

```bash
docker tag barathon-api:previous barathon-api:prod
docker tag barathon-web:previous barathon-web:prod
docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.prod.yml up -d --no-build
```

If the new version already changed the database schema, the old API may not start against it. Then also restore the backup taken at step 2 of the update:

```bash
sh scripts/restore.sh backups/<archive> --yes
```

Test rollback before you need it: `sh scripts/update.sh --no-git` on a quiet day.

### Changing the public domain

The public URL is inlined into the web image at build time. Changing `PUBLIC_SITE_URL`, `NEXT_PUBLIC_SITE_URL` or the domain means rebuilding `web`: `docker compose ... up -d --build web`. The API reads its URLs at start-up.

## 13. Monitoring

- Uptime: point a free external monitor (UptimeRobot, Better Stack, or similar) at `https://example.com/api/v1/health/ready`. It returns 200 when the database and storage are up and 503 otherwise.
- Container health: `sh scripts/healthcheck.sh`, or `docker ps` (the STATUS column shows `healthy`).
- Logs: `docker compose ... logs -f api` and `logs proxy`. Each service keeps 5 files of 10 MB; the proxy writes JSON access logs.
- Disk: `df -h /` and `docker system df`. Backups grow with the uploads; keep an eye on the MinIO volume.
- Backups: check the cron log daily for the first week: `tail /home/deploy/barathon-backup.log`.
- Clean up old images after updates: `docker image prune -f` (update.sh does this).

## 14. Security checklist

- [ ] SSH: key login only, root login off, `ufw` active with 22, 80, 443 only.
- [ ] `unattended-upgrades` enabled; `apt-get upgrade` run within the last week.
- [ ] `.env.production` mode 600, owned by `deploy`, never committed, never pasted into chat or tickets.
- [ ] `ADMIN_RESET_PASSWORD` is a secret. **Anyone who knows it can sign in as the administrator.** The forgot-password page resets the admin password to this value and forces a new one. Keep it out of e-mail, chat and screenshots. To rotate it, edit `.env.production`, then run `docker compose ... up -d` (the API reads it at start-up; existing passwords do not change until a reset).
- [ ] Administrator password changed from the generated one; a second administrator for backup access, if you have one (`docker compose ... exec api node dist/cli.js admin:create --email ... --name ... --password-stdin`).
- [ ] Backups encrypted, a copy off the server, a restore tested.
- [ ] Database and MinIO ports not published (step 9 check).
- [ ] HSTS active (`Strict-Transport-Security` on https responses). The header uses `max-age=31536000` without `includeSubDomains`. Add `includeSubDomains` and preload only when every subdomain serves HTTPS.
- [ ] Security headers from the proxy and the website (nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options). No `Server` header.
- [ ] The OpenAPI document and Swagger UI return 404 through the proxy (`/api/docs`, `/api/v1/openapi.json`).
- [ ] `COOKIE_SECURE=true` (set by the production overlay). Cookies use the `__Host-` and `__Secure-` prefixes.
- [ ] `TRUST_PROXY=1`: the rate limits see the visitor's address through Caddy. Keep exactly one proxy in front of the API.
- [ ] Content: no demo content. A new VPS database is seeded with `SEED_DEMO_CONTENT=false` (the default in `.env.production`), so the legal pages start as drafts and nothing is published as a template. Check the admin lists once. If a demo was seeded on this server (`SEED_DEMO_CONTENT=true`, for example on a test server), unpublish and delete the template Privacy Policy and Terms of Service pages in the admin, or replace their text with yours and publish them, and delete any sample rows you do not keep. A delete in the admin moves the row to the trash and takes it off the public site once the cache refreshes. The legacy company content imported by the seed is real content, not demo content.
- [ ] `db:clean-test-data` is not part of production maintenance. It refuses `NODE_ENV=production` by design and only removes rows whose names start with `E2E`, `QA`, `e2e-` or `qa-`. A fresh VPS database has none of them. If you must start from an empty database, set `SEED_DEMO_CONTENT=false` and recreate the volumes (`docker compose ... down -v` deletes all data, so only do it before any real content exists).

### Known items to decide before launch

- **MinIO image.** The default `MINIO_IMAGE` is the Bitnami legacy build of MinIO (2025.7.23). Bitnami's legacy images are no longer updated. Before a public launch, choose a maintained S3-compatible server or the official MinIO image you can pull (set `MINIO_IMAGE` in `.env.production`). The API uses the standard S3 API.
- **The API uses the MinIO root account.** The MinIO root user and the API's access key are the same account (the API has no separate least-privilege user). The keys never leave the internal network. Create a restricted MinIO user if you want a stricter setup.
- **Secrets in the environment.** The API and web containers receive their secrets as environment variables (standard for Compose; visible to anyone with `docker inspect` on the server).
- **Content security policy.** No CSP header is set. Add one after testing the admin editor and any third-party scripts (analytics, captcha).

## 15. Routine maintenance

| Frequency | Task |
|---|---|
| Daily (automatic) | Backup at 02:15 (cron), copy off the server |
| Weekly | `sh scripts/healthcheck.sh`; read the backup log; `docker image ls` to check disk use |
| Monthly | `sh scripts/update.sh`; `sudo apt-get update && sudo apt-get upgrade` |
| Quarterly | Restore drill on a test server; review the security checklist; rotate the admin password |
| When a secret may have leaked | Rotate it: edit `.env.production`, `docker compose ... up -d`, and sign in again everywhere (JWT and password-pepper rotation signs everyone out; pepper rotation also invalidates existing password hashes, so reset the admin afterwards) |
