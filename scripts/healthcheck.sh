#!/bin/sh
# Checks the running stack: container health states, then the public endpoints.
#
# Usage:
#   sh scripts/healthcheck.sh               check once
#   sh scripts/healthcheck.sh --wait 300    keep checking for up to 300 seconds
#
# Exit status 0 when everything is healthy, 1 otherwise.
. "$(dirname "$0")/lib.sh"

WAIT=0
while [ $# -gt 0 ]; do
  case "$1" in
    --wait) WAIT=${2:-0}; shift 2 ;;
    *) die "unknown option: $1" ;;
  esac
done

if [ "$BARATHON_MODE" = production ]; then
  BASE_URL="https://$(env_value .env.production DOMAIN)"
else
  PORT=$(env_value .env HTTP_PORT)
  BASE_URL="http://127.0.0.1:${PORT:-8080}"
fi

check_once() {
  failed=0
  for svc in postgres minio api web proxy; do
    id=$(compose ps -q "$svc" 2>/dev/null | head -n 1)
    if [ -z "$id" ]; then
      echo "  $svc: not running"
      failed=1
      continue
    fi
    state=$(docker inspect -f '{{.State.Status}}/{{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' "$id")
    echo "  $svc: $state"
    case "$state" in
      running/healthy | running/no-healthcheck) ;;
      *) failed=1 ;;
    esac
  done

  for path in /api/v1/health/ready /; do
    if curl -fsS -o /dev/null --max-time 10 "$BASE_URL$path"; then
      echo "  GET $BASE_URL$path: ok"
    else
      echo "  GET $BASE_URL$path: FAILED"
      failed=1
    fi
  done
  return "$failed"
}

deadline=$(( $(date +%s) + WAIT ))
while :; do
  if check_once; then
    echo "healthy"
    exit 0
  fi
  if [ "$(date +%s)" -ge "$deadline" ]; then
    echo "not healthy. Logs: $(compose_hint) logs --tail=100 api" >&2
    exit 1
  fi
  echo "waiting..."
  sleep 5
done
