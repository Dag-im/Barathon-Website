#!/bin/sh
# Container entrypoint for the API image.
#
#   1. Loads generated secrets into unset variables (docker/init/load-secrets.sh).
#   2. Builds DATABASE_URL from POSTGRES_* when it is not set.
#   3. Runs the idempotent bootstrap: migrate, seed when empty, first admin, MinIO buckets.
#   4. Replaces this shell with the HTTP server (PID 1 under compose "init: true").
#
# Set BOOTSTRAP=false to skip step 3 (for example when debugging an existing database).
set -eu

. /app/bin/load-secrets.sh
load_barathon_secrets

if [ -z "${DATABASE_URL:-}" ]; then
  : "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is not set and no secrets were found in /secrets}"
  DATABASE_URL="postgresql://${POSTGRES_USER:-barathon}:${POSTGRES_PASSWORD}@${POSTGRES_HOST:-postgres}:${POSTGRES_PORT:-5432}/${POSTGRES_DB:-barathon}?schema=public"
  export DATABASE_URL
fi

if [ "${BOOTSTRAP:-true}" = "true" ]; then
  node dist/cli.js bootstrap
fi

exec node dist/main.js
