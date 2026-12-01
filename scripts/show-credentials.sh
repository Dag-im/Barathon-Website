#!/bin/sh
# Prints the administrator sign-in and the forgot-password reset value.
#
#   Local:       the values generated on the first start (secrets volume), or the ones set in .env.
#   Production:  only the e-mail address. The passwords stay in .env.production (chmod 600).
#
# Usage: sh scripts/show-credentials.sh
. "$(dirname "$0")/lib.sh"

if [ "$BARATHON_MODE" = production ]; then
  [ -f .env.production ] || die ".env.production not found. Create it with scripts/gen-env.sh"
  echo "Production administrator"
  echo "  Admin email:  $(env_value .env.production ADMIN_EMAIL)"
  echo "  Passwords:    in .env.production (ADMIN_PASSWORD, ADMIN_RESET_PASSWORD). Keep that file private."
  echo "  Sign in at:   https://$(env_value .env.production DOMAIN)/admin"
  exit 0
fi

SECRETS=$(compose run --rm -T --no-deps --entrypoint cat init-secrets /secrets/secrets.env 2>/dev/null) ||
  SECRETS=""
[ -n "$SECRETS" ] || die "no generated secrets found. Start the stack first: docker compose up --build"

secret() {
  printf '%s\n' "$SECRETS" | sed -n "s/^$1=//p" | tail -n 1 | tr -d '\r'
}

ENV_LOCAL=$(active_env_file)
EMAIL=$(env_value "$ENV_LOCAL" ADMIN_EMAIL)
EMAIL=${EMAIL:-admin@barathon.local}
PASSWORD=$(env_value "$ENV_LOCAL" ADMIN_PASSWORD)
PASSWORD=${PASSWORD:-$(secret ADMIN_PASSWORD)}
RESET=$(env_value "$ENV_LOCAL" ADMIN_RESET_PASSWORD)
RESET=${RESET:-$(secret ADMIN_RESET_PASSWORD)}
SITE=$(env_value "$ENV_LOCAL" PUBLIC_SITE_URL)
if [ -z "$SITE" ]; then
  PORT=$(env_value "$ENV_LOCAL" HTTP_PORT)
  SITE="http://localhost:${PORT:-8080}"
fi

echo "Local administrator"
echo "  Admin email:            $EMAIL"
echo "  Admin password:         $PASSWORD"
echo "  Forgot-password reset:  $RESET"
echo "    (\"forgot password\" sets the admin password to the reset value and asks for a new one.)"
echo "  Sign in at:             $SITE/admin"
