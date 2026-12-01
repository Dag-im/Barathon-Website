#!/bin/sh
# Container entrypoint for the web image: loads REVALIDATE_SECRET and PREVIEW_SECRET from the secrets
# volume when they are not set, then starts the standalone Next.js server as PID 1.
set -eu

. /app/bin/load-secrets.sh
load_barathon_secrets

exec node apps/web/server.js
