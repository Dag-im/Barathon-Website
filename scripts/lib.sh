#!/bin/sh
# Shared helpers for the scripts in this folder. Sourced, not executed.
#
#   BARATHON_MODE   local | production. Default: production when .env.production exists, otherwise local.
#   compose ...     docker compose with the files and env file for the current mode.
#   env_value F K   prints the value of K from the dotenv file F (nothing when missing).
#   wait_healthy S  waits up to about 3 minutes for service S to report healthy.
#   die MESSAGE     prints an error and exits 1.
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
cd "$ROOT_DIR"

if [ -z "${BARATHON_MODE:-}" ]; then
  if [ -f .env.production ]; then BARATHON_MODE=production; else BARATHON_MODE=local; fi
fi
export BARATHON_MODE

compose() {
  if [ "$BARATHON_MODE" = production ]; then
    docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.prod.yml "$@"
  else
    docker compose "$@"
  fi
}

compose_hint() {
  if [ "$BARATHON_MODE" = production ]; then
    echo "docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.prod.yml"
  else
    echo "docker compose"
  fi
}

# The dotenv file that holds the settings for the current mode (local: .env, may not exist).
active_env_file() {
  if [ "$BARATHON_MODE" = production ]; then echo .env.production; else echo .env; fi
}

env_value() {
  [ -f "$1" ] || return 0
  # last assignment wins; drop any trailing "  # comment" and surrounding whitespace
  sed -n "s/^$2=//p" "$1" | tail -n 1 | sed -e 's/[[:space:]]\{1,\}#.*$//' -e 's/[[:space:]]*$//'
}

die() {
  echo "error: $*" >&2
  exit 1
}

wait_healthy() {
  i=0
  while [ "$i" -lt 60 ]; do
    id=$(compose ps -q "$1" 2>/dev/null | head -n 1)
    if [ -n "$id" ] && [ "$(docker inspect -f '{{.State.Health.Status}}' "$id" 2>/dev/null)" = healthy ]; then
      return 0
    fi
    i=$((i + 1))
    sleep 3
  done
  die "$1 did not become healthy. Check: $(compose_hint) logs $1"
}
