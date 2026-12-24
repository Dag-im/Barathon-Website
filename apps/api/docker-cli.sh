#!/bin/sh
# Runs an API command-line task inside the running container with the same environment as the server:
#
#   docker exec <api container> /app/cli admin:list
#   docker compose exec api /app/cli admin:reset-password --email admin@example.com
#
# "docker exec" does not run the entrypoint, so DATABASE_URL is not built there. This wrapper does the
# same environment set-up as docker-entrypoint.sh, then runs "node dist/cli.js" with your arguments.
set -eu

. /app/bin/load-secrets.sh
load_barathon_secrets

if [ -z "${DATABASE_URL:-}" ]; then
  : "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is not set and no secrets were found in /secrets}"
  DATABASE_URL="postgresql://${POSTGRES_USER:-barathon}:${POSTGRES_PASSWORD}@${POSTGRES_HOST:-postgres}:${POSTGRES_PORT:-5432}/${POSTGRES_DB:-barathon}?schema=public"
  export DATABASE_URL
fi

exec node /app/dist/cli.js "$@"
