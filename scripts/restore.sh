#!/bin/sh
# Restores an archive made by scripts/backup.sh. This REPLACES the current database and buckets.
#
# Usage:
#   sh scripts/restore.sh backups/barathon-YYYYmmdd-HHMMSS.tar.gz --yes
#   (encrypted archives need BACKUP_PASSPHRASE in the environment)
#
# Steps: stop api, web and proxy; start postgres and minio; restore the database (pg_restore --clean);
# mirror the buckets back (--remove deletes objects that are not in the backup); restore the local secrets
# (local mode); start everything and check health.
. "$(dirname "$0")/lib.sh"

ARCHIVE=${1:-}
[ -n "$ARCHIVE" ] || die "usage: sh scripts/restore.sh <archive> --yes"
[ "${2:-}" = "--yes" ] || die "this replaces the current database and files. Add --yes to confirm."
[ -f "$ARCHIVE" ] || die "not found: $ARCHIVE"

TMP="backups/.restore-$$"
mkdir -p "$TMP"
on_exit() {
  status=$?
  rm -rf "$ROOT_DIR/$TMP"
  if [ "$status" -ne 0 ]; then
    echo "" >&2
    echo "The restore stopped with an error. api, web and proxy may be stopped." >&2
    echo "Fix the cause above, then start the stack with: $(compose_hint) up -d" >&2
    echo "or run the restore again." >&2
  fi
}
trap on_exit EXIT

case "$ARCHIVE" in
  *.enc)
    [ -n "${BACKUP_PASSPHRASE:-}" ] || die "BACKUP_PASSPHRASE is required for an encrypted archive"
    openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$ARCHIVE" | tar -xzf - -C "$TMP"
    ;;
  *)
    tar -xzf "$ARCHIVE" -C "$TMP"
    ;;
esac

DIR=$(find "$TMP" -mindepth 1 -maxdepth 1 -type d | head -n 1)
[ -n "$DIR" ] && [ -f "$DIR/db.dump" ] || die "the archive does not contain db.dump"

echo "[1/6] stop api, web and proxy"
compose stop proxy web api >/dev/null 2>&1 || true

echo "[2/6] start database and storage"
compose up -d postgres minio
wait_healthy postgres
wait_healthy minio

echo "[3/6] database"
compose exec -T postgres sh -c 'pg_restore --clean --if-exists --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$DIR/db.dump" ||
  die "pg_restore reported errors. Review the output above. The API has not been started."

echo "[4/6] object storage"
compose --profile tools run --rm -T --no-deps --user root -v "$ROOT_DIR/$DIR/minio:/backup" --entrypoint sh minio-client -c '
  set -e
  . /opt/barathon/load-secrets.sh && load_barathon_secrets
  export MC_CONFIG_DIR=/tmp/mc
  mc alias set barathon http://minio:9000 "$MINIO_ACCESS_KEY" "$MINIO_SECRET_KEY" >/dev/null
  for bucket in "$MINIO_BUCKET_PUBLIC" "$MINIO_BUCKET_PRIVATE"; do
    mc mb --ignore-existing "barathon/$bucket" >/dev/null
    if [ -d "/backup/$bucket" ]; then
      mc mirror --overwrite --remove "/backup/$bucket" "barathon/$bucket"
    else
      mc rm --recursive --force "barathon/$bucket" >/dev/null 2>&1 || true
    fi
  done
'

echo "[5/6] configuration"
if [ -f "$DIR/secrets.env" ] && [ "$BARATHON_MODE" = local ]; then
  compose run --rm -T --no-deps --entrypoint sh init-secrets -c 'cat > /secrets/secrets.env' < "$DIR/secrets.env"
  echo "  restored the secrets volume"
elif [ -f "$DIR/env.production" ]; then
  cp "$DIR/env.production" .env.production.restored
  chmod 600 .env.production.restored
  echo "  saved the archived settings as .env.production.restored"
  echo "  if this is a new server, move it to .env.production before starting the stack"
fi

echo "[6/6] start everything"
compose up -d
sh scripts/healthcheck.sh --wait 300
echo "Restore complete."
