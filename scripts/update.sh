#!/bin/sh
# Updates a running stack: git pull (when this is a git checkout), backup, rebuild, restart, health check.
# The previous images are kept as barathon-api:previous and barathon-web:previous for a rollback.
# Migrations run on API start (bootstrap); they are forward-only, so a rollback may also need the backup.
#
# Usage: sh scripts/update.sh [--no-git] [--no-backup]
. "$(dirname "$0")/lib.sh"

GIT=1
BACKUP=1
for arg in "$@"; do
  case "$arg" in
    --no-git) GIT=0 ;;
    --no-backup) BACKUP=0 ;;
    *) die "unknown option: $arg" ;;
  esac
done

TAG=$(env_value "$(active_env_file)" BARATHON_TAG)
TAG=${TAG:-local}

if [ "$GIT" -eq 1 ] && [ -d .git ]; then
  echo "[1/6] git pull"
  git pull --ff-only || die "git pull failed. Resolve it, or run with --no-git."
fi

if [ "$BACKUP" -eq 1 ]; then
  echo "[2/6] backup"
  sh scripts/backup.sh
fi

echo "[3/6] keep the current images for rollback"
for app in api web; do
  if docker image inspect "barathon-$app:$TAG" >/dev/null 2>&1; then
    docker tag "barathon-$app:$TAG" "barathon-$app:previous"
  fi
done

echo "[4/6] build"
compose build --pull api web

echo "[5/6] restart"
compose up -d --remove-orphans

echo "[6/6] health check"
if ! sh scripts/healthcheck.sh --wait 300; then
  cat >&2 <<EOF

The update did not pass the health check. To return to the previous images:
  docker tag barathon-api:previous barathon-api:$TAG
  docker tag barathon-web:previous barathon-web:$TAG
  $(compose_hint) up -d --no-build
If the new version already changed the database, also restore the backup taken in step 2:
  sh scripts/restore.sh backups/<archive>.tar.gz --yes
EOF
  exit 1
fi

docker image prune -f >/dev/null 2>&1 || true
echo "Update complete."
