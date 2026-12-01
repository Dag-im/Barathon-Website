#!/bin/sh
# Backs up the database, the MinIO buckets and the configuration into one archive:
#   backups/barathon-<UTC time>.tar.gz           (or .tar.gz.enc when BACKUP_PASSPHRASE is set)
#
# Contents: db.dump (pg_dump, custom format), minio/<bucket>/ (mirror), and the configuration:
#   local: secrets.env from the secrets volume;  production: env.production (copy of .env.production).
# The archive holds secrets. Keep it private and copy it off the server (see docs/deployment/vps.md).
#
# Environment:
#   BACKUP_KEEP=14          archives to keep in backups/ (newest kept)
#   BACKUP_PASSPHRASE=...   encrypt with AES-256 (openssl). Strongly recommended off-site.
#
# Usage: sh scripts/backup.sh
. "$(dirname "$0")/lib.sh"

KEEP=${BACKUP_KEEP:-14}
STAMP=$(date -u +%Y%m%d-%H%M%S)
NAME="barathon-$STAMP"
WORK="backups/$NAME"

mkdir -p "$WORK/minio/public-media" "$WORK/minio/private-docs"
trap 'rm -rf "$ROOT_DIR/$WORK"' EXIT

echo "[1/4] database"
compose exec -T postgres sh -c 'pg_dump --format=custom --no-owner --compress=9 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$WORK/db.dump"
[ -s "$WORK/db.dump" ] || die "pg_dump produced no output"

echo "[2/4] object storage (MinIO buckets)"
compose --profile tools run --rm -T --no-deps --user root -v "$ROOT_DIR/$WORK/minio:/backup" --entrypoint sh minio-client -c '
  set -e
  . /opt/barathon/load-secrets.sh && load_barathon_secrets
  export MC_CONFIG_DIR=/tmp/mc
  mc alias set barathon http://minio:9000 "$MINIO_ACCESS_KEY" "$MINIO_SECRET_KEY" >/dev/null
  mc mirror --overwrite "barathon/$MINIO_BUCKET_PUBLIC" "/backup/$MINIO_BUCKET_PUBLIC"
  mc mirror --overwrite "barathon/$MINIO_BUCKET_PRIVATE" "/backup/$MINIO_BUCKET_PRIVATE"
'

echo "[3/4] configuration"
if [ "$BARATHON_MODE" = production ]; then
  cp .env.production "$WORK/env.production"
else
  compose run --rm -T --no-deps --entrypoint cat init-secrets /secrets/secrets.env > "$WORK/secrets.env"
fi

echo "[4/4] archive"
tar -czf "backups/$NAME.tar.gz" -C backups "$NAME"
rm -rf "$WORK"
if [ -n "${BACKUP_PASSPHRASE:-}" ]; then
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE \
    -in "backups/$NAME.tar.gz" -out "backups/$NAME.tar.gz.enc"
  rm -f "backups/$NAME.tar.gz"
  ARCHIVE="backups/$NAME.tar.gz.enc"
else
  ARCHIVE="backups/$NAME.tar.gz"
fi
chmod 600 "$ARCHIVE"

# Keep the newest BACKUP_KEEP archives.
ls -1t backups/barathon-*.tar.gz backups/barathon-*.tar.gz.enc 2>/dev/null | tail -n +"$((KEEP + 1))" | while read -r old; do
  rm -f "$old"
done

echo "Backup written: $ARCHIVE ($(du -h "$ARCHIVE" | cut -f1))"
