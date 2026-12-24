# Barathon Trading

Corporate website and CMS for Baraton Group Co.

- `apps/api` — NestJS REST API (Passport.js auth, PostgreSQL/Prisma, MinIO)
- `apps/web` — Next.js (shadcn/ui) public site and admin CMS
- `docs/plan` — approved plans, design spec and amendments
- `docs/deployment` — local run guide, VPS runbook, Coolify guide, first-launch content checklist

---

## Run everything locally with Docker

One command starts the database, object storage, API, website, and the reverse proxy. No `.env` file is needed.

**Prerequisites**

- Docker Desktop (macOS, Windows with WSL 2 backend) or Docker Engine with the Compose plugin (Linux). Compose v2.24.4 or newer.
- About 4 GB of free RAM for Docker and 5 GB of disk space.
- Git (to clone the repository).

**Start**

```bash
git clone <repository-url> barathon-trading
cd barathon-trading
docker compose up --build
```

The first build takes several minutes. When the log shows `api-1 ... bootstrap complete`, open:

| Address | What it is |
|---|---|
| http://localhost:8080 | Public website |
| http://localhost:8080/admin | Admin sign-in |

**Credentials.** The first start generates the administrator password and the forgot-password reset value. Show them with:

```bash
sh scripts/show-credentials.sh                       # macOS, Linux, Git Bash, WSL
powershell -ExecutionPolicy Bypass -File scripts/show-credentials.ps1   # Windows
```

Or read the log of the one-time secrets service: `docker compose logs init-secrets | grep -A6 "generated local"`.

**Stop, restart, reset**

| Command | Effect |
|---|---|
| `docker compose down` | Stops everything. Data and generated secrets are kept. |
| `docker compose up -d` | Starts again with the same data. |
| `docker compose down -v` | Stops everything and deletes the database, uploads and secrets. The next start creates a fresh site and a new admin password. |
| `docker compose logs -f api` | Follows the API log. Use `web`, `proxy`, `postgres`, `minio` or `init-secrets` for the others. |

**Settings.** Copy `.env.example` to `.env` to change the port (`HTTP_PORT`), the admin e-mail, or the demo content switch. Every comment in `.env.example` is on its own line: keep it that way, because a comment after a value becomes the value. To use an external PostgreSQL database, set `BARATHON_DATABASE_URL` in `.env`. The `DATABASE_URL` of your shell is intentionally ignored. Full guide: [docs/deployment/local.md](docs/deployment/local.md).

**Troubleshooting (short list)**

- *Port 8080 is in use.* Set `HTTP_PORT=8081` and `PUBLIC_SITE_URL=http://localhost:8081` in `.env`, then run `docker compose build web` and `docker compose up -d`.
- *Windows: scripts fail with `^M` or `not found`.* Check out the repository with LF line endings (`git config core.autocrlf input`, then re-clone).
- *Windows: slow file access.* Keep the repository inside the WSL 2 file system (`~/barathon-trading`), not under `/mnt/c`.
- *Apple Silicon (M1/M2/M3).* Images are multi-architecture. The local stack runs natively on arm64.
- *Low memory.* Give Docker at least 4 GB (Docker Desktop: Settings, Resources).
- *The API stays "starting" for a while.* The first start migrates the database and imports the content. Follow `docker compose logs -f api`.

**First real build: check these in order** (details in [local.md](docs/deployment/local.md#check-first-on-the-first-real-build)):

1. `docker compose build` finishes, and `docker compose ps` shows every service healthy.
2. `docker compose logs init-secrets` shows the banner, and you can sign in at http://localhost:8080/admin with no `.env` file.
3. Upload an image in the media library and check that it shows on the home page.
4. Submit the contact form and find the message in Messages.
5. Publish the Privacy Policy and check the consent link and the footer link.

Production on a VPS (HTTPS, backups, updates): [docs/deployment/vps.md](docs/deployment/vps.md).

---
