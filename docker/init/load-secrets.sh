#!/bin/sh
# Loads the generated secrets into the environment of a service container.
#
# Sourced (not executed) by the API and web entrypoints, and by the postgres, minio and backup
# service commands. Only variables that are empty or unset are filled, so anything set in the
# root .env or in .env.production always wins. Keys must match [A-Z_][A-Z0-9_]*; values are plain
# alphanumeric strings written by docker/init/init-secrets.mjs.

BARATHON_SECRETS_FILE="${BARATHON_SECRETS_FILE:-/secrets/secrets.env}"

load_barathon_secrets() {
  [ -r "$BARATHON_SECRETS_FILE" ] || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      '' | '#'*) continue ;;
    esac
    key=${line%%=*}
    value=${line#*=}
    case "$key" in
      [A-Z_]*) ;;
      *) continue ;;
    esac
    case "$key" in
      *[!A-Z0-9_]*) continue ;;
    esac
    eval "current=\${$key:-}"
    if [ -z "$current" ]; then
      export "$key=$value"
    fi
  done < "$BARATHON_SECRETS_FILE"
  return 0
}
